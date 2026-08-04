import React, { useState, useMemo } from "react";
import {
  LineChart, Line, XAxis, YAxis, ResponsiveContainer, ReferenceLine, Tooltip,
} from "recharts";
import {
  DAY_A, DAY_B, SESSIONS, REQ, DAYS, HABITS, COND, PLAY, TRACKED_LIFTS,
  GOAL, TOTAL_WEEKS, DELOAD_WEEK, addDays, diffDays, fmtShort, clamp, listWords,
} from "./program";

/* ───────────────── week balance bar: the forcing function ──────────────── */

export function WeekBar({ st, compact }) {
  const { outstanding, daysLeft, overbooked, done, missed } = st;
  if (!outstanding.length)
    return (
      <div className={`wbar ok ${compact ? "compact" : ""}`}>
        <span className="wbar-k">Week balanced</span>
        <span className="wbar-v">{done.length}/4 logged · the rest is scheduled</span>
      </div>
    );
  return (
    <div className={`wbar ${overbooked ? "bad" : "warn"} ${compact ? "compact" : ""}`}>
      <span className="wbar-k">Still to fit</span>
      <span className="wbar-v">
        {listWords(outstanding.map((t) => SESSIONS[t].short))} · {daysLeft} day{daysLeft === 1 ? "" : "s"} left
      </span>
      {overbooked && (
        <p className="wbar-note">
          {outstanding.length} sessions, {daysLeft} day{daysLeft === 1 ? "" : "s"}. You'll need to double
          up or accept dropping one — pick which now rather than letting it decide itself.
        </p>
      )}
      {!overbooked && missed.length > 0 && (
        <p className="wbar-note">
          {listWords(missed.map((t) => SESSIONS[t].short))} slipped past. Move it to a day you'll actually make.
        </p>
      )}
    </div>
  );
}

/* ─────────────────────────────── today ────────────────────────────────── */

function DayPicker({ st, round, dayIdx, assign, onClose }) {
  const { plan } = st;
  return (
    <div className="picker">
      <p className="picker-h">What are you doing today?</p>
      {REQ.map((t) => {
        const on = plan[t] === dayIdx;
        const elsewhere = plan[t] !== undefined && plan[t] !== dayIdx;
        return (
          <button key={t} className={`pick ${on ? "on" : ""}`} onClick={() => assign(round, t, on ? null : dayIdx)}>
            <span className="pick-box" />
            <span className="pick-body">
              <span className="pick-label">{SESSIONS[t].label}</span>
              <span className="pick-sub">
                {on ? "Today" : elsewhere ? `Currently ${DAYS[plan[t]]} — tap to move here` : "Not placed yet"}
              </span>
            </span>
          </button>
        );
      })}
      <button className="btn ghost-btn wide" onClick={onClose}>Done</button>
    </div>
  );
}

function Warmup() {
  const [open, setOpen] = useState(false);
  return (
    <div className="warm">
      <button className="warm-h" onClick={() => setOpen((o) => !o)}>
        <span>Warm-up · 6–8 min</span><span className="caret">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <ul className="warm-list">
          <li>3 min bike, rower, or incline walk</li>
          <li>10 leg swings each leg, front-back then side-side</li>
          <li>10 bodyweight squats</li>
          <li>10 hip hinges</li>
          <li>10 arm circles each way</li>
          <li>1 light set of your first lift, ~50%</li>
        </ul>
      )}
    </div>
  );
}

