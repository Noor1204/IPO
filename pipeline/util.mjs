export const norm = s => String(s || "").toLowerCase().replace(/&amp;|&/g, " and ").replace(/[’']/g, "").replace(/\b(limited|ltd|pvt|private|india|the)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// NSE moved its website from nseindia.com to nseindia.in (Dec 2026): .com now answers with a redirect, which loses the session cookie the API needs.
// Both certificates are issued to National Stock Exchange of India. The new host is tried first, the old one stays as the fallback.
export async function nseHome(headers, page = "/market-data/all-upcoming-issues-ipo") {
  for (const base of ["https://www.nseindia.in", "https://www.nseindia.com"]) {
    try {
      const home = await fetch(base + page, { headers: { ...headers, accept: "text/html" }, redirect: "manual", signal: AbortSignal.timeout(30000) });
      if (home.ok) return { base, cookie: (home.headers.getSetCookie?.() || []).map(c => c.split(";")[0]).join("; ") };
    } catch {}
  }
  return { base: "https://www.nseindia.in", cookie: "" };
}
