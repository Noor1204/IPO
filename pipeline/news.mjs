// Headlines for the app's News page, from publishers' own RSS feeds. Only the headline, the source, the time and a link are kept (never the article).
// Output: data/news/news.json {u, rows:[{t,l,s,c,d}]}. A feed that fails is skipped; when every feed fails the old file stays.
import fs from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve(import.meta.dirname, "..", "data", "news", "news.json");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const HOSTS = ["economictimes.indiatimes.com", "business-standard.com", "livemint.com", "thehindubusinessline.com", "sebi.gov.in", "news18.com", "ndtv.in", "ndtv.com", "indiatv.in", "amarujala.com", "tv9hindi.com", "abplive.com", "money9live.com"];
// what a headline is about, in English or Hindi (null = not something this app covers)
const IPO = /\bIPOs?\b|public issue|draft red herring|\bDRHP\b|आईपीओ|आइपीओ/i, GOLD = /\bgold\b|\bsilver\b|\bbullion\b|गोल्ड|सिल्वर|चांदी|चाँदी|सोना|सोने (?:का|के|की|में)/i;
const MF = /mutual fund|\bSIPs?\b|\bNFO\b|\bAMC\b|\bAMFI\b|flexi.?cap|index fund|म्यूचुअल|म्युचुअल|एसआईपी/i, SEBI = /\bSEBI\b|सेबी/i;
// Hindi text often carries invisible joiners, which would hide a word from the patterns
export const topic = raw => { const t = String(raw).replace(/[\u200B-\u200D\uFEFF]/g, ""); return IPO.test(t) ? "ipo" : GOLD.test(t) ? "gold" : MF.test(t) ? "mf" : SEBI.test(t) ? "sebi" : null; };
const hindi = (s, u) => ({ s, u, g: "hi", cat: topic });
const FEEDS = [
  { s: "Economic Times", g: "en", u: "https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms", cat: () => "ipo" },
  { s: "Economic Times", g: "en", u: "https://economictimes.indiatimes.com/mf/rssfeeds/359241701.cms", cat: () => "mf" },
  { s: "Economic Times", g: "en", u: "https://economictimes.indiatimes.com/markets/commodities/rssfeeds/1808152121.cms", cat: t => topic(t) === "gold" ? "gold" : null },
  { s: "Business Standard", g: "en", u: "https://www.business-standard.com/rss/markets/ipo-10611.rss", cat: () => "ipo" },
  { s: "Business Standard", g: "en", u: "https://www.business-standard.com/rss/markets/commodities-10608.rss", cat: t => topic(t) === "gold" ? "gold" : null },
  { s: "BusinessLine", g: "en", u: "https://www.thehindubusinessline.com/markets/gold/feeder/default.rss", cat: t => topic(t) === "gold" ? "gold" : null },
  { s: "Mint", g: "en", u: "https://www.livemint.com/rss/markets", cat: topic },
  { s: "Mint", g: "en", u: "https://www.livemint.com/rss/money", cat: topic },
  { s: "SEBI", g: "en", u: "https://www.sebi.gov.in/sebirss.xml", cat: t => /IPO|public issue|mutual fund|\bSME\b|board meeting|investor|gold/i.test(t) ? "sebi" : null },
  { s: "Money9", g: "hi", u: "https://www.money9live.com/mutual-funds/feed", cat: () => "mf" },
  hindi("News18", "https://hindi.news18.com/rss/khabar/business/business.xml"),
  hindi("NDTV", "https://feeds.feedburner.com/ndtvkhabar-business"),
  hindi("India TV", "https://www.indiatv.in/rssnews/topstory-paisa.xml"),
  hindi("अमर उजाला", "https://www.amarujala.com/rss/business.xml"),
  hindi("TV9", "https://www.tv9hindi.com/business/feed"),
  hindi("ABP Live", "https://www.abplive.com/business/ipo/feed"),
  hindi("ABP Live", "https://www.abplive.com/business/mutual-funds/feed"),
];
// IPO and fund stories are fewer than gold ones, so they are kept a little longer
const DAYS = { ipo: 6, mf: 7, gold: 3, sebi: 14 };
// Hindi sites publish far fewer IPO and fund stories, so those stay three times as long (every headline shows its date)
const maxDays = (c, g) => (DAYS[c] || 0) * (g === "hi" && (c === "ipo" || c === "mf") ? 3 : 1);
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
    if (t.length < 15 || !l || !c || !(age < maxDays(c, feed.g) * 864e5 && age > -864e5)) continue;
    out.push({ t, l, s: feed.s, c, g: feed.g || "en", d: d.toISOString() });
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
  const seen = new Set(), rows = [], count = {};
  for (const x of [...got, ...prev.filter(p => Date.now() - Date.parse(p.d) < maxDays(p.c, p.g) * 864e5).map(p => ({ g: "en", ...p }))].sort((a, b) => b.d.localeCompare(a.d))) {
    const slot = x.g + x.c; if ((count[slot] || 0) >= 40) continue;                 // no single subject or source floods the list
    const k = x.t.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]+/g, ""); if (seen.has(k) || seen.has(x.l)) continue; seen.add(k).add(x.l); rows.push(x); count[slot] = (count[slot] || 0) + 1;
  }
  const top = rows;
  if (JSON.stringify(top) === JSON.stringify(prev)) { console.log("news: no change"); process.exit(0); }
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify({ u: new Date().toISOString(), rows: top }));
  console.log(`news: ${top.length} headlines written`);
}