function ExerciseRow({ idx, ex, log, last, onWeight, onSets, deload }) {
  const sets = deload ? Math.max(2, ex.sets - 1) : ex.sets;
  const n = Math.min(log.n || 0, sets);
  const complete = n >= sets;
  return (
    <div className={`ex ${complete ? "complete" : ""}`}>
      <div className="ex-top">
        <span className="ex-idx">{idx}</span>
        <div className="ex-name-wrap">
          <span className="ex-name">{ex.name}{ex.optional && <em className="opt"> optional</em>}</span>
          <span className="ex-meta">
            {deload ? `${sets} sets · as written` : ex.scheme}
            {ex.hint && <> · {ex.hint}</>}{ex.rest && <> · {ex.rest}</>}
          </span>
        </div>
      </div>
      <div className="ex-bot">
        {ex.bw ? <span className="bw-tag">bodyweight</span> : (
          <label className="wt">
            <input type="number" inputMode="decimal" step="2.5" min="0" placeholder={ex.added ? "+0" : "—"}
              value={log.w ?? ""} onChange={(e) => onWeight(e.target.value)} aria-label={`${ex.name} weight in kg`} />
            <span className="wt-unit">kg</span>
          </label>
        )}
        <div className="pips-row" role="group" aria-label={`${ex.name} sets`}>
          {Array.from({ length: sets }).map((_, i) => (
            <button key={i} aria-label={`Set ${i + 1}`} aria-pressed={i < n}
              className={`set-pip ${i < n ? "on" : ""}`} onClick={() => onSets(i < n ? i : i + 1)}>{i + 1}</button>
          ))}
        </div>
      </div>
      {last !== null && !ex.bw && (
        <p className="last">
          Last: <b>{last}</b> kg
          {log.w !== "" && Number(log.w) > last && <span className="up"> ↑ +{(Number(log.w) - last).toFixed(1)}</span>}
        </p>
      )}
    </div>
  );
}

