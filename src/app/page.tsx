"use client";
import { useState, ReactNode } from "react";
import { snakeGroups, roundRobin, suggestFormat, bracketSlots, Rules } from "@/lib/engine";

type Slot = { t: string; s?: number } | null;
type Fmt1 = "rr" | "bracket";
type Fmt2 = "rr" | "bracket" | "none";

const css = `
body{font-family:system-ui,sans-serif;margin:0}
.wrap{max-width:960px;margin:0 auto;padding:20px}
textarea{width:100%;height:200px;font:inherit;padding:8px;box-sizing:border-box}
fieldset{margin:12px 0;border:1px solid #bbb;padding:10px}
label{margin-right:14px;display:inline-block;margin-bottom:6px}
input[type=number]{width:60px}
button{padding:10px 18px;font-size:16px;margin-right:8px;cursor:pointer}
table{border-collapse:collapse;width:100%;margin:10px 0}
td,th{border:1px solid #333;padding:8px;text-align:left}
.page{border:1px dashed #aaa;padding:16px;margin:24px 0;break-after:page;page-break-after:always}
.seed{color:#888;font-size:.8em}
@media print{.no-print{display:none!important}.page{border:0;padding:0;margin:0}.page:last-child{break-after:auto;page-break-after:auto}.wrap{padding:0}}
`;
const rt = (r: Rules) => `${r.sets === 1 ? "1 game" : `Best of ${r.sets}`} to ${r.points}, ${r.deuce ? `deuce (cap ${r.cap ?? "none"})` : "sudden death"}`;
const ord = (p: number) => (p === 1 ? "1st" : p === 2 ? "2nd" : p === 3 ? "3rd" : `${p}th`);
const L = (i: number) => String.fromCharCode(65 + i);

function RulesEdit({ r, set, title }: { r: Rules; set: (r: Rules) => void; title: string }) {
  return (
    <fieldset><legend>{title}</legend>
      <label>Games per match <input type="number" min={1} max={5} value={r.sets} onChange={(e) => set({ ...r, sets: +e.target.value })} /></label>
      <label>Points <input type="number" min={5} value={r.points} onChange={(e) => set({ ...r, points: +e.target.value })} /></label>
      <label><input type="checkbox" checked={r.deuce} onChange={(e) => set({ ...r, deuce: e.target.checked, cap: e.target.checked ? r.points + 9 : null })} /> Deuce rules (off = sudden death)</label>
    </fieldset>
  );
}

// Round-robin page: player list with blank standings + match scoresheet. One page each.
function RR({ title, sub, labels, r }: { title: string; sub: string; labels: ReactNode[]; r: Rules }) {
  const games = Array.from({ length: r.sets }, (_, k) => k);
  return (
    <div className="page">
      <h2>{title}</h2><p>{sub} | {rt(r)}</p>
      <table><thead><tr><th>Player</th><th>W</th><th>L</th><th>Pt diff</th><th>Place</th></tr></thead><tbody>
        {labels.map((l, i) => <tr key={i}><td>{l}</td><td /><td /><td /><td /></tr>)}
      </tbody></table>
      <table><thead><tr><th>#</th><th>Player A</th><th>Player B</th>{games.map((k) => <th key={k}>Game {k + 1}</th>)}<th>Winner</th></tr></thead><tbody>
        {roundRobin(labels.map((_, i) => String(i))).map(([a, b], k) => (
          <tr key={k}><td>{k + 1}</td><td>{labels[+a]}</td><td>{labels[+b]}</td>{games.map((s) => <td key={s}>____ : ____</td>)}<td /></tr>
        ))}
      </tbody></table>
    </div>
  );
}

