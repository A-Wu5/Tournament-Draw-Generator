// Pure tournament logic: ratings, format suggestion, seeding, round robin, standings, brackets.
export type Rules = {
  sets: number;
  points: number;
  deuce: boolean;
  cap: number | null;
};
export type Fmt = {
  groups: number;
  groupSizes: number[];
  advancePerGroup: number;
  group: Rules;
  bracket: Rules;
  consolation: boolean;
};
export type Game = [number, number];
export type M = { a: string; b: string; games: Game[] };
export type Rule = "H2H" | "PD_ALL" | "PD_TIED" | "PTS";

// ---- Ratings: Elo update + blend with admin opinion (1-10 mapped onto 1000-2000) ----
export const expected = (a: number, b: number) =>
  1 / (1 + 10 ** ((b - a) / 400));
export function updateElo(
  a: number,
  b: number,
  aWon: boolean,
  k = 32,
): [number, number] {
  const d = k * ((aWon ? 1 : 0) - expected(a, b));
  return [a + d, b - d];
}
export const opinionToElo = (o: number) => 1000 + ((o - 1) / 9) * 1000;
export const blend = (elo: number, opinion: number | null, w = 0.7) =>
  opinion == null ? elo : w * elo + (1 - w) * opinionToElo(opinion);
// A pair's score is the mean of its members' blended scores.
export const pairScore = (scores: number[]) =>
  scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : 1500;

// ---- Format suggestion (40 players -> 8 groups of 5, top 1 advances, 2nd..5th get place brackets) ----
export function suggestFormat(n: number): Fmt {
  const g = n <= 6 ? 1 : Math.ceil(n / 5.5);
  const base = Math.floor(n / g),
    extra = n % g;
  return {
    groups: g,
    groupSizes: Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0)),
    advancePerGroup:
      g === 1 ? 0 : Math.max(1, Math.min(Math.floor(8 / g), base - 1)),
    group: { sets: 1, points: 21, deuce: true, cap: 30 },
    bracket: { sets: 3, points: 15, deuce: true, cap: 21 },
    consolation: g > 1,
  };
}

// ---- Seeding: admin seeds first, rest by score; tiers of size g, shuffled within tier, snake across groups ----
export function snakeGroups(
  items: { id: string; score: number; seed?: number | null }[],
  g: number,
  rng = Math.random,
): string[][] {
  const sorted = [...items].sort(
    (a, b) => (a.seed ?? 1e9) - (b.seed ?? 1e9) || b.score - a.score,
  );
  const out: string[][] = Array.from({ length: g }, () => []);
  for (let t = 0; t * g < sorted.length; t++) {
    const tier = sorted.slice(t * g, t * g + g);
    const free = tier
      .map((x, i) => (x.seed == null ? i : -1))
      .filter((i) => i >= 0);
    const vals = free.map((i) => tier[i]);
    for (let i = vals.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [vals[i], vals[j]] = [vals[j], vals[i]];
    }
    free.forEach((slot, k) => (tier[slot] = vals[k]));
    tier.forEach((x, i) => out[t % 2 ? g - 1 - i : i].push(x.id));
  }
  return out;
}

// ---- Round robin (circle method); output is ordered by round so players get rest between matches ----
export function roundRobin(ids: string[]): [string, string][] {
  const a: (string | null)[] = [...ids];
  if (a.length % 2) a.push(null);
  const n = a.length,
    out: [string, string][] = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const x = a[i],
        y = a[n - 1 - i];
      if (x && y) out.push(r % 2 ? [y, x] : [x, y]);
    }
    a.splice(1, 0, a.pop()!);
  }
  return out;
}

// ---- Standings with admin-ordered tiebreakers; multi-way ties re-evaluate from the first rule ----
const res = (m: M) => {
  let ga = 0,
    gb = 0,
    pa = 0,
    pb = 0;
  for (const [x, y] of m.games) {
    pa += x;
    pb += y;
    if (x > y) ga++;
    else if (y > x) gb++;
  }
  return { ga, gb, pa, pb };
};
export function standings(
  ids: string[],
  ms: M[],
  rules: Rule[] = ["H2H", "PD_ALL", "PTS"],
) {
  const stat = (sub: string[]) => {
    const s: Record<string, { w: number; pd: number; pf: number }> = {};
    sub.forEach((i) => (s[i] = { w: 0, pd: 0, pf: 0 }));
    for (const m of ms) {
      if (!s[m.a] || !s[m.b]) continue;
      const r = res(m);
      if (r.ga > r.gb) s[m.a].w++;
      else if (r.gb > r.ga) s[m.b].w++;
      s[m.a].pd += r.pa - r.pb;
      s[m.b].pd += r.pb - r.pa;
      s[m.a].pf += r.pa;
      s[m.b].pf += r.pb;
    }
    return s;
  };
  const all = stat(ids);
  const split = (key: (i: string) => number, sub: string[]) => {
    const m = new Map<number, string[]>();
    sub.forEach((i) => m.set(key(i), [...(m.get(key(i)) ?? []), i]));
    return [...m.entries()].sort((x, y) => y[0] - x[0]).map((e) => e[1]);
  };
  let unresolved = false; // true -> admin must break the tie manually
  const rank = (sub: string[]): string[] => {
    if (sub.length < 2) return sub;
    const mini = stat(sub);
    for (const rule of rules) {
      const key =
        rule === "H2H"
          ? (i: string) => mini[i].w
          : rule === "PD_TIED"
            ? (i: string) => mini[i].pd
            : rule === "PD_ALL"
              ? (i: string) => all[i].pd
              : (i: string) => all[i].pf;
      const parts = split(key, sub);
      if (parts.length > 1) return parts.flatMap(rank);
    }
    unresolved = true;
    return sub;
  };
  return {
    order: split((i) => all[i].w, ids).flatMap(rank),
    unresolved,
    stats: all,
  };
}

// ---- Single-elimination slots: standard seeded order, nulls are byes ----
export const bracketOrder = (size: number): number[] =>
  size === 1 ? [1] : bracketOrder(size / 2).flatMap((s) => [s, size + 1 - s]);
export function bracketSlots(seeds: string[]): (string | null)[] {
  let size = 1;
  while (size < seeds.length) size *= 2;
  return bracketOrder(size).map((s) => seeds[s - 1] ?? null);
}
