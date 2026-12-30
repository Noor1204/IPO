// Headlines for the app's News page, from publishers' own RSS feeds. Only the headline, the source, the time and a link are kept (never the article).
// Output: data/news/news.json {u, rows:[{t,l,s,c,d}]}. A feed that fails is skipped; when every feed fails the old file stays.
import fs from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve(import.meta.dirname, "..", "data", "news", "news.json");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const HOSTS = ["economictimes.indiatimes.com", "business-standard.com", "livemint.com", "sebi.gov.in"];
const IPO = /\bIPO\b|public issue|\blisting\b|\blists?\b at|draft red herring|\bDRHP\b/i, MF = /mutual fund|\bSIP\b|\bNFO\b|\bAMC\b|\bAMFI\b|flexi.?cap|index fund|\bETF\b/i;
const FEEDS = [
  { s: "Economic Times", u: "https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms", cat: () => "ipo" },
  { s: "Economic Times", u: "https://economictimes.indiatimes.com/mf/rssfeeds/359241701.cms", cat: () => "mf" },
  { s: "Business Standard", u: "https://www.business-standard.com/rss/markets/ipo-10611.rss", cat: () => "ipo" },
  { s: "Mint", u: "https://www.livemint.com/rss/markets", cat: t => IPO.test(t) ? "ipo" : MF.test(t) ? "mf" : null },
  { s: "Mint", u: "https://www.livemint.com/rss/money", cat: t => MF.test(t) ? "mf" : IPO.test(t) ? "ipo" : null },
  { s: "SEBI", u: "https://www.sebi.gov.in/sebirss.xml", cat: t => /IPO|public issue|mutual fund|\bSME\b|board meeting|investor/i.test(t) ? "sebi" : null },
];
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", rupee: "₹" };
const decode = s => String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
export const clean = s => decode(decode(s)).replace(/<[^>]*>/g, " ").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
const tag = (item, n) => (item.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`)) || [])[1] || "";
const okLink = l => { try { const u = new URL(l); return u.protocol === "https:" && HOSTS.some(h => u.hostname === h || u.hostname.endsWith("." + h)) ? u.href : null; } catch { return null; } };

export function parseFeed(xml, feed, now = Date.now()) {
  const out = [];
  for (const item of String(xml).match(/<item[\s>][\s\S]*?<\/item>/g) || []) {
    const t = clean(tag(item, "title")).slice(0, 200), l = okLink(clean(tag(item, "link")).replace(/ /g, "%20").replace(/^http:/, "https:"));
    const d = new Date(clean(tag(item, "pubDate")).replace(/(\d{1,2} [A-Za-z]{3}), (\d{4}) (?=[+-])/, "$1 $2 00:00:00 "));
    const age = now - d.getTime(), c = feed.cat(t);
    if (t.length < 15 || !l || !c || !(age < (c === "sebi" ? 14 : 5) * 864e5 && age > -864e5)) continue;
    out.push({ t, l, s: feed.s, c, d: d.toISOString() });
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  let prev = []; try { prev = JSON.parse(await fs.readFile(OUT, "utf8")).rows || []; } catch {}
  const got = [];
  for (const f of FEEDS) {
    try {
      const r = await fetch(f.u, { headers: { "user-agent": UA, accept: "application/rss+xml,application/xml,text/xml,*/*" }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const rows = parseFeed(await r.text(), f); got.push(...rows); console.log(`news ${f.s}: ${rows.length}`);
    } catch (e) { console.log(`news ${f.s} failed: ${e.message}`); }
  }
  if (!got.length) { console.log("news: nothing fetched, file unchanged"); process.exit(0); }
  // newest first; earlier headlines stay for a few days even after they drop off a feed
  const seen = new Set(), rows = [];
  for (const x of [...got, ...prev.filter(p => Date.now() - Date.parse(p.d) < (p.c === "sebi" ? 14 : 5) * 864e5)].sort((a, b) => b.d.localeCompare(a.d))) {
    const k = x.t.toLowerCase().replace(/[^a-z0-9]+/g, ""); if (seen.has(k) || seen.has(x.l)) continue; seen.add(k).add(x.l); rows.push(x);
  }
  const top = rows.slice(0, 150);
  if (JSON.stringify(top) === JSON.stringify(prev)) { console.log("news: no change"); process.exit(0); }
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify({ u: new Date().toISOString(), rows: top }));
  console.log(`news: ${top.length} headlines written`);
}