export function Today({
  st, round, dayIdx, date, todays, session, setEx, toggleDone, setVariant,
  lastWeight, assign, habits, toggleHabit, showOptional, setShowOptional,
}) {
  const [picking, setPicking] = useState(false);
  const deload = round === DELOAD_WEEK;
  const title = todays.length === 0 ? "Open day"
    : todays.length === 1 ? SESSIONS[todays[0]].label : "Double day";

  return (
    <>
      <section className="hero">
        <div className="ghost-num">{round}</div>
        <p className="eyebrow">{DAYS[dayIdx]} · Round {round}</p>
        <h1 className="display lg">{title}</h1>
        <p className="sub">
          {todays.length === 0
            ? "Nothing placed here. Rest it, or pull a session forward."
            : todays.map((t) => SESSIONS[t].sub).join(" · ")}
        </p>
        {deload && <div className="chip amber">Deload week — drop a set, use ~80% weight</div>}
      </section>

      <section className="block">
        <WeekBar st={st} />
        {st.backToBack && (
          <p className="soft-warn">
            Your two gym days are back to back. Doable, but the second will feel rough — a day between
            is better if the week allows it.
          </p>
        )}
        {picking
          ? <DayPicker st={st} round={round} dayIdx={dayIdx} assign={assign} onClose={() => setPicking(false)} />
          : <button className="btn ghost-btn wide" onClick={() => setPicking(true)}>Change today's session</button>}
      </section>

      {todays.map((type) => {
        const s = session(round, type);
        const kind = SESSIONS[type].kind;
        let list = type === "gymA" ? DAY_A : type === "gymB" ? DAY_B : [];
        if (!showOptional) list = list.filter((e) => !e.optional);
        const totalSets = list.reduce((a, e) => a + (deload ? Math.max(2, e.sets - 1) : e.sets), 0);
        const doneSets = list.reduce((a, e) => a + Math.min(s.ex[e.id]?.n || 0, e.sets), 0);

        return (
          <section className="block" key={type}>
            <div className="block-h">
              <h2 className="h2">{SESSIONS[type].label}</h2>
              {kind === "gym" && <span className="setcount">{doneSets}/{totalSets} sets</span>}
            </div>

            {kind === "gym" && (
              <>
                <div className="meter">
                  <div className="meter-fill" style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} />
                </div>
                <Warmup />
                {list.map((e, i) => (
                  <ExerciseRow key={e.id} idx={i + 1} ex={e} deload={deload}
                    log={s.ex[e.id] || { w: "", n: 0 }} last={lastWeight(e.id, type, round)}
                    onWeight={(w) => setEx(round, type, e.id, { w })}
                    onSets={(n) => setEx(round, type, e.id, { n })} />
                ))}
                {type === "gymB" && (
                  <button className="btn ghost-btn wide" onClick={() => setShowOptional(!showOptional)}>
                    {showOptional ? "Hide optional lift" : "Show optional lift (split squat)"}
                  </button>
                )}
              </>
            )}

            {kind === "play" && (
              <>
                <div className="chips">
                  {Object.entries(PLAY).map(([k, v]) => (
                    <button key={k} className={`chip-btn ${s.variant === k ? "on" : ""}`}
                      onClick={() => setVariant(round, type, k)}>{v}</button>
                  ))}
                </div>
                <div className="card">
                  <p className="note">
                    The session most likely to keep the whole block alive — someone's expecting you, so
                    you don't have to find motivation. Same slot each week if you can.
                  </p>
                </div>
              </>
            )}

            {kind === "cond" && (
              <>
                <div className="chips">
                  {Object.entries(COND).map(([k, v]) => (
                    <button key={k} className={`chip-btn ${s.variant === k ? "on" : ""}`}
                      onClick={() => setVariant(round, type, k)}>{v.label}</button>
                  ))}
                </div>
                {s.variant && COND[s.variant] ? (
                  <div className="card">
                    {COND[s.variant].blocks.map(([name, time, what]) => (
                      <div className="brow" key={name}>
                        <div className="brow-h">
                          <span className="brow-name">{name}</span>
                          <span className="brow-time">{time}</span>
                        </div>
                        <p className="brow-what">{what}</p>
                      </div>
                    ))}
                    {s.variant === "kick" && (
                      <p className="caution">
                        First 3–4 weeks: intervals at ~70%, no full-power shots. A calf strain in week
                        two costs you a month.
                      </p>
                    )}
                  </div>
                ) : <p className="empty">Pick what you're doing before you leave the house.</p>}
              </>
            )}

            <button className={`done-btn ${s.done ? "on" : ""}`} onClick={() => toggleDone(round, type)}>
              {s.done ? `✓ ${SESSIONS[type].short} logged` : `Mark ${SESSIONS[type].short} done`}
            </button>
          </section>
        );
      })}

      <section className="block">
        <div className="block-h">
          <h2 className="h2">Daily</h2>
          <span className="pips">
            {HABITS.map((h) => <i key={h.id} className={habits.includes(h.id) ? "pip on" : "pip"} />)}
          </span>
        </div>
        <div className="card tight">
          {HABITS.map((h) => (
            <button key={h.id} className={`check ${habits.includes(h.id) ? "on" : ""}`}
              onClick={() => toggleHabit(date, h.id)}>
              <span className="box" /><span>{h.label}</span>
            </button>
          ))}
        </div>
        {todays.length === 0 && (
          <p className="hint-line">
            Steps still count on an empty day — they do more for the deficit than any single session.
          </p>
        )}
      </section>
    </>
  );
}

/* ─────────────────────────────── fixtures ─────────────────────────────── */

export function Fixtures({
  start, round, current, currentDay, setRound, weekStatus, session, toggleDone, assign, resetWeek, total,
}) {
  return (
    <>
      <section className="hero slim">
        <p className="eyebrow">The block</p>
        <h1 className="display lg">{total} of 48 logged</h1>
        <p className="sub">
          Four a week for twelve weeks. Move them wherever they fit — just don't let a week go short.
        </p>
      </section>

      <section className="block">
        {Array.from({ length: TOTAL_WEEKS }).map((_, i) => {
          const r = i + 1;
          const open = r === round;
          const st = weekStatus(r);
          const weekStart = addDays(start, i * 7);
          return (
            <div key={r} className={`rd ${open ? "open" : ""} ${r === current ? "now" : ""}`}>
              <button className="rd-h" onClick={() => setRound(open ? -1 : r)}>
                <span className="rd-n">R{r}</span>
                <span className="rd-date">{fmtShort(weekStart)}</span>
                {r === DELOAD_WEEK && <span className="tag amber">deload</span>}
                {r === current && <span className="tag">now</span>}
                <span className="rd-count">{st.done.length}/4</span>
              </button>

              {open && (
                <div className="rd-body">
                  <div className="grid-wrap">
                    <WeekBar st={st} compact />
                    <div className="grid">
                      <div className="grid-row head">
                        <span className="grid-lab" />
                        {DAYS.map((d, di) => (
                          <span key={d} className={`grid-day ${r === current && di === currentDay ? "now" : ""}`}>
                            {d[0]}
                          </span>
                        ))}
                      </div>
                      {REQ.map((t) => (
                        <div className="grid-row" key={t}>
                          <span className="grid-lab">{SESSIONS[t].short}</span>
                          {DAYS.map((d, di) => {
                            const on = st.plan[t] === di;
                            const busy = !on && REQ.some((o) => o !== t && st.plan[o] === di);
                            return (
                              <button key={d} aria-label={`Put ${SESSIONS[t].short} on ${d}`} aria-pressed={on}
                                className={`cell ${on ? "on" : ""} ${busy ? "busy" : ""}`}
                                onClick={() => assign(r, t, on ? null : di)} />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    <p className="grid-help">
                      Tap a square to place a session. Tap it again to unplace it — it'll show up as
                      still to fit.
                    </p>
                    <button className="btn ghost-btn wide" onClick={() => resetWeek(r)}>
                      Reset to Mon / Tue / Thu / Sat
                    </button>
                  </div>

                  <div className="daylist">
                    {DAYS.map((d, di) => {
                      const here = REQ.filter((t) => st.plan[t] === di);
                      const dayDate = addDays(start, i * 7 + di);
                      const isToday = r === current && di === currentDay;
                      return (
                        <div key={d} className={`day ${isToday ? "today" : ""}`}>
                          <span className="day-d">{d}</span>
                          <span className="day-body">
                            {here.length === 0
                              ? <span className="day-label rest">Rest</span>
                              : here.map((t) => {
                                  const s = session(r, t);
                                  return (
                                    <button key={t} className={`day-pill ${s.done ? "done" : ""}`}
                                      onClick={() => toggleDone(r, t)}>
                                      {s.done && <span className="tick">✓</span>}{SESSIONS[t].label}
                                    </button>
                                  );
                                })}
                            <span className="day-sub">{fmtShort(dayDate)}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}

/* ──────────────────────────────── lifts ───────────────────────────────── */

export function Lifts({ history }) {
  return (
    <>
      <section className="hero slim">
        <p className="eyebrow">Progression</p>
        <h1 className="display lg">What to beat</h1>
        <p className="sub">
          Top of the rep range on every set, then add weight — 2.5kg upper, 5kg lower.
        </p>
      </section>
      <section className="block">
        {TRACKED_LIFTS.map((t) => {
          const h = history(t.id, t.type);
          const pb = h.length ? Math.max(...h.map((x) => x.w)) : null;
          const latest = h.length ? h[h.length - 1].w : null;
          const min = h.length ? Math.min(...h.map((y) => y.w)) : 0;
          return (
            <div className="lift" key={`${t.type}${t.id}`}>
              <div className="lift-h">
                <div>
                  <span className="lift-name">{t.name}</span>
                  <span className="lift-tag">{t.tag}</span>
                </div>
                <div className="lift-nums">
                  <span className="lift-kg">{latest ?? "—"}</span><span className="unit">kg</span>
                </div>
              </div>
              {h.length > 1 ? (
                <div className="spark">
                  {h.slice(-10).map((x, i) => (
                    <i key={i} title={`R${x.r} · ${x.w}kg`}
                      style={{ height: `${pb === min ? 60 : 22 + ((x.w - min) / (pb - min)) * 78}%` }} />
                  ))}
                </div>
              ) : (
                <p className="empty sm">{h.length ? "One session in. Two makes a trend." : "Nothing logged yet."}</p>
              )}
              {pb !== null && <p className="last">Best: <b>{pb}</b> kg</p>}
            </div>
          );
        })}
      </section>
    </>
  );
}

/* ──────────────────────────────── weight ──────────────────────────────── */

export function Weight({ bw, start, today, add, remove, reset, signOut }) {
  const [val, setVal] = useState("");
  const [confirm, setConfirm] = useState(false);

  const submit = () => {
    const kg = parseFloat(val);
    if (!isNaN(kg) && kg > 30 && kg < 250) { add(Math.round(kg * 10) / 10, today); setVal(""); }
  };

  const weekly = useMemo(() => {
    const b = {};
    bw.forEach((e) => {
      const r = clamp(Math.floor(diffDays(e.d, start) / 7) + 1, 1, TOTAL_WEEKS);
      (b[r] ||= []).push(e.kg);
    });
    return Object.entries(b)
      .map(([r, a]) => ({ r: Number(r), avg: a.reduce((x, y) => x + y, 0) / a.length }))
      .sort((a, c) => a.r - c.r);
  }, [bw, start]);

  const chartData = useMemo(() => weekly.map((w) => ({ r: w.r, avg: Math.round(w.avg * 10) / 10 })), [weekly]);
  const first = weekly[0]?.avg;
  const latest = weekly[weekly.length - 1]?.avg;
  const change = first !== undefined && latest !== undefined ? latest - first : null;
  const toGo = latest !== undefined ? latest - GOAL : null;

  return (
    <>
      <section className="hero slim">
        <p className="eyebrow">Weekly average</p>
        <h1 className="display xl">
          {latest !== undefined ? latest.toFixed(1) : "—"}<span className="unit-lg">kg</span>
        </h1>
        <p className="sub">
          {change !== null
            ? `${change <= 0 ? "Down" : "Up"} ${Math.abs(change).toFixed(1)}kg${toGo > 0 ? ` · ${toGo.toFixed(1)}kg to go` : " · target reached"}`
            : "Weigh in 3–4 mornings a week. Averages only."}
        </p>
      </section>

      <section className="block">
        <div className="entry">
          <input type="number" inputMode="decimal" step="0.1" placeholder="Today's weight" value={val}
            onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()}
            aria-label="Weight in kg" />
          <button className="btn primary" onClick={submit}>Log</button>
        </div>
        <p className="hint-line">
          Morning, after the toilet, before eating. Daily swings of 1–1.5kg are water — ignore them.
        </p>
      </section>

      {chartData.length > 1 && (
        <section className="block">
          <div className="chart">
            <ResponsiveContainer width="100%" height={190}>
              <LineChart data={chartData} margin={{ top: 8, right: 10, bottom: 0, left: -18 }}>
                <XAxis dataKey="r" tickFormatter={(r) => `R${r}`} tick={{ fontSize: 11, fill: "#7E9099" }}
                  axisLine={false} tickLine={false} />
                <YAxis domain={[GOAL - 2, "dataMax + 1"]} tick={{ fontSize: 11, fill: "#7E9099" }}
                  axisLine={false} tickLine={false} width={38} />
                <Tooltip contentStyle={{ background: "#0B1720", border: "1px solid #24404F", borderRadius: 4, fontSize: 12 }}
                  labelFormatter={(r) => `Round ${r}`} formatter={(v) => [`${v} kg`, "Average"]} />
                <ReferenceLine y={GOAL} stroke="#57A177" strokeDasharray="3 4"
                  label={{ value: "75", fill: "#57A177", fontSize: 11, position: "right" }} />
                <Line type="monotone" dataKey="avg" stroke="#E8286B" strokeWidth={2.5}
                  dot={{ r: 3, fill: "#E8286B", strokeWidth: 0 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className="block">
        <h2 className="h2">Entries</h2>
        {bw.length === 0 ? <p className="empty">No weigh-ins yet. Log one above.</p> : (
          <div className="card tight">
            {[...bw].reverse().slice(0, 24).map((e) => (
              <div className="wrow" key={e.d}>
                <span className="wrow-d">{fmtShort(e.d)}</span>
                <span className="wrow-kg">{e.kg.toFixed(1)}<em>kg</em></span>
                <button className="wrow-x" onClick={() => remove(e.d)} aria-label={`Delete ${fmtShort(e.d)}`}>×</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="block">
        <button className="btn ghost-btn wide" onClick={signOut}>Sign out</button>
        {confirm ? (
          <div className="card danger" style={{ marginTop: 10 }}>
            <p className="note">This clears every session, weigh-in and tick from your account. It can't be undone.</p>
            <div className="row-2">
              <button className="btn ghost-btn" onClick={() => setConfirm(false)}>Keep my data</button>
              <button className="btn danger-btn" onClick={reset}>Erase everything</button>
            </div>
          </div>
        ) : (
          <button className="btn ghost-btn wide" onClick={() => setConfirm(true)}>Reset all data</button>
        )}
      </section>
    </>
  );
}