function Bracket({ slots }: { slots: Slot[] }) {
  const n = slots.length, rounds = Math.log2(n), H = 36, W = 190, G = 40;
  const ys: number[][] = [slots.map((_, i) => i * H + H)];
  for (let r = 1; r <= rounds; r++) ys.push(ys[r - 1].filter((_, i) => i % 2 === 0).map((y, i) => (y + ys[r - 1][i * 2 + 1]) / 2));
  const x0 = (r: number) => r * W + 10, x1 = (r: number) => r * W + W - G + 10;
  const el: JSX.Element[] = [];
  for (let r = 0; r <= rounds; r++) ys[r].forEach((y, j) => {
    el.push(<line key={`l${r}-${j}`} x1={x0(r)} x2={x1(r)} y1={y} y2={y} stroke="#000" strokeWidth={1.5} />);
    if (r === 0) {
      const s = slots[j];
      el.push(<text key={`t${j}`} x={x0(0) + 4} y={y - 5} fontSize={14}>{s ? s.t : "BYE"}{s?.s != null && <tspan className="seed no-print"> #{s.s}</tspan>}</text>);
    }
    if (r === rounds) el.push(<text key="w" x={x0(r) + 4} y={y - 5} fontSize={12} fill="#555">Winner</text>);
    if (r < rounds && j % 2 === 0) {
      const y2 = ys[r][j + 1], mid = (y + y2) / 2;
      el.push(<line key={`v${r}-${j}`} x1={x1(r)} x2={x1(r)} y1={y} y2={y2} stroke="#000" strokeWidth={1.5} />);
      el.push(<line key={`h${r}-${j}`} x1={x1(r)} x2={x0(r + 1)} y1={mid} y2={mid} stroke="#000" strokeWidth={1.5} />);
    }
  });
  return <svg viewBox={`0 0 ${(rounds + 1) * W + 20} ${n * H + H}`} style={{ width: "100%", maxHeight: "85vh" }}>{el}</svg>;
}

const BracketPage = ({ title, sub, slots }: { title: string; sub: string; slots: Slot[] }) => (
  <div className="page"><h2>{title}</h2><p>{sub}</p><Bracket slots={slots} /></div>
);

export default function Home() {
  const [text, setText] = useState("");
  const names = text.split("\n").map((s) => s.trim()).filter(Boolean);
  const sug = suggestFormat(Math.max(names.length, 1));
  const [gN, setG] = useState<number | null>(null);
  const [adv, setAdv] = useState<number | null>(null);
  const [s1, setS1] = useState<Fmt1>("rr");
  const [s2, setS2] = useState<Fmt2>("bracket");
  const [r1, setR1] = useState<Rules>(sug.group);
  const [r2, setR2] = useState<Rules>(sug.bracket);
  const [rand, setRand] = useState(true);
  const [consol, setConsol] = useState(true);
  const [out, setOut] = useState<null | { groups: number[][]; s1: Fmt1; s2: Fmt2; r1: Rules; r2: Rules; adv: number; consol: boolean }>(null);

  const groups = gN ?? sug.groups, advance = adv ?? sug.advancePerGroup;
  // Seed numbers show on screen only (class no-print hides them on paper).
  const nm = (i: number) => <>{names[i]}<span className="seed no-print"> #{i + 1}</span></>;

  function generate() {
    if (names.length < 2) return alert("Enter at least 2 names, one per line.");
    const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    const items = names.map((_, i) => ({ id: String(i), score: -i, seed: rand ? null : i + 1 }));
    const g = snakeGroups(items, Math.min(groups, names.length)).map((ids) => ids.map(Number));
    const cap = s1 === "bracket" ? 2 : 99; // a bracket only yields a winner and a runner-up
    const a = Math.max(0, Math.min(advance, cap, Math.max(...g.map((x) => x.length)) - 1));
    // Pool members are shuffled for round robin so list order can't hint at seeding.
    setOut({ groups: s1 === "rr" ? g.map(shuffle) : g, s1, s2, r1, r2, adv: a, consol: consol && s1 === "rr" && s2 !== "none" });
  }

  function stage2(o: NonNullable<typeof out>) {
    if (o.s2 === "none") return null;
    const maxSize = Math.max(...o.groups.map((x) => x.length));
    const label = (p: number) => o.groups.map((g, i) => (g.length >= p ? `${L(i)}${p}` : null)).filter(Boolean) as string[];
    const divs: [string, string[]][] = [["Championship", Array.from({ length: o.adv }, (_, p) => label(p + 1)).flat()]];
    if (o.consol) for (let p = o.adv + 1; p <= maxSize; p++) divs.push([`Consolation: ${ord(p)} place finishers`, label(p)]);
    return divs.filter(([, l]) => l.length >= 2).map(([t, l]) => o.s2 === "rr"
      ? <RR key={t} title={t} sub="Playoffs | A1 = 1st in Pool A" labels={l} r={o.r2} />
      : <BracketPage key={t} title={t} sub={`Playoffs | ${rt(o.r2)} | A1 = 1st in Pool A`} slots={bracketSlots(l).map((x) => (x == null ? null : { t: x }))} />);
  }

  return (
    <div className="wrap"><style>{css}</style>
      <div className="no-print">
        <h1>Pot Tournament Draw</h1>
        <p>Enter one name per line, <b>strongest first</b> (line 1 = seed 1). Seeds show on screen but never print.</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={"Alice\nBob\nCarol"} />
        <p>{names.length} players. Suggested: {sug.groups} pools, top {sug.advancePerGroup} advance.</p>
        <fieldset><legend>Stage 1: Play-In</legend>
          <label>Format <select value={s1} onChange={(e) => setS1(e.target.value as Fmt1)}><option value="rr">Round robin pools</option><option value="bracket">Single-elimination brackets</option></select></label>
          <label>Pools/brackets <input type="number" min={1} value={groups} onChange={(e) => setG(+e.target.value)} /></label>
          <label>Advance to playoffs per pool <input type="number" min={0} value={advance} onChange={(e) => setAdv(+e.target.value)} /></label>
          <label><input type="checkbox" checked={rand} onChange={(e) => setRand(e.target.checked)} /> Randomize within seed tiers (off = exact snake order)</label>
        </fieldset>
        <RulesEdit r={r1} set={setR1} title="Play-In match rules" />
        <fieldset><legend>Stage 2: Playoffs</legend>
          <label>Format <select value={s2} onChange={(e) => setS2(e.target.value as Fmt2)}><option value="bracket">Single-elimination bracket</option><option value="rr">Round robin</option><option value="none">No playoffs (Play-In only)</option></select></label>
          <label><input type="checkbox" checked={consol} disabled={s1 === "bracket" || s2 === "none"} onChange={(e) => setConsol(e.target.checked)} /> Consolation playoffs by finishing place (2nd, 3rd...; round-robin play-in only)</label>
        </fieldset>
        {s2 !== "none" && <RulesEdit r={r2} set={setR2} title="Playoff match rules" />}
        <button onClick={generate}>Generate draw</button>
        {out && <button onClick={() => window.print()}>Print (each page prints separately)</button>}
      </div>

      {out && <>
        {out.groups.map((ids, gi) => out.s1 === "rr"
          ? <RR key={`p${gi}`} title={`Play-In Pool ${L(gi)}`} sub="Stage 1" labels={ids.map(nm)} r={out.r1} />
          : <BracketPage key={`p${gi}`} title={`Play-In Bracket ${L(gi)}`} sub={`Stage 1 | ${rt(out.r1)}`}
              slots={bracketSlots([...ids].sort((a, b) => a - b).map(String)).map((x) => (x == null ? null : { t: names[+x], s: +x + 1 }))} />)}
        {stage2(out)}
      </>}
    </div>
  );
}
