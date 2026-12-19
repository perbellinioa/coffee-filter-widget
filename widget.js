// Coffee machine water filter: lasts 70 L. +1 L per tank fill, undo, new filter.
const CAP = 70, WARN = 50;
const M = Modifier, P = ColorProvider, { Normal, Medium, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically;
// One palette per state: green while good, orange from 50 L used, red at 70 L.
const KS = {
  good: { ground: P("#1F6B47", "#0F3322"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#CDE6D7", "#B5CBBE"), track: P("#3D8761", "#2A5440"), accent: P("#A8EBC4", "#8FDDB0"), onAccent: P("#0F3322", "#0F3322"), line: P("#A8EBC4", "#8FDDB0") },
  warn: { ground: P("#F29A38", "#5A3410"), ink: P("#2B1600", "#FFFFFF"), soft: P("#2E1803", "#F1D2B2"), track: P("#F7BB78", "#7A4B1E"), accent: P("#5A3410", "#FFB866"), onAccent: P("#FFFFFF", "#2B1600"), line: P("#5A3410", "#FFB866") },
  change: { ground: P("#A8261F", "#5C1410"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#FBE3E0", "#EBC3C0"), track: P("#C9524B", "#7E2D28"), accent: P("#FFFFFF", "#FFD0CC"), onAccent: P("#8E1F19", "#5C1410"), line: P("#FFFFFF", "#FFD0CC") },
};
for (const K of Object.values(KS)) K.band = K.track;
const VERDICT = { good: "Filter good", warn: "Change soon", change: "Change filter" };
const SHORT = { good: "Filter left", warn: "Change soon", change: "Change now" };
const stateOf = used => (used >= CAP ? "change" : used >= WARN ? "warn" : "good");

// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const label = (K, text, m = M) => say(text, 15, Normal, K.soft, m);
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '\u2E7F' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;
const hero = (K, value, room, m = M, most = 34) => say(value, heroSize(value, room, most), Bold, K.ink, m, { maxLines: 2, fontFeatureSettings: "tnum" });
const pill = (text, onClick, fill, ink, m = M, high = 40, icon, enabled = true) => Button(m.height(high), { onClick, enabled, shape: CircleShape, colors: ButtonDefaults.buttonColors({ containerColor: fill, contentColor: ink }), contentPadding: PaddingValues({ start: icon ? 12 : 14, end: icon ? 16 : 14 }) }, icon ? [Icon(icon, M.size(20), { bold: true }), Spacer(M.width(6))] : null, say(text, 15, SemiBold));
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const quiet = (K, text, onClick, size = 15, m = M, high = 32) => OutlinedButton(m.height(high), { onClick, shape: CircleShape, border: BorderStroke(1, K.line), colors: ButtonDefaults.outlinedButtonColors({ contentColor: K.ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, size, Medium));
const ring = (K, icon, says, onClick) => Box(M.size(40).clip(CircleShape).border(1.5, K.line, CircleShape).clickable(onClick), { contentAlignment: Alignment.Center }, Icon(icon, M.size(20), { tint: K.ink, bold: true, contentDescription: says }));

// DATES
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

// The gauge: liters left fill the track; a notch marks where orange starts (20 L left).
function gauge(K, used, high, m = M.height(high)) {
  const left = Math.max(0, CAP - used);
  return Box(m.fillMaxWidth().clip(RoundedCornerShape(12)).background(K.track).semantics({ contentDescription: left + " of " + CAP + " liters left" }),
    left > 0 ? Box(M.fillMaxHeight().fillMaxWidth(left / CAP).clip(RoundedCornerShape(12)).background(K.accent)) : null,
    Row(M.matchParentSize(), Spacer(M.weight(CAP - WARN)), Box(M.width(3).fillMaxHeight().background(K.ground)), Spacer(M.weight(WARN))));
}

// Liters added per day, the last n days, today last.
function history(K, ctx, high, n) {
  const t = dayOf(ctx.now, ctx.timeZone), vals = Array.from({ length: n }, (_, i) => ctx.state.log[t - n + 1 + i] ?? 0), top = Math.max(1, ...vals);
  return Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, say("Liters a day, last " + n + " days", 13, Medium, K.soft),
    Row(M.fillMaxWidth().height(high).semantics({ contentDescription: "Today " + vals[n - 1] + " liters" }), { verticalAlignment: Alignment.Bottom, horizontalArrangement: Arrangement.SpaceBetween },
      vals.map((v, i) => Box(M.size(8, Math.max(8, (v / top) * high)).background(v > 0 || i === n - 1 ? K.accent : K.track, CircleShape)))));
}

function paceLine(ctx, used, left) {
  const s = ctx.state, today = dayOf(ctx.now, ctx.timeZone);
  if (s.since == null || used < 5 || left <= 0) return null;
  const days = today - s.since + 1;
  if (days < 2) return null;
  const n = Math.max(1, Math.ceil(left / (used / days)));
  return "About " + n + (n === 1 ? " day" : " days") + " left";
}

widget = {
  initialState: { used: 0, since: null, undo: null, log: {} },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  leftOut: { small: ["undo"] },
  actions: {
    add(ctx) {
      const s = ctx.state, today = dayOf(ctx.now, ctx.timeZone);
      s.undo = { used: s.used, since: s.since, day: today };
      if (s.since == null) s.since = today;
      s.used = Math.min(999, s.used + 1);
      s.log[today] = (s.log[today] ?? 0) + 1;
      for (const k of Object.keys(s.log)) if (+k < today - 60) delete s.log[k];
    },
    reset(ctx) {
      const s = ctx.state;
      s.undo = { used: s.used, since: s.since, day: null };
      s.used = 0; s.since = dayOf(ctx.now, ctx.timeZone);
    },
    undo(ctx) {
      const s = ctx.state, u = s.undo;
      if (!u) return;
      if (u.day != null && s.log[u.day] > 0) s.log[u.day] -= 1;
      s.used = u.used; s.since = u.since; s.undo = null;
    },
  },
  render(ctx) {
    const s = ctx.state, used = s.used, st = stateOf(used), K = KS[st], W = ctx.width, H = ctx.height, E = edge(ctx), inner = W - 2 * E;
    const left = Math.max(0, CAP - used), over = Math.max(0, used - CAP), narrow = inner < 200, flat = H < 160, canUndo = s.undo != null;
    const big = over ? over + " L over" : left + " L left", small = over ? "+" + over + " L" : left + " L";
    const add = inner >= 300 ? pill("1 L", action("add"), K.accent, K.onAccent, M.semantics({ contentDescription: "Add 1 liter" }), 40, "add") : disc("add", "Add 1 liter", action("add"), K.accent, K.onAccent);
    const undo = disc("arrowBendUpLeft", "Undo", action("undo"), K.track, K.ink, M, 40, canUndo);
    const reset = inner >= 200 ? quiet(K, "New filter", action("reset"), 15, M, 40) : ring(K, "arrowCounterClockwise", "New filter", action("reset"));
    const root = child => Surface({ color: K.ground, contentColor: K.ink }, child);

    if (flat) {   // a phone on its side: 1 row
      return root(Row(M.fillMaxSize().padding({ horizontal: E, vertical: 12 }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(12) },
        Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(6) }, hero(K, small, inner - 160, M, 28), gauge(K, used, 10)),
        Row({ horizontalArrangement: Arrangement.spacedBy(8), verticalAlignment: middle }, add, undo, ring(K, "arrowCounterClockwise", "New filter", action("reset")))));
    }
    if (ctx.size === "small") {
      // The level: a band from edge to edge that sinks from under the words to the buttons as liters are used.
      const foot = E + 40 + 12, top = E + 18 + heroSize(small, inner) * 1.2 + 12, hh = foot + Math.max(0, H - top - foot) * (left / CAP);
      return root(Box(M.fillMaxSize(),
        Box(M.align(Alignment.BottomCenter).fillMaxWidth().height(hh).background(K.band).semantics({ contentDescription: left + " of " + CAP + " liters left" })),
        Column(M.fillMaxSize().padding(E),
          label(K, SHORT[st]), hero(K, small, inner), Spacer(M.weight(1)),
          Row(M.fillMaxWidth(), { verticalAlignment: middle }, add, Spacer(M.weight(1)), reset))));
    }
    if (narrow) {   // tall
      const since = s.since != null ? "Since " + sayDay(s.since, ctx.locale, { month: "short", day: "numeric" }) : "Not started";
      return root(Column(M.fillMaxSize().padding(E),
        label(K, SHORT[st]), hero(K, small, inner),
        say(used + " of " + CAP + " L used", 13, Normal, K.soft, M.padding({ top: 4 }), { maxLines: 2 }),
        say(since, 13, Normal, K.soft, M.padding({ top: 4 })),
        Spacer(M.height(16)), gauge(K, used, 0, M.weight(1).heightIn({ min: 20, max: 120 })), Spacer(M.height(16)),
        Row(M.fillMaxWidth(), { verticalAlignment: middle }, add, Spacer(M.weight(1)), undo), Spacer(M.height(8)),
        quiet(K, "New filter", action("reset"), 15, M.fillMaxWidth(), 40)));
    }
    // wide and large
    const low = H < 190, tallish = ctx.size === "large";
    const since = s.since != null ? "Since " + sayDay(s.since, ctx.locale, { month: "short", day: "numeric" }) : "Not started";
    const pace = tallish ? paceLine(ctx, used, left) : null, hasLog = Object.values(s.log).some(v => v > 0);
    return root(Column(M.fillMaxSize().padding(E),
      low ? null : label(K, "Coffee water filter"),
      Row(M.fillMaxWidth(), { verticalAlignment: Alignment.Bottom }, hero(K, big, inner * 0.6, M.weight(1)), say(VERDICT[st], 15, SemiBold, K.ink, M.padding({ bottom: 6, start: 8 }))),
      tallish ? say(used + " of " + CAP + " L used · " + since, 15, Normal, K.soft, M.padding({ top: 4 })) : null,
      tallish ? say(pace ?? "Orange at " + WARN + " L, red at " + CAP + " L", 15, Normal, K.soft, M.padding({ top: 6 })) : null,
      Spacer(M.weight(1)),
      tallish && hasLog && H >= 340 ? [history(K, ctx, 36, 14), Spacer(M.height(16))] : null,
      gauge(K, used, tallish ? 24 : 14), Spacer(M.height(12)),
      Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) }, add, undo, Spacer(M.weight(1)), reset)));
  },
};
