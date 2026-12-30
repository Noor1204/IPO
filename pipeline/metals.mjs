// Gold and silver rates for the app: India Bullion and Jewellers Association's published benchmark (ibjarates.com), AM and PM on working days.
// Output: data/metals/rates.json {u, rows:[{d, s, g999, g995, g916, g750, g585, s999}]} newest first; gold per 10 g, silver per kg, without GST.
// The old file stays when the page cannot be read or a number looks wrong.
import fs from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve(import.meta.dirname, "..", "data", "metals", "rates.json");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const KEYS = ["g999", "g995", "g916", "g750", "g585", "s999"];
const istDay = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
const num = s => { const n = Number(String(s ?? "").replace(/,/g, "").trim()); return Number.isFinite(n) && n > 0 ? n : null; };
export const valid = r => KEYS.every(k => r[k] > 20000 && r[k] < 5000000) && r.g999 >= r.g995 && r.g995 > r.g916 && r.g916 > r.g750 && r.g750 > r.g585;

// today's table (spans lblGold999_AM ...) and the two "previous 30 days" tables (AM block first, PM block second)
export function parsePage(html, today = istDay()) {
  const h = String(html).replace(/<!--[\s\S]*?-->/g, " ");
  const span = id => num((h.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`)) || [])[1]);
  const now = s => { const r = { g999: span("lblGold999_" + s), g995: span("lblGold995_" + s), g916: span("lblGold916_" + s), g750: span("lblGold750_" + s), g585: span("lblGold585_" + s), s999: span("lblSilver999_" + s) }; return valid(r) ? { s, ...r } : null; };
  const byDay = new Map();
  const text = h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  let last = "9999", block = 0;
  for (const m of text.matchAll(/(\d{2})\/(\d{2})\/(\d{4}) (\d{4,7}) (\d{4,7}) (\d{4,7}) (\d{4,7}) (\d{4,7}) (\d{4,7})/g)) {
    const d = `${m[3]}-${m[2]}-${m[1]}`; if (d >= last) block++; last = d;                  // dates run backwards; a jump forward starts the PM block
    const r = { d, s: block ? "PM" : "AM", g999: +m[4], g995: +m[5], g916: +m[6], g750: +m[7], g585: +m[8], s999: +m[9] };
    if (valid(r)) byDay.set(d, r);                                                          // the PM rate replaces the AM one
  }
  const cur = now("PM") || now("AM");
  if (cur) {
    const newest = [...byDay.keys()].sort().pop(), same = newest && KEYS.every(k => byDay.get(newest)[k] === cur[k]);
    const wd = new Date(today + "T00:00:00Z").getUTCDay();
    if (!same && wd !== 0 && wd !== 6 && (!newest || today >= newest)) byDay.set(today, { d: today, ...cur });
  }
  return [...byDay.values()].sort((a, b) => b.d.localeCompare(a.d));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  let prev = []; try { prev = JSON.parse(await fs.readFile(OUT, "utf8")).rows || []; } catch {}
  let rows = [];
  try {
    const r = await fetch("https://ibjarates.com/", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    rows = parsePage(await r.text());
  } catch (e) { console.log("metals: " + e.message); }
  if (!rows.length) { console.log("metals: nothing usable, file unchanged"); process.exit(0); }
  if (prev.length && Math.abs(rows[0].g999 / prev[0].g999 - 1) > 0.2) { console.log("metals: gold moved over 20% at once, file unchanged"); process.exit(0); }
  const all = new Map(prev.map(x => [x.d, x])); for (const x of rows) all.set(x.d, x);
  const out = [...all.values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 400);
  if (JSON.stringify(out) === JSON.stringify(prev)) { console.log("metals: no change"); process.exit(0); }
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify({ u: new Date().toISOString(), rows: out }));
  console.log(`metals: ${out.length} days, latest ${out[0].d} ${out[0].s} gold ${out[0].g999} silver ${out[0].s999}`);
}
