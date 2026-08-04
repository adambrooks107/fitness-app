import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabase";
import { DEFAULT_PLAN } from "../program";

/*
 * Local state is the source of truth for the UI and updates immediately, so
 * tapping a set pip never waits on the network. Writes are batched into a
 * pending map and flushed on a short debounce — logging four sets in quick
 * succession sends one upsert, not four.
 */

const FLUSH_MS = 700;
const sKey = (round, type) => `${round}-${type}`;

const EMPTY = {
  startDate: null,
  showOptional: false,
  plan: {},
  sessions: {},
  habits: {},
  bw: [],
};

export function useTracker(userId) {
  const [state, setState] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [sync, setSync] = useState("idle"); // idle | saving | error
  const pending = useRef(new Map());
  const timer = useRef(null);

  /* ── initial load ───────────────────────────────────────── */
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      const [settings, plans, logs, habits, weights] = await Promise.all([
        supabase.from("settings").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("week_plans").select("*").eq("user_id", userId),
        supabase.from("session_logs").select("*").eq("user_id", userId),
        supabase.from("habit_logs").select("*").eq("user_id", userId),
        supabase.from("weigh_ins").select("*").eq("user_id", userId).order("log_date"),
      ]);
      if (!alive) return;

      const err = [settings, plans, logs, habits, weights].find((r) => r.error);
      if (err) { setSync("error"); setLoading(false); return; }

      const next = { ...EMPTY };
      if (settings.data) {
        next.startDate = settings.data.start_date;
        next.showOptional = settings.data.show_optional;
      }
      plans.data?.forEach((r) => { next.plan[r.round] = r.plan || {}; });
      logs.data?.forEach((r) => {
        next.sessions[sKey(r.round, r.session_type)] = {
          done: r.done, ex: r.exercises || {}, variant: r.variant || null,
        };
      });
      habits.data?.forEach((r) => { next.habits[r.log_date] = r.habits || []; });
      next.bw = (weights.data || []).map((r) => ({ d: r.log_date, kg: Number(r.kg) }));

      setState(next);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [userId]);

  /* ── flush pending writes ───────────────────────────────── */
  const flush = useCallback(async () => {
    if (!pending.current.size) return;
    const batch = [...pending.current.values()];
    pending.current.clear();
    setSync("saving");

    const byTable = batch.reduce((acc, w) => {
      (acc[w.table] ||= []).push(w.row);
      return acc;
    }, {});

    try {
      const results = await Promise.all(
        Object.entries(byTable).map(([table, rows]) =>
          supabase.from(table).upsert(rows, { onConflict: onConflictFor(table) })
        )
      );
      setSync(results.some((r) => r.error) ? "error" : "idle");
    } catch {
      setSync("error");
    }
  }, []);

  const queue = useCallback((key, table, row) => {
    // Merge rather than replace: two partial writes to the same row within one
    // debounce window (e.g. start_date then show_optional) must not clobber
    // each other.
    const existing = pending.current.get(key);
    pending.current.set(key, { table, row: existing ? { ...existing.row, ...row } : row });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, FLUSH_MS);
  }, [flush]);

  /* flush on tab hide / unload so nothing is lost mid-session */
  useEffect(() => {
    const onHide = () => { clearTimeout(timer.current); flush(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [flush]);

  /* ── actions ────────────────────────────────────────────── */

  const setStart = (date) => {
    setState((s) => ({ ...s, startDate: date }));
    queue("settings", "settings", { user_id: userId, start_date: date, updated_at: new Date().toISOString() });
  };

  const setShowOptional = (v) => {
    setState((s) => ({ ...s, showOptional: v }));
    queue("settings", "settings", { user_id: userId, show_optional: v, updated_at: new Date().toISOString() });
  };

  const assign = (round, type, dayIdx) => {
    setState((s) => {
      const cur = { ...(s.plan[round] ?? DEFAULT_PLAN) };
      if (dayIdx === null) delete cur[type]; else cur[type] = dayIdx;
      queue(`plan-${round}`, "week_plans", { user_id: userId, round, plan: cur, updated_at: new Date().toISOString() });
      return { ...s, plan: { ...s.plan, [round]: cur } };
    });
  };

  const resetWeek = (round) => {
    const plan = { ...DEFAULT_PLAN };
    queue(`plan-${round}`, "week_plans", { user_id: userId, round, plan, updated_at: new Date().toISOString() });
    setState((s) => ({ ...s, plan: { ...s.plan, [round]: plan } }));
  };

  const writeSession = (round, type, next) =>
    queue(`sess-${round}-${type}`, "session_logs", {
      user_id: userId, round, session_type: type,
      done: next.done, exercises: next.ex, variant: next.variant ?? null,
      updated_at: new Date().toISOString(),
    });

  const setEx = (round, type, exId, patch) => {
    setState((s) => {
      const k = sKey(round, type);
      const cur = s.sessions[k] || { done: false, ex: {}, variant: null };
      const next = { ...cur, ex: { ...cur.ex, [exId]: { ...(cur.ex[exId] || { w: "", n: 0 }), ...patch } } };
      writeSession(round, type, next);
      return { ...s, sessions: { ...s.sessions, [k]: next } };
    });
  };

  const toggleDone = (round, type) => {
    setState((s) => {
      const k = sKey(round, type);
      const cur = s.sessions[k] || { done: false, ex: {}, variant: null };
      const next = { ...cur, done: !cur.done };
      writeSession(round, type, next);
      return { ...s, sessions: { ...s.sessions, [k]: next } };
    });
  };

  const setVariant = (round, type, variant) => {
    setState((s) => {
      const k = sKey(round, type);
      const cur = s.sessions[k] || { done: false, ex: {}, variant: null };
      const next = { ...cur, variant };
      writeSession(round, type, next);
      return { ...s, sessions: { ...s.sessions, [k]: next } };
    });
  };

  const toggleHabit = (date, habitId) => {
    setState((s) => {
      const cur = s.habits[date] || [];
      const next = cur.includes(habitId) ? cur.filter((x) => x !== habitId) : [...cur, habitId];
      queue(`habit-${date}`, "habit_logs", { user_id: userId, log_date: date, habits: next });
      return { ...s, habits: { ...s.habits, [date]: next } };
    });
  };

  const addWeight = (kg, date) => {
    setState((s) => ({
      ...s,
      bw: [...s.bw.filter((e) => e.d !== date), { d: date, kg }].sort((a, b) => (a.d < b.d ? -1 : 1)),
    }));
    queue(`bw-${date}`, "weigh_ins", { user_id: userId, log_date: date, kg });
  };

  const removeWeight = async (date) => {
    setState((s) => ({ ...s, bw: s.bw.filter((e) => e.d !== date) }));
    pending.current.delete(`bw-${date}`);
    setSync("saving");
    const { error } = await supabase.from("weigh_ins").delete().match({ user_id: userId, log_date: date });
    setSync(error ? "error" : "idle");
  };

  const resetAll = async () => {
    pending.current.clear();
    clearTimeout(timer.current);
    setState(EMPTY);
    setSync("saving");
    const tables = ["weigh_ins", "habit_logs", "session_logs", "week_plans", "settings"];
    const results = await Promise.all(
      tables.map((t) => supabase.from(t).delete().eq("user_id", userId))
    );
    setSync(results.some((r) => r.error) ? "error" : "idle");
  };

  const session = useCallback(
    (round, type) => state.sessions[sKey(round, type)] || { done: false, ex: {}, variant: null },
    [state.sessions]
  );

  const planFor = useCallback((round) => state.plan[round] ?? DEFAULT_PLAN, [state.plan]);

  return {
    state, loading, sync, session, planFor,
    setStart, setShowOptional, assign, resetWeek,
    setEx, toggleDone, setVariant, toggleHabit,
    addWeight, removeWeight, resetAll,
  };
}

function onConflictFor(table) {
  switch (table) {
    case "settings":     return "user_id";
    case "week_plans":   return "user_id,round";
    case "session_logs": return "user_id,round,session_type";
    case "habit_logs":   return "user_id,log_date";
    case "weigh_ins":    return "user_id,log_date";
    default:             return "user_id";
  }
}
