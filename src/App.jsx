import React, { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "./lib/supabase";
import { useTracker } from "./lib/useTracker";
import Auth from "./Auth";
import { Today, Fixtures, Lifts, Weight } from "./views";
import {
  REQ, DAYS, TOTAL_WEEKS, iso, mondayOf, diffDays, fmtShort, clamp,
} from "./program";

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (checking) return <Splash>Checking your session…</Splash>;
  if (!session) return <Auth />;
  return <Tracker userId={session.user.id} />;
}

function Tracker({ userId }) {
  const t = useTracker(userId);
  const [tab, setTab] = useState("today");
  const [viewRound, setViewRound] = useState(null);
  const today = iso(new Date());
  const { state } = t;
  const start = state.startDate;

  const pos = useMemo(() => {
    if (!start) return { round: 1, dayIdx: 0 };
    const n = diffDays(today, start);
    if (n < 0) return { round: 1, dayIdx: 0 };
    return { round: clamp(Math.floor(n / 7) + 1, 1, TOTAL_WEEKS), dayIdx: ((n % 7) + 7) % 7 };
  }, [start, today]);

  const lastWeight = useCallback((exId, type, beforeRound) => {
    for (let r = beforeRound - 1; r >= 1; r--) {
      const w = state.sessions[`${r}-${type}`]?.ex?.[exId]?.w;
      if (w !== undefined && w !== "" && Number(w) > 0) return Number(w);
    }
    return null;
  }, [state.sessions]);

  const exHistory = useCallback((exId, type) => {
    const out = [];
    for (let r = 1; r <= TOTAL_WEEKS; r++) {
      const e = state.sessions[`${r}-${type}`]?.ex?.[exId];
      if (e?.w !== undefined && e.w !== "" && Number(e.w) > 0) out.push({ r, w: Number(e.w) });
    }
    return out;
  }, [state.sessions]);

  /* what still has to fit in a given week */
  const weekStatus = useCallback((r) => {
    const plan = t.planFor(r);
    const isNow = r === pos.round;
    const isPast = r < pos.round;
    const unplaced = [], missed = [], scheduled = [], done = [];
    REQ.forEach((type) => {
      if (t.session(r, type).done) { done.push(type); return; }
      const d = plan[type];
      if (d === undefined) unplaced.push(type);
      else if ((isNow && d < pos.dayIdx) || isPast) missed.push(type);
      else scheduled.push(type);
    });
    const daysLeft = isNow ? 7 - pos.dayIdx : isPast ? 0 : 7;
    const outstanding = [...unplaced, ...missed];
    const gap = plan.gymA !== undefined && plan.gymB !== undefined
      ? Math.abs(plan.gymA - plan.gymB) : null;
    return {
      plan, unplaced, missed, scheduled, done, daysLeft, outstanding, isNow, isPast,
      overbooked: outstanding.length > daysLeft, backToBack: gap === 1,
    };
  }, [t, pos]);

  const totalDone = useMemo(
    () => Object.values(state.sessions).filter((s) => s.done).length,
    [state.sessions]
  );

  const signOut = () => supabase.auth.signOut();

  if (t.loading) return <Splash>Loading your block…</Splash>;

  /* first run: pick a start Monday */
  if (!start)
    return (
      <div className="app">
        <div className="setup">
          <div className="ghost">12</div>
          <p className="eyebrow">Twelve rounds</p>
          <h1 className="display xl">80.0 → under 75</h1>
          <p className="lede">
            Four sessions a week — two gym, one racquet, one conditioning. You choose which day each
            lands on. The week just has to add up.
          </p>
          <div className="setup-actions">
            <button className="btn primary" onClick={() => t.setStart(iso(mondayOf(new Date())))}>
              Start this Monday · {fmtShort(iso(mondayOf(new Date())))}
            </button>
            <button className="btn ghost-btn" onClick={() => {
              const m = mondayOf(new Date());
              m.setDate(m.getDate() + 7);
              t.setStart(iso(m));
            }}>
              Start next Monday
            </button>
            <button className="btn ghost-btn" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </div>
    );

  const st = weekStatus(pos.round);
  const todays = REQ.filter((type) => st.plan[type] === pos.dayIdx);
  const round = viewRound && viewRound > 0 ? viewRound : pos.round;

  return (
    <div className="app">
      {t.sync === "error" && (
        <div className="banner warn">Not syncing right now. Your taps are saved locally and will retry.</div>
      )}

      <header className="strip">
        <div className="strip-l">
          <span className="rnd">R{pos.round}</span><span className="sep">/</span>
          <span className="dim">{TOTAL_WEEKS}</span>
          <span className="dow">{DAYS[pos.dayIdx]}</span>
        </div>
        <div className="strip-r">
          {t.sync === "saving" && <span className="dot" aria-label="Saving" />}
          {state.bw.length ? (
            <>
              <span className="kg">{state.bw[state.bw.length - 1].kg.toFixed(1)}</span>
              <span className="unit">kg</span>
            </>
          ) : <span className="unit">log a weight</span>}
        </div>
      </header>

      <main className="scroll">
        {tab === "today" && (
          <Today
            st={st} round={pos.round} dayIdx={pos.dayIdx} date={today} todays={todays}
            session={t.session} setEx={t.setEx} toggleDone={t.toggleDone} setVariant={t.setVariant}
            lastWeight={lastWeight} assign={t.assign}
            habits={state.habits[today] || []} toggleHabit={t.toggleHabit}
            showOptional={state.showOptional} setShowOptional={t.setShowOptional}
          />
        )}

        {tab === "fixtures" && (
          <Fixtures
            start={start} round={round} current={pos.round} currentDay={pos.dayIdx}
            setRound={setViewRound} weekStatus={weekStatus} session={t.session}
            toggleDone={t.toggleDone} assign={t.assign} resetWeek={t.resetWeek} total={totalDone}
          />
        )}

        {tab === "lifts" && <Lifts history={exHistory} />}

        {tab === "weight" && (
          <Weight
            bw={state.bw} start={start} today={today}
            add={t.addWeight} remove={t.removeWeight} reset={t.resetAll} signOut={signOut}
          />
        )}
      </main>

      <nav className="nav">
        {[["today", "Today"], ["fixtures", "Fixtures"], ["lifts", "Lifts"], ["weight", "Weight"]].map(([id, label]) => (
          <button key={id} className={`nav-btn ${tab === id ? "on" : ""}`}
            onClick={() => { setTab(id); if (id !== "fixtures") setViewRound(null); }}>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

const Splash = ({ children }) => (
  <div className="app"><div className="setup"><p className="lede">{children}</p></div></div>
);
