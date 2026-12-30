// Menu pages "News" and "Gold & Silver". Data: data/news/news.json (pipeline/news.mjs) and data/metals/rates.json (pipeline/metals.mjs).
// Uses the shell's helpers (esc, head, card, tbl, ic, safeUrl, render, state), which exist by the time these run.
(function () {
  const ST = { news: null, rates: null, at: {}, busy: {}, fail: {}, filter: "all", shown: 30, allDays: false };
  const URLS = { news: "data/news/news.json", rates: "data/metals/rates.json" };
  async function load(k) {
    if (ST.busy[k] || Date.now() - (ST.at[k] || 0) < 120000) return;
    ST.busy[k] = true;
    try {
      const r = await fetch(URLS[k], { cache: "no-cache" }); if (!r.ok) throw new Error(r.status);
      const j = await r.json(); if (!Array.isArray(j.rows)) throw new Error("bad");
      ST[k] = j; ST.fail[k] = false;
    } catch { ST.fail[k] = true; }
    ST.busy[k] = false; ST.at[k] = Date.now();
    if (state.tab === k) render();
  }
  // a page left open refreshes itself
  setInterval(() => { if (!document.hidden && (state.tab === "news" || state.tab === "rates")) load(state.tab); }, 180000);

  const when = d => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const waiting = k => card("", `<p class="mut">${ST.fail[k] ? "Could not load this just now. Check your connection and try again." : "Loading…"}</p>`);

  const newsLang = () => { const v = store.get("newsLang", null) || store.get("lang", "en"); return v === "hi" ? "hi" : "en"; };
  const NEWS_TXT = {
    en: { tabs: [["all", "All"], ["ipo", "IPO"], ["mf", "Funds"], ["gold", "Gold"], ["sebi", "SEBI"]], none: "No headlines here right now.", more: "See more", foot: "Headlines from Economic Times, Business Standard, BusinessLine, Mint and SEBI; tap to read on their site. Not investment advice.", up: "Updated" },
    hi: { tabs: [["all", "सभी"], ["ipo", "IPO"], ["mf", "फंड"], ["gold", "सोना"], ["sebi", "SEBI"]], none: "अभी यहाँ कोई खबर नहीं है।", more: "और देखें", foot: "News18, NDTV, India TV, अमर उजाला, TV9, ABP Live और Money9 की सुर्खियाँ; पूरी खबर पढ़ने के लिए टैप करें। यह निवेश सलाह नहीं है।", up: "अपडेट" },
  };
  function news() {
    load("news");
    const g = newsLang(), T = NEWS_TXT[g];
    const seg = (attr, cur, items, label) => `<div class="seg calseg" role="group" aria-label="${label}">${items.map(([k, l]) => `<button type="button" ${attr}="${k}" class="${cur === k ? "on" : ""}" aria-pressed="${cur === k}">${l}</button>`).join("")}</div>`;
    const chips = seg("data-nlang", g, [["en", "English"], ["hi", "हिंदी"]], "Language") + seg("data-nf", ST.filter, T.tabs, "News type");
    if (!ST.news) return head("News") + chips + waiting("news");
    const all = ST.news.rows.filter(x => x && typeof x.t === "string" && (x.g || "en") === g && (ST.filter === "all" || x.c === ST.filter));
    const item = x => { const u = safeUrl(x.l); return u ? `<a class="newsr" lang="${g}" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.t)}</b><span class="mut sm">${esc(x.s)} · ${esc(when(x.d))}</span></a>` : ""; };
    return head("News") + chips + card("", all.slice(0, ST.shown).map(item).join("") || `<p class="mut">${T.none}</p>`) +
      (all.length > ST.shown ? `<button type="button" class="btn ghost morebtn" data-nmore>${T.more}</button>` : "") +
      `<p class="mut sm">${T.foot} ${T.up} ${esc(when(ST.news.u))}.</p>`;
  }

  const rs = n => "₹" + Math.round(n).toLocaleString("en-IN");
  const change = (a, b) => { if (b === undefined || b === null) return ""; const d = a - b; return d === 0 ? `<span class="mut sm">no change</span>` : `<span class="${d > 0 ? "grn-t" : "red-t"} sm">${d > 0 ? "▲" : "▼"} ${rs(Math.abs(d))} (${Math.abs(d / b * 100).toFixed(2)}%)</span>`; };
  function rates() {
    load("rates");
    if (!ST.rates) return head("Gold & Silver") + waiting("rates");
    const R = ST.rates.rows, a = R[0], b = R[1];
    if (!a) return head("Gold & Silver") + card("", `<p class="mut">No rates yet.</p>`);
    const box = (label, unit, k, div = 1) => `<div class="rate"><span class="mut sm">${label}</span><b>${rs(a[k] / div)}</b><span class="mut sm">${unit}</span>${change(a[k] / div, b && b[k] / div)}</div>`;
    const day = d => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const rows = R.slice(0, ST.allDays ? 60 : 7).map(x => [day(x.d), rs(x.g999), rs(x.g916), rs(x.s999)]);
    return head("Gold & Silver") + `<p class="mut sm" style="margin:0 0 10px">Rate of ${esc(day(a.d))}, ${a.s === "PM" ? "closing (PM)" : "opening (AM)"}. Change is against ${b ? esc(day(b.d)) : "the previous day"}.</p>` +
      card(ic("coins") + " Gold", `<div class="rates">${box("24K (999)", "per 10 g", "g999")}${box("22K (916)", "per 10 g", "g916")}${box("18K (750)", "per 10 g", "g750")}${box("24K (999)", "per gram", "g999", 10)}</div>`) +
      card(ic("coins") + " Silver", `<div class="rates">${box("999", "per kg", "s999")}${box("999", "per 10 g", "s999", 100)}</div>`) +
      card("Previous days", tbl(["Date", "Gold 24K", "Gold 22K", "Silver /kg"], rows) + (R.length > 7 ? `<button type="button" class="btn ghost morebtn" data-ralld>${ST.allDays ? "Show fewer" : "See more"}</button>` : "")) +
      `<p class="mut sm">Benchmark rates of the India Bullion and Jewellers Association (<a href="https://ibjarates.com/" target="_blank" rel="noopener noreferrer">ibjarates.com</a>), published twice on working days. They do not include 3% GST or making charges, so a jeweller's price is higher. Not investment advice.</p>`;
  }

  document.addEventListener("click", e => {
    const t = e.target.closest("[data-nf],[data-nlang],[data-nmore],[data-ralld]"); if (!t) return;
    if (t.dataset.nlang) { store.set("newsLang", t.dataset.nlang); ST.shown = 30; } else if (t.dataset.nf) { ST.filter = t.dataset.nf; ST.shown = 30; } else if (t.hasAttribute("data-nmore")) ST.shown += 30; else ST.allDays = !ST.allDays;
    render();
  });
  window.TrendyExtra = { news, rates };
})();
