// ───────────────────────────── text helpers ─────────────────────────────
function esc_(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function trunc_(v, n) { const s = String(v == null ? "" : v); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
function en_(v) {
  return String(v == null ? "" : v)
    .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
    .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); });
}
function fa_(v) { return String(v == null ? "" : v).replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[d]; }); }
function bool_(v) { if (v === true) return true; const s = String(v == null ? "" : v).trim().toLowerCase(); return s === "true" || s === "1" || s === "yes" || s === "on"; }
function num_(v, d) { const n = Number(en_(v)); return isFinite(n) ? n : (d || 0); }
function ms_(v) {
  if (!v) return 0;
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return v;
  const s = String(v).trim();
  if (/^\d{10,}$/.test(s)) return Number(s);
  const n = new Date(s).getTime();
  return isNaN(n) ? 0 : n;
}
function json_(v, fallback) {
  if (v == null || v === "") return fallback;
  if (typeof v === "object") return v;
  try { return JSON.parse(String(v)); } catch (e) { return fallback; }
}
function pad2_(n) { return (n < 10 ? "0" : "") + n; }
function clamp_(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function fmtNum_(n) {
  const s = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
  return fa_(s);
}
function fmtDuration_(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(sec / 60), s = sec % 60;
  return fa_(m + ":" + pad2_(s));
}
function sleep_(ms) { try { Utilities.sleep(ms); } catch (e) {} }

// Normalises text for search: digits, Arabic/Persian letter variants, punctuation.
function norm_(v) {
  let s = en_(v).toLowerCase();
  s = s.replace(/[\u064B-\u065F\u0670\u200c\u200d\u200e\u200f\u202a-\u202e]/g, " ")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه").replace(/[أإآ]/g, "ا")
    .replace(/ؤ/g, "و").replace(/ئ/g, "ی")
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return s;
}
function tokens_(v) { return norm_(v).split(" ").filter(function (x) { return x.length > 0; }); }
function lev_(a, b) {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (!la) return lb;
  if (!lb) return la;
  let prev = [];
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    const cur = [i];
    for (let j = 1; j <= lb; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[lb];
}
function tokenScore_(qt, ht) {
  if (ht === qt) return 3;
  if (ht.indexOf(qt) === 0) return 2;
  if (ht.indexOf(qt) >= 0) return 1.5;
  const maxD = qt.length >= 7 ? 2 : qt.length >= 4 ? 1 : 0;
  if (maxD && lev_(qt, ht) <= maxD) return 1;
  return 0;
}
// Returns {score, matched, all}. `all` is true when every query token matched.
function score_(hayTokens, qTokens) {
  let total = 0, matched = 0;
  qTokens.forEach(function (qt) {
    let best = 0;
    hayTokens.forEach(function (ht) { const s = tokenScore_(qt, ht); if (s > best) best = s; });
    if (best > 0) matched++;
    total += best;
  });
  return { score: total, matched: matched, all: matched === qTokens.length };
}

function cleanTag_(s) {
  return en_(s).trim().replace(/^#+/, "").replace(/[\s\-]+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 40);
}
function buildTags_(parts, max) {
  const seen = {}, out = [];
  (parts || []).forEach(function (p) {
    String(p == null ? "" : p).split(/[,،|\s]+/).forEach(function (x) {
      const t = cleanTag_(x), k = t.toLowerCase();
      if (t && !seen[k]) { seen[k] = 1; out.push(t); }
    });
  });
  return out.slice(0, max || 12);
}
function tagsLine_(tags) { return (tags || []).map(function (t) { return "#" + t; }).join(" "); }
function slug_(s) { return en_(s).toLowerCase().trim().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24); }

// ───────────────────────────── ids & crypto ─────────────────────────────
const RAND_CHARS_ = "abcdefghijklmnopqrstuvwxyz0123456789";
function rand_(n) {
  let s = "";
  for (let i = 0; i < n; i++) s += RAND_CHARS_[Math.floor(Math.random() * RAND_CHARS_.length)];
  return s;
}
function uid_(prefix) { return prefix + (Date.now() - APP.EPOCH).toString(36) + rand_(3); }
function appSecret_() {
  let s = "";
  try { s = PropertiesService.getScriptProperties().getProperty("APP_SECRET") || ""; } catch (e) {}
  if (!s) {
    s = rand_(40);
    try { PropertiesService.getScriptProperties().setProperty("APP_SECRET", s); } catch (e) {}
  }
  return s;
}
function hmac_(msg) {
  const bytes = Utilities.computeHmacSha256Signature(String(msg), appSecret_());
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
}
function sig_(msg, len) { return hmac_(msg).slice(0, len || 6); }
function safeEq_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ───────────────────────────── dates (Gregorian ⇄ Jalali, script time zone) ─────────────────────────────
function tz_() { return String(cfg_("TIMEZONE") || APP.TZ); }
function dateParts_(ms) {
  const s = Utilities.formatDate(new Date(ms), tz_(), "yyyy-MM-dd HH:mm:ss");
  return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)), d: Number(s.slice(8, 10)), H: Number(s.slice(11, 13)), M: Number(s.slice(14, 16)), S: Number(s.slice(17, 19)) };
}
function toJalali_(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
  let jy = -1595 + (33 * Math.floor(days / 12053));
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}
function fromJalali_(jy, jm, jd) {
  jy += 1595;
  let days = -355668 + (365 * jy) + (Math.floor(jy / 33) * 8) + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const sal = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm;
  for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
  return [gy, gm, gd];
}
// Instant (ms) for a wall-clock time given in the script time zone.
function zonedMs_(y, mo, d, H, M) {
  const guess = Date.UTC(y, mo - 1, d, H, M, 0);
  const p = dateParts_(guess);
  const offset = guess - Date.UTC(p.y, p.m - 1, p.d, p.H, p.M, p.S);
  return guess - offset;
}
function fmtDate_(ms, withTime) {
  if (!ms) return "—";
  const p = dateParts_(ms_(ms));
  const j = toJalali_(p.y, p.m, p.d);
  const d = j[0] + "/" + pad2_(j[1]) + "/" + pad2_(j[2]);
  return fa_(withTime === false ? d : d + " " + pad2_(p.H) + ":" + pad2_(p.M));
}
function dayKey_(ms) { return Utilities.formatDate(new Date(ms_(ms) || Date.now()), tz_(), "yyyy-MM-dd"); }
function relTime_(ms) {
  const diff = Date.now() - ms_(ms);
  if (diff < 60000) return "چند لحظه پیش";
  if (diff < 3600000) return fa_(Math.floor(diff / 60000)) + " دقیقه پیش";
  if (diff < 86400000) return fa_(Math.floor(diff / 3600000)) + " ساعت پیش";
  if (diff < 2592000000) return fa_(Math.floor(diff / 86400000)) + " روز پیش";
  return fmtDate_(ms, false);
}
function remain_(ms) {
  const diff = ms_(ms) - Date.now();
  if (diff <= 0) return "هم‌اکنون";
  const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000);
  if (d > 0) return fa_(d) + " روز و " + fa_(h) + " ساعت";
  if (h > 0) return fa_(h) + " ساعت و " + fa_(m) + " دقیقه";
  return fa_(Math.max(1, m)) + " دقیقه";
}
// Accepts: "1405/09/15 20:30", "2026-12-01 20:30", "20:30", "فردا 20:30", "+2h", "+30m", "+3d".
function parseWhen_(text) {
  let s = en_(text).trim();
  if (!s) return 0;
  let m = s.match(/^\+(\d{1,3})\s*([mhd])$/i);
  if (m) {
    const n = Number(m[1]), u = m[2].toLowerCase();
    return Date.now() + n * (u === "m" ? 60000 : u === "h" ? 3600000 : 86400000);
  }
  const now = Date.now();
  if (/^فردا/.test(s)) s = s.replace(/^فردا\s*/, "");
  else if (/^امروز/.test(s)) s = s.replace(/^امروز\s*/, "");
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (m) {
    let y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (y >= 1300 && y <= 1500) { const g = fromJalali_(y, mo, d); y = g[0]; mo = g[1]; d = g[2]; }
    else if (y < 1900) return 0;
    const p = dateParts_(now);
    return zonedMs_(y, mo, d, m[4] != null ? Number(m[4]) : p.H, m[5] != null ? Number(m[5]) : 0);
  }
  m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m) {
    const p = dateParts_(now);
    let t = zonedMs_(p.y, p.m, p.d, Number(m[1]), Number(m[2]));
    if (t <= now) t += 86400000;
    return t;
  }
  return 0;
}

// ───────────────────────────── misc ─────────────────────────────
function paginate_(arr, page, size) {
  size = size || 6;
  const total = Math.max(1, Math.ceil(arr.length / size));
  page = clamp_(page || 0, 0, total - 1);
  return { items: arr.slice(page * size, page * size + size), page: page, total: total, size: size, count: arr.length };
}
// Renders a {placeholder} template. A line is dropped when it has no text left, or when
// one of its placeholders resolved to an empty value (so optional fields simply disappear).
function renderTpl_(tpl, vars) {
  const out = [];
  String(tpl == null ? "" : tpl).split("\n").forEach(function (line) {
    let empty = false;
    const rendered = line.replace(/\{([a-z_]+)\}/gi, function (m, k) {
      const v = vars[k];
      if (v == null || String(v).trim() === "") { empty = true; return ""; }
      return String(v);
    }).replace(/[ \t]+$/g, "");
    if (empty) return;
    if (rendered.replace(/[^\p{L}\p{N}]/gu, "") === "") return;
    out.push(rendered);
  });
  return out.join("\n").trim();
}
