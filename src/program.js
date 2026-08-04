/* ── the program itself ─────────────────────────────────────── */

export const DAY_A = [
  { id: "A1", name: "Back squat",        scheme: "4 × 5",     sets: 4, rest: "2–3 min" },
  { id: "A2", name: "Bench press",       scheme: "4 × 5",     sets: 4, rest: "2–3 min" },
  { id: "A3", name: "Pull-ups",          scheme: "3 × 5–8",   sets: 3, rest: "2 min", added: true },
  { id: "A4", name: "Romanian deadlift", scheme: "3 × 8",     sets: 3, rest: "90 sec" },
  { id: "A5", name: "Barbell row",       scheme: "3 × 10–12", sets: 3, rest: "90 sec" },
  { id: "A6", name: "Hanging leg raise", scheme: "3 × 8–12",  sets: 3, rest: "60 sec", bw: true },
];

export const DAY_B = [
  { id: "B1", name: "Back squat",            scheme: "3 × 8–10",   sets: 3, rest: "2 min", hint: "~75% of Gym A" },
  { id: "B2", name: "Bench press",           scheme: "3 × 8–10",   sets: 3, rest: "2 min", hint: "or incline" },
  { id: "B3", name: "Pull-ups",              scheme: "3 × max",    sets: 3, rest: "2 min", added: true },
  { id: "B4", name: "Romanian deadlift",     scheme: "3 × 10–12",  sets: 3, rest: "90 sec" },
  { id: "B5", name: "Seated cable row",      scheme: "3 × 12–15",  sets: 3, rest: "75 sec" },
  { id: "B6", name: "Lateral raise",         scheme: "2 × 12–15",  sets: 2, rest: "superset ↓" },
  { id: "B7", name: "Pallof press",          scheme: "2 × 10 e/s", sets: 2, rest: "60 sec", bw: true },
  { id: "B8", name: "Bulgarian split squat", scheme: "2 × 10 e/l", sets: 2, rest: "90 sec", optional: true, hint: "add from week 4" },
];

export const SESSIONS = {
  gymA: { label: "Gym A",        short: "Gym A",   sub: "Heavy",                   kind: "gym"  },
  gymB: { label: "Gym B",        short: "Gym B",   sub: "Lighter, higher rep",     kind: "gym"  },
  play: { label: "Racquet",      short: "Racquet", sub: "Your soccer replacement", kind: "play" },
  cond: { label: "Conditioning", short: "Cond",    sub: "Kick, run, or boulder",   kind: "cond" },
};

export const REQ = ["gymA", "gymB", "play", "cond"];
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DEFAULT_PLAN = { gymA: 0, play: 1, gymB: 3, cond: 5 };

export const HABITS = [
  { id: "h0", label: "8–9k steps" },
  { id: "h1", label: "~130g protein" },
  { id: "h2", label: "Oats or legumes" },
  { id: "h3", label: "Nuts + sterols" },
  { id: "h4", label: "No alcohol" },
];

export const COND = {
  kick: {
    label: "Solo kick",
    blocks: [
      ["Warm-up", "8 min", "Jog with the ball, juggling, gradual accelerations"],
      ["Ball mastery", "8 min", "Cone weave, sole rolls, turns both feet"],
      ["Dribble intervals", "12 min", "30–40m at 80%, walk back. 10–14 reps"],
      ["Wall passing", "8 min", "One-touch, both feet, keep your feet moving"],
      ["Finishing", "5 min", "Shooting, or long passing at a target"],
    ],
  },
  run:   { label: "Run",     blocks: [["Easy pace", "25–35 min", "Conversational. If you can't talk, slow down"]] },
  climb: { label: "Boulder", blocks: [["Session", "60–75 min", "Counts in full. Grip, core, shoulders"]] },
};

export const PLAY = { tennis: "Tennis", padel: "Padel" };

export const TRACKED_LIFTS = [
  { id: "A1", type: "gymA", name: "Back squat",        tag: "Heavy 4×5" },
  { id: "B1", type: "gymB", name: "Back squat",        tag: "Light 3×8–10" },
  { id: "A2", type: "gymA", name: "Bench press",       tag: "Heavy 4×5" },
  { id: "B2", type: "gymB", name: "Bench press",       tag: "Light 3×8–10" },
  { id: "A3", type: "gymA", name: "Pull-ups",          tag: "Added weight" },
  { id: "A4", type: "gymA", name: "Romanian deadlift", tag: "Heavy 3×8" },
  { id: "B4", type: "gymB", name: "Romanian deadlift", tag: "Light 3×10–12" },
  { id: "A5", type: "gymA", name: "Barbell row",       tag: "3×10–12" },
  { id: "B5", type: "gymB", name: "Cable row",         tag: "3×12–15" },
];

export const GOAL = 75;
export const TOTAL_WEEKS = 12;
export const DELOAD_WEEK = 7;

/* ── date + misc helpers ────────────────────────────────────── */

export const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const mondayOf = (d) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 86400000);
export const fmtShort = (s) => parseISO(s).toLocaleDateString(undefined, { day: "numeric", month: "short" });
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const listWords = (a) =>
  a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
