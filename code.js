/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  REX REMIX — ربات اختصاصی توزیع ریمیکس موسیقی (تک‌ریمیکسر)
 *  A dedicated Telegram bot for ONE remixer + his channel, on
 *  Google Apps Script + Google Sheets (Persian RTL UI).
 *
 *  SINGLE FILE — this is the whole bot. Paste it into Code.gs of an Apps Script
 *  project bound to a Google Sheet, then run the menu items in order:
 *    1) setupProject      2) saveBotToken      3) ثبت شناسهٔ مالک (OWNER_ID)
 *    4) deploy as web app (/exec)             5) connectWebhook
 *    6) installAllTriggers
 *
 *  Three products in one bot:
 *    🎛 Owner Panel    — dashboard, channels, publish wizard, templates, ads,
 *                        force-join, reaction gate, VIP, orders, tickets, stats
 *    🎧 User Panel     — newest / trending / archive / genres / VIP / favorites /
 *                        search / ad orders / account / support
 *    🚀 Distribution   — channel post + deep link + forwardMessage broadcast queue
 *                        + gated full-file delivery
 *
 *  Contents
 *   00   constants · sheet schemas · default settings · seeds
 *   10   text / date / id / crypto helpers
 *   20   Google Sheets data layer (keyed lookups, upserts, counters, settings)
 *   30   Telegram Bot API transport, keyboards, rendering
 *   40   per-user session + navigation stack (back button state)
 *   50   Config Manager · auth (owner) · users · deep links · rate limits
 *   60   Force Join Engine
 *   70   Reaction (interaction) Verification
 *   80   Track Manager — files, genres, lists, search, favorites, plays, downloads
 *   90   Advertising Engine — placements, scheduling, stats, ad orders
 *  100   User Panel — every listener screen
 *  110   Owner Panel — every owner screen
 *  120   Publishing Engine — channel post, template, deep-link button, queue
 *  130   Broadcast Engine — forwardMessage queue, flood control, reports
 *  140   VIP Manager
 *  150   Statistics Engine
 *  160   Support Engine — tickets
 *  170   webhook entry (doPost/doGet) · update routing · dispatchers
 *  180   MP3 frame parser + automatic demo cut
 *  190   spreadsheet menu, setup, token, webhook, triggers, backup, health
 * ═══════════════════════════════════════════════════════════════════════════════
 */

/* ═════════════════════════════ 00 — constants · sheet schemas · default settings · seeds ═════════════════════════════ */

const APP = {
  VERSION: "2.0.1",
  BRAND: "REX REMIX",
  BOT_USERNAME: "REXREMIX_BOT",
  TZ: "Asia/Tehran",
  EPOCH: Date.UTC(2024, 0, 1)
};

// ───────────────────────────── tables (Google Sheets tabs) ─────────────────────────────
// Main tables follow the product spec (§17); Sessions/DailyStats/Events are internal.
const T = {
  SETTINGS: "Settings", USERS: "Users", TRACKS: "Tracks", TRACK_FILES: "TrackFiles",
  GENRES: "Genres", CHANNELS: "Channels", FORCE_JOIN: "ForceJoin", TRACK_POSTS: "TrackPosts",
  DOWNLOADS: "Downloads", PLAYS: "Plays", FAVORITES: "Favorites", REACTIONS: "Reactions",
  VIP: "VIPSubscriptions", ADS: "Advertisements", AD_ORDERS: "AdOrders",
  BJOBS: "BroadcastJobs", BRCPT: "BroadcastRecipients",
  TICKETS: "SupportTickets", TICKET_MSGS: "TicketMessages",
  NOTIFS: "Notifications", PAYMENTS: "Payments",
  ADMIN_LOGS: "AdminLogs", ERROR_LOG: "ErrorLogs",
  SESSIONS: "Sessions", DAILY_STATS: "DailyStats", EVENTS: "Events"
};

// The first column of every table is its primary key.
const SCHEMA = {
  Settings: ["key", "value", "updated_at"],
  Users: ["user_id", "username", "first_name", "last_name", "status", "joined_at", "last_seen_at",
    "source", "ref_code", "invited_by", "downloads_count", "plays_count", "favorites_count",
    "notif_release", "notif_ads", "notif_owner", "notif_vip", "notif_support",
    "vip_expires_at", "blocked_reason", "meta"],
  Tracks: ["track_id", "title", "artists", "remixer_name", "genre", "description", "duration",
    "cover_file_id", "main_file_id", "demo_file_id", "access", "status", "release_at",
    "created_at", "updated_at", "published_at", "ad_text", "tags", "channel_id",
    "post_message_id", "post_chat_id", "plays", "downloads", "likes", "favorites",
    "shares", "views", "deleted_at", "meta"],
  TrackFiles: ["file_key", "track_id", "kind", "file_id", "file_unique_id", "file_name",
    "mime_type", "file_size", "duration", "created_at"],
  Genres: ["genre_id", "name", "slug", "active", "sort", "created_at"],
  Channels: ["channel_id", "chat_id", "username", "title", "invite_link", "role", "status",
    "can_post", "can_check", "connected_at", "last_check_at", "last_error",
    "last_post_at", "meta"],
  ForceJoin: ["fj_id", "chat_id", "title", "invite_link", "active", "sort", "scope",
    "track_ids", "last_check_at", "last_error", "created_at", "updated_at"],
  TrackPosts: ["post_key", "track_id", "chat_id", "message_id", "posted_at", "status", "error"],
  Downloads: ["download_key", "user_id", "track_id", "first_at", "last_at", "count"],
  Plays: ["play_key", "user_id", "track_id", "first_at", "last_at", "count"],
  Favorites: ["fav_key", "user_id", "track_id", "created_at"],
  Reactions: ["reaction_key", "user_id", "track_id", "emoji", "created_at"],
  VIPSubscriptions: ["vip_id", "user_id", "starts_at", "expires_at", "status", "granted_by", "note", "created_at"],
  Advertisements: ["ad_id", "placement", "title", "text", "link", "media_file_id", "media_kind",
    "position", "start_at", "end_at", "active", "priority", "scope", "track_ids",
    "impressions", "clicks", "created_at", "updated_at"],
  AdOrders: ["order_id", "user_id", "name", "tg_username", "type", "text", "link",
    "media_file_id", "suggested_at", "notes", "budget", "status", "price",
    "scheduled_at", "payment_status", "created_at", "updated_at"],
  BroadcastJobs: ["job_id", "kind", "track_id", "source_chat_id", "source_message_id", "text",
    "status", "materialized", "total", "sent", "failed", "blocked", "cursor",
    "created_at", "started_at", "finished_at", "last_error"],
  BroadcastRecipients: ["rcpt_key", "job_id", "user_id", "status", "error", "sent_at"],
  SupportTickets: ["ticket_id", "code", "user_id", "category", "subject", "status",
    "created_at", "updated_at", "closed_at"],
  TicketMessages: ["msg_id", "ticket_id", "sender_type", "sender_id", "text", "file_id", "created_at"],
  Notifications: ["notif_id", "user_id", "type", "text", "payload", "status",
    "created_at", "sent_at", "error"],
  Payments: ["payment_id", "user_id", "kind", "amount", "ref_code", "receipt_file_id",
    "status", "note", "created_at", "reviewed_at"],
  AdminLogs: ["log_id", "actor_id", "action", "target", "details", "created_at"],
  ErrorLogs: ["log_id", "where", "message", "extra", "user_id", "created_at"],
  Sessions: ["session_key", "state", "data", "updated_at", "expires_at"],
  DailyStats: ["stat_key", "scope", "date", "plays", "downloads", "views", "shares", "likes", "entries", "new_users"],
  Events: ["event_id", "type", "user_id", "track_id", "source", "meta", "created_at"]
};

// ───────────────────────────── default settings ─────────────────────────────
const DEFAULTS = {
  BOT_USERNAME: "REXREMIX_BOT",
  BRAND_NAME: "REX REMIX",
  OWNER_ID: "",                       // numeric Telegram user id of the single owner
  WELCOME_TEXT: "به دنیای ریمیکس‌ها خوش اومدی 🎧\nاینجا می‌تونی ریمیکس‌های تازه رو کشف کنی، بشنوی و دانلود کنی.",
  MAIN_CHANNEL_ID: "",                // numeric chat id of the publish channel
  NOTIFY_CHANNEL_ID: "",              // numeric chat id of the announcement channel
  POST_TEMPLATE: "🎧 <b>{TRACK_TITLE}</b>\n\n🎤 Artist: {ARTIST}\n🎚 Remixer: {REMIXER}\n🎼 Genre: {GENRE}\n\n{DESCRIPTION}\n\n━━━━━━━━━━━━━━\n\n{AD_TEXT}\n\n━━━━━━━━━━━━━━\n\n🔊 برای دریافت نسخه کامل، روی دکمه زیر بزنید.\n\n#Remix #PersianRemix {TAGS}",
  POST_BUTTON_TEXT: "🎧 دریافت نسخه کامل",
  FORCE_JOIN_TEXT: "برای دریافت ریمیکس ابتدا در کانال‌های زیر عضو شو:",
  FJ_ERROR_TEXT: "بررسی عضویت در حال حاضر ممکن نشد؛ کمی بعد دوباره تلاش کن.",
  FJ_CACHE_SECONDS: "45",
  REACTION_ENABLED: "false",
  REACTION_TEXT: "برای دریافت فایل کامل، لطفاً از این اثر حمایت کن:",
  REACTION_EMOJIS: "❤️,🔥,👏,🎵",
  MAINTENANCE_MODE: "false",
  MAINTENANCE_TEXT: "🛠 ربات موقتاً در حال به‌روزرسانی است. کمی بعد دوباره امتحان کن.",
  ERROR_TEXT: "خطایی رخ داد. دوباره تلاش کن یا از «پشتیبانی» کمک بگیر.",
  SUPPORT_TEXT: "پیامت را بفرست؛ در اولین فرصت پاسخ می‌دهم.",
  AUTO_DEMO_ENABLED: "true",
  DEMO_SECONDS: "30",
  DEMO_POSITION_PCT: "30",
  STAGING_CHAT_ID: "",
  PUBLISH_ENABLED: "true",
  BROADCAST_BATCH: "25",
  BROADCAST_DELAY_MS: "150",
  RATE_MSG_PER_MIN: "20",
  RATE_SEARCH_PER_MIN: "10",
  RATE_DOWNLOADS_PER_HOUR: "30",
  VIP_DAYS_OPTIONS: "30,90,180,365",
  VIP_PRICE: "",
  AD_MIN_GAP_MS: "0"
};

// ───────────────────────────── seeds ─────────────────────────────
const GENRE_SEED = [
  ["Persian Rap", "persian_rap"], ["Trap", "trap"], ["Drill", "drill"], ["Hip Hop", "hip_hop"],
  ["Pop", "pop"], ["House", "house"], ["Deep House", "deep_house"], ["Remix", "remix"],
  ["Mashup", "mashup"], ["Old School", "old_school"], ["Other", "other"]
];

const TICKET_CATEGORIES = [
  ["download", "مشکل دانلود"], ["join", "مشکل عضویت"], ["vip", "مشکل VIP"],
  ["payment", "مشکل پرداخت"], ["suggestion", "پیشنهاد"], ["content", "گزارش محتوا"], ["other", "سایر"]
];

const AD_TYPES = [
  ["text", "تبلیغ متنی"], ["image", "تبلیغ تصویری"], ["video", "تبلیغ ویدیویی"],
  ["music", "تبلیغ موزیک"], ["post", "تبلیغ پست اختصاصی"], ["caption", "تبلیغ در کپشن ریمیکس"]
];

const ACCESS_MODES = [
  ["public", "عمومی"], ["vip", "VIP"], ["special", "رایگان با شرایط خاص"], ["hidden", "مخفی از آرشیو"]
];

const TREND_METRICS = [
  ["downloads", "دانلود"], ["plays", "پخش دمو"], ["likes", "پسندیدن"], ["favorites", "ذخیره"]
];

const TREND_WINDOWS = [
  ["today", "امروز"], ["week", "این هفته"], ["month", "این ماه"], ["all", "همهٔ زمان‌ها"]
];
/* ═════════════════════════════ 10 — text / date / id / crypto helpers ═════════════════════════════ */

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

/* ═════════════════════════════ 20 — Google Sheets data layer (keyed lookups, upserts, counters, settings) ═════════════════════════════ */

// ───────────────────────────── Google Sheets data layer ─────────────────────────────
// Every table is a sheet whose first column is the primary key. Lookups by key use
// TextFinder (server-side search) so large tables stay fast; full scans are memoised
// per execution and invalidated on write.
const DB_ROWS_ = {};   // table -> [row objects] (full scan memo)
const DB_ROW_ = {};    // "table|key" -> row object (or null)
let CFG_LOADED_ = false;
const CFG_MEMO_ = {};

function props_() {
  try {
    const sp = PropertiesService.getScriptProperties();
    if (sp) return sp;
  } catch (e) {}
  throw new Error("Script Properties در دسترس نیست. این کد باید داخل پروژهٔ Apps Script (متصل به Google Sheet) اجرا شود.");
}
function scriptProp_(k) { try { return props_().getProperty(k) || ""; } catch (e) { return ""; } }
function scriptPropStrict_(k) { const v = props_().getProperty(k) || ""; if (!v) throw new Error("کلید «" + k + "» در Script Properties نیست."); return v; }
function setScriptProp_(k, v) {
  const val = String(v == null ? "" : v);
  props_().setProperty(k, val);          // throws if the service is unavailable — callers must know
  const back = props_().getProperty(k) || "";
  if (back !== val) throw new Error("ذخیره‌شدن «" + k + "» تأیید نشد (مقدار برگشتی خالی/متفاوت بود).");
  return back;
}
function delScriptProp_(k) { try { props_().deleteProperty(k); } catch (e) {} }
function cache_() { return CacheService.getScriptCache(); }
function cacheGet_(k) { try { return cache_().get(k) || ""; } catch (e) { return ""; } }
function cachePut_(k, v, ttl) { try { cache_().put(k, String(v), ttl || 300); } catch (e) {} }
function cacheDel_(k) { try { cache_().remove(k); } catch (e) {} }
function cacheJson_(k) { const c = cacheGet_(k); if (!c) return null; try { return JSON.parse(c); } catch (e) { return null; } }

function rateAllow_(key, limit, windowSec) {
  if (!limit || limit <= 0) return true;
  try {
    const c = cache_(), k = "rl:" + key;
    const v = Number(c.get(k) || 0);
    if (v >= limit) return false;
    c.put(k, String(v + 1), windowSec);
    return true;
  } catch (e) { return true; }
}

function withLock_(fn, waitMs) {
  const lock = LockService.getScriptLock();
  let got = false;
  try { got = lock.tryLock(waitMs || 3000); } catch (e) {}
  try { return fn(); } finally { if (got) { try { lock.releaseLock(); } catch (e) {} } }
}

function db_() {
  const id = scriptProp_("SPREADSHEET_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  return SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_(name) {
  const ss = db_();
  if (!ss) throw new Error("دیتابیس در دسترس نیست: کد باید از دل یک Google Sheet ساخته شده باشد (Extensions → Apps Script) و «۱) ساخت دیتابیس» اجرا شود.");
  const hdr = SCHEMA[name] || ["key", "value"];
  let sh = ss.getSheetByName(name);
  if (sh) {
    // Self-heal: installs created by an older schema may have a narrower grid
    // than the current table — widen it so reads/writes never throw mid-request.
    if (sh.getMaxColumns() < hdr.length) {
      try { sh.insertColumnsAfter(sh.getMaxColumns(), hdr.length - sh.getMaxColumns()); } catch (e) {}
    }
    return sh;
  }
  try { sh = ss.insertSheet(name); } catch (e) { sh = ss.getSheetByName(name); }
  if (!sh) throw new Error("sheet not available: " + name);
  if (sh.getMaxColumns() < hdr.length) sh.insertColumnsAfter(sh.getMaxColumns(), hdr.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, hdr.length).setValues([hdr]);
  sh.setFrozenRows(1);
  return sh;
}
// Creates/updates every sheet and header (idempotent).
function ensureSheets_() {
  const ss = db_();
  Object.keys(SCHEMA).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    const hdr = SCHEMA[name];
    if (!sh) { try { sh = ss.insertSheet(name); } catch (e) { sh = ss.getSheetByName(name); } }
    if (!sh) return;
    if (sh.getMaxColumns() < hdr.length) sh.insertColumnsAfter(sh.getMaxColumns(), hdr.length - sh.getMaxColumns());
    if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, hdr.length).setValues([hdr]);
    else {
      const cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), hdr.length)).getValues()[0];
      hdr.forEach(function (h, i) { if (!cur[i]) sh.getRange(1, i + 1).setValue(h); });
    }
    sh.setFrozenRows(1);
  });
}
function toObj_(name, vals, rowNum) {
  const h = SCHEMA[name], o = { _row: rowNum };
  for (let i = 0; i < h.length; i++) o[h[i]] = vals[i];
  return o;
}
function invalidate_(name, key) {
  delete DB_ROWS_[name];
  if (key != null) delete DB_ROW_[name + "|" + key];
}
function rows_(name) {
  if (DB_ROWS_[name]) return DB_ROWS_[name];
  const sh = sheet_(name), last = sh.getLastRow(), h = SCHEMA[name];
  let out = [];
  if (last > 1) {
    const vals = sh.getRange(2, 1, last - 1, h.length).getValues();
    out = vals.map(function (v, i) { return toObj_(name, v, i + 2); });
  }
  DB_ROWS_[name] = out;
  return out;
}
// Fresh (uncached) lookup by primary key.
function freshRow_(name, key) {
  delete DB_ROW_[name + "|" + key];
  return row_(name, key);
}
function row_(name, key) {
  if (key == null || key === "") return null;
  const ck = name + "|" + key;
  if (DB_ROW_[ck] !== undefined) return DB_ROW_[ck];
  const found = rowBy_(name, SCHEMA[name][0], key);
  DB_ROW_[ck] = found;
  return found;
}
function rowBy_(name, col, value) {
  const h = SCHEMA[name], ci = h.indexOf(col);
  if (ci < 0 || value == null || value === "") return null;
  const sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return null;
  const cell = sh.getRange(2, ci + 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext();
  if (!cell) return null;
  const rn = cell.getRow();
  return toObj_(name, sh.getRange(rn, 1, 1, h.length).getValues()[0], rn);
}
function rowsWhere_(name, col, value, limit) {
  const h = SCHEMA[name], ci = h.indexOf(col);
  if (ci < 0 || value == null || value === "") return [];
  const sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return [];
  const cells = sh.getRange(2, ci + 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findAll();
  const out = [], max = limit || 400;
  for (let i = 0; i < cells.length && out.length < max; i++) {
    const rn = cells[i].getRow();
    out.push(toObj_(name, sh.getRange(rn, 1, 1, h.length).getValues()[0], rn));
  }
  return out;
}
function countWhere_(name, col, value) {
  const h = SCHEMA[name], ci = h.indexOf(col);
  if (ci < 0 || value == null || value === "") return 0;
  const sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return 0;
  return sh.getRange(2, ci + 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findAll().length;
}
// Upsert by primary key. Returns the stored row object.
function put_(name, obj) {
  const h = SCHEMA[name], key = obj[h[0]];
  if (key == null || key === "") throw new Error("put_ without key: " + name);
  const sh = sheet_(name);
  const existing = row_(name, key);
  const vals = h.map(function (k) { const v = obj[k]; return v == null ? "" : v; });
  let rn;
  if (existing) { rn = existing._row; sh.getRange(rn, 1, 1, h.length).setValues([vals]); }
  else { sh.appendRow(vals); rn = sh.getLastRow(); }
  const out = toObj_(name, vals, rn);
  invalidate_(name, key);
  DB_ROW_[name + "|" + key] = out;
  return out;
}
function patch_(name, key, fields) {
  const cur = row_(name, key);
  if (!cur) return null;
  const merged = Object.assign({}, cur, fields);
  return put_(name, merged);
}
function del_(name, key) {
  const cur = row_(name, key);
  if (!cur) return false;
  sheet_(name).deleteRow(cur._row);
  invalidate_(name, key);
  return true;
}
// Atomic-ish counter update (re-reads under the script lock).
function bump_(name, key, field, delta) {
  return withLock_(function () {
    const cur = freshRow_(name, key);
    if (!cur) return null;
    const next = (Number(cur[field]) || 0) + (Number(delta) || 0);
    return patch_(name, key, { [field]: next });
  }, 2500);
}
function uniqueCode_(prefix, col, table) {
  for (let i = 0; i < 12; i++) {
    const code = prefix + "-" + Math.floor(1000 + Math.random() * 9000);
    if (!rowBy_(table, col, code)) return code;
  }
  return prefix + "-" + rand_(6);
}

// ───────────────────────────── settings ─────────────────────────────
function loadCfg_() {
  if (CFG_LOADED_) return;
  CFG_LOADED_ = true;
  rows_(T.SETTINGS).forEach(function (r) { CFG_MEMO_[String(r.key)] = r.value; });
}
function cfg_(key) {
  loadCfg_();
  if (CFG_MEMO_[key] !== undefined) return CFG_MEMO_[key];
  return DEFAULTS[key] !== undefined ? DEFAULTS[key] : "";
}
function cfgBool_(key) { return bool_(cfg_(key)); }
function cfgNum_(key, d) { return num_(cfg_(key), d || 0); }
function setCfg_(key, value) {
  loadCfg_();
  const v = value == null ? "" : String(value);
  put_(T.SETTINGS, { key: key, value: v, updated_at: Date.now() });
  CFG_MEMO_[key] = v;
  return v;
}

// ───────────────────────────── daily stats ─────────────────────────────
// scope examples: "g" (global), "t:<trackId>", "r:<remixerId>", "c:<channelId>", "k:<campaign>", "a:<adId>"
const STAT_FIELDS_ = ["plays", "downloads", "views", "shares", "likes", "entries", "new_users"];
function statBump_(scope, field, delta, dayKey) {
  const date = dayKey || dayKey_(Date.now());
  const key = scope + "|" + date;
  return withLock_(function () {
    let r = freshRow_(T.DAILY_STATS, key);
    if (!r) {
      r = { stat_key: key, scope: scope, date: date, plays: 0, downloads: 0, views: 0, shares: 0, likes: 0, entries: 0, new_users: 0 };
    }
    r[field] = (Number(r[field]) || 0) + (Number(delta) || 0);
    return put_(T.DAILY_STATS, r);
  }, 2500);
}
// Sums a scope (exact, or prefix when it ends with ":") over the last `days`, shifted back by `offsetDays`.
function statSum_(scope, days, offsetDays) {
  const off = (offsetDays || 0) * 86400000, win = (days || 0) * 86400000;
  const start = dayKey_(Date.now() - off - win), end = dayKey_(Date.now() - off + 86400000);
  const out = { plays: 0, downloads: 0, views: 0, shares: 0, likes: 0, entries: 0, new_users: 0 };
  const prefix = String(scope || "");
  rows_(T.DAILY_STATS).forEach(function (r) {
    const s = String(r.scope);
    if (prefix && s !== prefix && s.indexOf(prefix) !== 0) return;
    const d = String(r.date);
    if (d < start || d > end) return;
    STAT_FIELDS_.forEach(function (k) { out[k] += Number(r[k]) || 0; });
  });
  return out;
}
// All scopes starting with a prefix over a window, grouped: { "<scope>": {fields...} }
function statGroup_(prefix, days, offsetDays) {
  const off = (offsetDays || 0) * 86400000, win = (days || 0) * 86400000;
  const start = dayKey_(Date.now() - off - win), end = dayKey_(Date.now() - off + 86400000);
  const out = {};
  rows_(T.DAILY_STATS).forEach(function (r) {
    const s = String(r.scope);
    if (s.indexOf(prefix) !== 0) return;
    const d = String(r.date);
    if (d < start || d > end) return;
    if (!out[s]) out[s] = { plays: 0, downloads: 0, views: 0, shares: 0, likes: 0, entries: 0, new_users: 0 };
    STAT_FIELDS_.forEach(function (k) { out[s][k] += Number(r[k]) || 0; });
  });
  return out;
}

// ───────────────────────────── logging ─────────────────────────────
function redact_(s) {
  let out = String(s == null ? "" : s);
  const tok = scriptProp_("BOT_TOKEN");
  if (tok && tok.length > 8) out = out.split(tok).join("[BOT_TOKEN]");
  try { const sec = props_().getProperty("APP_SECRET"); if (sec) out = out.split(sec).join("[SECRET]"); } catch (e) {}
  return out.replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot[TOKEN]");
}
function logError_(where, err, extra, userId) {
  const msg = redact_(String(err && err.stack ? err.stack : err && err.message ? err.message : err));
  try { console.error("[" + where + "] " + msg); } catch (e) {}
  try {
    const sh = sheet_(T.ERROR_LOG);
    sh.appendRow([uid_("E"), where, trunc_(msg, 1500), trunc_(JSON.stringify(extra || {}), 500), String(userId || ""), Date.now()]);
  } catch (e) {}
}
function logAdmin_(actorId, action, target, details) {
  try {
    const sh = sheet_(T.ADMIN_LOGS);
    sh.appendRow([uid_("L"), String(actorId || ""), String(action || ""),
      String(target || ""), trunc_(typeof details === "string" ? details : JSON.stringify(details || {}), 800), Date.now()]);
  } catch (e) {}
}
function putEvent_(type, o) {
  try {
    const sh = sheet_(T.EVENTS);
    sh.appendRow([uid_("V"), type, String(o.user_id || ""), String(o.track_id || ""),
      String(o.source || ""), trunc_(JSON.stringify(o.meta || {}), 400), Date.now()]);
  } catch (e) {}
}

/* ═════════════════════════════ 30 — Telegram Bot API transport, keyboards, rendering ═════════════════════════════ */

// ───────────────────────────── Telegram Bot API ─────────────────────────────
let BOT_ID_MEMO_ = null;

function botToken_() { return scriptProp_("BOT_TOKEN"); }
// A token can arrive three ways: Script Property (normal), the BOT_TOKEN setting row
// (fallback for when properties cannot be written), or an explicit argument.
function normalizeToken_(v) { return String(v == null ? "" : v).replace(/[\s\u200c\u200f\u202a-\u202e]/g, "").replace(/^(?:bot)?/i, ""); }
function tokenShapeOk_(v) { return /^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(normalizeToken_(v)); }
function resolveBotToken_() {
  const a = normalizeToken_(scriptProp_("BOT_TOKEN"));
  if (tokenShapeOk_(a)) return a;
  const b = normalizeToken_(cfg_("BOT_TOKEN"));
  if (tokenShapeOk_(b)) return b;
  return "";
}
// Calls getMe with an explicit token (bypasses the normal resolve path)
function telegramCallWith_(token, method, payload) {
  const t = normalizeToken_(token);
  if (!t) return { ok: false, description: "BOT_TOKEN_MISSING" };
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/bot" + t + "/" + method, {
      method: "post", contentType: "application/json", payload: JSON.stringify(payload || {}), muteHttpExceptions: true
    });
    return JSON.parse(res.getContentText() || "{}");
  } catch (e) { return { ok: false, description: String(e && e.message || e) }; }
}
// Validates and stores the token in Script Properties (setting row only as a fallback).
// Throws with a clear Persian message; never reports "invalid token" for a storage problem.
function setBotTokenStrict_(raw) {
  const token = normalizeToken_(raw);
  if (!token) throw new Error("توکن خالی است.");
  if (!tokenShapeOk_(token)) {
    throw new Error("فرمت توکن درست نیست. شکل درست: 123456789:AA… (عدد، دونقطه، ۳۵ نویسه). چیزی که رسید: " + token.slice(0, 12) + "…");
  }
  const me = telegramCallWith_(token, "getMe", {});
  if (!me.ok) {
    if (me.description === "BOT_TOKEN_MISSING") throw new Error("توکن به تابع نرسید.");
    throw new Error("تلگرام این توکن را قبول نکرد: " + String(me.description || me.error_code || "unknown") + "\n(یعنی مشکل از ذخیره‌سازی نیست؛ توکن باطل شده یا اشتباه کپی شده.)");
  }
  let storedIn = "", storeErr = "";
  try { setScriptProp_("BOT_TOKEN", token); storedIn = "Script Properties"; }
  catch (e) {
    storeErr = String(e.message || e);
    // last resort: keep it in the Settings sheet so the bot still works
    setCfg_("BOT_TOKEN", token);
    storedIn = "Settings (Script Properties در دسترس نبود: " + storeErr.slice(0, 70) + ")";
  }
  const uname = String((me.result || {}).username || "");
  // bookkeeping must never turn a successful save into an error message
  try { if (uname) setCfg_("BOT_USERNAME", uname); } catch (e) { /* sheet not ready yet */ }
  try { if (me.result && me.result.id) setScriptProp_("BOT_ID", String(me.result.id)); } catch (e) {}
  return { ok: true, username: uname, id: (me.result || {}).id || "", storedIn: storedIn, token: token };
}
function maskToken_(t) { const s = normalizeToken_(t); const i = s.indexOf(":"); return i < 0 ? "—" : s.slice(0, Math.min(i + 4, 8)) + "…" + s.slice(-4); }
function botUsername_() {
  const u = String(cfg_("BOT_USERNAME") || APP.BOT_USERNAME).replace(/^@/, "").trim();
  return u || APP.BOT_USERNAME;
}
function botLink_(param) { return "https://t.me/" + botUsername_() + (param ? "?start=" + param : ""); }
function botId_() {
  if (BOT_ID_MEMO_ != null) return BOT_ID_MEMO_;
  const me = tg_("getMe", {});
  BOT_ID_MEMO_ = me.ok ? String(me.result.id) : "";
  return BOT_ID_MEMO_;
}

function tgLog_(method, out) {
  const d = String(out && out.description || "");
  if (/query is too old|message is not modified|message to delete not found|message can't be deleted/i.test(d)) return;
  logError_("tg:" + method, d + (out && out.error_code ? " (" + out.error_code + ")" : ""));
}
// Low level call with retry on 429/5xx. Never throws.
function tg_(method, payload) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const out = callTelegram_(method, payload) || { ok: false, description: "no response" };
    last = out;
    const code = Number(out.error_code) || 0;
    if (out.ok) return out;
    if (code === 429 || code >= 500) {
      const wait = Number(out.parameters && out.parameters.retry_after) || (attempt + 1) * 2;
      if (wait > 15) break;
      sleep_(wait * 1000);
      continue;
    }
    break;
  }
  if (last && !last.ok) tgLog_(method, last);
  return last || { ok: false, description: "request failed" };
}
// Multipart upload (payload may contain Blobs).
function tgUpload_(method, payload) {
  const token = resolveBotToken_();
  if (!token) return { ok: false, description: "BOT_TOKEN_MISSING" };
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/bot" + token + "/" + method, { method: "post", payload: payload, muteHttpExceptions: true });
    const out = JSON.parse(res.getContentText() || "{}");
    if (!out.ok) tgLog_(method, out);
    return out;
  } catch (e) {
    logError_("tgUpload:" + method, e);
    return { ok: false, description: String(e && e.message || e) };
  }
}

// ───────────────────────────── keyboards ─────────────────────────────
function B_(text, data) { return { text: text, callback_data: String(data) }; }
function G_(text, data) { return { text: text, callback_data: "go:" + String(data) }; }
function U_(text, url) { return { text: text, url: url }; }
function ikb_(rows) { return { inline_keyboard: rows.map(function (r) { return r.filter(Boolean); }) }; }
function rkb_(rows, o) {
  o = o || {};
  const kb = { keyboard: rows.map(function (r) { return r.filter(Boolean).map(function (b) { return { text: b }; }); }), resize_keyboard: true };
  if (o.persistent !== false) kb.is_persistent = true;
  if (o.oneTime) kb.one_time_keyboard = true;
  return kb;
}
function navRow_(home) {
  return home === false ? [B_("⬅️ بازگشت", "x:back")] : [B_("⬅️ بازگشت", "x:back"), B_("🏠 خانه", "x:home")];
}
function cancelKb_() { return rkb_([["❌ لغو"]], { oneTime: false }); }
function pageRow_(baseData, page, total) {
  if (total <= 1) return [];
  const row = [];
  if (page > 0) row.push(G_("◀️ قبلی", baseData + ":" + (page - 1)));
  row.push(B_("صفحه " + fa_(page + 1) + "/" + fa_(total), "x:noop"));
  if (page < total - 1) row.push(G_("بعدی ▶️", baseData + ":" + (page + 1)));
  return row;
}

// ───────────────────────────── messaging ─────────────────────────────
function markupOf_(kb) { return kb || undefined; }
function sendMsg_(chatId, text, kb, o) {
  o = o || {};
  const p = {
    chat_id: chatId, text: trunc_(text, 4000), parse_mode: o.parse === false ? undefined : "HTML",
    disable_web_page_preview: o.preview ? false : true, disable_notification: !!o.silent
  };
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  let r = tg_("sendMessage", p);
  if (!r.ok && /parse entities|can't parse|Unsupported start tag/i.test(String(r.description || ""))) {
    delete p.parse_mode;
    r = tg_("sendMessage", p);
  }
  if (!r.ok && /blocked by the user|user is deactivated|chat not found/i.test(String(r.description || "")) && o.userId) {
    markBotBlocked_(o.userId, true);
  }
  return r.ok ? r.result : null;
}
function editText_(chatId, messageId, text, kb, o) {
  o = o || {};
  const p = {
    chat_id: chatId, message_id: messageId, text: trunc_(text, 4000), parse_mode: o.parse === false ? undefined : "HTML",
    disable_web_page_preview: o.preview ? false : true
  };
  if (kb) p.reply_markup = markupOf_(kb);
  const r = tg_("editMessageText", p);
  if (r.ok) return r.result;
  if (/not modified/i.test(String(r.description || ""))) return { message_id: messageId };
  if (/parse entities|can't parse/i.test(String(r.description || ""))) {
    delete p.parse_mode;
    const r2 = tg_("editMessageText", p);
    if (r2.ok) return r2.result;
  }
  return null;
}
function editCaption_(chatId, messageId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, message_id: messageId, caption: trunc_(caption, 1000), parse_mode: "HTML" };
  if (kb) p.reply_markup = markupOf_(kb);
  const r = tg_("editMessageCaption", p);
  if (r.ok) return r.result;
  if (/not modified/i.test(String(r.description || ""))) return { message_id: messageId };
  return null;
}
function editMedia_(chatId, messageId, fileId, caption, kb) {
  const p = {
    chat_id: chatId, message_id: messageId,
    media: { type: "photo", media: fileId, caption: trunc_(caption, 1000), parse_mode: "HTML" }
  };
  if (kb) p.reply_markup = markupOf_(kb);
  const r = tg_("editMessageMedia", p);
  if (r.ok) return r.result;
  if (/not modified/i.test(String(r.description || ""))) return { message_id: messageId };
  return null;
}
function editKb_(chatId, messageId, kb) {
  const r = tg_("editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: kb });
  return r.ok;
}
function delMsg_(chatId, messageId) {
  if (!chatId || !messageId) return false;
  return tg_("deleteMessage", { chat_id: chatId, message_id: messageId }).ok;
}
function sendPhoto_(chatId, fileId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, photo: fileId, caption: trunc_(caption || "", 1000), parse_mode: "HTML", disable_notification: !!o.silent };
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  const r = tg_("sendPhoto", p);
  return r.ok ? r.result : null;
}
function sendAudio_(chatId, fileId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, audio: fileId, disable_notification: !!o.silent };
  if (caption) p.caption = trunc_(caption, 1000);
  if (o.title) p.title = trunc_(o.title, 120);
  if (o.performer) p.performer = trunc_(o.performer, 120);
  if (o.duration) p.duration = Math.round(Number(o.duration) || 0);
  if (o.thumb) p.thumbnail = o.thumb;
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  const r = tg_("sendAudio", p);
  return r.ok ? r.result : null;
}
function sendDoc_(chatId, fileId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, document: fileId, disable_notification: !!o.silent };
  if (caption) p.caption = trunc_(caption, 1000);
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  const r = tg_("sendDocument", p);
  return r.ok ? r.result : null;
}
function answerCb_(cbId, text, alert) {
  if (!cbId) return;
  const p = { callback_query_id: cbId };
  if (text) p.text = trunc_(text, 190);
  if (alert) p.show_alert = true;
  tg_("answerCallbackQuery", p);
}
function toast_(ctx, text, alert) { if (ctx && ctx.cbId) answerCb_(ctx.cbId, text, alert); }
function getChat_(chatId) { const r = tg_("getChat", { chat_id: chatId }); return r.ok ? r.result : null; }
function getMember_(chatId, userId) { return tg_("getChatMember", { chat_id: chatId, user_id: userId }); }
function getAdmins_(chatId) { const r = tg_("getChatAdministrators", { chat_id: chatId }); return r.ok ? r.result : []; }
function exportInvite_(chatId) { const r = tg_("exportChatInviteLink", { chat_id: chatId }); return r.ok ? String(r.result) : ""; }
function makeInvite_(chatId, name) {
  const r = tg_("createChatInviteLink", { chat_id: chatId, name: trunc_(name || "REX REMIX", 30) });
  return r.ok ? String(r.result.invite_link) : "";
}
function getFile_(fileId) { const r = tg_("getFile", { file_id: fileId }); return r.ok ? r.result : null; }
function downloadFileBlob_(filePath) {
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/file/bot" + botToken_() + "/" + filePath, { muteHttpExceptions: true });
    return res.getBlob();
  } catch (e) { logError_("downloadFileBlob_", e); return null; }
}

// Transport is swappable so the same code runs in production (Bot API) and in tests
// (an in-memory fake). Both return the raw Telegram response: {ok, result, description}.
let TRANSPORT_HTTP_ = null;
function setTransport_(fn) { TRANSPORT_HTTP_ = fn || null; }
function callTelegram_(method, payload) {
  if (TRANSPORT_HTTP_) { try { return TRANSPORT_HTTP_(method, payload) || { ok: false, description: "no response" }; } catch (e) { return { ok: false, description: String(e && e.message || e) }; } }
  const token = resolveBotToken_();
  if (!token) return { ok: false, description: "BOT_TOKEN_MISSING" };
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/bot" + token + "/" + method, {
      method: "post", contentType: "application/json", payload: JSON.stringify(payload || {}), muteHttpExceptions: true
    });
    return JSON.parse(res.getContentText() || "{}");
  } catch (e) { return { ok: false, description: String(e && e.message || e) }; }
}

// ───────────────────────────── update context + rendering ─────────────────────────────
function ctxFromMsg_(m) {
  return {
    chatId: String(m.chat.id), userId: String(m.from.id), msg: m, messageId: m.message_id, cbId: "", data: "",
    text: String(m.text || m.caption || "").trim(), from: m.from, isCb: false, inlineId: ""
  };
}
function ctxFromCb_(cb) {
  const m = cb.message || null;
  return {
    chatId: m ? String(m.chat.id) : String(cb.from.id), userId: String(cb.from.id), msg: m, messageId: m ? m.message_id : 0,
    cbId: cb.id, data: String(cb.data || ""), text: "", from: cb.from, isCb: true, inlineId: cb.inline_message_id || ""
  };
}
function hasMedia_(m) { return !!(m && (m.photo || m.audio || m.document || m.video || m.animation || m.voice)); }

// Sends a new message, or edits the callback's message in place when possible.
// o: {photo, audio, doc, preview, silent, replyTo, forceNew, protect}
// Design rule: every submenu keeps a way back — an inline keyboard that has no
// "back"/"home"/"go:" button gets a ⬅️ back + 🏠 home row automatically.
function hasNavRow_(kb) {
  if (!kb || !kb.inline_keyboard) return true; // reply keyboards carry their own menu
  const data = [];
  kb.inline_keyboard.forEach(function (row) { (row || []).forEach(function (b) { if (b && b.callback_data) data.push(String(b.callback_data)); }); });
  if (!data.length) return true; // URL-only keyboards
  if (data.indexOf("x:noop") >= 0 && data.length === 1) return true;
  return data.some(function (d) { return d === "x:back" || d === "x:home" || d.indexOf("go:") === 0; });
}
function ensureNav_(kb, ctx) {
  if (hasNavRow_(kb)) return kb;
  const home = B_("🏠 خانه", "x:home");
  const rows = (kb.inline_keyboard || []).slice();
  rows.push([B_("⬅️ بازگشت", "x:back"), home]);
  return { inline_keyboard: rows };
}
function render_(ctx, text, kb, o) {
  o = o || {};
  text = String(text == null ? "" : text);
  kb = ensureNav_(kb, ctx);
  if (ctx.isCb && ctx.messageId && !o.forceNew && !ctx.inlineId) {
    const media = hasMedia_(ctx.msg);
    if (o.photo) {
      if (media && ctx.msg.photo) {
        const r = editMedia_(ctx.chatId, ctx.messageId, o.photo, text, kb);
        if (r) return r;
      }
      const r = sendPhoto_(ctx.chatId, o.photo, text, kb, o);
      if (r) delMsg_(ctx.chatId, ctx.messageId);
      return r;
    }
    if (media) {
      if (text.length <= 1000) {
        const r = editCaption_(ctx.chatId, ctx.messageId, text, kb, o);
        if (r) return r;
      }
      const r = sendMsg_(ctx.chatId, text, kb, o);
      if (r) delMsg_(ctx.chatId, ctx.messageId);
      return r;
    }
    const r = editText_(ctx.chatId, ctx.messageId, text, kb, o);
    if (r) return r;
  }
  if (o.photo) return sendPhoto_(ctx.chatId, o.photo, text, kb, o);
  if (o.audio) return sendAudio_(ctx.chatId, o.audio, text, kb, o);
  if (o.doc) return sendDoc_(ctx.chatId, o.doc, text, kb, o);
  return sendMsg_(ctx.chatId, text, kb, o);
}
function reply_(ctx, text, kb, o) { return render_(ctx, text, kb, Object.assign({ forceNew: true }, o || {})); }

// ───────────────────────────── file helpers ─────────────────────────────
// Returns {file_id, file_unique_id, kind, title, performer, duration, file_name, mime_type, file_size, thumb} or null.
function audioFromMessage_(m) {
  let f = null, kind = "";
  if (m.audio) { f = m.audio; kind = "audio"; }
  else if (m.document && /^audio\//i.test(String(m.document.mime_type || ""))) { f = m.document; kind = "document"; }
  if (!f || !f.file_id) return null;
  return {
    file_id: String(f.file_id), file_unique_id: String(f.file_unique_id || ""), kind: kind,
    title: String(f.title || ""), performer: String(f.performer || ""), duration: Number(f.duration) || 0,
    file_name: String(f.file_name || ""), mime_type: String(f.mime_type || "audio/mpeg"), file_size: Number(f.file_size) || 0,
    thumb: f.thumbnail && f.thumbnail.file_id ? String(f.thumbnail.file_id) : ""
  };
}
function photoFromMessage_(m) {
  let f = null;
  if (m.photo && m.photo.length) f = m.photo[m.photo.length - 1];
  else if (m.document && /^image\//i.test(String(m.document.mime_type || ""))) f = m.document;
  if (!f || !f.file_id) return null;
  return { file_id: String(f.file_id), file_unique_id: String(f.file_unique_id || ""), kind: "photo", file_size: Number(f.file_size) || 0 };
}
// Sends a stored track file (audio or document) to a chat.
function sendTrackFile_(chatId, f, caption, kb, o) {
  if (!f || !f.file_id) return null;
  if (f.tg_kind === "document") return sendDoc_(chatId, f.file_id, caption, kb, o);
  return sendAudio_(chatId, f.file_id, caption, kb, o);
}

/* ═════════════════════════════ 40 — per-user session + navigation stack (back button state) ═════════════════════════════ */

// ───────────────────────────── sessions & navigation ─────────────────────────────
// A session holds the input state of a multi-step flow. It is mirrored in CacheService
// for speed and persisted in the Sessions sheet so flows survive cache eviction.
function sessKey_(userId) { return "u:" + userId; }
function getSess_(userId) {
  const ck = "sess:" + userId;
  const c = cacheGet_(ck);
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  const r = row_(T.SESSIONS, sessKey_(userId));
  if (!r) return null;
  if (r.expires_at && ms_(r.expires_at) < Date.now()) { del_(T.SESSIONS, r.session_key); return null; }
  const s = { state: String(r.state || ""), data: json_(r.data, {}) };
  cachePut_(ck, JSON.stringify(s), 21600);
  return s;
}
function setSess_(userId, state, data, ttlSec) {
  const s = { state: state || "", data: data || {} };
  const now = Date.now();
  put_(T.SESSIONS, {
    session_key: sessKey_(userId), state: s.state, data: JSON.stringify(s.data), updated_at: now,
    expires_at: now + (ttlSec || 86400) * 1000
  });
  cachePut_("sess:" + userId, JSON.stringify(s), 21600);
  return s;
}
function clearSess_(userId) {
  cacheDel_("sess:" + userId);
  const r = row_(T.SESSIONS, sessKey_(userId));
  if (r) del_(T.SESSIONS, r.session_key);
}

// Navigation stack (callback data of previous screens) + the current screen id.
function nav_(userId) { return cacheJson_("nav:" + userId) || []; }
function navSave_(userId, arr) { cachePut_("nav:" + userId, JSON.stringify(arr), 3600); }
function navPush_(userId, data) {
  if (!data) return;
  const a = nav_(userId);
  if (a[a.length - 1] === data) return;
  a.push(data);
  if (a.length > 14) a.shift();
  navSave_(userId, a);
}
function navPop_(userId) { const a = nav_(userId); const d = a.pop(); navSave_(userId, a); return d || ""; }
function navClear_(userId) { cacheDel_("nav:" + userId); cacheDel_("scr:" + userId); }
function screen_(userId) { return cacheGet_("scr:" + userId); }
function setScreen_(userId, data) { cachePut_("scr:" + userId, data || "", 3600); }

/* ═════════════════════════════ 50 — Config Manager · owner auth · users · deep links · rate limits ═════════════════════════════ */

// ───────────────────────────── owner authentication (server-side, always) ─────────────────────────────
// Ownership is defined ONLY by the numeric OWNER_ID setting. No callback, button or
// parameter can grant it; every owner action re-checks here.
function isOwner_(userId) {
  const oid = en_(cfg_("OWNER_ID")).trim();
  return !!oid && String(userId) === oid;
}
function requireOwner_(ctx) {
  if (isOwner_(ctx.userId)) return true;
  toast_(ctx, "⛔️ دسترسی نداری.", true);
  logAdmin_(ctx.userId, "owner_denied", "", "callback=" + trunc_(ctx.data, 60));
  return false;
}
function notifyOwner_(text, kb) {
  const oid = en_(cfg_("OWNER_ID")).trim();
  if (!oid) return null;
  return sendMsg_(oid, text, kb);
}

// ───────────────────────────── users ─────────────────────────────
function user_(id) { return id ? row_(T.USERS, String(id)) : null; }
function ensureUser_(from, src) {
  if (!from || !from.id) return null;
  const id = String(from.id);
  let u = user_(id);
  const now = Date.now();
  if (!u) {
    u = put_(T.USERS, {
      user_id: id,
      username: String(from.username || ""),
      first_name: String(from.first_name || ""),
      last_name: String(from.last_name || ""),
      status: "active",
      joined_at: now,
      last_seen_at: now,
      source: String((src && src.type) || "direct"),
      ref_code: uniqueCode_("U", "ref_code", T.USERS),
      invited_by: String((src && src.invited_by) || ""),
      downloads_count: 0, plays_count: 0, favorites_count: 0,
      notif_release: "true", notif_ads: "true", notif_owner: "true",
      notif_vip: "true", notif_support: "true",
      vip_expires_at: "", blocked_reason: "", meta: "{}"
    });
    try { statBump_("g", "new_users", 1); } catch (e) {}
    try { putEvent_("new_user", { user_id: id, source: (src && src.type) || "direct" }); } catch (e) {}
  } else {
    const patch = { last_seen_at: now };
    if (from.username && String(from.username) !== String(u.username)) patch.username = String(from.username);
    if (from.first_name && String(from.first_name) !== String(u.first_name)) patch.first_name = String(from.first_name);
    if (src && src.invited_by && !u.invited_by) patch.invited_by = String(src.invited_by);
    patch_(T.USERS, id, patch);
    u = user_(id);
  }
  return u;
}
function markBotBlocked_(userId, blocked) {
  try {
    const u = user_(userId);
    if (!u) return;
    patch_(T.USERS, String(userId), blocked
      ? { status: "blocked", blocked_reason: "bot_blocked" }
      : { status: "active", blocked_reason: "" });
  } catch (e) {}
}
function blocked_(u) { return !!u && (String(u.status) === "blocked" || String(u.status) === "inactive"); }
function activeUsers_() {
  return rows_(T.USERS).filter(function (u) {
    const s = String(u.status || "active");
    return s !== "blocked" && s !== "deleted";
  });
}
function userLabel_(u) {
  if (!u) return "—";
  const name = String(u.first_name || "") + (u.username ? " @" + u.username : "");
  return trunc_(name.trim() || String(u.user_id), 40);
}
function allAdminIds_() {
  const oid = en_(cfg_("OWNER_ID")).trim();
  return oid ? [oid] : [];
}
function notifyAdmins_(type, text) { notifyOwner_(text); }

// ───────────────────────────── notifications (queued) ─────────────────────────────
const NOTIF_PREF_ = { release: "notif_release", ads: "notif_ads", owner: "notif_owner", vip: "notif_vip", support: "notif_support" };
function queueNotif_(userId, type, text, payload) {
  const u = user_(userId);
  if (!u || blocked_(u)) return false;
  const pref = NOTIF_PREF_[type];
  if (pref && String(u[pref]) === "false") return false;
  put_(T.NOTIFS, {
    notif_id: uid_("N"), user_id: String(userId), type: String(type || "owner"),
    text: String(text || ""), payload: typeof payload === "string" ? payload : JSON.stringify(payload || {}),
    status: "pending", created_at: Date.now(), sent_at: "", error: ""
  });
  return true;
}
// Sends queued notifications in batches; called by notifWorkerJob.
function notifWorker_(limit) {
  const pending = rows_(T.NOTIFS).filter(function (n) { return String(n.status) === "pending"; })
    .sort(function (a, b) { return ms_(a.created_at) - ms_(b.created_at); });
  let sent = 0;
  const max = limit || 30;
  for (let i = 0; i < pending.length && sent < max; i++) {
    const n = pending[i];
    const r = sendMsg_(n.user_id, n.text, null, { userId: n.user_id });
    if (r) {
      sent++;
      patch_(T.NOTIFS, n.notif_id, { status: "sent", sent_at: Date.now() });
    } else {
      patch_(T.NOTIFS, n.notif_id, { status: "failed", error: "send failed" });
    }
  }
  return sent;
}

// ───────────────────────────── deep links ─────────────────────────────
function parseStart_(payload) {
  const p = String(payload || "").trim();
  if (!p) return { type: "direct" };
  let m = p.match(/^track_([A-Za-z0-9]+)$/);
  if (m) return { type: "track", ref: m[1] };
  m = p.match(/^ad_([A-Za-z0-9]+)$/);
  if (m) return { type: "ad", ref: m[1] };
  m = p.match(/^(?:inv|invite)_([A-Za-z0-9]+)$/);
  if (m) return { type: "invite", ref: m[1].toUpperCase() };
  if (p === "vip") return { type: "vip" };
  if (p === "support" || p === "sup") return { type: "support" };
  return { type: "deep", ref: p.slice(0, 60) };
}
function handleStart_(ctx, payload) {
  const src = parseStart_(payload);
  if (src.type === "invite" && src.ref) src.invited_by = src.ref;
  const wasNew = !user_(ctx.userId);
  const u = ensureUser_(ctx.from, src);
  if (blocked_(u)) { reply_(ctx, "⛔️ حساب شما مسدود شده است.\nکد کاربری: <code>" + esc_(ctx.userId) + "</code>"); return; }
  if (cfgBool_("MAINTENANCE_MODE") && !isOwner_(ctx.userId)) {
    reply_(ctx, esc_(cfg_("MAINTENANCE_TEXT")));
    return;
  }
  if (wasNew) {
    sendMsg_(ctx.chatId, "🎧 <b>خوش اومدی به " + esc_(cfg_("BRAND_NAME")) + "!</b>\n" + esc_(cfg_("WELCOME_TEXT")), userHomeKb_());
  }
  if (src.type === "track" && src.ref) { showTrack_(ctx, src.ref); return; }
  if (src.type === "ad" && src.ref) { adLanding_(ctx, src.ref); return; }
  if (src.type === "vip") { showVipInfo_(ctx); return; }
  if (src.type === "support") { showSupport_(ctx); return; }
  showHome_(ctx);
}

// ───────────────────────────── rate limits ─────────────────────────────
function rateMsgOk_(userId) { return rateAllow_("m:" + userId, cfgNum_("RATE_MSG_PER_MIN", 20), 60); }
function rateSearchOk_(userId) { return rateAllow_("s:" + userId, cfgNum_("RATE_SEARCH_PER_MIN", 10), 60); }
function rateDownloadOk_(userId) { return rateAllow_("d:" + userId, cfgNum_("RATE_DOWNLOADS_PER_HOUR", 30), 3600); }

// ───────────────────────────── small shared helpers ─────────────────────────────
function ownerGuarded_(prefix) { return prefix === "o" || prefix === "w"; }
function trackExists_(id) {
  const t = trackById_(id);
  return !!(t && !t.deleted_at && String(t.status) !== "deleted");
}
// Collapses runs of decorative separator lines (used when optional template
// sections — like the ad block — render empty).
function cleanCaption_(s) {
  return String(s || "")
    .replace(/((?:━+\s*\n){2,})/g, "━\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function notifyError_(where, err, userId) {
  logError_(where, err, {}, userId);
  notifyOwner_("⚠️ خطا در <b>" + esc_(where) + "</b>\n<code>" + esc_(trunc_(String(err && err.message || err), 300)) + "</code>");
}
/* ═════════════════════════════ 60 — Force Join Engine ═════════════════════════════ */

// ───────────────────────────── force join rules ─────────────────────────────
// Rules are global (scope=all) or track-specific (scope=track + track_ids CSV).
// Membership is verified with getChatMember; a temporary API error is NEVER treated
// as "member" — the user gets a retry screen instead.
function fjRulesFor_(trackId) {
  const all = rows_(T.FORCE_JOIN).filter(function (r) { return bool_(r.active); });
  return all.filter(function (r) {
    if (String(r.scope || "all") === "all") return true;
    if (trackId && String(r.track_ids || "").split(",").indexOf(String(trackId)) >= 0) return true;
    return false;
  }).sort(function (a, b) { return num_(a.sort) - num_(b.sort); });
}
function fjLink_(rule) {
  if (rule.invite_link) return String(rule.invite_link);
  const id = String(rule.chat_id || "");
  if (/^@/.test(id)) return "https://t.me/" + id.slice(1);
  if (/^-?\d+$/.test(id)) {
    const info = getChat_(id);
    if (info && info.username) {
      const link = "https://t.me/" + info.username;
      try { patch_(T.FORCE_JOIN, rule.fj_id, { invite_link: link }); } catch (e) {}
      return link;
    }
    const inv = exportInvite_(id) || makeInvite_(id, cfg_("BRAND_NAME"));
    if (inv) { try { patch_(T.FORCE_JOIN, rule.fj_id, { invite_link: inv }); } catch (e) {} return inv; }
  }
  return "";
}
function fjRuleError_(rule, err) {
  const now = Date.now();
  try { patch_(T.FORCE_JOIN, rule.fj_id, { last_check_at: now, last_error: trunc_(err, 200) }); } catch (e) {}
  const ck = "fjerr:" + rule.fj_id + ":" + dayKey_(now);
  if (cacheGet_(ck)) return;
  cachePut_(ck, "1", 86400);
  notifyOwner_("⚠️ ربات به کانال عضویت اجباری «" + esc_(rule.title || rule.chat_id) + "» دسترسی ندارد.\nخطا: <code>" + esc_(trunc_(err, 140)) + "</code>");
}
// -> {ok, missing:[rule], errors:[{rule,error}]}
function fjCheck_(userId, trackId, force) {
  const res = { ok: true, missing: [], errors: [] };
  const ttl = cfgNum_("FJ_CACHE_SECONDS", 45);
  fjRulesFor_(trackId).forEach(function (rule) {
    const ck = "fj:" + userId + ":" + rule.chat_id;
    let status = force ? "" : cacheGet_(ck);
    if (!status) {
      const r = getMember_(rule.chat_id, userId);
      if (r.ok) { status = String(r.result.status); cachePut_(ck, status, ttl); }
      else status = "error:" + String(r.description || "unknown");
    }
    if (status === "creator" || status === "administrator" || status === "member" || status === "restricted") return;
    if (status.indexOf("error:") === 0) { res.errors.push({ rule: rule, error: status.slice(6) }); fjRuleError_(rule, status.slice(6)); return; }
    res.missing.push(rule);
  });
  res.ok = res.missing.length === 0 && res.errors.length === 0;
  return res;
}
// Shows the join screen when the user is missing a channel. Returns true when access is granted.
function fjGate_(ctx, trackId, next) {
  const res = fjCheck_(ctx.userId, trackId, true);
  if (res.ok) return true;
  const lines = ["🚸 <b>" + esc_(cfg_("FORCE_JOIN_TEXT")) + "</b>"];
  res.missing.forEach(function (r) { lines.push("• " + esc_(r.title || r.chat_id)); });
  if (res.errors.length) lines.push("\n⚠️ " + esc_(cfg_("FJ_ERROR_TEXT")));
  const kb = [], seen = {};
  res.missing.forEach(function (r) {
    const url = fjLink_(r);
    if (url && !seen[url]) { seen[url] = 1; kb.push([U_("📢 " + trunc_(r.title || "عضویت در کانال", 40), url)]); }
  });
  kb.push([B_("✅ بررسی عضویت", "fj:check:" + (next || ""))]);
  render_(ctx, lines.join("\n"), ikb_(kb));
  return false;
}
function fjCb_(ctx, parts) {
  const next = parts.slice(2).join(":");
  const trackId = next.indexOf("dl:full:") === 0 ? next.slice(8) : "";
  const res = fjCheck_(ctx.userId, trackId, true);
  if (!res.ok) {
    toast_(ctx, "هنوز در همهٔ کانال‌ها عضو نشدی.", true);
    fjGate_(ctx, trackId, next);
    return;
  }
  toast_(ctx, "عضویت تأیید شد ✅");
  if (!next) { showHome_(ctx); return; }
  dispatch_(ctx, next);
}
// Bot-side check: can the bot read membership and post in this chat?
function botRightsIn_(chatId) {
  const out = { ok: false, canPost: false, canCheck: false, title: "", username: "", error: "" };
  const info = getChat_(chatId);
  if (!info) { out.error = "کانال پیدا نشد یا ربات به آن دسترسی ندارد."; return out; }
  out.title = String(info.title || "");
  out.username = String(info.username || "");
  const me = getMember_(chatId, botId_() || 0);
  if (!me.ok) { out.error = String(me.description || "عضویت ربات بررسی نشد"); return out; }
  const st = me.result.status, r = me.result || {};
  out.ok = st === "administrator" || st === "creator";
  out.canPost = out.ok && (st === "creator" || r.can_post_messages !== false);
  out.canCheck = out.ok;
  if (!out.ok) out.error = "ربات باید ادمین کانال باشد.";
  else if (!out.canPost) out.error = "ربات اجازهٔ ارسال پیام در کانال را ندارد.";
  return out;
}

/* ═════════════════════════════ 70 — Reaction (interaction) Verification ═════════════════════════════ */

// Telegram's Bot API cannot reliably verify which user reacted to a channel post, so
// the required interaction happens INSIDE the bot: an emoji button press is recorded
// in Reactions and unlocks the download. Fully configurable from the owner panel.
function rxEnabled_() { return cfgBool_("REACTION_ENABLED"); }
function rxEmojis_() {
  return String(cfg_("REACTION_EMOJIS") || "❤️").split(",").map(function (s) { return s.trim(); })
    .filter(function (s, i, a) { return s && a.indexOf(s) === i; }).slice(0, 8);
}
function rxDone_(userId, trackId) {
  return !!row_(T.REACTIONS, String(userId) + "|" + String(trackId));
}
function recordReaction_(userId, trackId, emoji) {
  const key = String(userId) + "|" + String(trackId);
  if (row_(T.REACTIONS, key)) return false;
  put_(T.REACTIONS, { reaction_key: key, user_id: String(userId), track_id: String(trackId), emoji: String(emoji || ""), created_at: Date.now() });
  try { bump_(T.TRACKS, String(trackId), "likes", 1); } catch (e) {}
  return true;
}
// Returns true when the gate is satisfied (or disabled); otherwise renders the
// interaction screen and returns false.
function rxGate_(ctx, trackId) {
  if (!rxEnabled_()) return true;
  if (rxDone_(ctx.userId, trackId)) return true;
  const t = trackById_(trackId);
  const lines = ["👍 <b>" + esc_(cfg_("REACTION_TEXT")) + "</b>"];
  if (t) lines.push("\n🎧 " + esc_(t.title));
  const rows = [];
  const emojis = rxEmojis_();
  for (let i = 0; i < emojis.length; i += 3) rows.push(emojis.slice(i, i + 3).map(function (e, j) {
    return B_(e, "rx:" + (i + j) + ":" + trackId);
  }));
  render_(ctx, lines.join("\n"), ikb_(rows));
  return false;
}
function rxCb_(ctx, parts) {
  const idx = Number(parts[1]) || 0, trackId = parts[2] || "";
  const emojis = rxEmojis_();
  const emoji = emojis[idx] || emojis[0] || "❤️";
  recordReaction_(ctx.userId, trackId, emoji);
  toast_(ctx, "حمایتت ثبت شد ✅");
  dispatch_(ctx, "dl:full:" + trackId);
}
/* ═════════════════════════════ 80 — Track Manager — files, genres, lists, search, favorites, plays, downloads ═════════════════════════════ */

// ───────────────────────────── tracks ─────────────────────────────
function trackById_(id) { return id ? row_(T.TRACKS, String(id)) : null; }
function newTrackId_() {
  for (let i = 0; i < 20; i++) {
    const n = String(100 + Math.floor(Math.random() * 99000));
    if (!row_(T.TRACKS, n)) return n;
  }
  return String(Date.now() % 1000000);
}
function publishedTracks_() {
  return rows_(T.TRACKS).filter(function (t) {
    return !t.deleted_at && (String(t.status) === "published" || String(t.status) === "scheduled") && String(t.access) !== "hidden";
  });
}
function trackVisible_(t) { return t && !t.deleted_at && String(t.status) === "published"; }
function accessLabel_(t) {
  const a = String(t && t.access || "public");
  if (a === "vip") return "👑 VIP";
  if (a === "special") return "✨ ویژه";
  if (a === "hidden") return "隐身";
  return "";
}
function trackLine_(t) {
  const bits = ["🎧 <b>" + esc_(t.title) + "</b>"];
  if (t.artists) bits.push("🎤 " + esc_(t.artists));
  if (t.genre) bits.push("🎼 " + esc_(t.genre));
  bits.push("⬇️ " + fa_(fmtNum_(t.downloads)) + " · ▶️ " + fa_(fmtNum_(t.plays)));
  const a = accessLabel_(t);
  if (a) bits.push(a);
  return bits.join("\n");
}
function trackKbRow_(t) {
  return [B_(trackVisible_(t) ? "🎧 مشاهده" : "🎧 اطلاعات", "t:" + t.track_id)];
}

// ───────────────────────────── files ─────────────────────────────
function putFile_(trackId, kind, f) {
  const key = String(trackId) + "|" + kind;
  return put_(T.TRACK_FILES, {
    file_key: key, track_id: String(trackId), kind: String(kind),
    file_id: String(f.file_id || ""), file_unique_id: String(f.file_unique_id || ""),
    file_name: String(f.file_name || ""), mime_type: String(f.mime_type || ""),
    file_size: Number(f.file_size) || 0, duration: Number(f.duration) || 0,
    created_at: Date.now()
  });
}
function fileOf_(trackId, kind) { return row_(T.TRACK_FILES, String(trackId) + "|" + kind); }
function mainFileOf_(t) {
  if (!t) return null;
  const row = fileOf_(t.track_id, "full");
  if (row && row.file_id) return Object.assign({}, row, { tg_kind: row.mime_type === "audio/mpeg" || !row.file_name ? "audio" : "document" });
  if (t.main_file_id) return { file_id: t.main_file_id, tg_kind: "audio", duration: t.duration };
  return null;
}
function demoFileOf_(t) {
  if (!t) return null;
  const row = fileOf_(t.track_id, "demo");
  if (row && row.file_id) return Object.assign({}, row, { tg_kind: "audio" });
  if (t.demo_file_id) return { file_id: t.demo_file_id, tg_kind: "audio", duration: 0 };
  return null;
}
function coverOf_(t) { return t && t.cover_file_id ? t.cover_file_id : ""; }

// ───────────────────────────── genres ─────────────────────────────
function genres_() {
  return rows_(T.GENRES).filter(function (g) { return bool_(g.active); })
    .sort(function (a, b) { return num_(a.sort) - num_(b.sort); });
}
function genreByName_(name) {
  const n = norm_(name);
  return genres_().find(function (g) { return norm_(g.name) === n; }) || null;
}
function ensureGenre_(name) {
  if (!name) return "";
  const existing = genreByName_(name);
  if (existing) return String(existing.name);
  const id = uid_("G");
  put_(T.GENRES, { genre_id: id, name: String(name), slug: slug_(name), active: "true", sort: genres_().length + 1, created_at: Date.now() });
  return String(name);
}

// ───────────────────────────── lists ─────────────────────────────
// mode: newest | trending | archive | genre | vip
function listTracks_(opts) {
  opts = opts || {};
  const mode = opts.mode || "newest";
  let list = publishedTracks_();
  if (mode === "genre" && opts.genre) list = list.filter(function (t) { return norm_(t.genre) === norm_(opts.genre); });
  if (mode === "vip") list = list.filter(function (t) { return String(t.access) === "vip"; });
  if (mode === "archive") {
    list.sort(function (a, b) { return ms_(a.published_at || a.created_at) - ms_(b.published_at || b.created_at); });
  } else if (mode === "trending") {
    const metric = opts.metric || "downloads";
    const win = opts.window || "all";
    list = list.slice().sort(function (a, b) { return trendScore_(b, metric, win) - trendScore_(a, metric, win); });
  } else {
    list.sort(function (a, b) { return ms_(b.published_at || b.created_at) - ms_(a.published_at || a.created_at); });
  }
  return list;
}
function trendScore_(t, metric, win) {
  const base = Number(t[metric]) || 0;
  if (win === "all" || !win) return base;
  const days = win === "today" ? 1 : win === "week" ? 7 : 30;
  const s = statSum_("t:" + t.track_id, days, 0);
  const field = metric === "favorites" ? "entries" : metric;
  return base * 0.3 + (Number(s[field]) || 0) * 0.7;
}
function searchTracks_(q) {
  const qTokens = tokens_(q);
  if (!qTokens.length) return [];
  const scored = [];
  publishedTracks_().forEach(function (t) {
    const hay = tokens_([t.title, t.artists, t.remixer_name, t.genre, t.tags, t.description].join(" "));
    const s = score_(hay, qTokens);
    if (s.matched > 0) scored.push({ t: t, score: s.score + (s.all ? 5 : 0) });
  });
  scored.sort(function (a, b) { return b.score - a.score; });
  return scored.map(function (x) { return x.t; });
}

// ───────────────────────────── favorites ─────────────────────────────
function isFav_(userId, trackId) { return !!row_(T.FAVORITES, String(userId) + "|" + String(trackId)); }
function toggleFav_(userId, trackId) {
  const key = String(userId) + "|" + String(trackId);
  if (row_(T.FAVORITES, key)) {
    del_(T.FAVORITES, key);
    try { bump_(T.TRACKS, String(trackId), "favorites", -1); } catch (e) {}
    const u = user_(userId);
    if (u) patch_(T.USERS, userId, { favorites_count: Math.max(0, num_(u.favorites_count) - 1) });
    return false;
  }
  put_(T.FAVORITES, { fav_key: key, user_id: String(userId), track_id: String(trackId), created_at: Date.now() });
  try { bump_(T.TRACKS, String(trackId), "favorites", 1); } catch (e) {}
  const u = user_(userId);
  if (u) patch_(T.USERS, userId, { favorites_count: num_(u.favorites_count) + 1 });
  return true;
}
function favoritesOf_(userId) {
  return rows_(T.FAVORITES).filter(function (f) { return String(f.user_id) === String(userId); })
    .sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); })
    .map(function (f) { return trackById_(f.track_id); })
    .filter(function (t) { return t && !t.deleted_at; });
}

// ───────────────────────────── plays & downloads ─────────────────────────────
function recordPlay_(userId, trackId) {
  const key = String(userId) + "|" + String(trackId);
  const now = Date.now();
  let row = row_(T.PLAYS, key);
  if (row) patch_(T.PLAYS, key, { last_at: now, count: num_(row.count) + 1 });
  else put_(T.PLAYS, { play_key: key, user_id: String(userId), track_id: String(trackId), first_at: now, last_at: now, count: 1 });
  try { bump_(T.TRACKS, String(trackId), "plays", 1); } catch (e) {}
  try { statBump_("t:" + trackId, "plays", 1); } catch (e) {}
  const u = user_(userId);
  if (u) patch_(T.USERS, String(userId), { plays_count: num_(u.plays_count) + 1 });
}
function recordDownload_(userId, trackId) {
  const key = String(userId) + "|" + String(trackId);
  const now = Date.now();
  let row = row_(T.DOWNLOADS, key);
  const first = !row;
  if (row) patch_(T.DOWNLOADS, key, { last_at: now, count: num_(row.count) + 1 });
  else put_(T.DOWNLOADS, { download_key: key, user_id: String(userId), track_id: String(trackId), first_at: now, last_at: now, count: 1 });
  if (first) {
    try { bump_(T.TRACKS, String(trackId), "downloads", 1); } catch (e) {}
    try { statBump_("t:" + trackId, "downloads", 1); } catch (e) {}
    const u = user_(userId);
    if (u) patch_(T.USERS, String(userId), { downloads_count: num_(u.downloads_count) + 1 });
  }
  return first;
}
function downloadHistory_(userId) {
  return rows_(T.DOWNLOADS).filter(function (d) { return String(d.user_id) === String(userId); })
    .sort(function (a, b) { return ms_(b.last_at) - ms_(a.last_at); })
    .map(function (d) { return { track: trackById_(d.track_id), row: d }; })
    .filter(function (x) { return x.track; });
}
function playHistory_(userId) {
  return rows_(T.PLAYS).filter(function (p) { return String(p.user_id) === String(userId); })
    .sort(function (a, b) { return ms_(b.last_at) - ms_(a.last_at); })
    .map(function (p) { return { track: trackById_(p.track_id), row: p }; })
    .filter(function (x) { return x.track; });
}
function shareLink_(t) {
  return "https://t.me/share/url?url=" + encodeURIComponent(botLink_("track_" + t.track_id)) +
    "&text=" + encodeURIComponent("🎧 " + (t.title || ""));
}
/* ═════════════════════════════ 90 — Advertising Engine — placements, scheduling, stats, ad orders ═════════════════════════════ */

// ───────────────────────────── advertisements ─────────────────────────────
// placements: caption (inside channel post) | under_file (message after full file)
//             | download_page (on the track page) | menu (main menu slot)
const AD_PLACEMENTS = [
  ["caption", "کپشن پست کانال"], ["under_file", "زیر فایل موسیقی"],
  ["download_page", "صفحهٔ دریافت"], ["menu", "منوی اصلی"]
];

function adActive_(ad) {
  if (String(ad.active) !== "true") return false;
  const now = Date.now();
  if (ad.start_at && ms_(ad.start_at) > now) return false;
  if (ad.end_at && ms_(ad.end_at) < now) return false;
  return true;
}
function adAppliesTo_(ad, trackId) {
  if (String(ad.scope || "all") === "all") return true;
  if (!trackId) return false;
  return String(ad.track_ids || "").split(",").indexOf(String(trackId)) >= 0;
}
// Active ads for a placement, highest priority first.
function activeAds_(placement, trackId) {
  return rows_(T.ADS).filter(function (a) {
    return String(a.placement) === placement && adActive_(a) && adAppliesTo_(a, trackId);
  }).sort(function (a, b) { return num_(b.priority) - num_(a.priority) || ms_(b.created_at) - ms_(a.created_at); });
}
function adKb_(ad) {
  if (ad.link) return ikb_([[B_(trunc_(ad.title || "📢 اطلاعات بیشتر", 40), "ad:clk:" + ad.ad_id)]]);
  return null;
}
function adBlock_(ad) {
  const lines = ["━━━━━━━━━━━━━━", "📢 <b>" + esc_(ad.title || "تبلیغ") + "</b>"];
  if (ad.text) lines.push(esc_(ad.text));
  if (ad.link) lines.push("🔗 " + esc_(ad.link));
  return lines.join("\n");
}
// Caption ad for a track (used at publish time). Returns "" when none.
function captionAdText_(trackId) {
  const ads = activeAds_("caption", trackId);
  if (!ads.length) return "";
  return ads.map(adBlock_).join("\n\n");
}
function countAdImpression_(ad) {
  try { bump_(T.ADS, ad.ad_id, "impressions", 1); } catch (e) {}
}
function countAdClick_(ad) {
  try { bump_(T.ADS, ad.ad_id, "clicks", 1); } catch (e) {}
}
// The download-page ad shown on the track page (counted once per view).
function downloadPageAd_(trackId) {
  const ads = activeAds_("download_page", trackId);
  return ads.length ? ads[0] : null;
}
// Ad sent as a separate message right after the full file.
function underFileAd_(trackId) {
  const ads = activeAds_("under_file", trackId);
  return ads.length ? ads[0] : null;
}
function sendAdMessage_(userId, ad) {
  if (!ad) return;
  countAdImpression_(ad);
  const kb = adKb_(ad);
  const text = "📢 <b>" + esc_(ad.title || "تبلیغ") + "</b>\n" + (ad.text ? esc_(ad.text) + "\n" : "") +
    (ad.link ? "🔗 " + esc_(ad.link) : "");
  if (ad.media_file_id && String(ad.media_kind) === "photo") sendPhoto_(userId, ad.media_file_id, trunc_(text, 1000), kb);
  else if (ad.media_file_id && String(ad.media_kind) === "video") {
    const p = { chat_id: userId, video: ad.media_file_id, caption: trunc_(text, 1000), parse_mode: "HTML" };
    if (kb) p.reply_markup = kb;
    tg_("sendVideo", p);
  }
  else if (ad.media_file_id && String(ad.media_kind) === "audio") sendAudio_(userId, ad.media_file_id, trunc_(text, 1000), kb);
  else if (ad.media_file_id) sendDoc_(userId, ad.media_file_id, trunc_(text, 1000), kb);
  else sendMsg_(userId, text, kb, { userId: userId });
}
// Main-menu ad slot.
function menuAd_() {
  const ads = activeAds_("menu", "");
  return ads.length ? ads[0] : null;
}
// Landing page for ad deep links (?start=ad_<id>).
function adLanding_(ctx, adId) {
  const ad = row_(T.ADS, String(adId));
  if (!ad || !adActive_(ad)) { showHome_(ctx); return; }
  countAdClick_(ad);
  const lines = ["📢 <b>" + esc_(ad.title || "تبلیغ") + "</b>"];
  if (ad.text) lines.push(esc_(ad.text));
  const kb = [];
  if (ad.link) kb.push([U_("🔗 باز کردن لینک", ad.link)]);
  kb.push([B_("🏠 خانه", "x:home")]);
  render_(ctx, lines.join("\n"), ikb_(kb), ad.media_file_id && String(ad.media_kind) === "photo" ? { photo: ad.media_file_id } : {});
}
function adClickCb_(ctx, adId) {
  const ad = row_(T.ADS, String(adId));
  if (ad) {
    countAdClick_(ad);
    if (ad.link) { answerCbWithUrl_(ctx.cbId, ad.link); return; }
  }
  answerCb_(ctx.cbId, "✅");
}
// Generic click-tracking answer that also opens a URL (Telegram supports url in answerCallbackQuery).
function answerCbWithUrl_(cbId, url) {
  if (!cbId) return;
  const p = { callback_query_id: cbId };
  if (url) p.url = String(url);
  tg_("answerCallbackQuery", p);
}

// ───────────────────────────── ad orders (user → owner) ─────────────────────────────
function orderById_(id) { return row_(T.AD_ORDERS, String(id)); }
function createOrder_(userId, data) {
  const u = user_(userId);
  const id = uid_("AO");
  const now = Date.now();
  const order = put_(T.AD_ORDERS, {
    order_id: id, user_id: String(userId),
    name: String(data.name || (u ? userLabel_(u) : "")),
    tg_username: String(u && u.username ? "@" + u.username : ""),
    type: String(data.type || "text"), text: String(data.text || ""),
    link: String(data.link || ""), media_file_id: String(data.media_file_id || ""),
    suggested_at: String(data.suggested_at || ""), notes: String(data.notes || ""),
    budget: String(data.budget || ""), status: "pending", price: "",
    scheduled_at: "", payment_status: "unpaid", created_at: now, updated_at: now
  });
  notifyOwner_("📩 <b>سفارش تبلیغات جدید</b>\n\n👤 " + esc_(order.name) + " (" + esc_(order.tg_username || order.user_id) + ")\n" +
    "نوع: " + esc_(adTypeLabel_(order.type)) + "\nمتن: " + esc_(trunc_(order.text, 200)) +
    (order.budget ? "\nبودجه: " + esc_(order.budget) : ""),
    ikb_([[B_("🎛 بررسی سفارش", "o:order:" + id)]]));
  return order;
}
function adTypeLabel_(t) {
  const found = AD_TYPES.find(function (x) { return x[0] === t; });
  return found ? found[1] : t;
}
function orderStatusLabel_(s) {
  return { pending: "⏳ در انتظار بررسی", approved: "✅ تأیید شده", rejected: "❌ رد شده",
    published: "📡 منتشر شده", paid: "💰 پرداخت شده" }[String(s)] || s;
}
/* ═════════════════════════════ 100 — User Panel — every listener screen ═════════════════════════════ */

// ───────────────────────────── home ─────────────────────────────
function userHomeKb_() {
  return ikb_([
    [B_("🎧 ریمیکس‌ها", "u:newest"), B_("🔥 پرطرفدارها", "u:trending")],
    [B_("🆕 جدیدترین‌ها", "u:newest"), B_("📚 آرشیو", "u:archive")],
    [B_("🎼 ژانرها", "u:genres"), B_("👑 ریمیکس‌های VIP", "u:vip")],
    [B_("❤️ ذخیره‌شده‌ها", "u:fav"), B_("🔎 جستجو", "u:search")],
    [B_("📢 سفارش تبلیغات", "u:adord"), B_("👤 حساب کاربری", "u:acct")],
    [B_("📩 پشتیبانی", "u:support")]
  ]);
}
function showHome_(ctx) {
  setScreen_(ctx.userId, "u:home");
  const lines = ["🎧 <b>" + esc_(cfg_("BRAND_NAME")) + "</b>", "", esc_(cfg_("WELCOME_TEXT"))];
  const ad = menuAd_();
  const kb = userHomeKb_();
  if (ad) {
    countAdImpression_(ad);
    lines.push("", "━━━━━━━━━━━━━━", "📢 <b>" + esc_(ad.title || "تبلیغ") + "</b>");
    if (ad.text) lines.push(esc_(trunc_(ad.text, 300)));
    kb.inline_keyboard.unshift([B_(trunc_(ad.title || "📢 اطلاعات بیشتر", 40), "ad:clk:" + ad.ad_id)]);
  }
  if (isOwner_(ctx.userId)) kb.inline_keyboard.push([B_("🎛 پنل سازنده", "o:home")]);
  const newest = listTracks_({ mode: "newest" })[0];
  if (newest) lines.push("", "🆕 آخرین اثر: <b>" + esc_(newest.title) + "</b>");
  render_(ctx, lines.join("\n"), kb);
}

// ───────────────────────────── lists ─────────────────────────────
function showTrackList_(ctx, mode, page, extra) {
  extra = extra || {};
  try { cachePut_("listp:" + ctx.userId + ":" + mode, JSON.stringify(extra), 3600); } catch (e) {}
  const list = listTracks_({ mode: mode, metric: extra.metric, window: extra.window, genre: extra.genre });
  const pg = paginate_(list, page || 0, 6);
  const titles = { newest: "🆕 جدیدترین ریمیکس‌ها", trending: "🔥 پرطرفدارترین‌ها", archive: "📚 آرشیو ریمیکس‌ها",
    genre: "🎼 ژانر: " + (extra.genre || ""), vip: "👑 ریمیکس‌های VIP" };
  const lines = ["<b>" + esc_(titles[mode] || "ریمیکس‌ها") + "</b>", ""];
  if (!pg.items.length) lines.push("هنوز اثری ثبت نشده است.");
  pg.items.forEach(function (t, i) {
    lines.push(fa_((pg.page * pg.size + i + 1) + ". ") + trackLine_(t));
    lines.push("");
  });
  const kb = pg.items.map(function (t) { return trackKbRow_(t); });
  if (mode === "trending") {
    kb.unshift(TREND_METRICS.map(function (m) {
      return B_((extra.metric || "downloads") === m[0] ? "✅ " + m[1] : m[1], "u:tm:" + m[0]);
    }));
    kb.unshift(TREND_WINDOWS.map(function (w) {
      return B_((extra.window || "all") === w[0] ? "✅ " + w[1] : w[1], "u:tw:" + w[0]);
    }));
  }
  if (mode === "archive" || mode === "newest") kb.push([B_("🔎 جستجو", "u:search"), B_("🎼 ژانرها", "u:genres")]);
  const pr = pageRow_("u:list:" + mode, pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:list:" + mode);
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showGenres_(ctx, page) {
  const list = genres_();
  const pg = paginate_(list, page || 0, 8);
  const lines = ["<b>🎼 ژانرها</b>", ""];
  const kb = [];
  if (!pg.items.length) lines.push("ژانری ثبت نشده است.");
  pg.items.forEach(function (g) {
    const n = countWhere_(T.TRACKS, "genre", g.name);
    lines.push("• " + esc_(g.name) + " — " + fa_(fmtNum_(n)) + " اثر");
    kb.push([B_("🎼 " + trunc_(g.name, 30), "u:gen:" + g.genre_id)]);
  });
  const pr = pageRow_("u:genres", pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:genres");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showFavorites_(ctx, page) {
  const list = favoritesOf_(ctx.userId);
  const pg = paginate_(list, page || 0, 6);
  const lines = ["<b>❤️ ذخیره‌شده‌های من</b>", ""];
  if (!pg.items.length) lines.push("هنوز اثری ذخیره نکرده‌ای.");
  const kb = pg.items.map(function (t) { return trackKbRow_(t); });
  const pr = pageRow_("u:fav", pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:fav");
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── search ─────────────────────────────
function showSearch_(ctx) {
  setSess_(ctx.userId, "search", {});
  setScreen_(ctx.userId, "u:search");
  render_(ctx, "🔎 <b>جستجو</b>\n\nنام اثر، آرتیست یا ژانر را بنویس:", ikb_([navRow_()]));
}
function runSearch_(ctx, q) {
  if (!rateSearchOk_(ctx.userId)) { toast_(ctx, "کمی صبر کن؛ تعداد جستجوها محدود است.", true); return; }
  clearSess_(ctx.userId);
  const results = searchTracks_(q);
  const lines = ["🔎 نتیجهٔ جستجو برای <b>" + esc_(q) + "</b>:", ""];
  if (!results.length) lines.push("نتیجه‌ای پیدا نشد.");
  const kb = results.slice(0, 8).map(function (t) { return trackKbRow_(t); });
  if (results.length > 8) kb.push([B_("📚 مشاهدهٔ همه در آرشیو", "u:archive")]);
  kb.push([B_("🔎 جستجوی دوباره", "u:search")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:results");
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── track page ─────────────────────────────
function showTrack_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t || t.deleted_at) { reply_(ctx, "این اثر پیدا نشد."); return; }
  if (String(t.access) === "hidden" && !isOwner_(ctx.userId)) { reply_(ctx, "این اثر در دسترس نیست."); return; }
  try { bump_(T.TRACKS, t.track_id, "views", 1); statBump_("t:" + t.track_id, "views", 1); } catch (e) {}
  const lines = [
    "🎧 <b>" + esc_(t.title) + "</b>",
    "",
    "🎤 Artist: " + esc_(t.artists || "—"),
    "🎚 Remixer: " + esc_(t.remixer_name || cfg_("BRAND_NAME")),
    "🎼 Genre: " + esc_(t.genre || "—"),
    t.duration ? "⏱ مدت: " + fa_(fmtDuration_(t.duration)) : ""
  ];
  if (t.description) lines.push("", esc_(t.description));
  lines.push("", "━━━━━━━━━━━━━━",
    "⬇️ دانلود: " + fa_(fmtNum_(t.downloads)) + " · ▶️ پخش: " + fa_(fmtNum_(t.plays)) +
    " · ❤️ پسند: " + fa_(fmtNum_(t.likes)),
    "📅 انتشار: " + fmtDate_(t.published_at || t.created_at));
  const a = accessLabel_(t);
  if (a) lines.push("وضعیت: " + a);
  // download-page ad (impression counted once per open)
  const ad = downloadPageAd_(t.track_id);
  if (ad) {
    countAdImpression_(ad);
    lines.push("", adBlock_(ad));
  }
  const fav = isFav_(ctx.userId, t.track_id);
  const kb = [];
  if (demoFileOf_(t)) kb.push([B_("▶️ پخش دمو", "dl:demo:" + t.track_id)]);
  kb.push([B_("⬇️ دریافت نسخه کامل", "dl:full:" + t.track_id)]);
  kb.push([B_(fav ? "✅ ذخیره شد — برداشتن" : "❤️ ذخیره", "dl:fav:" + t.track_id),
    B_("↗️ اشتراک‌گذاری", "x:share:" + t.track_id)]);
  if (ad && ad.link) kb.push([B_(trunc_(ad.title || "📢 اطلاعات بیشتر", 40), "ad:clk:" + ad.ad_id)]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "t:" + t.track_id);
  render_(ctx, lines.join("\n"), ikb_(kb), coverOf_(t) ? { photo: coverOf_(t) } : {});
}

// ───────────────────────────── download flow (gated) ─────────────────────────────
function downloadFull_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t || t.deleted_at || String(t.status) === "deleted") { toast_(ctx, "این اثر پیدا نشد.", true); return; }
  const full = mainFileOf_(t);
  if (!full) { toast_(ctx, "فایل کامل هنوز آپلود نشده است.", true); return; }
  // gate 1: force join
  if (!fjGate_(ctx, t.track_id, "dl:full:" + t.track_id)) return;
  // gate 2: VIP access
  if (String(t.access) === "vip" && !vipActive_(ctx.userId)) { showVipInfo_(ctx, t.track_id); return; }
  // gate 3: reaction/interaction
  if (!rxGate_(ctx, t.track_id)) return;
  // rate limit
  if (!rateDownloadOk_(ctx.userId)) { toast_(ctx, "سقف دانلود ساعتی تو پر شده؛ کمی بعد دوباره تلاش کن.", true); return; }
  deliverFile_(ctx, t, full);
}
function deliverFile_(ctx, t, full) {
  const caption = "🎧 <b>" + esc_(t.title) + "</b>\n" +
    (t.artists ? "🎤 " + esc_(t.artists) + "\n" : "") +
    (t.remixer_name ? "🎚 " + esc_(t.remixer_name) + "\n" : "") +
    "━━━━━━━━━━━━━━\n" +
    (captionAdText_(t.track_id) ? captionAdText_(t.track_id) + "\n━━━━━━━━━━━━━━\n" : "") +
    "✨ نسخه کامل با کیفیت اصلی";
  const kb = ikb_([[B_("❤️ پسندیدم", "dl:like:" + t.track_id)],
    [B_("↗️ اشتراک‌گذاری", "x:share:" + t.track_id), B_("🏠 خانه", "x:home")]]);
  const o = { userId: ctx.userId, title: t.title, performer: t.artists, duration: Number(t.duration) || Number(full.duration) || 0 };
  const sent = sendTrackFile_(ctx.chatId, full, trunc_(caption, 1000), kb, o);
  if (!sent) {
    // fallback: document
    const d = sendDoc_(ctx.chatId, full.file_id, trunc_(caption, 1000), kb, { userId: ctx.userId });
    if (!d) { toast_(ctx, "ارسال فایل ناموفق بود؛ دوباره تلاش کن.", true); return; }
  }
  const first = recordDownload_(ctx.userId, t.track_id);
  try { putEvent_("download", { user_id: ctx.userId, track_id: t.track_id, source: first ? "first" : "repeat" }); } catch (e) {}
  // ad under the file
  const ad = underFileAd_(t.track_id);
  if (ad) sendAdMessage_(ctx.userId, ad);
}
function playDemo_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t) { toast_(ctx, "پیدا نشد.", true); return; }
  const demo = demoFileOf_(t);
  if (!demo) { toast_(ctx, "دمویی برای این اثر ثبت نشده است.", true); return; }
  if (!fjGate_(ctx, t.track_id, "dl:demo:" + t.track_id)) return;
  const kb = ikb_([[B_("⬇️ دریافت نسخه کامل", "dl:full:" + t.track_id)], navRow_()]);
  const ok = sendAudio_(ctx.chatId, demo.file_id,
    "▶️ <b>" + esc_(t.title) + "</b> — دمو\n" + (t.artists ? "🎤 " + esc_(t.artists) : ""),
    kb, { userId: ctx.userId, title: "Demo — " + t.title, performer: t.artists, duration: Number(demo.duration) || 0 });
  if (ok) {
    recordPlay_(ctx.userId, t.track_id);
    toast_(ctx, "▶️ پخش دمو");
  } else toast_(ctx, "ارسال دمو ناموفق بود.", true);
}
function toggleFavCb_(ctx, trackId) {
  const on = toggleFav_(ctx.userId, trackId);
  toast_(ctx, on ? "❤️ به ذخیره‌شده‌ها اضافه شد" : "از ذخیره‌شده‌ها حذف شد");
  showTrack_(ctx, trackId);
}
function likeCb_(ctx, trackId) {
  try { bump_(T.TRACKS, String(trackId), "likes", 1); statBump_("t:" + trackId, "likes", 1); } catch (e) {}
  toast_(ctx, "❤️ پسندیده شد");
  if (ctx.msg && ctx.messageId) editKb_(ctx.chatId, ctx.messageId, null);
}

// ───────────────────────────── account ─────────────────────────────
function showAccount_(ctx) {
  const u = user_(ctx.userId);
  if (!u) { showHome_(ctx); return; }
  const vip = vipOf_(ctx.userId);
  const dl = downloadHistory_(ctx.userId).length;
  const pl = playHistory_(ctx.userId).length;
  const lines = [
    "<b>👤 حساب کاربری</b>",
    "",
    "🆔 شناسه: <code>" + esc_(u.user_id) + "</code>",
    "📛 نام: " + esc_(userLabel_(u)),
    "📅 عضویت: " + fmtDate_(u.joined_at),
    "⬇️ دانلودها: " + fa_(fmtNum_(dl)) + " · ▶️ پخش‌ها: " + fa_(fmtNum_(pl)),
    "❤️ ذخیره‌شده‌ها: " + fa_(fmtNum_(u.favorites_count)),
    "👑 VIP: " + (vip ? "فعال تا " + fmtDate_(vip.expires_at) : "ندارد"),
    "🔗 کد دعوت: <code>" + esc_(u.ref_code || "—") + "</code>",
    "👥 دعوت‌شده‌ها: " + fa_(fmtNum_(countWhere_(T.USERS, "invited_by", u.ref_code || "__none__"))),
    "⛔️ وضعیت: " + (blocked_(u) ? "مسدود" : "فعال")
  ];
  const kb = [
    [B_("⬇️ تاریخچهٔ دانلود", "u:hist_dl"), B_("▶️ تاریخچهٔ پخش", "u:hist_pl")],
    [B_("🔔 تنظیمات اعلان", "u:notif")],
    [B_("👑 وضعیت VIP", "u:vipinfo")],
    navRow_()
  ];
  setScreen_(ctx.userId, "u:acct");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showHistory_(ctx, kind, page) {
  const list = kind === "dl" ? downloadHistory_(ctx.userId) : playHistory_(ctx.userId);
  const pg = paginate_(list, page || 0, 6);
  const lines = ["<b>" + (kind === "dl" ? "⬇️ تاریخچهٔ دانلود" : "▶️ تاریخچهٔ پخش") + "</b>", ""];
  if (!pg.items.length) lines.push("خالی است.");
  const kb = pg.items.map(function (x) {
    const label = (kind === "dl" ? "⬇️ " : "▶️ ") + trunc_(x.track.title, 30) + " (" + fa_(fmtNum_(x.row.count)) + ")";
    return [B_(label, "t:" + x.track.track_id)];
  });
  const pr = pageRow_("u:hist_" + kind, pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:hist_" + kind);
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showNotifSettings_(ctx) {
  const u = user_(ctx.userId);
  if (!u) return;
  const items = [["notif_release", "🆕 انتشار ریمیکس جدید"], ["notif_vip", "👑 ریمیکس‌های VIP"],
    ["notif_ads", "📢 تبلیغات"], ["notif_owner", "💌 پیام‌های مالک"],
    ["notif_support", "📩 پاسخ پشتیبانی"]];
  const lines = ["<b>🔔 تنظیمات اعلان</b>", "", "روی هر دسته بزن تا روشن/خاموش شود:"];
  const kb = items.map(function (it) {
    const on = String(u[it[0]]) !== "false";
    return [B_((on ? "✅ " : "⛔️ ") + it[1], "u:ntg:" + it[0])];
  });
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:notif");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function toggleNotif_(ctx, key) {
  const u = user_(ctx.userId);
  if (!u || NOTIF_PREF_[key.replace("notif_", "")] === undefined && key.indexOf("notif_") !== 0) return;
  const on = String(u[key]) !== "false";
  patch_(T.USERS, ctx.userId, { [key]: on ? "false" : "true" });
  toast_(ctx, on ? "خاموش شد ⛔️" : "روشن شد ✅");
  showNotifSettings_(ctx);
}

// ───────────────────────────── VIP info ─────────────────────────────
function showVipInfo_(ctx, trackId) {
  const vip = vipOf_(ctx.userId);
  const lines = ["<b>👑 اشتراک VIP</b>", ""];
  if (vip) {
    lines.push("✅ اشتراک فعال است.", "📅 انقضا: " + fmtDate_(vip.expires_at), "⏳ باقی‌مانده: " + remain_(vip.expires_at));
  } else {
    lines.push("اشتراک VIP نداری.", "",
      "با VIP به ریمیکس‌های VIP و امکانات ویژه دسترسی داری.");
    if (cfg_("VIP_PRICE")) lines.push("", "💰 قیمت: " + esc_(cfg_("VIP_PRICE")));
    lines.push("", "برای فعال‌سازی، به پشتیبانی پیام بده:");
    lines.push(botLink_("support"));
  }
  const kb = [];
  if (!vip) kb.push([U_("📩 پشتیبانی", botLink_("support"))]);
  if (trackId) kb.push([B_("🎧 بازگشت به اثر", "t:" + trackId)]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:vipinfo");
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── ad orders (user side) ─────────────────────────────
function showAdOrdersMenu_(ctx) {
  setScreen_(ctx.userId, "u:adord");
  const my = rows_(T.AD_ORDERS).filter(function (o) { return String(o.user_id) === String(ctx.userId); });
  const lines = ["<b>📢 سفارش تبلیغات</b>", "",
    "برای تبلیغ در کانال، سفارش ثبت کن؛ بعد از بررسی و هماهنگی منتشر می‌شود."];
  if (my.length) {
    lines.push("", "<b>سفارش‌های من:</b>");
    my.slice(-5).reverse().forEach(function (o) {
      lines.push("• " + esc_(trunc_(o.text || o.type, 40)) + " — " + orderStatusLabel_(o.status));
    });
  }
  const kb = [
    [B_("➕ ثبت سفارش جدید", "u:onew")],
    [B_("📋 سفارش‌های من", "u:olist")],
    navRow_()
  ];
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showMyOrders_(ctx, page) {
  const list = rows_(T.AD_ORDERS).filter(function (o) { return String(o.user_id) === String(ctx.userId); })
    .sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const pg = paginate_(list, page || 0, 5);
  const lines = ["<b>📋 سفارش‌های من</b>", ""];
  if (!pg.items.length) lines.push("سفارشی ثبت نکرده‌ای.");
  const kb = pg.items.map(function (o) {
    return [B_(trunc_(o.text || adTypeLabel_(o.type), 30) + " · " + orderStatusLabel_(o.status), "u:o:" + o.order_id)];
  });
  const pr = pageRow_("u:olist", pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push([B_("➕ سفارش جدید", "u:onew")]);
  kb.push(navRow_());
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showMyOrder_(ctx, orderId) {
  const o = orderById_(orderId);
  if (!o || String(o.user_id) !== String(ctx.userId)) { toast_(ctx, "سفارش پیدا نشد.", true); return; }
  const lines = ["<b>📢 سفارش " + esc_(trunc_(o.text || o.type, 30)) + "</b>", "",
    "وضعیت: " + orderStatusLabel_(o.status),
    "نوع: " + esc_(adTypeLabel_(o.type)),
    o.text ? "متن: " + esc_(trunc_(o.text, 300)) : "",
    o.link ? "لینک: " + esc_(o.link) : "",
    o.budget ? "بودجه: " + esc_(o.budget) : "",
    o.price ? "قیمت نهایی: " + esc_(o.price) : "",
    o.scheduled_at ? "زمان پیشنهادی: " + esc_(o.suggested_at || o.scheduled_at) : "",
    o.payment_status === "paid" ? "💰 پرداخت: انجام شده" : "",
    "📅 ثبت: " + fmtDate_(o.created_at)].filter(Boolean);
  const kb = [];
  if (String(o.status) === "pending") kb.push([B_("✏️ ویرایش", "u:oedit:" + o.order_id), B_("❌ لغو", "u:odel:" + o.order_id)]);
  kb.push(navRow_());
  render_(ctx, lines.join("\n"), ikb_(kb));
}
// Ad-order wizard states: name → type → text → link → media → suggested time → notes → budget → confirm
function startOrderWizard_(ctx) {
  setSess_(ctx.userId, "ord.name", {});
  render_(ctx, "📢 <b>ثبت سفارش تبلیغات</b>\n\nمرحله ۱/۸ — نام سفارش‌دهنده را بنویس:", ikb_([navRow_()]));
}
function orderWizardNext_(ctx, state, text) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  if (state === "ord.name") { d.name = trunc_(text, 60); setSess_(ctx.userId, "ord.type", d);
    const kb = AD_TYPES.map(function (t) { return [B_(t[1], "u:otype:" + t[0])]; }); kb.push(navRow_());
    render_(ctx, "مرحله ۲/۸ — نوع تبلیغ را انتخاب کن:", ikb_(kb)); return; }
  if (state === "ord.text") { d.text = trunc_(text, 1000); setSess_(ctx.userId, "ord.link", d);
    render_(ctx, "مرحله ۴/۸ — لینک تبلیغ (در صورت ندارد «—» بفرست):", ikb_([navRow_()])); return; }
  if (state === "ord.link") { d.link = text.trim() === "—" ? "" : trunc_(text, 300); setSess_(ctx.userId, "ord.media", d);
    render_(ctx, "مرحله ۵/۸ — تصویر/ویدیو/فایل تبلیغ را بفرست (یا «—»):", ikb_([navRow_()])); return; }
  if (state === "ord.when") { d.suggested_at = trunc_(text, 80); setSess_(ctx.userId, "ord.notes", d);
    render_(ctx, "مرحله ۷/۸ — توضیحات (یا «—»):", ikb_([navRow_()])); return; }
  if (state === "ord.notes") { d.notes = text.trim() === "—" ? "" : trunc_(text, 500); setSess_(ctx.userId, "ord.budget", d);
    render_(ctx, "مرحله ۸/۸ — بودجهٔ پیشنهادی (مثلاً «۵۰۰ هزار تومان» یا «—»):", ikb_([navRow_()])); return; }
  if (state === "ord.budget") {
    d.budget = text.trim() === "—" ? "" : trunc_(text, 80);
    const order = createOrder_(ctx.userId, d);
    clearSess_(ctx.userId);
    render_(ctx, "✅ <b>سفارش ثبت شد.</b>\nکد پیگیری: <code>" + esc_(order.order_id) + "</code>\n\n" +
      "بعد از بررسی، نتیجه از طریق ربات اطلاع داده می‌شود.", ikb_([[B_("🏠 خانه", "x:home"), B_("📋 سفارش‌های من", "u:olist")]]));
    return;
  }
}
function orderTypePick_(ctx, type) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  d.type = type;
  setSess_(ctx.userId, "ord.text", d);
  render_(ctx, "مرحله ۳/۸ — متن تبلیغ را بنویس:", ikb_([navRow_()]));
}
function orderMediaPick_(ctx, m) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  if (m === "skip") d.media_file_id = "";
  setSess_(ctx.userId, "ord.when", d);
  render_(ctx, "مرحله ۶/۸ — زمان پیشنهادی انتشار (مثلاً «فردا ۲۰:» یا «—»):", ikb_([navRow_()]));
}
function orderCancel_(ctx, orderId) {
  const o = orderById_(orderId);
  if (!o || String(o.user_id) !== String(ctx.userId)) return;
  if (String(o.status) !== "pending") { toast_(ctx, "این سفارش قابل لغو نیست.", true); return; }
  patch_(T.AD_ORDERS, orderId, { status: "rejected", updated_at: Date.now() });
  toast_(ctx, "سفارش لغو شد.");
  showMyOrders_(ctx, 0);
}
/* ═════════════════════════════ 110 — Owner Panel — every owner screen ═════════════════════════════ */

// ───────────────────────────── home / dashboard ─────────────────────────────
function ownerHomeKb_() {
  return ikb_([
    [B_("📊 داشبورد", "o:dash"), B_("📡 کانال‌ها", "o:ch")],
    [B_("🎵 ثبت ریمیکس جدید", "o:new"), B_("🎵 آثار من", "o:tracks")],
    [B_("🎼 ژانرها", "o:genres"), B_("📝 قالب پست", "o:tpl")],
    [B_("📢 تبلیغات", "o:ads"), B_("🔐 عضویت اجباری", "o:fj")],
    [B_("👍 تعامل اجباری", "o:rx"), B_("👑 VIP", "o:vip")],
    [B_("📩 سفارش‌ها", "o:orders"), B_("👥 کاربران", "o:users")],
    [B_("🎫 تیکت‌ها", "o:tickets"), B_("📈 آمار", "o:stats")],
    [B_("📨 Forward", "o:bcast"), B_("⚙️ تنظیمات", "o:settings")],
    [B_("📋 لاگ‌ها", "o:logs"), B_("🎧 نمای کاربری", "x:home")]
  ]);
}
function showOwnerHome_(ctx) {
  setScreen_(ctx.userId, "o:home");
  render_(ctx, "🎛 <b>پنل سازنده — " + esc_(cfg_("BRAND_NAME")) + "</b>\n\nمنوی مدیریت:", ownerHomeKb_());
}
function showDashboard_(ctx) {
  const users = rows_(T.USERS);
  const active = users.filter(function (u) { return !blocked_(u); });
  const today = dayKey_(Date.now());
  const newToday = users.filter(function (u) { return dayKey_(u.joined_at) === today; }).length;
  const tracks = rows_(T.TRACKS).filter(function (t) { return !t.deleted_at; });
  const downloads = tracks.reduce(function (s, t) { return s + num_(t.downloads); }, 0);
  const plays = tracks.reduce(function (s, t) { return s + num_(t.plays); }, 0);
  const vipCount = rows_(T.VIP).filter(function (v) { return String(v.status) === "active" && ms_(v.expires_at) > Date.now(); }).length;
  const ticketsOpen = rows_(T.TICKETS).filter(function (t2) { return String(t2.status) === "open"; }).length;
  const adsActive = rows_(T.ADS).filter(adActive_).length;
  const ch = mainChannel_();
  const rights = ch ? botRightsIn_(ch.chat_id) : null;
  const sched = tracks.filter(function (t) { return String(t.status) === "scheduled"; }).length;
  const jobs = rows_(T.BJOBS).filter(function (j) { return String(j.status) === "queued" || String(j.status) === "running"; }).length;
  const recent = rows_(T.ADMIN_LOGS).slice(-6).reverse();
  const lines = [
    "<b>📊 داشبورد</b>",
    "",
    "👥 کل کاربران: " + fa_(fmtNum_(users.length)) + " · فعال: " + fa_(fmtNum_(active.length)),
    "🆕 جدید امروز: " + fa_(fmtNum_(newToday)),
    "🎵 کل ریمیکس‌ها: " + fa_(fmtNum_(tracks.length)) + " · زمان‌بندی‌شده: " + fa_(fmtNum_(sched)),
    "⬇️ دانلودها: " + fa_(fmtNum_(downloads)) + " · ▶️ پخش دمو: " + fa_(fmtNum_(plays)),
    "📡 دنبال‌کنندگان کانال: " + (rights && rights.ok ? fa_(fmtNum_(channelMembers_(ch))) : "—"),
    "👑 VIP فعال: " + fa_(fmtNum_(vipCount)),
    "🎫 تیکت باز: " + fa_(fmtNum_(ticketsOpen)) + " · 📢 تبلیغ فعال: " + fa_(fmtNum_(adsActive)),
    "",
    "📡 کانال انتشار: " + (ch ? esc_(ch.title || ch.chat_id) + (rights && rights.ok ? " ✅" : " ⚠️") : "متصل نیست"),
    "🚀 موتور انتشار: " + (cfgBool_("PUBLISH_ENABLED") ? "فعال ✅" : "غیرفعال ⛔️"),
    "📨 صف Forward: " + fa_(fmtNum_(jobs)) + " کار"
  ];
  if (recent.length) {
    lines.push("", "<b>آخرین فعالیت‌ها:</b>");
    recent.forEach(function (l) { lines.push("• " + esc_(trunc_(l.action, 30)) + " — " + relTime_(l.created_at)); });
  }
  const kb = [
    [B_("🔄 تازه‌سازی", "o:dash"), B_("📡 تست ارسال به کانال", "o:chtest")],
    [B_("🎛 منوی اصلی", "o:home")]
  ];
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function channelMembers_(ch) {
  if (!ch) return 0;
  const ck = "members:" + ch.chat_id;
  const cached = cacheGet_(ck);
  if (cached) return num_(cached);
  const r = tg_("getChatMemberCount", { chat_id: ch.chat_id });
  const n = r.ok ? Number(r.result) : 0;
  if (n) cachePut_(ck, String(n), 3600);
  return n;
}
function mainChannel_() {
  const explicit = String(cfg_("MAIN_CHANNEL_ID") || "").trim();
  if (explicit) {
    const byId = rows_(T.CHANNELS).find(function (c) { return String(c.chat_id) === explicit; });
    if (byId) return byId;
  }
  return rows_(T.CHANNELS).find(function (c) { return String(c.status) === "active" && String(c.role || "publish") === "publish"; }) ||
    rows_(T.CHANNELS).find(function (c) { return String(c.status) === "active"; }) || null;
}

// ───────────────────────────── channels ─────────────────────────────
function showChannels_(ctx) {
  const list = rows_(T.CHANNELS);
  const lines = ["<b>📡 کانال‌های متصل</b>", ""];
  if (!list.length) lines.push("کانالی متصل نشده است.");
  const kb = [];
  list.forEach(function (c) {
    const st = String(c.status) === "active" ? "✅" : "⚠️";
    lines.push(st + " " + esc_(c.title || c.chat_id) + " — نقش: " + esc_(c.role || "publish"));
    kb.push([B_("📡 " + trunc_(c.title || c.chat_id, 30), "o:chv:" + c.channel_id)]);
  });
  kb.push([B_("➕ افزودن کانال", "o:chadd")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:ch");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function startChannelAdd_(ctx) {
  setSess_(ctx.userId, "ch.add", {});
  render_(ctx, "📡 <b>افزودن کانال</b>\n\nربات باید <b>ادمین</b> کانال باشد (ارسال پیام + دیدن اعضا).\n\n" +
    "یکی از این‌ها را بفرست:\n" +
    "• شناسهٔ عددی کانال (Chat ID) مثل <code>-1001234567890</code>\n" +
    "• لینک کانال (<code>t.me/username</code> یا <code>@username</code>)\n" +
    "• لینک دعوت خصوصی (<code>t.me/+…</code>) — بعد ربات را ادمین کن و یک پیام کانال را فوروارد کن",
    ikb_([navRow_()]));
}
function connectChannel_(ctx, input) {
  const raw = String(input || "").trim();
  if (!raw) return;
  let chatId = "";
  if (/^-?\d{4,}$/.test(raw)) chatId = raw;
  else {
    const isInvite = /t\.me\/(?:joinchat\/|\+)/.test(raw);
    const m = raw.match(/(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]+)/) || raw.match(/^@([A-Za-z0-9_]+)/);
    if (isInvite) {
      setSess_(ctx.userId, "ch.wait_forward", { invite: raw });
      render_(ctx, "🔗 لینک دعوت ثبت شد.\n\nحالا:\n۱) ربات را در کانال <b>ادمین</b> کن\n۲) یک پیام از کانال را <b>همین‌جا فوروارد</b> کن تا شناسهٔ کانال را بخوانم.",
        ikb_([navRow_()]));
      return;
    }
    if (m) {
      const uname = m[1];
      if (/^[A-Za-z][A-Za-z0-9_]{3,}$/.test(uname)) {
        const info = getChat_("@" + uname);
        if (info && info.id) chatId = String(info.id);
        else { render_(ctx, "❌ کانال با نام کاربری <code>" + esc_(uname) + "</code> پیدا نشد.\nمطمئن شو ربات به کانال دسترسی دارد، یا Chat ID را بفرست.", ikb_([navRow_()])); return; }
      } else {
        // invite link: ask for a forwarded channel post to learn the chat id
        setSess_(ctx.userId, "ch.wait_forward", { invite: raw });
        render_(ctx, "🔗 لینک دعوت ثبت شد.\n\nحالا:\n۱) ربات را در کانال <b>ادمین</b> کن\n۲) یک پیام از کانال را <b>همین‌جا فوروارد</b> کن تا شناسهٔ کانال را بخوانم.",
          ikb_([navRow_()]));
        return;
      }
    }
  }
  if (!chatId) { toast_(ctx, "ورودی قابل فهم نشد؛ Chat ID یا لینک بفرست.", true); return; }
  finishChannelConnect_(ctx, chatId);
}
function finishChannelConnect_(ctx, chatId, invite) {
  const rights = botRightsIn_(chatId);
  if (!rights.ok) {
    render_(ctx, "❌ اتصال ناموفق:\n<code>" + esc_(rights.error) + "</code>\n\n" +
      "ربات را ادمین کانال کن (ارسال پیام + دیدن اعضا) و دوباره تلاش کن.", ikb_([navRow_()]));
    return;
  }
  const sess = getSess_(ctx.userId);
  const inv = invite || (sess && sess.data && sess.data.invite) || "";
  const existing = rows_(T.CHANNELS).find(function (c) { return String(c.chat_id) === String(chatId); });
  const now = Date.now();
  const ch = existing
    ? patch_(T.CHANNELS, existing.channel_id, { status: "active", can_post: "true", can_check: "true", last_check_at: now, last_error: "", title: rights.title || existing.title })
    : put_(T.CHANNELS, {
        channel_id: uid_("CH"), chat_id: String(chatId), username: rights.username || "",
        title: rights.title || String(chatId), invite_link: inv || "", role: rows_(T.CHANNELS).length ? "extra" : "publish",
        status: "active", can_post: rights.canPost ? "true" : "false", can_check: "true",
        connected_at: now, last_check_at: now, last_error: "", last_post_at: "", meta: "{}"
      });
  clearSess_(ctx.userId);
  logAdmin_(ctx.userId, "channel_connect", String(chatId), rights.title);
  // offer to set as main publish channel
  render_(ctx, "✅ <b>کانال متصل شد:</b> " + esc_(rights.title) + "\n<code>" + esc_(String(chatId)) + "</code>",
    ikb_([[B_("⭐️ تنظیم به‌عنوان کانال اصلی انتشار", "o:chmain:" + ch.channel_id)],
      [B_("📡 مشاهده", "o:chv:" + ch.channel_id), B_("🏠 خانه", "o:home")]]));
}
function showChannelView_(ctx, channelId) {
  const c = row_(T.CHANNELS, String(channelId));
  if (!c) { showChannels_(ctx); return; }
  const rights = botRightsIn_(c.chat_id);
  const isMain = String(cfg_("MAIN_CHANNEL_ID")) === String(c.chat_id);
  const lines = [
    "<b>📡 " + esc_(c.title || c.chat_id) + "</b>",
    "",
    "🆔 Chat ID: <code>" + esc_(c.chat_id) + "</code>",
    (c.username ? "📛 @" + esc_(c.username) : ""),
    "🧩 نقش: " + esc_(c.role || "publish") + (isMain ? " (کانال اصلی)" : ""),
    "✅ وضعیت: " + (rights.ok ? "متصل و سالم" : "⚠️ " + esc_(rights.error)),
    "📤 ارسال: " + (rights.canPost ? "دارد" : "ندارد"),
    "📅 اتصال: " + fmtDate_(c.connected_at),
    c.last_post_at ? "آخرین پست: " + fmtDate_(c.last_post_at) : ""
  ].filter(Boolean);
  const kb = [
    [B_("🧪 تست ارسال پیام", "o:chtest:" + c.channel_id)],
    [B_("⭐️ کانال اصلی انتشار", "o:chmain:" + c.channel_id)],
    [B_("📢 کانال اطلاع‌رسانی", "o:chnotify:" + c.channel_id)],
    [B_("🔌 قطع اتصال", "o:chdel:" + c.channel_id)],
    [B_("📡 بازگشت", "o:ch")]
  ];
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function testChannelPost_(ctx, channelId) {
  const c = channelId ? row_(T.CHANNELS, String(channelId)) : mainChannel_();
  if (!c) { toast_(ctx, "کانالی متصل نیست.", true); return; }
  const r = sendMsg_(c.chat_id, "🧪 <b>تست ارسال ربات</b>\nاین پیام تستی از طرف ربات " + esc_(cfg_("BRAND_NAME")) + " است ✅");
  if (r) { toast_(ctx, "پیام تست ارسال شد ✅"); logAdmin_(ctx.userId, "channel_test", c.chat_id, ""); }
  else toast_(ctx, "ارسال ناموفق؛ دسترسی ربات را بررسی کن.", true);
}
function setMainChannel_(ctx, channelId) {
  const c = row_(T.CHANNELS, String(channelId));
  if (!c) return;
  setCfg_("MAIN_CHANNEL_ID", String(c.chat_id));
  patch_(T.CHANNELS, c.channel_id, { role: "publish" });
  logAdmin_(ctx.userId, "channel_main", c.chat_id, c.title);
  toast_(ctx, "⭐️ کانال اصلی انتشار تنظیم شد");
  showChannelView_(ctx, channelId);
}
function setNotifyChannel_(ctx, channelId) {
  const c = row_(T.CHANNELS, String(channelId));
  if (!c) return;
  setCfg_("NOTIFY_CHANNEL_ID", String(c.chat_id));
  patch_(T.CHANNELS, c.channel_id, { role: "notify" });
  logAdmin_(ctx.userId, "channel_notify", c.chat_id, c.title);
  toast_(ctx, "📢 کانال اطلاع‌رسانی تنظیم شد");
  showChannelView_(ctx, channelId);
}
function disconnectChannel_(ctx, channelId, confirmed) {
  const c = row_(T.CHANNELS, String(channelId));
  if (!c) return;
  if (!confirmed) {
    render_(ctx, "⚠️ اتصال «" + esc_(c.title || c.chat_id) + "» قطع شود؟\nانتشار و اطلاع‌رسانی از این کانال متوقف می‌شود.",
      ikb_([[B_("✅ بله، قطع شود", "o:chdelok:" + c.channel_id), B_("↩️ انصراف", "o:chv:" + c.channel_id)]]));
    return;
  }
  patch_(T.CHANNELS, c.channel_id, { status: "disconnected", can_post: "false" });
  if (String(cfg_("MAIN_CHANNEL_ID")) === String(c.chat_id)) setCfg_("MAIN_CHANNEL_ID", "");
  logAdmin_(ctx.userId, "channel_disconnect", c.chat_id, c.title);
  toast_(ctx, "کانال قطع شد.");
  showChannels_(ctx);
}

// ───────────────────────────── genres ─────────────────────────────
function showGenresAdmin_(ctx) {
  const list = genres_();
  const lines = ["<b>🎼 مدیریت ژانرها</b>", ""];
  const kb = [];
  list.forEach(function (g) {
    lines.push("• " + esc_(g.name));
    kb.push([B_(trunc_(g.name, 25), "o:gv:" + g.genre_id), B_("🗑", "o:gdel:" + g.genre_id)]);
  });
  kb.push([B_("➕ افزودن ژانر", "o:gadd")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:genres");
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── post template ─────────────────────────────
function showTemplate_(ctx) {
  const tpl = cfg_("POST_TEMPLATE");
  const sample = renderTpl_(tpl, templateVars_(sampleTrack_()));
  const lines = ["<b>📝 قالب پست کانال</b>", "",
    "پیش‌نمایش با اطلاعات نمونه:", "", "━━━━━━━━━━━━━━", sample, "━━━━━━━━━━━━━━", "",
    "پلیس‌هولدرها: <code>{TRACK_TITLE} {ARTIST} {REMIXER} {GENRE} {DESCRIPTION} {AD_TEXT} {TAGS}</code>",
    "خط خالی با پلیس‌هولدر خالی حذف می‌شود (مثلاً وقتی تبلیغی فعال نیست)."];
  const kb = [
    [B_("✏️ ویرایش قالب", "o:tpledit"), B_("🔄 بازگشت به پیش‌فرض", "o:tplreset")],
    [B_("🎛 منوی اصلی", "o:home")]
  ];
  setScreen_(ctx.userId, "o:tpl");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function sampleTrack_() {
  return { title: "نمونه ریمیکس", artists: "Artist Name", remixer_name: cfg_("BRAND_NAME"),
    genre: "Trap", description: "توضیح نمونه", tags: "Remix PersianRemix" };
}
function templateVars_(t, adText) {
  return {
    TRACK_TITLE: esc_(t.title || ""), ARTIST: esc_(t.artists || ""), REMIXER: esc_(t.remixer_name || ""),
    GENRE: esc_(t.genre || ""), DESCRIPTION: esc_(t.description || ""),
    AD_TEXT: adText ? esc_(adText) : "", TAGS: esc_(t.tags || "")
  };
}

// ───────────────────────────── ads (owner) ─────────────────────────────
function showAds_(ctx) {
  const list = rows_(T.ADS).sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const lines = ["<b>📢 مدیریت تبلیغات</b>", "", list.length ? "" : "تبلیغی ثبت نشده است."];
  const kb = [];
  list.slice(0, 8).forEach(function (a) {
    const on = adActive_(a);
    lines.push((on ? "✅ " : "⛔️ ") + esc_(a.title || a.ad_id) + " — " + esc_(a.placement) +
      " · 👁 " + fa_(fmtNum_(a.impressions)) + " · 👆 " + fa_(fmtNum_(a.clicks)));
    kb.push([B_(trunc_(a.title || a.ad_id, 28), "o:adv:" + a.ad_id)]);
  });
  kb.push([B_("➕ تبلیغ جدید", "o:adnew")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:ads");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showAdView_(ctx, adId) {
  const a = row_(T.ADS, String(adId));
  if (!a) { showAds_(ctx); return; }
  const lines = ["<b>📢 " + esc_(a.title || a.ad_id) + "</b>", "",
    "اجرا: " + (adActive_(a) ? "فعال ✅" : "غیرفعال ⛔️"),
    "جایگاه: " + esc_(a.placement) + " (" + esc_(positionLabel_(a.position)) + ")",
    "اولویت: " + fa_(fmtNum_(a.priority)),
    "دامنه: " + (String(a.scope) === "all" ? "همهٔ آثار" : "آثار منتخب"),
    a.start_at ? "شروع: " + fmtDate_(a.start_at) : "شروع: فوری",
    a.end_at ? "پایان: " + fmtDate_(a.end_at) : "پایان: نامحدود",
    "👁 نمایش: " + fa_(fmtNum_(a.impressions)) + " · 👆 کلیک: " + fa_(fmtNum_(a.clicks)),
    "", "متن:", esc_(trunc_(a.text, 400)),
    a.link ? "🔗 " + esc_(a.link) : ""].filter(Boolean);
  const kb = [
    [B_(a.active === "true" ? "⛔️ غیرفعال‌سازی" : "✅ فعال‌سازی", "o:adtg:" + a.ad_id)],
    [B_("🗑 حذف", "o:addel:" + a.ad_id)],
    [B_("📢 بازگشت", "o:ads")]
  ];
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function positionLabel_(p) { return { top: "بالای کپشن", bottom: "پایین کپشن" }[String(p || "bottom")] || p; }
function startAdWizard_(ctx) {
  setSess_(ctx.userId, "ad.title", { placement: "caption", position: "bottom", active: "true", priority: "5", scope: "all" });
  render_(ctx, "➕ <b>تبلیغ جدید</b>\n\nمرحله ۱/۶ — عنوان تبلیغ را بنویس:", ikb_([navRow_()]));
}
function adWizardNext_(ctx, state, text) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  if (state === "ad.title") { d.title = trunc_(text, 80); setSess_(ctx.userId, "ad.text", d);
    const kb = AD_PLACEMENTS.map(function (p) { return [B_(p[1], "o:adpl:" + p[0])]; }); kb.push(navRow_());
    render_(ctx, "مرحله ۲/۶ — جایگاه تبلیغ:", ikb_(kb)); return; }
  if (state === "ad.text") { d.text = trunc_(text, 1500); setSess_(ctx.userId, "ad.link", d);
    render_(ctx, "مرحله ۴/۶ — لینک (یا «—»):", ikb_([navRow_()])); return; }
  if (state === "ad.link") { d.link = text.trim() === "—" ? "" : trunc_(text, 300); setSess_(ctx.userId, "ad.media", d);
    render_(ctx, "مرحله ۵/۶ — تصویر/ویدیو/فایل (یا «—»):", ikb_([navRow_()])); return; }
  if (state === "ad.media") { if (text && text.trim() === "—") { adMediaPick_(ctx, "skip"); return; }
    toast_(ctx, "عکس/ویدیو/فایل بفرست یا «—» بزن.", true); return; }
  if (state === "ad.schedule") { d.schedule = text.trim() === "—" ? "" : trunc_(text, 80); setSess_(ctx.userId, "ad.active", d);
    const kb = [[B_("✅ فعال", "o:adon:1"), B_("⛔️ غیرفعال", "o:adon:0")], [B_("🎛 انصراف", "x:home")]];
    render_(ctx, "مرحله ۶/۶ — وضعیت اولیه:", ikb_(kb)); return; }
}
function adPlacementPick_(ctx, placement) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  d.placement = placement;
  if (placement === "caption") {
    setSess_(ctx.userId, "ad.text", d);
    const kb = [[B_("🔝 بالای کپشن", "o:adpos:top"), B_("🔚 پایین کپشن", "o:adpos:bottom")], [B_("🎛 انصراف", "x:home")]];
    render_(ctx, "مرحله ۳/۶ — محل نمایش در کپشن:", ikb_(kb));
  } else {
    setSess_(ctx.userId, "ad.text", d);
    render_(ctx, "مرحله ۴/۶ — متن تبلیغ را بنویس:", ikb_([navRow_()]));
  }
}
function adPositionPick_(ctx, position) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  d.position = position;
  setSess_(ctx.userId, "ad.text", d);
  render_(ctx, "مرحله ۴/۶ — متن تبلیغ را بنویس:", ikb_([navRow_()]));
}
function adMediaPick_(ctx, m) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  if (m === "skip") d.media_file_id = "";
  setSess_(ctx.userId, "ad.schedule", d);
  render_(ctx, "مرحله ۵.۵/۶ — زمان اجرا (مثلاً «+3d» یا «—» برای فوری):", ikb_([navRow_()]));
}
function adActivePick_(ctx, on) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  d.active = on ? "true" : "false";
  const ad = put_(T.ADS, {
    ad_id: uid_("AD"), placement: String(d.placement || "caption"), title: String(d.title || ""),
    text: String(d.text || ""), link: String(d.link || ""), media_file_id: String(d.media_file_id || ""),
    media_kind: String(d.media_kind || ""), position: String(d.position || "bottom"),
    start_at: d.schedule ? String(parseWhen_(d.schedule) || "") : "",
    end_at: "", active: String(d.active), priority: "5", scope: "all", track_ids: "",
    impressions: 0, clicks: 0, created_at: Date.now(), updated_at: Date.now()
  });
  clearSess_(ctx.userId);
  logAdmin_(ctx.userId, "ad_create", ad.ad_id, ad.title);
  render_(ctx, "✅ تبلیغ ثبت شد.", ikb_([[B_("📢 مشاهده", "o:adv:" + ad.ad_id), B_("🏠 خانه", "o:home")]]));
}

// ───────────────────────────── force-join (owner) ─────────────────────────────
function showFjAdmin_(ctx) {
  const list = rows_(T.FORCE_JOIN);
  const lines = ["<b>🔐 کانال‌های عضویت اجباری</b>", "",
    "قبل از دریافت فایل کامل، کاربر باید در این کانال‌ها عضو باشد.", ""];
  const kb = [];
  if (!list.length) lines.push("کانالی ثبت نشده است.");
  list.forEach(function (r) {
    lines.push((bool_(r.active) ? "✅ " : "⛔️ ") + esc_(r.title || r.chat_id) +
      (String(r.scope) === "track" ? " · آثار منتخب" : ""));
    kb.push([B_(trunc_(r.title || r.chat_id, 25), "o:fv:" + r.fj_id),
      B_(bool_(r.active) ? "⛔️" : "✅", "o:ftg:" + r.fj_id),
      B_("🗑", "o:fdel:" + r.fj_id)]);
  });
  kb.push([B_("➕ افزودن کانال", "o:fadd")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:fj");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function startFjAdd_(ctx) {
  setSess_(ctx.userId, "fj.add", {});
  render_(ctx, "🔐 <b>افزودن کانال عضویت اجباری</b>\n\nChat ID یا لینک کانال را بفرست (ربات باید ادمین و دیدن اعضا داشته باشد):",
    ikb_([navRow_()]));
}
function addFjRule_(ctx, input) {
  const raw = String(input || "").trim();
  let chatId = raw;
  if (/t\.me\/(?:joinchat\/|\+)/.test(raw)) {
    toast_(ctx, "برای لینک دعوت خصوصی، ابتدا ربات را ادمین کن و یک پیام کانال را فوروارد کن تا شناسه ثبت شود.", true);
    return;
  }
  const m = raw.match(/(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]+)/) || raw.match(/^@([A-Za-z0-9_]+)/);
  if (m && !/^-?\d+$/.test(raw)) {
    const info = getChat_("@" + m[1]);
    if (info && info.id) chatId = String(info.id);
  }
  if (!/^-?\d{4,}$/.test(String(chatId)) && !/^@/.test(String(chatId))) {
    toast_(ctx, "ورودی قابل فهم نشد؛ Chat ID یا لینک بفرست.", true); return;
  }
  const rights = botRightsIn_(chatId);
  const id = uid_("FJ");
  const now = Date.now();
  put_(T.FORCE_JOIN, {
    fj_id: id, chat_id: String(chatId), title: rights.title || String(chatId),
    invite_link: "", active: "true", sort: rows_(T.FORCE_JOIN).length + 1,
    scope: "all", track_ids: "", last_check_at: now,
    last_error: rights.ok ? "" : rights.error, created_at: now, updated_at: now
  });
  clearSess_(ctx.userId);
  logAdmin_(ctx.userId, "fj_add", String(chatId), rights.title);
  render_(ctx, (rights.ok ? "✅" : "⚠️") + " کانال به عضویت اجباری اضافه شد: <b>" + esc_(rights.title || chatId) + "</b>" +
    (rights.ok ? "" : "\n⚠️ " + esc_(rights.error)),
    ikb_([[B_("🔐 بازگشت", "o:fj"), B_("🏠 خانه", "o:home")]]));
}

// ───────────────────────────── reaction gate (owner) ─────────────────────────────
function showReactionAdmin_(ctx) {
  const on = cfgBool_("REACTION_ENABLED");
  const lines = [
    "<b>👍 تعامل اجباری (ری‌اکشن)</b>", "",
    "وضعیت: " + (on ? "فعال ✅" : "غیرفعال ⛔️"), "",
    "متن:", esc_(cfg_("REACTION_TEXT")), "",
    "ایموجی‌ها: " + esc_(cfg_("REACTION_EMOJIS")), "",
    "نکته: تلگرام ری‌اکشن واقعی کاربران روی پست کانال را قابل تأیید نمی‌داند؛",
    "بنابراین تعامل داخل خود ربات با دکمهٔ ایموجی ثبت می‌شود."
  ];
  const kb = [
    [B_(on ? "⛔️ غیرفعال‌سازی" : "✅ فعال‌سازی", "o:rxtg")],
    [B_("✏️ متن", "o:rxtext"), B_("✏️ ایموجی‌ها", "o:rxemo")],
    navRow_()
  ];
  setScreen_(ctx.userId, "o:rx");
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── VIP (owner) ─────────────────────────────
function showVipAdmin_(ctx) {
  const list = rows_(T.VIP).sort(function (a, b) { return ms_(b.expires_at) - ms_(a.expires_at); });
  const lines = ["<b>👑 مدیریت VIP</b>", "",
    "گزینه‌ها: " + esc_(cfg_("VIP_DAYS_OPTIONS")) + " روز",
    cfg_("VIP_PRICE") ? "قیمت: " + esc_(cfg_("VIP_PRICE")) : "", ""];
  const active = list.filter(function (v) { return String(v.status) === "active" && ms_(v.expires_at) > Date.now(); });
  if (!active.length) lines.push("کاربر VIP فعالی نیست.");
  active.slice(0, 8).forEach(function (v) {
    const u = user_(v.user_id);
    lines.push("👑 " + esc_(userLabel_(u)) + " — تا " + fmtDate_(v.expires_at));
  });
  const kb = [
    [B_("➕ فعال‌سازی VIP برای کاربر", "o:vgive")],
    [B_("📋 همهٔ اشتراک‌ها", "o:vlist")],
    [B_("⚙️ قیمت/مدت", "o:vset")],
    navRow_()
  ];
  setScreen_(ctx.userId, "o:vip");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function startVipGive_(ctx) {
  setSess_(ctx.userId, "vip.user", {});
  render_(ctx, "👑 شناسهٔ عددی کاربر یا @username را بفرست:", ikb_([navRow_()]));
}

// ───────────────────────────── orders (owner) ─────────────────────────────
function showOrders_(ctx, status) {
  status = status || "pending";
  const list = rows_(T.AD_ORDERS).filter(function (o) { return String(o.status) === status; })
    .sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const lines = ["<b>📩 سفارش‌های تبلیغات — " + esc_(orderStatusLabel_(status)) + "</b>", ""];
  if (!list.length) lines.push("سفارشی نیست.");
  const kb = list.slice(0, 8).map(function (o) {
    return [B_(trunc_(o.name, 15) + ": " + trunc_(o.text || o.type, 25), "o:order:" + o.order_id)];
  });
  kb.push([B_("⏳ در انتظار", "o:orders:pending"), B_("✅ تأییدشده", "o:orders:approved")]);
  kb.push([B_("📡 منتشرشده", "o:orders:published"), B_("❌ ردشده", "o:orders:rejected")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:orders");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showOrderAdmin_(ctx, orderId) {
  const o = orderById_(orderId);
  if (!o) { showOrders_(ctx, "pending"); return; }
  const u = user_(o.user_id);
  const lines = ["<b>📩 سفارش " + esc_(o.order_id) + "</b>", "",
    "👤 " + esc_(o.name) + " — " + esc_(o.tg_username || o.user_id),
    "نوع: " + esc_(adTypeLabel_(o.type)),
    "وضعیت: " + orderStatusLabel_(o.status) + " · پرداخت: " + (o.payment_status === "paid" ? "پرداخت شده 💰" : "پرداخت نشده"),
    "", "متن: " + esc_(trunc_(o.text, 500)),
    o.link ? "🔗 " + esc_(o.link) : "",
    o.suggested_at ? "زمان پیشنهادی: " + esc_(o.suggested_at) : "",
    o.budget ? "بودجه: " + esc_(o.budget) : "",
    o.notes ? "توضیحات: " + esc_(trunc_(o.notes, 300)) : "",
    o.price ? "💰 قیمت: " + esc_(o.price) : "",
    "📅 ثبت: " + fmtDate_(o.created_at)].filter(Boolean);
  const kb = [];
  if (String(o.status) === "pending") {
    kb.push([B_("✅ تأیید", "o:oarder:" + o.order_id + ":approve"), B_("❌ رد", "o:oarder:" + o.order_id + ":reject")]);
    kb.push([B_("💰 ثبت قیمت/زمان", "o:oprice:" + o.order_id)]);
  }
  if (String(o.status) === "approved") {
    kb.push([B_(o.payment_status === "paid" ? "✅ پرداخت شد" : "💰 ثبت پرداخت", "o:opay:" + o.order_id)]);
    kb.push([B_("📡 انتشار", "o:opub:" + o.order_id)]);
  }
  if (o.media_file_id) kb.push([B_("📎 مشاهدهٔ فایل", "o:oopen:" + o.order_id)]);
  kb.push([B_("↩️ بازگشت", "o:orders:" + String(o.status))]);
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── users (owner) ─────────────────────────────
function showUsers_(ctx, page) {
  const list = rows_(T.USERS).sort(function (a, b) { return ms_(b.joined_at) - ms_(a.joined_at); });
  const pg = paginate_(list, page || 0, 8);
  const lines = ["<b>👥 کاربران</b> — " + fa_(fmtNum_(list.length)) + " نفر", ""];
  const kb = pg.items.map(function (u) {
    return [B_((blocked_(u) ? "⛔️ " : "") + trunc_(userLabel_(u), 24) + " · ⬇" + fa_(fmtNum_(u.downloads_count)), "o:uv:" + u.user_id)];
  });
  const pr = pageRow_("o:users", pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push([B_("🔎 جستجوی کاربر", "o:usearch")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:users");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showUserAdmin_(ctx, userId) {
  const u = user_(userId);
  if (!u) { toast_(ctx, "کاربر پیدا نشد.", true); return; }
  const vip = vipOf_(u.user_id);
  const lines = ["<b>👤 " + esc_(userLabel_(u)) + "</b>", "",
    "🆔 <code>" + esc_(u.user_id) + "</code>",
    "📅 عضویت: " + fmtDate_(u.joined_at),
    "آخرین فعالیت: " + relTime_(u.last_seen_at),
    "⬇️ دانلود: " + fa_(fmtNum_(u.downloads_count)) + " · ▶️ پخش: " + fa_(fmtNum_(u.plays_count)),
    "❤️ ذخیره: " + fa_(fmtNum_(u.favorites_count)),
    "👑 VIP: " + (vip ? "تا " + fmtDate_(vip.expires_at) : "ندارد"),
    "⛔️ وضعیت: " + (blocked_(u) ? "مسدود (" + esc_(u.blocked_reason || "") + ")" : "فعال"),
    "🔗 کد دعوت: <code>" + esc_(u.ref_code || "—") + "</code>"].filter(Boolean);
  const kb = [
    [B_(blocked_(u) ? "✅ رفع مسدودی" : "⛔️ مسدودسازی", "o:ublk:" + u.user_id)],
    [B_("👑 فعال‌سازی VIP", "o:uvip:" + u.user_id)],
    [B_("💌 ارسال پیام", "o:umsg:" + u.user_id)],
    [B_("↩️ بازگشت", "o:users")]
  ];
  render_(ctx, lines.join("\n"), ikb_(kb));
}

// ───────────────────────────── tickets (owner) ─────────────────────────────
function showTicketsAdmin_(ctx, status) {
  status = status || "open";
  const list = rows_(T.TICKETS).filter(function (t) { return String(t.status) === status; })
    .sort(function (a, b) { return ms_(b.updated_at) - ms_(a.updated_at); });
  const lines = ["<b>🎫 تیکت‌ها — " + esc_(ticketStatusLabel_(status)) + "</b>", ""];
  if (!list.length) lines.push("تیکتی نیست.");
  const kb = list.slice(0, 8).map(function (t) {
    const u = user_(t.user_id);
    return [B_(t.code + " · " + trunc_(userLabel_(u), 15) + " · " + trunc_(t.subject, 18), "o:tk:" + t.ticket_id)];
  });
  kb.push([B_("⏳ باز", "o:tickets:open"), B_("✅ پاسخ‌داده", "o:tickets:answered")]);
  kb.push([B_("🔒 بسته", "o:tickets:closed")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:tickets");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function ticketStatusLabel_(s) { return { open: "باز", answered: "پاسخ‌داده", closed: "بسته" }[String(s)] || s; }

// ───────────────────────────── stats / settings / logs (owner) ─────────────────────────────
function showStats_(ctx) {
  const tracks = rows_(T.TRACKS).filter(function (t) { return !t.deleted_at; });
  const dl7 = statSum_("g", 7, 0);
  const lines = ["<b>📈 آمار و گزارش‌ها</b>", "",
    "<b>ریمیکس‌ها:</b>",
    "⬇️ کل دانلود: " + fa_(fmtNum_(tracks.reduce(function (s, t) { return s + num_(t.downloads); }, 0))) +
      " · یکتا: " + fa_(fmtNum_(rows_(T.DOWNLOADS).length)),
    "▶️ پخش دمو: " + fa_(fmtNum_(tracks.reduce(function (s, t) { return s + num_(t.plays); }, 0))),
    "❤️ پسند: " + fa_(fmtNum_(tracks.reduce(function (s, t) { return s + num_(t.likes); }, 0))),
    "🗓 دانلود ۷ روز اخیر: " + fa_(fmtNum_(dl7.downloads)),
    "",
    "<b>کاربران:</b>",
    "کل: " + fa_(fmtNum_(rows_(T.USERS).length)) +
      " · فعال: " + fa_(fmtNum_(activeUsers_().length)) +
      " · VIP: " + fa_(fmtNum_(rows_(T.VIP).filter(function (v) { return String(v.status) === "active" && ms_(v.expires_at) > Date.now(); }).length)),
    "",
    "<b>تبلیغات:</b>"];
  const ads = rows_(T.ADS);
  lines.push("👁 نمایش: " + fa_(fmtNum_(ads.reduce(function (s, a) { return s + num_(a.impressions); }, 0))) +
    " · 👆 کلیک: " + fa_(fmtNum_(ads.reduce(function (s, a) { return s + num_(a.clicks); }, 0))) +
    " · 📩 سفارش‌ها: " + fa_(fmtNum_(rows_(T.AD_ORDERS).length)));
  lines.push("", "<b>ارسال همگانی (Forward):</b>");
  const jobs = rows_(T.BJOBS);
  if (!jobs.length) lines.push("کاری ثبت نشده است.");
  jobs.slice(-5).reverse().forEach(function (j) {
    lines.push("• " + (j.track_id ? "🎵 " + esc_(String(j.track_id)) : "💬 پیام متنی") +
      " — " + fa_(fmtNum_(j.sent)) + "✅ / " + fa_(fmtNum_(j.failed)) + "❌ / " + fa_(fmtNum_(j.blocked)) + "🚫 · " + esc_(j.status));
  });
  const kb = [
    [B_("⬇️ آمار روزانهٔ دانلود", "o:sdaily")],
    [B_("🔄 تازه‌سازی", "o:stats"), B_("🎛 منوی اصلی", "o:home")]
  ];
  setScreen_(ctx.userId, "o:stats");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
const OWNER_SETTINGS_KEYS = [
  ["WELCOME_TEXT", "متن خوش‌آمدگویی"], ["POST_BUTTON_TEXT", "متن دکمهٔ پست"],
  ["FORCE_JOIN_TEXT", "متن عضویت اجباری"], ["REACTION_TEXT", "متن تعامل اجباری"],
  ["REACTION_EMOJIS", "ایموجی‌های تعامل"], ["VIP_DAYS_OPTIONS", "مدت‌های VIP (روز)"],
  ["VIP_PRICE", "قیمت VIP"], ["SUPPORT_TEXT", "متن پشتیبانی"],
  ["BROADCAST_BATCH", "حجم هر دسته Forward"], ["RATE_DOWNLOADS_PER_HOUR", "سقف دانلود ساعتی"],
  ["RATE_SEARCH_PER_MIN", "سقف جستجو در دقیقه"], ["AUTO_DEMO_ENABLED", "دموی خودکار (true/false)"]
];
function showSettings_(ctx) {
  const lines = ["<b>⚙️ تنظیمات</b>", ""];
  const kb = [];
  OWNER_SETTINGS_KEYS.forEach(function (k) {
    const v = cfg_(k[0]);
    lines.push("• <b>" + esc_(k[1]) + "</b>: " + esc_(trunc_(v || "—", 40)));
    kb.push([B_("✏️ " + k[1], "o:set:" + k[0])]);
  });
  kb.push([B_(cfgBool_("MAINTENANCE_MODE") ? "🟢 خروج از حالت تعمیرات" : "🛠 حالت تعمیرات", "o:maint")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:settings");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showLogs_(ctx) {
  const logs = rows_(T.ADMIN_LOGS).slice(-10).reverse();
  const errs = rows_(T.ERROR_LOG).slice(-5).reverse();
  const lines = ["<b>📋 لاگ‌ها</b>", "", "<b>عملیات مالک:</b>"];
  if (!logs.length) lines.push("خالی.");
  logs.forEach(function (l) { lines.push("• " + esc_(l.actor_id) + " · " + esc_(trunc_(l.action, 30)) + " · " + relTime_(l.created_at)); });
  if (errs.length) {
    lines.push("", "<b>خطاهای اخیر:</b>");
    errs.forEach(function (e) { lines.push("• " + esc_(trunc_(e.where, 20)) + ": " + esc_(trunc_(e.message, 80))); });
  }
  const kb = [
    [B_("🧹 پاک‌سازی لاگ‌ها", "o:logclean")],
    [B_("↩️ بازگشت", "o:home")]
  ];
  setScreen_(ctx.userId, "o:logs");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showDailyStats_(ctx) {
  const lines = ["<b>🗓 آمار ۱۴ روز اخیر</b>", ""];
  for (let i = 0; i < 14; i++) {
    const s = statSum_("g", 1, i);
    const d = dayKey_(Date.now() - i * 86400000);
    lines.push(fa_(d.slice(5)) + " — ⬇️ " + fa_(fmtNum_(s.downloads)) + " · ▶️ " + fa_(fmtNum_(s.plays)) +
      " · 👥 " + fa_(fmtNum_(s.new_users)));
  }
  render_(ctx, lines.join("\n"), ikb_([B_("📈 بازگشت", "o:stats")]));
}
/* ═════════════════════════════ 115 — Owner Panel — track registration wizard (14 steps) ═════════════════════════════ */

// Steps: full file → demo (or auto-cut) → cover → title → artists → remixer → genre →
//        description → duration → VIP/public → publish time → ad text → preview → confirm.
// Every step accepts text/media input and has a ❌ cancel; drafts live in the session.
function startTrackWizard_(ctx) {
  if (!mainChannel_()) {
    render_(ctx, "⚠️ اول یک کانال انتشار متصل کن:", ikb_([[B_("📡 افزودن کانال", "o:chadd")], [B_("🎛 منوی اصلی", "o:home")]]));
    return;
  }
  setSess_(ctx.userId, "w.full", { step: 1 });
  render_(ctx, "🎵 <b>ثبت ریمیکس جدید</b> — مرحله ۱/۱۴\n\n" +
    "🎧 <b>فایل کامل موسیقی</b> را بفرست (Audio یا Document صوتی):",
    ikb_([navRow_()]));
}
function wizardCancel_(ctx) {
  clearSess_(ctx.userId);
  render_(ctx, "❌ ثبت ریمیکس لغو شد.", ikb_([[B_("🎛 منوی اصلی", "o:home")]]));
}
function wizardDraft_(ctx, patch) {
  const sess = getSess_(ctx.userId) || { state: "", data: {} };
  const d = Object.assign({}, sess.data || {}, patch || {});
  setSess_(ctx.userId, sess.state || "w.full", d, 86400);
  return d;
}
function wizardAsk_(ctx, state, text) {
  setSess_(ctx.userId, state, (getSess_(ctx.userId) || {}).data || {}, 86400);
  render_(ctx, text, ikb_(wizardKb_(state)));
}
function wizardKb_(state) {
  if (state === "w.demo") return [[B_("✂️ ساخت خودکار دمو", "w:autodemo"), B_("⏭ رد شدن", "w:skipdemo")], [B_("❌ لغو", "w:cancel")]];
  if (state === "w.genre") {
    const rows = [];
    const gs = genres_();
    for (let i = 0; i < gs.length; i += 2) rows.push(gs.slice(i, i + 2).map(function (g) { return B_(g.name, "w:genre:" + g.genre_id); }));
    rows.push([B_("❌ لغو", "w:cancel")]);
    return rows;
  }
  if (state === "w.access") {
    return ACCESS_MODES.map(function (m) { return [B_(m[1], "w:access:" + m[0])]; }).concat([[B_("❌ لغو", "w:cancel")]]);
  }
  if (state === "w.release") {
    return [[B_("🚀 انتشار فوری", "w:rel:now")], [B_("⏳ زمان‌بندی", "w:rel:schedule")], [B_("❌ لغو", "w:cancel")]];
  }
  if (state === "w.preview") {
    return [[B_("✅ تأیید نهایی و انتشار", "w:confirm")], [B_("✏️ ویرایش اطلاعات", "w:edit")], [B_("❌ لغو", "w:cancel")]];
  }
  if (state === "w.edit") {
    return [[B_("عنوان", "w:e:title"), B_("آرتیست", "w:e:artists")], [B_("توضیحات", "w:e:description"), B_("ژانر", "w:genre")],
      [B_("مدت", "w:e:duration"), B_("متن تبلیغاتی", "w:e:ad_text")], [B_("↩️ پیش‌نمایش", "w:preview")], [B_("❌ لغو", "w:cancel")]];
  }
  if (state.indexOf("w.edit:") === 0) return [[B_("↩️ بازگشت به ویرایش", "w:edit")], [B_("❌ لغو", "w:cancel")]];
  return [[B_("❌ لغو", "w:cancel")]];
}
function wizardHandleInput_(ctx, state, text, media) {
  const d = (getSess_(ctx.userId) || {}).data || {};
  if (state === "w.full") {
    const f = audioFromMessage_(ctx.msg);
    if (!f) { toast_(ctx, "این یک فایل صوتی نیست؛ Audio یا Document صوتی بفرست.", true); return; }
    d.full = f;
    d.duration = f.duration || 0;
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.demo", "مرحله ۲/۱۴\n\n🎧 <b>فایل دمو</b> را بفرست، یا با دکمهٔ زیر خودکار از فایل اصلی ساخته شود:");
    return;
  }
  if (state === "w.demo") {
    const f = audioFromMessage_(ctx.msg);
    if (!f) { toast_(ctx, "فایل صوتی بفرست یا «ساخت خودکار»/«رد شدن» را بزن.", true); return; }
    d.demo = f;
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.cover", "مرحله ۳/۱۴\n\n🖼 <b>کاور</b> را بفرست (تصویر):");
    return;
  }
  if (state === "w.cover") {
    const p = photoFromMessage_(ctx.msg);
    if (!p) { toast_(ctx, "یک تصویر بفرست.", true); return; }
    d.cover = p;
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.title", "مرحله ۴/۱۴\n\n✏️ <b>نام ریمیکس</b> را بنویس:");
    return;
  }
  if (state === "w.title") {
    if (!text || !text.trim()) { toast_(ctx, "عنوان خالی است.", true); return; }
    d.title = trunc_(text.trim(), 120);
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.artists", "مرحله ۵/۱۴\n\n🎤 <b>نام خواننده(گان)</b> را بنویس (با «,» جدا کن):");
    return;
  }
  if (state === "w.artists") {
    d.artists = trunc_(text || "", 160);
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.remixer", "مرحله ۶/۱۴\n\n🎚 <b>نام ریمیکسر</b> (پیش‌فرض: " + esc_(cfg_("BRAND_NAME")) + ") — یا نام دیگری بنویس:");
    return;
  }
  if (state === "w.remixer") {
    d.remixer_name = (!text || text.trim() === "—") ? cfg_("BRAND_NAME") : trunc_(text.trim(), 80);
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.genre", "مرحله ۷/۱۴\n\n🎼 <b>ژانر</b> را انتخاب کن:");
    return;
  }
  if (state === "w.description") {
    d.description = trunc_(text || "", 1500);
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.duration", "مرحله ۹/۱۴\n\n⏱ <b>مدت زمان</b> (مثلاً <code>03:25</code> یا ثانیه مثل <code>205</code>" +
      (d.duration ? " — فعلی: " + fa_(fmtDuration_(d.duration)) + "، «—» بزن تا همین بماند" : "") + "):");
    return;
  }
  if (state === "w.duration") {
    if (text && text.trim() !== "—") {
      const t = String(text).trim();
      let sec = 0;
      const m = t.match(/^(\d{1,3}):(\d{1,2})$/);
      if (m) sec = Number(m[1]) * 60 + Number(m[2]);
      else sec = num_(t, 0);
      if (sec > 0) d.duration = sec;
    }
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.access", "مرحله ۱۰/۱۴\n\n👑 <b>نوع دسترسی</b> را انتخاب کن:");
    return;
  }
  if (state === "w.adtext") {
    d.ad_text = text && text.trim() !== "—" ? trunc_(text, 600) : "";
    wizardDraft_(ctx, d);
    render_(ctx, wizardPreviewText_(wizardDraft_(ctx, d)), ikb_(wizardKb_("w.preview")));
    setSess_(ctx.userId, "w.preview", (getSess_(ctx.userId) || {}).data || {}, 86400);
    return;
  }
  if (state === "w.schedule") {
    const when = parseWhen_(text);
    if (!when) { toast_(ctx, "زمان قابل فهم نیست. مثال: <code>+2h</code> یا <code>1405/10/01 20:00</code>", true); return; }
    d.release_at = when;
    wizardDraft_(ctx, d);
    wizardAsk_(ctx, "w.adtext", "مرحله ۱۲/۱۴\n\n📢 <b>متن اختصاصی تبلیغاتی</b> برای پست (یا «—»):");
    return;
  }
  if (state.indexOf("w.edit:") === 0) {
    const field = state.slice(7);
    if (!text || !text.trim()) { toast_(ctx, "مقدار خالی است.", true); return; }
    wizardDraft_(ctx, { [field]: trunc_(text.trim(), 1500) });
    render_(ctx, "✅ ذخیره شد.", ikb_(wizardKb_("w.edit")));
    setSess_(ctx.userId, "w.edit", (getSess_(ctx.userId) || {}).data || {}, 86400);
    return;
  }
  // states that expect a button press (genre/access/release/preview/edit)
  toast_(ctx, "از دکمه‌های زیر استفاده کن یا «❌ لغو» را بزن.", true);
}
function wizardSkipDemo_(ctx) {
  wizardDraft_(ctx, { demo: null });
  wizardAsk_(ctx, "w.cover", "مرحله ۳/۱۴\n\n🖼 <b>کاور</b> را بفرست (تصویر):");
}
function wizardAutoDemo_(ctx) {
  const d = (getSess_(ctx.userId) || {}).data || {};
  if (!d.full) { toast_(ctx, "فایل اصلی ثبت نشده است.", true); return; }
  if (!cfgBool_("AUTO_DEMO_ENABLED")) { toast_(ctx, "دموی خودکار در تنظیمات غیرفعال است.", true); return; }
  toast_(ctx, "✂️ در حال ساخت دمو…");
  try {
    const cut = autoCutFromBytes_(d.full, d.title || "demo");
    if (cut) { d.demo = cut; wizardDraft_(ctx, d); toast_(ctx, "✅ دمو ساخته شد"); }
    else toast_(ctx, "ساخت دمو ممکن نشد؛ فایل دمو را دستی بفرست یا رد کن.", true);
  } catch (e) { logError_("wizardAutoDemo", e); toast_(ctx, "خطا در ساخت دمو.", true); }
  wizardAsk_(ctx, "w.cover", "مرحله ۳/۱۴\n\n🖼 <b>کاور</b> را بفرست (تصویر):");
}
function wizardGenrePick_(ctx, genreId) {
  const g = row_(T.GENRES, String(genreId));
  wizardDraft_(ctx, { genre: g ? g.name : "" });
  wizardAsk_(ctx, "w.description", "مرحله ۸/۱۴\n\n📝 <b>توضیحات</b> (یا «—»):");
}
function wizardAccessPick_(ctx, access) {
  wizardDraft_(ctx, { access: access });
  wizardAsk_(ctx, "w.release", "مرحله ۱۱/۱۴\n\n📅 <b>زمان انتشار</b>:");
}
function wizardReleasePick_(ctx, when) {
  const d = wizardDraft_(ctx, when === "now" ? { release_at: Date.now(), release_mode: "now" } : { release_mode: "schedule" });
  if (when === "now") { wizardAsk_(ctx, "w.adtext", "مرحله ۱۲/۱۴\n\n📢 <b>متن اختصاصی تبلیغاتی</b> برای پست (یا «—»):"); return; }
  setSess_(ctx.userId, "w.schedule", (getSess_(ctx.userId) || {}).data || {}, 86400);
  render_(ctx, "زمان انتشار را بنویس:\n<code>+2h</code> · <code>+30m</code> · <code>+3d</code>\nیا تاریخ: <code>1405/10/01 20:00</code>",
    ikb_([navRow_()]));
}
function wizardPreviewText_(d) {
  const adText = d.ad_text ? d.ad_text : captionAdText_("");
  const body = renderTpl_(cfg_("POST_TEMPLATE"), templateVars_({
    title: d.title, artists: d.artists, remixer_name: d.remixer_name, genre: d.genre,
    description: d.description, tags: "Remix PersianRemix"
  }, adText));
  return "👀 <b>پیش‌نمایش پست</b>\n\n" + cleanCaption_(body) +
    "\n\n━━━━━━━━━━━━━━\n⏱ مدت: " + fa_(fmtDuration_(d.duration)) +
    "\n👑 دسترسی: " + esc_(accessLabel_({ access: d.access })) +
    "\n📅 انتشار: " + (d.release_mode === "schedule" ? fmtDate_(d.release_at) : "فوری") +
    "\n\nدکمهٔ پست: <b>" + esc_(cfg_("POST_BUTTON_TEXT")) + "</b> → لینک اختصاصی اثر";
}
function wizardConfirm_(ctx) {
  const d = (getSess_(ctx.userId) || {}).data || {};
  if (!d.full || !d.title) { toast_(ctx, "اطلاعات ناقص است؛ از اول شروع کن.", true); return; }
  const now = Date.now();
  const trackId = newTrackId_();
  ensureGenre_(d.genre);
  const scheduled = d.release_mode === "schedule" && d.release_at && ms_(d.release_at) > now;
  const t = put_(T.TRACKS, {
    track_id: trackId, title: d.title, artists: d.artists || "", remixer_name: d.remixer_name || cfg_("BRAND_NAME"),
    genre: d.genre || "", description: d.description || "", duration: Number(d.duration) || 0,
    cover_file_id: d.cover ? d.cover.file_id : "", main_file_id: d.full.file_id, demo_file_id: d.demo ? d.demo.file_id : "",
    access: d.access || "public", status: scheduled ? "scheduled" : "draft",
    release_at: d.release_at || now, created_at: now, updated_at: now, published_at: "",
    ad_text: d.ad_text || "", tags: "Remix PersianRemix", channel_id: (mainChannel_() || {}).channel_id || "",
    post_message_id: "", post_chat_id: "", plays: 0, downloads: 0, likes: 0, favorites: 0,
    shares: 0, views: 0, deleted_at: "", meta: "{}"
  });
  putFile_(trackId, "full", d.full);
  if (d.demo) putFile_(trackId, "demo", d.demo);
  if (d.cover) putFile_(trackId, "cover", d.cover);
  clearSess_(ctx.userId);
  logAdmin_(ctx.userId, "track_create", trackId, t.title);
  if (scheduled) {
    render_(ctx, "⏳ <b>ریمیکس زمان‌بندی شد.</b>\n\n🎧 " + esc_(t.title) + "\n📅 انتشار: " + fmtDate_(t.release_at) +
      "\nکد اثر: <code>" + esc_(trackId) + "</code>",
      ikb_([[B_("🎛 منوی اصلی", "o:home"), B_("📋 آثار", "o:tracks")]]));
    return;
  }
  const res = publishTrack_(trackById_(trackId));
  if (res.ok) {
    render_(ctx, "🚀 <b>انتشار انجام شد!</b>\n\n🎧 " + esc_(t.title) + "\nکد اثر: <code>" + esc_(trackId) + "</code>\n\n" +
      "📡 پست در کانال منتشر شد.\n📨 ارسال Forward برای کاربران در صف قرار گرفت.",
      ikb_([[B_("📈 مشاهدهٔ آمار Forward", "o:stats"), B_("🎛 منوی اصلی", "o:home")]]));
  } else {
    render_(ctx, "⚠️ اثر ثبت شد ولی انتشار ناموفق بود:\n<code>" + esc_(res.error || "unknown") + "</code>\n\n" +
      "کد اثر: <code>" + esc_(trackId) + "</code>",
      ikb_([[B_("🔁 تلاش مجدد", "w:retry:" + trackId), B_("🎛 منوی اصلی", "o:home")]]));
  }
}
function wizardRetry_(ctx, trackId) {
  const res = publishTrack_(trackById_(trackId));
  toast_(ctx, res.ok ? "🚀 منتشر شد" : "❌ " + (res.error || "ناموفق"), !res.ok);
  if (res.ok) showTracksAdmin_(ctx, 0);
}
// ───────────────────────────── track list (owner) ─────────────────────────────
function showTracksAdmin_(ctx, page) {
  const list = rows_(T.TRACKS).filter(function (t) { return !t.deleted_at; })
    .sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const pg = paginate_(list, page || 0, 6);
  const lines = ["<b>🎵 ریمیکس‌ها</b> — " + fa_(fmtNum_(list.length)) + " اثر", ""];
  if (!pg.items.length) lines.push("اثری ثبت نشده است.");
  const kb = pg.items.map(function (t) {
    const st = t.status === "published" ? "✅" : t.status === "scheduled" ? "⏳" : "📝";
    return [B_(st + " " + trunc_(t.title, 28) + " · " + fa_(fmtNum_(t.downloads)) + "⬇", "o:tv:" + t.track_id)];
  });
  const pr = pageRow_("o:tracks", pg.page, pg.total);
  if (pr.length) kb.push(pr);
  kb.push([B_("➕ ثبت ریمیکس جدید", "o:new")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "o:tracks");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showTrackAdmin_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t) { showTracksAdmin_(ctx, 0); return; }
  const lines = ["<b>🎵 " + esc_(t.title) + "</b>", "",
    "🆔 کد: <code>" + esc_(t.track_id) + "</code>",
    "🎤 " + esc_(t.artists || "—") + " · 🎚 " + esc_(t.remixer_name || ""),
    "🎼 " + esc_(t.genre || "—") + " · ⏱ " + fa_(fmtDuration_(t.duration)),
    "👑 دسترسی: " + esc_(accessLabel_({ access: t.access }) || "عمومی"),
    "📊 وضعیت: " + esc_(t.status),
    "⬇️ " + fa_(fmtNum_(t.downloads)) + " · ▶️ " + fa_(fmtNum_(t.plays)) + " · ❤️ " + fa_(fmtNum_(t.likes)),
    t.published_at ? "📅 انتشار: " + fmtDate_(t.published_at) : "",
    t.status === "scheduled" ? "⏳ زمان‌بندی: " + fmtDate_(t.release_at) : "",
    "", "🔗 لینک اختصاصی:", botLink_("track_" + t.track_id)].filter(Boolean);
  const kb = [];
  if (t.status !== "published") kb.push([B_("🚀 انتشار الان", "w:retry:" + t.track_id)]);
  if (t.status === "published") kb.push([B_("🔁 انتشار مجدد پست", "w:retry:" + t.track_id)]);
  kb.push([B_("🗑 حذف اثر", "o:tdel:" + t.track_id)]);
  kb.push([B_("↩️ بازگشت", "o:tracks")]);
  render_(ctx, lines.join("\n"), ikb_(kb), coverOf_(t) ? { photo: coverOf_(t) } : {});
}
function deleteTrackAdmin_(ctx, trackId, confirmed) {
  const t = trackById_(trackId);
  if (!t) return;
  if (!confirmed) {
    render_(ctx, "⚠️ اثر «" + esc_(t.title) + "» حذف شود؟\nاین عملیات قابل بازگشت نیست.",
      ikb_([[B_("✅ بله، حذف شود", "o:tdelok:" + track_id_safe_(t)), B_("↩️ انصراف", "o:tv:" + t.track_id)]]));
    return;
  }
  patch_(T.TRACKS, t.track_id, { deleted_at: Date.now(), status: "deleted" });
  logAdmin_(ctx.userId, "track_delete", t.track_id, t.title);
  toast_(ctx, "اثر حذف شد.");
  showTracksAdmin_(ctx, 0);
}
function track_id_safe_(t) { return String(t.track_id); }
/* ═════════════════════════════ 120 — Publishing Engine — channel post, template, deep-link button, queue ═════════════════════════════ */

// Renders the channel caption from the owner's template + active caption ad.
function renderPostCaption_(t) {
  const adText = captionAdText_(t.track_id) || (t.ad_text ? esc_(t.ad_text) : "");
  const body = renderTpl_(cfg_("POST_TEMPLATE"), templateVars_(t, adText));
  return cleanCaption_(body);
}
function postKb_(t) {
  return ikb_([[U_(cfg_("POST_BUTTON_TEXT") || "🎧 دریافت نسخه کامل", botLink_("track_" + t.track_id))]]);
}
// Publishes one track to the main channel. Idempotent per track (TrackPosts row).
// On success stores message ids and queues the forward broadcast (spec §8).
function publishTrack_(t) {
  if (!t) return { ok: false, reason: "no_track" };
  if (!cfgBool_("PUBLISH_ENABLED")) return { ok: false, error: "انتشار در تنظیمات غیرفعال است" };
  const ch = mainChannel_();
  if (!ch) return { ok: false, error: "کانال اصلی انتشار متصل نیست" };
  if (String(ch.status) !== "active") return { ok: false, error: "کانال انتشار غیرفعال است" };
  const rights = botRightsIn_(ch.chat_id);
  if (!rights.ok || !rights.canPost) return { ok: false, error: rights.error || "دسترسی ارسال ندارد" };

  const caption = trunc_(renderPostCaption_(t), 1000);
  const kb = postKb_(t);
  const cover = coverOf_(t);
  let msg = null;
  if (cover) msg = sendPhoto_(ch.chat_id, cover, caption, kb);
  if (!msg) {
    const demo = demoFileOf_(t) || mainFileOf_(t);
    if (demo) msg = sendTrackFile_(ch.chat_id, demo, caption, kb, { title: t.title, performer: t.artists, duration: Number(t.duration) || 0 });
  }
  if (!msg) msg = sendMsg_(ch.chat_id, caption, kb);
  if (!msg) {
    try { patch_(T.TRACK_POSTS, "P" + t.track_id, { status: "failed", error: "send failed" }); } catch (e) {}
    return { ok: false, error: "ارسال پست به کانال ناموفق بود" };
  }
  const now = Date.now();
  put_(T.TRACK_POSTS, {
    post_key: "P" + t.track_id, track_id: String(t.track_id), chat_id: String(ch.chat_id),
    message_id: String(msg.message_id), posted_at: now, status: "posted", error: ""
  });
  patch_(T.TRACKS, t.track_id, {
    status: "published", published_at: now, updated_at: now,
    post_message_id: String(msg.message_id), post_chat_id: String(ch.chat_id),
    channel_id: String(ch.channel_id)
  });
  patch_(T.CHANNELS, ch.channel_id, { last_post_at: now });
  logAdmin_(cfg_("OWNER_ID") || "", "publish_track", t.track_id, t.title);
  // queue the forward broadcast to all users who started the bot
  const job = createForwardJob_(t);
  // also mirror to the announcement channel when set and different
  const notifyId = String(cfg_("NOTIFY_CHANNEL_ID") || "").trim();
  if (notifyId && notifyId !== String(ch.chat_id)) {
    const r = tg_("forwardMessage", { chat_id: notifyId, from_chat_id: ch.chat_id, message_id: msg.message_id });
    if (!r.ok) logError_("notify_mirror", r.description || "forward failed");
  }
  // run one batch right away so delivery starts immediately
  if (job) runBroadcastBatch_(job.job_id, 8);
  return { ok: true, message_id: msg.message_id, job: job };
}
// Manual re-post (owner button) — forces a fresh post.
function republishTrack_(t) {
  if (!t) return { ok: false, error: "no_track" };
  return publishTrack_(t);
}

/* ═════════════════════════════ 130 — Broadcast Engine — forwardMessage queue, flood control, reports ═════════════════════════════ */

// Every new release becomes a forward job: the ORIGINAL channel message is forwarded
// (never re-created) so users see "Forwarded from …". One row per (job, user) keeps
// the send idempotent across retries and restarts.
function createForwardJob_(t) {
  if (!t || !t.post_chat_id || !t.post_message_id) return null;
  const id = uid_("BJ");
  const now = Date.now();
  const total = activeUsers_().length;
  return put_(T.BJOBS, {
    job_id: id, kind: "forward", track_id: String(t.track_id),
    source_chat_id: String(t.post_chat_id), source_message_id: String(t.post_message_id),
    text: "", status: "queued", materialized: "false", total: total,
    sent: 0, failed: 0, blocked: 0, cursor: 0,
    created_at: now, started_at: "", finished_at: "", last_error: ""
  });
}
function createTextJob_(text) {
  const id = uid_("BJ");
  const now = Date.now();
  return put_(T.BJOBS, {
    job_id: id, kind: "text", track_id: "", source_chat_id: "", source_message_id: "",
    text: String(text || ""), status: "queued", materialized: "false", total: activeUsers_().length,
    sent: 0, failed: 0, blocked: 0, cursor: 0,
    created_at: now, started_at: "", finished_at: "", last_error: ""
  });
}
// Materializes the recipient list (snapshot of active users) in safe chunks.
function materializeJob_(job, chunk) {
  const users = activeUsers_();
  const n = chunk || 400;
  const start = num_(job.cursor);
  const slice = users.slice(start, start + n);
  slice.forEach(function (u) {
    const key = job.job_id + "|" + u.user_id;
    if (!row_(T.BRCPT, key)) {
      put_(T.BRCPT, { rcpt_key: key, job_id: job.job_id, user_id: String(u.user_id), status: "pending", error: "", sent_at: "" });
    }
  });
  const done = start + slice.length >= users.length;
  patch_(T.BJOBS, job.job_id, {
    cursor: done ? 0 : start + slice.length,
    materialized: done ? "true" : "false",
    total: users.length,
    status: done ? "queued" : "materializing"
  });
  return done;
}
// Processes one batch of pending recipients. Returns number of sends attempted.
function runBroadcastBatch_(jobId, batch) {
  const job = row_(T.BJOBS, String(jobId));
  if (!job) return 0;
  if (["done", "failed", "canceled"].indexOf(String(job.status)) >= 0) return 0;
  if (String(job.materialized) !== "true") {
    const done = materializeJob_(job, 400);
    if (!done) return 0;
  }
  const fresh = row_(T.BJOBS, String(jobId));
  if (!fresh || String(fresh.status) === "done") return 0;
  const size = batch || cfgNum_("BROADCAST_BATCH", 25);
  const delay = cfgNum_("BROADCAST_DELAY_MS", 150);
  const pending = rows_(T.BRCPT).filter(function (r) {
    return String(r.job_id) === String(jobId) && String(r.status) === "pending";
  }).slice(0, size);
  if (!pending.length) {
    finishJob_(jobId);
    return 0;
  }
  if (String(fresh.status) !== "running") patch_(T.BJOBS, jobId, { status: "running", started_at: fresh.started_at || Date.now() });
  let sent = 0;
  const stats = { sent: num_(fresh.sent), failed: num_(fresh.failed), blocked: num_(fresh.blocked) };
  for (let i = 0; i < pending.length; i++) {
    const r = pending[i];
    const out = sendBroadcastItem_(fresh, r);
    if (out === "sent") { sent++; stats.sent++; patch_(T.BRCPT, r.rcpt_key, { status: "sent", sent_at: Date.now() }); }
    else if (out === "blocked") { stats.blocked++; patch_(T.BRCPT, r.rcpt_key, { status: "blocked", error: "bot blocked", sent_at: Date.now() }); markBotBlocked_(r.user_id, true); }
    else if (out === "flood") {
      // stop this batch; Telegram asked us to wait — resume on next trigger
      patch_(T.BJOBS, jobId, { sent: stats.sent, failed: stats.failed, blocked: stats.blocked, last_error: "flood control" });
      return sent;
    }
    else { stats.failed++; patch_(T.BRCPT, r.rcpt_key, { status: "failed", error: trunc_(String(out), 150), sent_at: Date.now() }); }
    if (delay > 0 && i < pending.length - 1) sleep_(delay);
  }
  patch_(T.BJOBS, jobId, { sent: stats.sent, failed: stats.failed, blocked: stats.blocked });
  const remaining = rows_(T.BRCPT).some(function (x) { return String(x.job_id) === String(jobId) && String(x.status) === "pending"; });
  if (!remaining) finishJob_(jobId);
  return sent;
}
// -> "sent" | "blocked" | "flood" | <error description>
function sendBroadcastItem_(job, rcpt) {
  if (String(job.kind) === "forward") {
    const out = tg_("forwardMessage", {
      chat_id: rcpt.user_id, from_chat_id: job.source_chat_id, message_id: Number(job.source_message_id)
    });
    if (out.ok) return "sent";
    const d = String(out.description || "");
    if (/bot was blocked|user is deactivated|chat not found|bot was kicked/i.test(d)) return "blocked";
    if (Number(out.error_code) === 429) return "flood";
    return d || "forward failed";
  }
  const r = sendMsg_(rcpt.user_id, job.text, null, { userId: rcpt.user_id });
  if (r) return "sent";
  return "send failed";
}
function finishJob_(jobId) {
  const job = row_(T.BJOBS, String(jobId));
  if (!job || String(job.status) === "done") return;
  patch_(T.BJOBS, jobId, { status: "done", finished_at: Date.now() });
  const rcpts = rows_(T.BRCPT).filter(function (r) { return String(r.job_id) === String(jobId); });
  const sent = rcpts.filter(function (r) { return String(r.status) === "sent"; }).length;
  const failed = rcpts.filter(function (r) { return String(r.status) === "failed"; }).length;
  const blocked = rcpts.filter(function (r) { return String(r.status) === "blocked"; }).length;
  const t = job.track_id ? trackById_(job.track_id) : null;
  notifyOwner_("✅ <b>گزارش ارسال همگانی</b>" +
    (t ? "\n🎵 " + esc_(t.title) : "\n💬 پیام متنی") +
    "\n\n📨 موفق: " + fa_(fmtNum_(sent)) +
    "\n❌ ناموفق: " + fa_(fmtNum_(failed)) +
    "\n🚫 مسدودکننده: " + fa_(fmtNum_(blocked)) +
    "\n👥 کل هدف: " + fa_(fmtNum_(rcpts.length)));
}
// Called by the every-minute trigger: processes a couple of jobs within the time budget.
function broadcastJob() {
  const started = Date.now();
  const jobs = rows_(T.BJOBS).filter(function (j) { return ["queued", "running", "materializing"].indexOf(String(j.status)) >= 0; })
    .sort(function (a, b) { return ms_(a.created_at) - ms_(b.created_at); });
  let n = 0;
  for (let i = 0; i < jobs.length && Date.now() - started < 20000; i++) {
    n += runBroadcastBatch_(jobs[i].job_id, cfgNum_("BROADCAST_BATCH", 25));
  }
  return n;
}
function showBroadcastStatus_(ctx) {
  const jobs = rows_(T.BJOBS).slice(-10).reverse();
  const lines = ["<b>📨 وضعیت ارسال همگانی</b>", ""];
  if (!jobs.length) lines.push("کاری ثبت نشده است.");
  jobs.forEach(function (j) {
    const t = j.track_id ? trackById_(j.track_id) : null;
    lines.push("• " + (t ? esc_(trunc_(t.title, 25)) : "💬 متنی") +
      " — ✅" + fa_(fmtNum_(j.sent)) + " ❌" + fa_(fmtNum_(j.failed)) + " 🚫" + fa_(fmtNum_(j.blocked)) +
      " · " + esc_(j.status));
  });
  const kb = [[B_("▶️ اجرای دستی صف", "o:bjob"), B_("📈 آمار", "o:stats")],
    [B_("📨 ارسال پیام متنی", "o:bnew")], [B_("↩️ بازگشت", "o:home")]];
  render_(ctx, lines.join("\n"), ikb_(kb));
}
/* ═════════════════════════════ 140 — VIP Manager ═════════════════════════════ */

function vipOf_(userId) {
  const list = rows_(T.VIP).filter(function (v) {
    return String(v.user_id) === String(userId) && String(v.status) === "active" && ms_(v.expires_at) > Date.now();
  }).sort(function (a, b) { return ms_(b.expires_at) - ms_(a.expires_at); });
  return list.length ? list[0] : null;
}
function vipActive_(userId) { return !!vipOf_(userId); }
// Grants (or extends) a VIP subscription for `days` days.
function grantVip_(userId, days, grantedBy, note) {
  const now = Date.now();
  const d = Number(days) || 30;
  const existing = vipOf_(userId);
  const starts = existing ? Math.max(ms_(existing.expires_at), now) : now;
  if (existing) {
    patch_(T.VIP, existing.vip_id, { expires_at: starts + d * 86400000, updated_at: now });
    return existing;
  }
  const id = uid_("VP");
  const row = put_(T.VIP, {
    vip_id: id, user_id: String(userId), starts_at: now, expires_at: now + d * 86400000,
    status: "active", granted_by: String(grantedBy || "owner"), note: String(note || ""), created_at: now
  });
  try { patch_(T.USERS, String(userId), { vip_expires_at: row.expires_at }); } catch (e) {}
  return row;
}
function revokeVip_(userId) {
  rows_(T.VIP).filter(function (v) {
    return String(v.user_id) === String(userId) && String(v.status) === "active";
  }).forEach(function (v) { patch_(T.VIP, v.vip_id, { status: "revoked" }); });
  try { patch_(T.USERS, String(userId), { vip_expires_at: "" }); } catch (e) {}
}
// Daily job: expire stale rows and warn users before expiry.
function vipExpiryScan_() {
  const now = Date.now();
  let expired = 0;
  rows_(T.VIP).forEach(function (v) {
    if (String(v.status) === "active" && ms_(v.expires_at) <= now) {
      patch_(T.VIP, v.vip_id, { status: "expired" });
      expired++;
      queueNotif_(v.user_id, "vip", "👑 اشتراک VIP تو به پایان رسید.\nبرای تمدید به پشتیبانی پیام بده:\n" + botLink_("support"));
    } else if (String(v.status) === "active") {
      const left = ms_(v.expires_at) - now;
      if (left <= 3 * 86400000 && !cacheGet_("vipwarn:" + v.vip_id)) {
        cachePut_("vipwarn:" + v.vip_id, "1", 864000);
        queueNotif_(v.user_id, "vip", "👑 اشتراک VIP تو تا " + remain_(v.expires_at) + " دیگر تمام می‌شود.\nتمدید: " + botLink_("support"));
      }
    }
  });
  return expired;
}

/* ═════════════════════════════ 160 — Support Engine — tickets ═════════════════════════════ */

function ticketById_(id) { return row_(T.TICKETS, String(id)); }
function ticketCode_() { return uniqueCode_("TK", "code", T.TICKETS); }
function startTicket_(ctx, category) {
  const cat = TICKET_CATEGORIES.find(function (c) { return c[0] === category; });
  setSess_(ctx.userId, "sup.msg", { category: category, subject: cat ? cat[1] : "سایر" });
  render_(ctx, "📩 <b>" + esc_(cat ? cat[1] : "پشتیبانی") + "</b>\n\nپیامت را بنویس (متن یا فایل):", ikb_([navRow_()]));
}
function submitTicketMessage_(ctx, text, fileId) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const d = sess.data || {};
  const now = Date.now();
  const tid = uid_("TK");
  put_(T.TICKETS, {
    ticket_id: tid, code: ticketCode_(), user_id: String(ctx.userId),
    category: String(d.category || "other"), subject: String(d.subject || "سایر"),
    status: "open", created_at: now, updated_at: now, closed_at: ""
  });
  put_(T.TICKET_MSGS, { msg_id: uid_("TM"), ticket_id: tid, sender_type: "user", sender_id: String(ctx.userId),
    text: trunc_(text || "", 2000), file_id: String(fileId || ""), created_at: now });
  clearSess_(ctx.userId);
  notifyOwner_("🎫 <b>تیکت جدید " + esc_(ticketById_(tid).code) + "</b>\nاز: " + esc_(userLabel_(user_(ctx.userId))) +
    "\n" + esc_(trunc_(text, 300)), ikb_([[B_("🎛 پاسخ", "o:tk:" + tid)]]));
  render_(ctx, "✅ تیکت ثبت شد.\nکد پیگیری: <code>" + esc_(ticketById_(tid).code) + "</code>\n\n" +
    "پاسخ از طریق ربات اطلاع داده می‌شود.", ikb_([[B_("🏠 خانه", "x:home"), B_("📩 تیکت‌های من", "u:mytickets")]]));
}
function ticketMessages_(ticketId) {
  return rows_(T.TICKET_MSGS).filter(function (m) { return String(m.ticket_id) === String(ticketId); })
    .sort(function (a, b) { return ms_(a.created_at) - ms_(b.created_at); });
}
function showTicketUser_(ctx, ticketId) {
  const t = ticketById_(ticketId);
  if (!t || String(t.user_id) !== String(ctx.userId)) { toast_(ctx, "تیکت پیدا نشد.", true); return; }
  const msgs = ticketMessages_(ticketId);
  const lines = ["<b>🎫 تیکت " + esc_(t.code) + "</b> — " + esc_(ticketStatusLabel_(t.status)), ""];
  msgs.forEach(function (m) {
    lines.push((String(m.sender_type) === "user" ? "👤 تو:" : "🎛 پاسخ:") + " " + esc_(trunc_(m.text, 400)));
    lines.push("");
  });
  const kb = [];
  if (String(t.status) !== "closed") kb.push([B_("✏️ پیام جدید", "u:treply:" + t.ticket_id)]);
  kb.push([B_("🔒 بستن", "u:tcp:" + t.ticket_id)]);
  kb.push([B_("📩 تیکت‌های من", "u:mytickets"), B_("🏠 خانه", "x:home")]);
  setScreen_(ctx.userId, "u:ticket");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showMyTickets_(ctx) {
  const list = rows_(T.TICKETS).filter(function (t) { return String(t.user_id) === String(ctx.userId); })
    .sort(function (a, b) { return ms_(b.updated_at) - ms_(a.updated_at); });
  const lines = ["<b>📩 تیکت‌های من</b>", ""];
  if (!list.length) lines.push("تیکتی نداری.");
  const kb = list.slice(0, 8).map(function (t) {
    return [B_(t.code + " · " + trunc_(t.subject, 20) + " · " + ticketStatusLabel_(t.status), "u:tv:" + t.ticket_id)];
  });
  kb.push([B_("➕ تیکت جدید", "u:support")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:mytickets");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function showSupport_(ctx) {
  const lines = ["<b>📩 پشتیبانی</b>", "", esc_(cfg_("SUPPORT_TEXT")), "", "دسته را انتخاب کن:"];
  const kb = TICKET_CATEGORIES.map(function (c) { return [B_(c[1], "u:sup:" + c[0])]; });
  kb.push([B_("📋 تیکت‌های من", "u:mytickets")]);
  kb.push(navRow_());
  setScreen_(ctx.userId, "u:support");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
// Owner: open a ticket thread and reply.
function showTicketAdmin_(ctx, ticketId) {
  const t = ticketById_(ticketId);
  if (!t) { showTicketsAdmin_(ctx, "open"); return; }
  const u = user_(t.user_id);
  const msgs = ticketMessages_(ticketId);
  const lines = ["<b>🎫 " + esc_(t.code) + "</b> — " + esc_(t.subject), "",
    "👤 " + esc_(userLabel_(u)) + " (<code>" + esc_(t.user_id) + "</code>)",
    "📊 وضعیت: " + esc_(ticketStatusLabel_(t.status)), ""];
  msgs.forEach(function (m) {
    lines.push((String(m.sender_type) === "user" ? "👤 کاربر:" : "🎛 شما:") + " " + esc_(trunc_(m.text, 400)));
    lines.push("");
  });
  const kb = [[B_("✏️ پاسخ", "o:treply:" + t.ticket_id)]];
  if (String(t.status) === "open") kb.push([B_("✅ علامت پاسخ‌داده", "o:tok:" + t.ticket_id)]);
  if (String(t.status) !== "closed") kb.push([B_("🔒 بستن", "o:tclose:" + t.ticket_id)]);
  else kb.push([B_("🔓 باز کردن", "o:reopen:" + t.ticket_id)]);
  kb.push([B_("↩️ بازگشت", "o:tickets:" + String(t.status))]);
  setScreen_(ctx.userId, "o:ticket");
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function ownerReplyTicket_(ctx, ticketId, text) {
  const t = ticketById_(ticketId);
  if (!t) return;
  const now = Date.now();
  put_(T.TICKET_MSGS, { msg_id: uid_("TM"), ticket_id: String(ticketId), sender_type: "owner",
    sender_id: String(ctx.userId), text: trunc_(text || "", 2000), file_id: "", created_at: now });
  patch_(T.TICKETS, ticketId, { status: "answered", updated_at: now });
  const delivered = queueNotif_(t.user_id, "support",
    "📩 پاسخ تیکت <b>" + esc_(t.code) + "</b>:\n\n" + esc_(trunc_(text, 800)) +
    "\n\n" + botLink_("support"), { ticket: ticketId });
  if (delivered) notifWorker_(5);
  logAdmin_(ctx.userId, "ticket_reply", t.code, "");
  toast_(ctx, "پاسخ ارسال شد ✅");
  showTicketAdmin_(ctx, ticketId);
}
function closeTicket_(ctx, ticketId, status) {
  const t = ticketById_(ticketId);
  if (!t) return;
  patch_(T.TICKETS, ticketId, { status: status, updated_at: Date.now(), closed_at: status === "closed" ? Date.now() : "" });
  toast_(ctx, status === "closed" ? "تیکت بسته شد 🔒" : "تیکت باز شد 🔓");
  showTicketAdmin_(ctx, ticketId);
}
/* ═════════════════════════════ 170 — webhook entry (doPost/doGet) · update routing · dispatchers ═════════════════════════════ */

function doPost(e) {
  let out = "OK";
  try {
    if (!e || !e.postData || !e.postData.contents) return ContentService.createTextOutput("OK");
    const ws = String(PropertiesService.getScriptProperties().getProperty("WEBHOOK_SECRET") || "");
    if (ws && e.parameter && e.parameter.ws && String(e.parameter.ws) !== ws) {
      logError_("doPost", new Error("webhook secret mismatch — reconnect the webhook from the Sheet menu"));
      return ContentService.createTextOutput("FORBIDDEN");
    }
    const update = JSON.parse(e.postData.contents);
    handleUpdate_(update);
  } catch (err) {
    logError_("doPost", err);
  }
  return ContentService.createTextOutput(out);
}
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "manifest" || p.a === "manifest") return ContentService.createTextOutput(JSON.stringify({ name: cfg_("BRAND_NAME"), bot: "@" + botUsername_(), version: APP.VERSION })).setMimeType(ContentService.MimeType.JSON);
  if (p.action === "health") return ContentService.createTextOutput("OK " + APP.VERSION);
  return HtmlService.createHtmlOutput("<h3>" + esc_(cfg_("BRAND_NAME")) + "</h3><p>ربات اختصاصی توزیع ریمیکس</p><p>" +
    "<a href='" + botLink_("") + "'>@" + esc_(botUsername_()) + "</a></p>");
}
function handleUpdate_(u) {
  const id = String((u && u.update_id) || "");
  if (id && cacheGet_("upd:" + id)) return;
  // Dedup for 6h (CacheService max TTL): Telegram re-delivers a failed webhook
  // update long after the first attempt — the old 120s window let retried
  // deliveries produce bursts of duplicate replies.
  if (id) cachePut_("upd:" + id, "1", 21600);
  try {
    if (u.callback_query) handleCallback_(u.callback_query);
    else if (u.message) handleMessage_(u.message);
    else if (u.channel_post) handleChannelPost_(u.channel_post);
    else if (u.my_chat_member) handleChatMember_(u.my_chat_member);
  } catch (err) {
    logError_("handleUpdate", err);
    // Never leave the user with total silence: best-effort visible notice.
    try {
      if (u && u.callback_query) answerCb_(u.callback_query.id, "⚠️ خطای داخلی رخ داد؛ دوباره تلاش کن.", true);
      else if (u && u.message && u.message.chat) sendMsg_(u.message.chat.id, "⚠️ خطای داخلی رخ داد و پیامت پردازش نشد.\nجزئیات در لاگ خطا ثبت شد.", null, { parse: false });
    } catch (e) {}
  }
}
// Forwarded channel posts while connecting a channel give us the chat id (private channels).
function handleChannelPost_(m) {
  // Channel posts carry no user session. Publishing/forwarding is driven by the
  // publish engine (publishTrack_) and the forwardMessage queue, not by sniffing
  // channel_post updates — kept as a no-op so the webhook accepts the update type.
  try {
    if (!m || !m.chat) return;
  } catch (e) { logError_("handleChannelPost_", e); }
}
function handleChatMember_(evt) {
  try {
    const chatId = String(evt.chat.id), status = String(evt.new_chat_member && evt.new_chat_member.status || "");
    const ch = rows_(T.CHANNELS).find(function (c) { return String(c.chat_id) === chatId; });
    if (!ch) return;
    if (status === "left" || status === "kicked") {
      patch_(T.CHANNELS, ch.channel_id, { status: "broken", can_post: "false", can_check: "false", last_error: "ربات از کانال حذف شد." });
      notifyOwner_("⚠️ ربات از کانال «" + esc_(trunc_(ch.title || chatId, 40)) + "» حذف شد.\nانتشار و بررسی عضویت متوقف شد.");
      return;
    }
    if (status === "administrator" || status === "member") {
      const rights = botRightsIn_(chatId);
      patch_(T.CHANNELS, ch.channel_id, {
        status: rights.ok ? "active" : "broken", can_post: rights.canPost ? "true" : "false",
        can_check: rights.ok ? "true" : "false", last_error: rights.ok ? "" : rights.error, last_check_at: Date.now()
      });
    }
  } catch (e) { logError_("handleChatMember_", e); }
}

// ───────────────────────────── messages ─────────────────────────────
function handleMessage_(m) {
  if (!m.chat || m.chat.type !== "private" || !m.from) return;
  const ctx = ctxFromMsg_(m);
  if (m.from.is_bot) return;
  const u = user_(ctx.userId);
  if (blocked_(u)) { if (ctx.text) reply_(ctx, "⛔️ حساب شما مسدود شده است."); return; }
  if (cfgBool_("MAINTENANCE_MODE") && !isOwner_(ctx.userId) && !/^\/start/.test(ctx.text || "")) {
    reply_(ctx, esc_(cfg_("MAINTENANCE_TEXT")));
    return;
  }
  // /start with deep-link payload
  const sm = (ctx.text || "").match(/^\/start(?:\s+([\s\S]+))?/);
  if (sm) { handleStart_(ctx, (sm[1] || "").trim()); return; }
  if (/^\/id\b/.test(ctx.text || "")) {
    reply_(ctx, "🆔 شناسهٔ عددی شما:\n<code>" + esc_(ctx.userId) + "</code>" +
      (isOwner_(ctx.userId) ? "\n(مالک ربات)" : ""));
    return;
  }
  if (/^\/help\b/.test(ctx.text || "")) { showHome_(ctx); return; }
  if (!u) ensureUser_(ctx.from, { type: "message" });
  if (!rateMsgOk_(ctx.userId) && !isOwner_(ctx.userId)) return;
  // active session state (wizard / order / search / support …)
  const sess = getSess_(ctx.userId);
  if (sess && sess.state) { routeSessionInput_(ctx, sess.state, ctx.text, ctx.msg); return; }
  // plain text → search
  if (ctx.text) { runSearch_(ctx, ctx.text); return; }
}
function routeSessionInput_(ctx, state, text, msg) {
  const media = hasMedia_(msg);
  // owner-side states
  if (state === "ch.add") { connectChannel_(ctx, text); return; }
  if (state === "ch.wait_forward") {
    const fwd = msg && (msg.forward_from_chat || (msg.forward_origin && msg.forward_origin.chat));
    if (fwd && fwd.id) { finishChannelConnect_(ctx, String(fwd.id)); return; }
    toast_(ctx, "پیام را از داخل کانال فوروارد کن (با ذکر منبع).", true);
    return;
  }
  if (state === "fj.add") { addFjRule_(ctx, text); return; }
  if (state.indexOf("w.") === 0) {
    if (text === "❌ لغو" || text === "لغو") { wizardCancel_(ctx); return; }
    wizardHandleInput_(ctx, state, text, msg);
    return;
  }
  if (state.indexOf("ad.") === 0) {
    if (media && msg) {
      const f = photoFromMessage_(msg) || audioFromMessage_(msg) || (msg.document ? { file_id: msg.document.file_id, kind: "document" } : null);
      if (f) {
        const sess = getSess_(ctx.userId) || { data: {} };
        const d = sess.data || {};
        d.media_file_id = f.file_id;
        d.media_kind = photoFromMessage_(msg) ? "photo" : audioFromMessage_(msg) ? "audio" : "document";
        setSess_(ctx.userId, state, d);
        adMediaPick_(ctx, "ok");
        return;
      }
    }
    adWizardNext_(ctx, state, text);
    return;
  }
  if (state.indexOf("ord.") === 0) {
    if (media && msg) {
      const f = photoFromMessage_(msg) || audioFromMessage_(msg) || (msg.document ? { file_id: msg.document.file_id } : null);
      if (f) {
        const s2 = getSess_(ctx.userId) || { data: {} };
        const d2 = s2.data || {};
        d2.media_file_id = f.file_id;
        d2.media_kind = photoFromMessage_(msg) ? "photo" : "audio";
        setSess_(ctx.userId, state, d2);
        orderMediaPick_(ctx, "ok");
        return;
      }
    }
    if (state === "ord.media" && text === "—") { orderMediaPick_(ctx, "skip"); return; }
    orderWizardNext_(ctx, state, text);
    return;
  }
  if (state === "vip.user") { ownerGiveVipInput_(ctx, text); return; }
  if (state === "vip.days") { ownerGiveVipDays_(ctx, text); return; }
  if (state.indexOf("o.reply:") === 0) { ownerReplyTicket_(ctx, state.slice(8), text); return; }
  if (state.indexOf("o.price:") === 0) { ownerOrderPrice_(ctx, state.slice(8), text); return; }
  if (state.indexOf("o.msg:") === 0) { ownerSendUserMsg_(ctx, state.slice(6), text); return; }
  if (state.indexOf("set:") === 0) { ownerSetSetting_(ctx, state.slice(4), text); return; }
  if (state === "rx.text") { setCfg_("REACTION_TEXT", trunc_(text, 500)); clearSess_(ctx.userId); toast_(ctx, "ذخیره شد ✅"); showReactionAdmin_(ctx); return; }
  if (state === "rx.emojis") {
    const list = text.split(/[\s,،]+/).filter(Boolean).slice(0, 8);
    if (!list.length) { toast_(ctx, "حداقل یک ایموجی بفرست.", true); return; }
    setCfg_("REACTION_EMOJIS", list.join(",")); clearSess_(ctx.userId); toast_(ctx, "ذخیره شد ✅"); showReactionAdmin_(ctx); return;
  }
  if (state === "tpl.edit") {
    if (!text || text.trim().length < 10) { toast_(ctx, "قالب خیلی کوتاه است؛ دوباره بنویس.", true); return; }
    setCfg_("POST_TEMPLATE", text); clearSess_(ctx.userId); logAdmin_(ctx.userId, "template_edit", "", "");
    toast_(ctx, "📝 قالب ذخیره شد"); showTemplate_(ctx); return;
  }
  if (state === "g.add") {
    if (!text || !text.trim()) { toast_(ctx, "نام ژانر خالی است.", true); return; }
    ensureGenre_(text.trim()); clearSess_(ctx.userId); toast_(ctx, "✅ ژانر اضافه شد"); showGenresAdmin_(ctx); return;
  }
  if (state === "bc.text") {
    if (!text || !text.trim()) { toast_(ctx, "متن خالی است.", true); return; }
    const job = createTextJob_(text.trim());
    clearSess_(ctx.userId);
    runBroadcastBatch_(job.job_id, 5);
    toast_(ctx, "📨 ارسال در صف قرار گرفت");
    showBroadcastStatus_(ctx);
    return;
  }
  if (state === "usearch") { ownerSearchUser_(ctx, text); return; }
  // user-side states
  if (state === "search") { runSearch_(ctx, text); return; }
  if (state === "sup.msg") { submitTicketMessage_(ctx, text, media && msg ? (msg.document && msg.document.file_id) || (msg.photo && msg.photo.length ? msg.photo[0].file_id : "") : ""); return; }
  if (state.indexOf("u.treply:") === 0) { userTicketReply_(ctx, state.slice(9), text); return; }
  if (state.indexOf("u.tnew:") === 0) { startTicketFollow_(ctx, state.slice(7), text); return; }
}
// ───────────────────────────── callbacks ─────────────────────────────
function handleCallback_(cb) {
  const ctx = ctxFromCb_(cb);
  if (!ctx.data) { answerCb_(cb.id); return; }
  const u = user_(ctx.userId);
  if (blocked_(u)) { answerCb_(cb.id, "⛔️ مسدود", true); return; }
  ensureUser_(ctx.from, { type: "callback" });
  try {
    dispatch_(ctx, ctx.data);
  } catch (e) {
    logError_("dispatch", e, { data: ctx.data }, ctx.userId);
    answerCb_(cb.id, "خطا رخ داد", true);
  }
}
function dispatch_(ctx, data) {
  data = String(data || "");
  if (data.indexOf("go:") === 0) data = data.slice(3); // pageRow_ helper prefix
  const p = data.split(":");
  let ns = p[0];
  // global nav
  if (ns === "x") {
    if (p[1] === "back") {
      answerCb_(ctx.cbId);
      const a = nav_(ctx.userId);
      a.pop(); // drop the current screen
      navSave_(ctx.userId, a);
      const prev = a.length ? a[a.length - 1] : "";
      if (prev) dispatch_(ctx, prev); else showHome_(ctx);
      return;
    }
    if (p[1] === "home") { answerCb_(ctx.cbId); clearSess_(ctx.userId); navClear_(ctx.userId); showHome_(ctx); return; }
    if (p[1] === "noop") { answerCb_(ctx.cbId); return; }
    if (p[1] === "share") { const t = trackById_(p[2]); answerCb_(ctx.cbId, "لینک اشتراک‌گذاری آماده است"); if (t) sendMsg_(ctx.chatId, "🔗 اشتراک‌گذاری:\n" + shareLink_(t)); return; }
  }
  // force-join & reaction gates
  if (ns === "fj") { fjCb_(ctx, p); return; }
  if (ns === "rx") { rxCb_(ctx, p); return; }
  // ads
  if (ns === "ad") { adClickCb_(ctx, p[2] || p[1]); return; }
  // track page & downloads
  if (ns === "t") { navPush_(ctx.userId, data); showTrack_(ctx, p[1]); answerCb_(ctx.cbId); return; }
  if (ns === "dl") {
    if (p[1] === "full") { answerCb_(ctx.cbId); navPush_(ctx.userId, data); downloadFull_(ctx, p[2]); return; }
    if (p[1] === "demo") { answerCb_(ctx.cbId); playDemo_(ctx, p[2]); return; }
    if (p[1] === "fav") { toggleFavCb_(ctx, p[2]); answerCb_(ctx.cbId); return; }
    if (p[1] === "like") { likeCb_(ctx, p[2]); return; }
  }
  // user panel
  if (ns === "u") { userDispatch_(ctx, p, data); return; }
  // owner panel — server-side ownership re-check on EVERY owner action
  if (ns === "o" || ns === "w") {
    if (!requireOwner_(ctx)) { answerCb_(ctx.cbId); return; }
    if (ns === "w") { wizardDispatch_(ctx, p, data); return; }
    ownerDispatch_(ctx, p, data);
    return;
  }
  answerCb_(ctx.cbId);
}

// ───────────────────────────── user dispatcher ─────────────────────────────
function userDispatch_(ctx, p, data) {
  const a = p[1];
  answerCb_(ctx.cbId);
  navPush_(ctx.userId, data);
  if (a === "home") { showHome_(ctx); return; }
  if (a === "newest") { showTrackList_(ctx, "newest", Number(p[2]) || 0); return; }
  if (a === "archive") { showTrackList_(ctx, "archive", Number(p[2]) || 0); return; }
  if (a === "list") {
    const mode = p[2];
    let extra = {};
    if (p[4] || p[5]) extra = { metric: p[4], window: p[5] };
    else extra = json_(cacheGet_("listp:" + ctx.userId + ":" + mode), {});
    showTrackList_(ctx, mode, Number(p[3]) || 0, extra);
    return;
  }
  if (a === "trending") {
    const sess = json_(cacheGet_("trend:" + ctx.userId), {});
    showTrackList_(ctx, "trending", 0, { metric: sess.metric || "downloads", window: sess.window || "all" });
    return;
  }
  if (a === "tm") { const s = json_(cacheGet_("trend:" + ctx.userId), {}); s.metric = p[2]; cachePut_("trend:" + ctx.userId, JSON.stringify(s), 3600);
    showTrackList_(ctx, "trending", 0, { metric: s.metric, window: s.window || "all" }); return; }
  if (a === "tw") { const s = json_(cacheGet_("trend:" + ctx.userId), {}); s.window = p[2]; cachePut_("trend:" + ctx.userId, JSON.stringify(s), 3600);
    showTrackList_(ctx, "trending", 0, { metric: s.metric || "downloads", window: s.window }); return; }
  if (a === "genres") { showGenres_(ctx, Number(p[2]) || 0); return; }
  if (a === "gen") { const g = row_(T.GENRES, p[2]); showTrackList_(ctx, "genre", 0, { genre: g ? g.name : "" }); return; }
  if (a === "vip") { showTrackList_(ctx, "vip", Number(p[2]) || 0); return; }
  if (a === "fav") { showFavorites_(ctx, Number(p[2]) || 0); return; }
  if (a === "search") { showSearch_(ctx); return; }
  if (a === "acct") { showAccount_(ctx); return; }
  if (a === "hist_dl") { showHistory_(ctx, "dl", Number(p[2]) || 0); return; }
  if (a === "hist_pl") { showHistory_(ctx, "pl", Number(p[2]) || 0); return; }
  if (a === "notif") { showNotifSettings_(ctx); return; }
  if (a === "ntg") { toggleNotif_(ctx, p[2]); return; }
  if (a === "vipinfo") { showVipInfo_(ctx); return; }
  if (a === "adord") { showAdOrdersMenu_(ctx); return; }
  if (a === "olist") { showMyOrders_(ctx, Number(p[2]) || 0); return; }
  if (a === "o" && p[2]) { showMyOrder_(ctx, p[2]); return; }
  if (a === "onew") { startOrderWizard_(ctx); return; }
  if (a === "otype") { orderTypePick_(ctx, p[2]); return; }
  if (a === "omedia") { orderMediaPick_(ctx, p[2]); return; }
  if (a === "odel") { orderCancel_(ctx, p[2]); return; }
  if (a === "support") { showSupport_(ctx); return; }
  if (a === "sup") { startTicket_(ctx, p[2]); return; }
  if (a === "mytickets") { showMyTickets_(ctx); return; }
  if (a === "tv") { showTicketUser_(ctx, p[2]); return; }
  if (a === "treply") { setSess_(ctx.userId, "u.treply:" + p[2], {}); render_(ctx, "✏️ پیامت را بنویس:", ikb_([navRow_()])); return; }
  if (a === "tcp") { patch_(T.TICKETS, p[2], { status: "closed", closed_at: Date.now(), updated_at: Date.now() }); toast_(ctx, "بسته شد 🔒"); showMyTickets_(ctx); return; }
}
function userTicketReply_(ctx, ticketId, text) {
  const t = ticketById_(ticketId);
  if (!t || String(t.user_id) !== String(ctx.userId)) return;
  const now = Date.now();
  put_(T.TICKET_MSGS, { msg_id: uid_("TM"), ticket_id: String(ticketId), sender_type: "user",
    sender_id: String(ctx.userId), text: trunc_(text || "", 2000), file_id: "", created_at: now });
  patch_(T.TICKETS, ticketId, { status: "open", updated_at: now });
  clearSess_(ctx.userId);
  notifyOwner_("✏️ پیام جدید در تیکت <b>" + esc_(t.code) + "</b>:\n" + esc_(trunc_(text, 300)),
    ikb_([[B_("🎛 پاسخ", "o:tk:" + ticketId)]]));
  render_(ctx, "✅ ارسال شد.", ikb_([[B_("🎫 بازگشت", "u:tv:" + ticketId), B_("🏠 خانه", "x:home")]]));
}
function startTicketFollow_(ctx, ticketId, text) { userTicketReply_(ctx, ticketId, text); }

// ───────────────────────────── wizard dispatcher (owner) ─────────────────────────────
function wizardDispatch_(ctx, p, data) {
  const a = p[1];
  if (a === "cancel") { wizardCancel_(ctx); answerCb_(ctx.cbId); return; }
  if (a === "skipdemo") { answerCb_(ctx.cbId); wizardSkipDemo_(ctx); return; }
  if (a === "autodemo") { answerCb_(ctx.cbId); wizardAutoDemo_(ctx); return; }
  if (a === "genre") { answerCb_(ctx.cbId); wizardGenrePick_(ctx, p[2]); return; }
  if (a === "access") { answerCb_(ctx.cbId); wizardAccessPick_(ctx, p[2]); return; }
  if (a === "rel") { answerCb_(ctx.cbId); wizardReleasePick_(ctx, p[2]); return; }
  if (a === "preview") { answerCb_(ctx.cbId);
    const d = (getSess_(ctx.userId) || {}).data || {};
    if (!d.title) { toast_(ctx, "اطلاعات ناقص است.", true); return; }
    render_(ctx, wizardPreviewText_(d), ikb_(wizardKb_("w.preview")));
    setSess_(ctx.userId, "w.preview", d, 86400); return; }
  if (a === "edit") { answerCb_(ctx.cbId); render_(ctx, "کدام قسمت را می‌خواهی ویرایش کنی؟", ikb_(wizardKb_("w.edit")));
    setSess_(ctx.userId, "w.edit", (getSess_(ctx.userId) || {}).data || {}, 86400); return; }
  if (a === "e") {
    answerCb_(ctx.cbId);
    const field = p[2];
    const labels = { title: "عنوان", artists: "آرتیست", description: "توضیحات", duration: "مدت (03:25)", ad_text: "متن تبلیغاتی" };
    setSess_(ctx.userId, "w.edit:" + field, (getSess_(ctx.userId) || {}).data || {}, 86400);
    render_(ctx, "✏️ مقدار جدید <b>" + esc_(labels[field] || field) + "</b> را بنویس:", ikb_(wizardKb_("w.edit:" + field)));
    return;
  }
  if (a === "confirm") { answerCb_(ctx.cbId); wizardConfirm_(ctx); return; }
  if (a === "retry") { answerCb_(ctx.cbId); wizardRetry_(ctx, p[2]); return; }
  answerCb_(ctx.cbId);
}
/* ═════════════════════════════ 175 — owner dispatcher ═════════════════════════════ */

function ownerDispatch_(ctx, p, data) {
  const a = p[1];
  answerCb_(ctx.cbId);
  navPush_(ctx.userId, data);
  // home / dashboard
  if (a === "home") { showOwnerHome_(ctx); return; }
  if (a === "dash") { showDashboard_(ctx); return; }
  if (a === "tracks") { showTracksAdmin_(ctx, Number(p[2]) || 0); return; }
  if (a === "tv") { showTrackAdmin_(ctx, p[2]); return; }
  if (a === "new") { startTrackWizard_(ctx); return; }
  if (a === "tdel") { deleteTrackAdmin_(ctx, p[2], false); return; }
  if (a === "tdelok") { deleteTrackAdmin_(ctx, p[2], true); return; }
  // channels
  if (a === "ch") { showChannels_(ctx); return; }
  if (a === "chadd") { startChannelAdd_(ctx); return; }
  if (a === "chv") { showChannelView_(ctx, p[2]); return; }
  if (a === "chtest") { testChannelPost_(ctx, p[2] || ""); return; }
  if (a === "chmain") { setMainChannel_(ctx, p[2]); return; }
  if (a === "chnotify") { setNotifyChannel_(ctx, p[2]); return; }
  if (a === "chdel") { disconnectChannel_(ctx, p[2], false); return; }
  if (a === "chdelok") { disconnectChannel_(ctx, p[2], true); return; }
  // genres
  if (a === "genres") { showGenresAdmin_(ctx); return; }
  if (a === "gadd") { setSess_(ctx.userId, "g.add", {}); render_(ctx, "🎼 نام ژانر جدید را بنویس:", ikb_([navRow_()])); return; }
  if (a === "gdel") {
    const g = row_(T.GENRES, p[2]);
    if (g) { del_(T.GENRES, g.genre_id); logAdmin_(ctx.userId, "genre_delete", g.name, ""); toast_(ctx, "حذف شد"); }
    showGenresAdmin_(ctx); return;
  }
  // template
  if (a === "tpl") { showTemplate_(ctx); return; }
  if (a === "tpledit") { setSess_(ctx.userId, "tpl.edit", {});
    render_(ctx, "📝 قالب جدید را بفرست.\nپلیس‌هولدرها: <code>{TRACK_TITLE} {ARTIST} {REMIXER} {GENRE} {DESCRIPTION} {AD_TEXT} {TAGS}</code>",
      ikb_([navRow_()])); return; }
  if (a === "tplreset") { setCfg_("POST_TEMPLATE", DEFAULTS.POST_TEMPLATE); toast_(ctx, "به پیش‌فرض برگشت ✅"); showTemplate_(ctx); return; }
  // ads
  if (a === "ads") { showAds_(ctx); return; }
  if (a === "adv") { showAdView_(ctx, p[2]); return; }
  if (a === "adnew") { startAdWizard_(ctx); return; }
  if (a === "adpl") { adPlacementPick_(ctx, p[2]); return; }
  if (a === "adpos") { adPositionPick_(ctx, p[2]); return; }
  if (a === "adon") { adActivePick_(ctx, p[2] === "1"); return; }
  if (a === "adtg") {
    const ad = row_(T.ADS, p[2]);
    if (ad) { patch_(T.ADS, ad.ad_id, { active: ad.active === "true" ? "false" : "true", updated_at: Date.now() }); toast_(ctx, "تغییر وضعیت انجام شد"); }
    showAdView_(ctx, p[2]); return;
  }
  if (a === "addel") {
    const ad = row_(T.ADS, p[2]);
    if (ad) { del_(T.ADS, ad.ad_id); logAdmin_(ctx.userId, "ad_delete", ad.ad_id, ad.title); toast_(ctx, "حذف شد"); showAds_(ctx); }
    return;
  }
  // force join
  if (a === "fj") { showFjAdmin_(ctx); return; }
  if (a === "fadd") { startFjAdd_(ctx); return; }
  if (a === "fv") {
    const r = row_(T.FORCE_JOIN, p[2]);
    if (!r) { showFjAdmin_(ctx); return; }
    const rights = botRightsIn_(r.chat_id);
    render_(ctx, "<b>🔐 " + esc_(r.title || r.chat_id) + "</b>\n\n🆔 <code>" + esc_(r.chat_id) + "</code>\n" +
      "وضعیت: " + (bool_(r.active) ? "فعال ✅" : "غیرفعال ⛔️") + "\n" +
      "دامنه: " + (String(r.scope) === "track" ? "آثار منتخب" : "همهٔ کاربران") + "\n" +
      "دسترسی ربات: " + (rights.ok ? "سالم ✅" : "⚠️ " + esc_(rights.error)) +
      (r.last_error ? "\nآخرین خطا: " + esc_(trunc_(r.last_error, 120)) : ""),
      ikb_([[B_(bool_(r.active) ? "⛔️ غیرفعال" : "✅ فعال", "o:ftg:" + r.fj_id), B_("🗑 حذف", "o:fdel:" + r.fj_id)],
        [B_("↩️ بازگشت", "o:fj")]]));
    return;
  }
  if (a === "ftg") {
    const r = row_(T.FORCE_JOIN, p[2]);
    if (r) { patch_(T.FORCE_JOIN, r.fj_id, { active: bool_(r.active) ? "false" : "true", updated_at: Date.now() }); toast_(ctx, "تغییر شد"); }
    showFjAdmin_(ctx); return;
  }
  if (a === "fdel") {
    const r = row_(T.FORCE_JOIN, p[2]);
    if (r) { del_(T.FORCE_JOIN, r.fj_id); logAdmin_(ctx.userId, "fj_delete", r.chat_id, r.title); toast_(ctx, "حذف شد"); }
    showFjAdmin_(ctx); return;
  }
  // reaction gate
  if (a === "rx") { showReactionAdmin_(ctx); return; }
  if (a === "rxtg") { setCfg_("REACTION_ENABLED", cfgBool_("REACTION_ENABLED") ? "false" : "true"); showReactionAdmin_(ctx); return; }
  if (a === "rxtext") { setSess_(ctx.userId, "rx.text", {}); render_(ctx, "✏️ متن تعامل اجباری را بنویس:", ikb_([navRow_()])); return; }
  if (a === "rxemo") { setSess_(ctx.userId, "rx.emojis", {}); render_(ctx, "ایموجی‌ها را با کاما جدا بنویس (حداکثر ۸):", ikb_([navRow_()])); return; }
  // VIP
  if (a === "vip") { showVipAdmin_(ctx); return; }
  if (a === "vgive") { startVipGive_(ctx); return; }
  if (a === "vlist") {
    const list = rows_(T.VIP).sort(function (x, y) { return ms_(y.expires_at) - ms_(x.expires_at); });
    const lines = ["<b>👑 همهٔ اشتراک‌ها</b>", ""];
    if (!list.length) lines.push("خالی.");
    list.slice(0, 12).forEach(function (v) {
      const u = user_(v.user_id);
      lines.push("• " + esc_(userLabel_(u)) + " — " + esc_(v.status) + " تا " + fmtDate_(v.expires_at));
    });
    render_(ctx, lines.join("\n"), ikb_([B_("↩️ بازگشت", "o:vip")]));
    return;
  }
  if (a === "vset") { setSess_(ctx.userId, "set:VIP_PRICE", {});
    render_(ctx, "💰 قیمت VIP را بنویس (یا «—» برای حذف):", ikb_([navRow_()])); return; }
  if (a === "vrev") { revokeVip_(p[2]); logAdmin_(ctx.userId, "vip_revoke", p[2], ""); toast_(ctx, "VIP لغو شد"); showUserAdmin_(ctx, p[2]); return; }
  if (a === "uvip") { ownerGiveVipStart_(ctx, p[2]); return; }
  // orders
  if (a === "orders") { showOrders_(ctx, p[2] || "pending"); return; }
  if (a === "order") { showOrderAdmin_(ctx, p[2]); return; }
  if (a === "oarder") {
    const o = orderById_(p[2]);
    if (o) {
      const status = p[3] === "approve" ? "approved" : "rejected";
      patch_(T.AD_ORDERS, o.order_id, { status: status, updated_at: Date.now() });
      logAdmin_(ctx.userId, "order_" + status, o.order_id, "");
      queueNotif_(o.user_id, "ads", status === "approved"
        ? "✅ سفارش تبلیغاتی تو تأیید شد.\nجزئیات قیمت و زمان از طریق ربات اطلاع داده می‌شود."
        : "❌ متأسفانه سفارش تبلیغاتی تو رد شد.", { order: o.order_id });
      notifWorker_(3);
      toast_(ctx, status === "approved" ? "تأیید شد ✅" : "رد شد ❌");
    }
    showOrderAdmin_(ctx, p[2]); return;
  }
  if (a === "oprice") { setSess_(ctx.userId, "o.price:" + p[2], {});
    render_(ctx, "💰 قیمت و زمان انتشار را بنویس (مثلاً «500000 | فردا 20:»):", ikb_([navRow_()])); return; }
  if (a === "opay") {
    const o = orderById_(p[2]);
    if (o) { patch_(T.AD_ORDERS, o.order_id, { payment_status: o.payment_status === "paid" ? "unpaid" : "paid", updated_at: Date.now() }); toast_(ctx, "وضعیت پرداخت عوض شد"); }
    showOrderAdmin_(ctx, p[2]); return;
  }
  if (a === "opub") { ownerPublishOrder_(ctx, p[2]); return; }
  if (a === "oopen") {
    const o = orderById_(p[2]);
    if (o && o.media_file_id) sendMsg_(ctx.chatId, "📎 فایل سفارش:", null);
    if (o && o.media_file_id) sendPhoto_(ctx.chatId, o.media_file_id, "📎 " + esc_(o.name));
    return;
  }
  // users
  if (a === "users") { showUsers_(ctx, Number(p[2]) || 0); return; }
  if (a === "uv") { showUserAdmin_(ctx, p[2]); return; }
  if (a === "usearch") { setSess_(ctx.userId, "usearch", {});
    render_(ctx, "🔎 شناسه، نام یا آیدی کاربر را بنویس:", ikb_([navRow_()])); return; }
  if (a === "ublk") {
    const u = user_(p[2]);
    if (u) {
      const nowBlocked = !blocked_(u);
      patch_(T.USERS, p[2], nowBlocked ? { status: "blocked", blocked_reason: "owner" } : { status: "active", blocked_reason: "" });
      logAdmin_(ctx.userId, nowBlocked ? "user_block" : "user_unblock", p[2], "");
      toast_(ctx, nowBlocked ? "مسدود شد ⛔️" : "رفع مسدودی شد ✅");
    }
    showUserAdmin_(ctx, p[2]); return;
  }
  if (a === "umsg") { setSess_(ctx.userId, "o.msg:" + p[2], {});
    render_(ctx, "💌 متن پیام به کاربر:", ikb_([navRow_()])); return; }
  // tickets
  if (a === "tickets") { showTicketsAdmin_(ctx, p[2] || "open"); return; }
  if (a === "tk") { showTicketAdmin_(ctx, p[2]); return; }
  if (a === "treply") { setSess_(ctx.userId, "o.reply:" + p[2], {});
    render_(ctx, "✏️ متن پاسخ:", ikb_([navRow_()])); return; }
  if (a === "tok") { closeTicket_(ctx, p[2], "answered"); return; }
  if (a === "tclose") { closeTicket_(ctx, p[2], "closed"); return; }
  if (a === "reopen") { closeTicket_(ctx, p[2], "open"); return; }
  // stats / logs / settings
  if (a === "stats") { showStats_(ctx); return; }
  if (a === "sdaily") { showDailyStats_(ctx); return; }
  if (a === "bjob") { const n = broadcastJob(); toast_(ctx, fa_(n) + " پیام ارسال شد"); showBroadcastStatus_(ctx); return; }
  if (a === "bcast") { showBroadcastStatus_(ctx); return; }
  if (a === "bnew") { setSess_(ctx.userId, "bc.text", {});
    render_(ctx, "📨 متن پیام همگانی (به همهٔ کاربران ارسال می‌شود):", ikb_([navRow_()])); return; }
  if (a === "settings") { showSettings_(ctx); return; }
  if (a === "set") {
    if (p.length > 2) { setSess_(ctx.userId, "set:" + p.slice(2).join(":"), {});
      const key = p.slice(2).join(":");
      const found = OWNER_SETTINGS_KEYS.find(function (k) { return k[0] === key; });
      render_(ctx, "✏️ مقدار جدید <b>" + esc_(found ? found[1] : key) + "</b>:\nفعلی: <code>" + esc_(trunc_(cfg_(key), 200)) + "</code>",
        ikb_([navRow_()])); return;
    }
    showSettings_(ctx); return;
  }
  if (a === "maint") {
    setCfg_("MAINTENANCE_MODE", cfgBool_("MAINTENANCE_MODE") ? "false" : "true");
    toast_(ctx, cfgBool_("MAINTENANCE_MODE") ? "🛠 حالت تعمیرات روشن شد" : "🟢 حالت تعمیرات خاموش شد");
    showSettings_(ctx); return;
  }
  if (a === "logs") { showLogs_(ctx); return; }
  if (a === "logclean") {
    const sh = sheet_(T.ERROR_LOG);
    if (sh.getLastRow() > 200) sh.deleteRows(2, sh.getLastRow() - 200);
    toast_(ctx, "لاگ‌ها پاک‌سازی شد");
    showLogs_(ctx); return;
  }
}
// ───────────────────────────── owner input handlers ─────────────────────────────
function ownerGiveVipStart_(ctx, userId) {
  setSess_(ctx.userId, "vip.days", { user: String(userId) });
  render_(ctx, "👑 مدت VIP (روز) را بنویس — یا از گزینه‌ها:\n" + esc_(cfg_("VIP_DAYS_OPTIONS")),
    ikb_([navRow_()]));
}
function ownerGiveVipInput_(ctx, text) {
  const raw = String(text || "").trim();
  let userId = "";
  if (/^\d{4,}$/.test(raw)) userId = raw;
  else {
    const m = raw.match(/^@?([A-Za-z0-9_]{4,})$/);
    if (m) {
      const found = rows_(T.USERS).find(function (u) { return String(u.username || "").toLowerCase() === m[1].toLowerCase(); });
      if (found) userId = String(found.user_id);
    }
  }
  if (!userId || !user_(userId)) { toast_(ctx, "کاربر پیدا نشد؛ شناسهٔ عددی بفرست.", true); return; }
  ownerGiveVipStart_(ctx, userId);
}
function ownerGiveVipDays_(ctx, text) {
  const sess = getSess_(ctx.userId) || { data: {} };
  const userId = sess.data.user;
  const days = num_(text, 0);
  if (!userId || !days) { toast_(ctx, "مدت را عددی بنویس (مثلاً 30).", true); return; }
  grantVip_(userId, days, ctx.userId, "manual");
  logAdmin_(ctx.userId, "vip_grant", userId, days + "d");
  queueNotif_(userId, "vip", "👑 VIP برای " + fa_(days) + " روز فعال شد ✅\nازت ممنونیم!");
  notifWorker_(3);
  clearSess_(ctx.userId);
  toast_(ctx, "✅ VIP فعال شد");
  showUserAdmin_(ctx, userId);
}
function ownerSetSetting_(ctx, key, text) {
  if (OWNER_SETTINGS_KEYS.concat([["VIP_PRICE", ""]]).every(function (k) { return k[0] !== key; })) {
    // allow only known keys (VIP_PRICE edit flows through here too)
    if (key !== "VIP_PRICE") { toast_(ctx, "این کلید قابل ویرایش نیست.", true); return; }
  }
  const val = String(text || "").trim() === "—" ? "" : String(text || "");
  setCfg_(key, val);
  logAdmin_(ctx.userId, "setting_set", key, "");
  clearSess_(ctx.userId);
  toast_(ctx, "✅ ذخیره شد");
  showSettings_(ctx);
}
function ownerSearchUser_(ctx, q) {
  clearSess_(ctx.userId);
  const nq = norm_(q);
  const hits = rows_(T.USERS).filter(function (u) {
    return norm_(u.user_id).indexOf(nq) >= 0 || norm_(u.username).indexOf(nq) >= 0 ||
      norm_(u.first_name).indexOf(nq) >= 0 || norm_(u.ref_code).indexOf(nq) >= 0;
  }).slice(0, 8);
  const lines = ["🔎 نتیجهٔ جستجو:", ""];
  if (!hits.length) lines.push("نتیجه‌ای نشد.");
  const kb = hits.map(function (u) { return [B_(trunc_(userLabel_(u), 25) + " · " + u.user_id, "o:uv:" + u.user_id)]; });
  kb.push([B_("↩️ بازگشت", "o:users")]);
  render_(ctx, lines.join("\n"), ikb_(kb));
}
function ownerSendUserMsg_(ctx, userId, text) {
  const r = sendMsg_(userId, "💌 <b>پیام از طرف " + esc_(cfg_("BRAND_NAME")) + ":</b>\n\n" + esc_(text), null, { userId: userId });
  clearSess_(ctx.userId);
  toast_(ctx, r ? "ارسال شد ✅" : "ارسال ناموفق (کاربر ربات را بلاک کرده؟)", !r);
  showUserAdmin_(ctx, userId);
}
function ownerOrderPrice_(ctx, orderId, text) {
  const parts = String(text || "").split("|");
  const price = (parts[0] || "").trim();
  const when = (parts[1] || "").trim();
  const o = orderById_(orderId);
  if (!o) return;
  const patch = { price: trunc_(price, 80), updated_at: Date.now(), status: "approved" };
  if (when && when !== "—") {
    const t = parseWhen_(when);
    if (t) patch.scheduled_at = String(t);
  }
  patch_(T.AD_ORDERS, orderId, patch);
  queueNotif_(o.user_id, "ads", "✅ سفارش «" + esc_(trunc_(o.text || o.type, 40)) + "» تأیید شد." +
    (price ? "\n💰 قیمت: " + esc_(price) : "") +
    (patch.scheduled_at ? "\n📅 زمان انتشار: " + fmtDate_(patch.scheduled_at) : ""), { order: orderId });
  notifWorker_(3);
  clearSess_(ctx.userId);
  logAdmin_(ctx.userId, "order_price", orderId, price);
  toast_(ctx, "ثبت شد ✅");
  showOrderAdmin_(ctx, orderId);
}
// Publishes an approved order to the channel as a dedicated ad post.
function ownerPublishOrder_(ctx, orderId) {
  const o = orderById_(orderId);
  if (!o) return;
  const ch = mainChannel_();
  if (!ch) { toast_(ctx, "کانال اصلی متصل نیست.", true); return; }
  const lines = ["📢 <b>" + esc_(o.name) + "</b>"];
  if (o.text) lines.push("", esc_(o.text));
  if (o.link) lines.push("", "🔗 " + esc_(o.link));
  const kb = o.link ? ikb_([[B_("🔗 لینک تبلیغ", "x:noop"), U_("🔗 باز کردن", o.link)]]) : null;
  let msg = null;
  if (o.media_file_id) msg = sendPhoto_(ch.chat_id, o.media_file_id, trunc_(lines.join("\n"), 1000), kb);
  if (!msg) msg = sendMsg_(ch.chat_id, lines.join("\n"), kb);
  if (!msg) { toast_(ctx, "ارسال ناموفق بود.", true); return; }
  patch_(T.AD_ORDERS, orderId, { status: "published", scheduled_at: String(Date.now()), updated_at: Date.now() });
  patch_(T.CHANNELS, ch.channel_id, { last_post_at: Date.now() });
  logAdmin_(ctx.userId, "order_publish", orderId, "");
  queueNotif_(o.user_id, "ads", "📡 سفارش تبلیغاتی تو در کانال منتشر شد ✅", { order: orderId });
  notifWorker_(3);
  toast_(ctx, "📡 منتشر شد");
  showOrderAdmin_(ctx, orderId);
}
/* ═════════════════════════════ 180 — MP3 frame parser + automatic demo cut ═════════════════════════════ */

// A demo is cut from the actual MP3 (around the hook when possible) and uploaded to a
// staging chat; the returned file_id is stored so the demo can be re-sent free of charge.
const MP3_BITRATES_ = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const MP3_RATES_ = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 25: [11025, 12000, 8000] };
function cutBytes_(bytes, from, to) {
  const out = [];
  for (let i = from; i < to && i < bytes.length; i++) out.push(bytes[i]);
  return out;
}
function syncSafe_(b, o) { return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f); }
// Returns per-frame info for an MP3 byte array: {offset,len,energy,bitrate}
function analyzeMp3Frames_(bytes) {
  let i = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const ver = bytes[3], flags = bytes[5];
    const size = ver === 4 ? syncSafe_(bytes, 6) : ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
    i = 10 + size + ((flags & 0x10) ? 10 : 0);
  }
  const frames = [];
  const limit = bytes.length - 4;
  while (i < limit) {
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
    const verBits = (bytes[i + 1] >> 3) & 0x03, layer = (bytes[i + 1] >> 1) & 0x03;
    const bri = (bytes[i + 2] >> 4) & 0x0f, sri = (bytes[i + 2] >> 2) & 0x03, pad = (bytes[i + 2] >> 1) & 0x01;
    if (verBits === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) { i++; continue; }
    const version = verBits === 3 ? 1 : verBits === 2 ? 2 : 25;
    const bitrate = MP3_BITRATES_[version === 1 ? 1 : 2][bri] * 1000;
    const rate = MP3_RATES_[version][sri];
    const len = (version === 1 ? Math.floor((144000 * bitrate) / rate) : Math.floor((72000 * bitrate) / rate)) + pad;
    if (len < 24) { i++; continue; }
    let energy = 0, n = 0;
    for (let k = i + 4; k < i + Math.min(len, 200); k += 3) { energy += Math.abs((bytes[k] << 24) >> 24); n++; }
    frames.push({ offset: i, len: len, energy: n ? energy / n : 0, bitrate: bitrate });
    i += len;
    if (frames.length > 4000) break;
  }
  return frames;
}
function frameIndexAt_(frames, sec) {
  let idx = 0;
  while (idx < frames.length - 1 && idx * 0.026 < sec) idx++;
  return idx;
}
function buildDemoCut_(bytes, totalSec) {
  const want = cfgNum_("DEMO_SECONDS", 30) || 30;
  const frames = analyzeMp3Frames_(bytes);
  if (frames.length < 30) return null;
  const perFrame = totalSec > 0 ? totalSec / frames.length : 0.026;
  const frameSec = perFrame > 0.005 ? perFrame : 0.026;
  const frameCount = Math.ceil(want / frameSec);
  const skipFrames = frameIndexAt_(frames, 0);
  const pct = cfgNum_("DEMO_POSITION_PCT", 30) || 30;
  let startIdx = Math.floor((frames.length - frameCount) * (pct / 100));
  const vbr = new Set(frames.map(function (f) { return f.bitrate; })).size > 1;
  if (frames.length >= frameCount + 10) {
    if (vbr) {
      const win = Math.max(8, Math.min(120, Math.floor(frames.length / 10)));
      let best = -1, bestSum = -1;
      for (let s = 0; s + frameCount + win < frames.length; s += Math.max(1, Math.floor(win / 4))) {
        let sum = 0;
        for (let k = 0; k < frameCount; k++) sum += frames[s + k].energy;
        if (frameCount > 0 && sum / frameCount > bestSum) { bestSum = sum / frameCount; best = s; }
      }
      if (best > 0) startIdx = best;
    }
    startIdx = Math.max(startIdx, frameIndexAt_(frames, 4)); // avoid the intro
  }
  if (!(startIdx >= 0)) startIdx = skipFrames || 0;
  if (startIdx >= frames.length) startIdx = 0;
  const endIdx = Math.min(frames.length - 1, startIdx + frameCount);
  const from = frames[startIdx].offset, to = frames[endIdx].offset + frames[endIdx].len;
  return { bytes: cutBytes_(bytes, from, to), seconds: Math.round((endIdx - startIdx) * frameSec), fromSec: Math.round(startIdx * frameSec) };
}
function stagingChatId_() {
  const explicit = String(cfg_("STAGING_CHAT_ID") || "").trim();
  if (explicit) return explicit;
  const ids = allAdminIds_();
  return ids.length ? ids[0] : "";
}
// Downloads a full audio (file descriptor), cuts a demo, uploads it to the staging chat
// and returns a file descriptor suitable for putFile_/the wizard draft.
function autoCutFromBytes_(fullInfo, title) {
  if (!fullInfo || !fullInfo.file_id) return null;
  const chat = String(stagingChatId_());
  if (!chat) return null;
  const info = getFile_(fullInfo.file_id);
  if (!info || !info.file_path) return null;
  if (Number(info.file_size) > 18 * 1024 * 1024) return null;
  const blob = downloadFileBlob_(info.file_path);
  if (!blob) return null;
  const cut = buildDemoCut_(blob.getBytes(), Number(fullInfo.duration) || 0);
  if (!cut || !cut.bytes.length) return null;
  const uploaded = tgUpload_("sendAudio", {
    chat_id: chat,
    audio: Utilities.newBlob(cut.bytes, "audio/mpeg", "demo.mp3"),
    caption: "🎧 دموی خودکار «" + trunc_(title || "", 40) + "» · " + fa_(cut.seconds) + " ثانیه",
    title: "Demo — " + (title || ""),
    performer: "",
    duration: String(cut.seconds)
  });
  if (!uploaded.ok || !uploaded.result || !uploaded.result.audio) return null;
  const a = uploaded.result.audio;
  return {
    file_id: a.file_id, file_unique_id: a.file_unique_id || "", kind: "audio",
    file_name: "demo.mp3", mime_type: "audio/mpeg", file_size: a.file_size || cut.bytes.length,
    duration: cut.seconds
  };
}
/* ═════════════════════════════ 190 — spreadsheet menu, setup, token, webhook, triggers, backup, health ═════════════════════════════ */

// ───────────────────────────── setup, webhook, triggers ─────────────────────────────
// Sheet-menu toast. NOTE: SpreadsheetApp has NO .toast() — the method lives on
// the Spreadsheet object, and getActiveSpreadsheet() can be null in triggers.
// (The old direct call threw "SpreadsheetApp.toast is not a function".)
function uiToast_(msg, seconds) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss && typeof ss.toast === "function") { ss.toast(String(msg), "REX REMIX", Number(seconds) || 6); return; }
  } catch (e) {}
  try { if (typeof Logger !== "undefined") Logger.log(String(msg)); } catch (e) {}
}
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu("🎛 REX REMIX")
      .addItem("۱) ساخت دیتابیس", "setupProject")
      .addItem("۲) ثبت توکن ربات", "saveBotToken")
      .addItem("۳) ثبت شناسهٔ مالک", "setOwnerId")
      .addItem("🔎 بررسی توکن ربات", "tokenStatus")
      .addSeparator()
      .addItem("اتصال وب‌هوک", "connectWebhook")
      .addItem("بررسی وب‌هوک", "checkWebhook")
      .addItem("قطع وب‌هوک", "disconnectWebhook")
      .addItem("🔍 عیب‌یابی کامل", "diagnoseAll")
      .addSeparator()
      .addItem("نصب تریگرهای پس‌زمینه", "installAllTriggers")
      .addItem("اجرای صف انتشار الان", "runPublishQueueNow")
      .addItem("اجرای Forward الان", "runBroadcastNow")
      .addItem("نظافت فوری", "runMaintenanceNow")
      .addItem("بکاپ فوری", "runBackupNow")
      .addItem("ساخت دادهٔ نمونه", "seedDemoData")
      .addToUi();
  } catch (e) { /* not running from a spreadsheet UI */ }
}

function setupProject() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("این تابع را از داخل یک Google Sheet اجرا کن.");
  try { setScriptProp_("SPREADSHEET_ID", ss.getId()); }
  catch (e) {
    throw new Error("شناسهٔ Sheet در Script Properties ذخیره نشد: " + String(e.message || e) +
      "\nاین کد باید از داخل پروژهٔ Apps Script متصل به همین Sheet اجرا شود (Extensions → Apps Script).");
  }
  ensureSheets_();
  loadCfg_();
  Object.keys(DEFAULTS).forEach(function (k) { if (!CFG_MEMO_[k] && CFG_MEMO_[k] !== 0) setCfg_(k, DEFAULTS[k]); });
  ensureDefaultGenres_();
  [T.EVENTS, T.ADMIN_LOGS, T.ERROR_LOG].forEach(function (n) { try { invalidate_(n); } catch (e) {} });
  styleSheets_();
  uiToast_("✅ دیتابیس REX ساخته شد. حالا توکن ربات و شناسهٔ مالک را ثبت و وب‌هوک را وصل کن.", 10);
}
function ensureDefaultGenres_() {
  if (rows_(T.GENRES).length) return;
  GENRE_SEED.forEach(function (g, i) {
    put_(T.GENRES, { genre_id: "G_" + g[1].toUpperCase(), name: g[0], slug: g[1], active: "true", sort: i + 1, created_at: Date.now() });
  });
}
function styleSheets_() {
  Object.keys(SCHEMA).forEach(function (name) {
    try {
      const sh = sheet_(name);
      sh.getRange(1, 1, 1, SCHEMA[name].length).setFontWeight("bold").setBackground("#111111").setFontColor("#ffffff");
      sh.setFrozenRows(1);
    } catch (e) {}
  });
}
// «۲) ثبت توکن ربات» — validated against the value you just typed, then stored in Script Properties.
function saveBotToken() {
  const ui = SpreadsheetApp.getUi();
  try {
    let unameHint = "";
    try { unameHint = String(cfg_("BOT_USERNAME") || ""); } catch (e) { unameHint = ""; }
    const r = ui.prompt("توکن BotFather", "توکن ربات" + (unameHint ? " @" + unameHint : "") + " را وارد کن (فقط در Script Properties ذخیره می‌شود):", SpreadsheetApp.getUi().ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== SpreadsheetApp.getUi().Button.OK) return;
    const out = setBotTokenStrict_(r.getResponseText());
    ui.alert("✅ توکن ثبت شد.\n🤖 ربات: @" + (out.username || "—") + "\n🆔 " + String(out.id || "—") +
      "\n🔑 " + maskToken_(out.token) + "\n💾 محل ذخیره: " + out.storedIn +
      "\n\nقدم بعدی: «۳) ثبت شناسهٔ مالک»، بعد Deploy وب‌اپ و «اتصال وب‌هوک».");
  } catch (e) {
    ui.alert("❌ " + String((e && e.message) || e));
  }
}
function saveBotTokenFromEditor() {
  try {
    const out = setBotTokenStrict_(Browser.inputBox("REX REMIX — توکن", "توکن BotFather را بچسبان:", Browser.Buttons.OK_CANCEL));
    console.log("✅ BOT_TOKEN ذخیره شد (" + out.storedIn + ") برای @" + out.username + " — " + maskToken_(out.token));
  } catch (e) { console.error("❌ " + String((e && e.message) || e)); }
}
// «۳) ثبت شناسهٔ مالک» — the ONLY way ownership is granted (numeric Telegram user id).
function setOwnerId() {
  const ui = SpreadsheetApp.getUi();
  try {
    const r = ui.prompt("شناسهٔ مالک", "شناسهٔ عددی تلگرام مالک ربات را وارد کن (در ربات /id بزن):", SpreadsheetApp.getUi().ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== SpreadsheetApp.getUi().Button.OK) return;
    const id = en_(String(r.getResponseText() || "").trim()).replace(/[^\d]/g, "");
    if (!/^\d{4,}$/.test(id)) { ui.alert("❌ شناسهٔ عددی معتبر نیست. در ربات دستور /id را بزن و عدد را کپی کن."); return; }
    setCfg_("OWNER_ID", id);
    ui.alert("✅ شناسهٔ مالک ثبت شد: " + id + "\nحالا این کاربر در ربات به پنل سازنده دسترسی دارد.");
  } catch (e) { ui.alert("❌ " + String((e && e.message) || e)); }
}
function tokenStatus() {
  const stored = botToken_();
  const token = resolveBotToken_();
  if (!token) { console.log("❌ هیچ توکنی ذخیره نشده. «۲) ثبت توکن ربات» را اجرا کن."); return { ok: false }; }
  const me = telegramCallWith_(token, "getMe", {});
  console.log(me.ok
    ? "✅ توکن سالم است · @" + me.result.username + " · id=" + me.result.id + " · " + maskToken_(token) + (stored ? "" : " (از تب Settings خوانده شد)")
    : "❌ توکن ذخیره شده ولی تلگرام قبولش نکرد: " + (me.description || me.error_code));
  console.log("🔎 تشخیص:\n" + diagnoseToken_());
  return { ok: !!me.ok, me: me };
}
function diagnoseToken_() {
  const out = [];
  try { props_(); out.push("Script Properties: ✅ در دسترس"); }
  catch (e) { out.push("Script Properties: ❌ " + e.message); }
  if (!scriptProp_("SPREADSHEET_ID")) out.push("نکته: SPREADSHEET_ID ثبت نشده — «۱) ساخت دیتابیس» را از داخل Sheet اجرا کن.");
  const t = resolveBotToken_();
  out.push(t ? "توکن ذخیره‌شده: ✅ " + maskToken_(t) : "توکن ذخیره‌شده: ❌ خالی");
  if (!t) return out.join("\n");
  const me = telegramCallWith_(t, "getMe", {});
  out.push(me.ok ? "getMe: ✅ @" + me.result.username : "getMe: ❌ " + (me.description || me.error_code || "—"));
  out.push(cfg_("OWNER_ID") ? "مالک: ✅ " + cfg_("OWNER_ID") : "مالک: ❌ ثبت نشده («۳) ثبت شناسهٔ مالک»)");
  return out.join("\n");
}
function connectWebhook() {
  const ui = SpreadsheetApp.getUi();
  if (!resolveBotToken_()) { ui.alert("اول توکن را ثبت کن.\n\n" + diagnoseToken_()); return; }
  const r = ui.prompt("اتصال وب‌هوک", "URL وب‌اپ Deployشده که به /exec ختم می‌شود:", SpreadsheetApp.getUi().ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== SpreadsheetApp.getUi().Button.OK) return;
  const url = String(r.getResponseText() || "").trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url)) { ui.alert("URL باید با /exec تمام شود."); return; }
  try { setScriptProp_("WEB_APP_URL", url); }
  catch (e) { ui.alert("URL ذخیره نشد: " + String(e.message || e)); return; }
  const sec = getWebhookSecret_();
  const finalUrl = url + "?ws=" + encodeURIComponent(sec);
  // drop_pending_updates: a manual (re)connect is a deliberate troubleshooting
  // action — flushing the stale queue prevents an hour of queued updates from
  // arriving as a burst of duplicate replies the moment the endpoint recovers.
  const out = tg_("setWebhook", {
    url: finalUrl, max_connections: 40, drop_pending_updates: true,
    allowed_updates: ["message", "callback_query", "channel_post", "edited_channel_post", "my_chat_member"],
    secret_token: sec
  });
  if (out.ok) ui.alert("✅ وب‌هوک وصل شد و صف آپدیت‌های قدیمی پاک شد.\nحالا داخل ربات /start را بزن.");
  else ui.alert("خطا در setWebhook:\n" + String(out.description || "") + "\n\n" + diagnoseToken_());
}
function getWebhookSecret_() {
  let sec = scriptProp_("WEBHOOK_SECRET");
  if (!sec) { sec = rand_(40); setScriptProp_("WEBHOOK_SECRET", sec); }
  return sec;
}
function checkWebhook() {
  const r = tg_("getWebhookInfo", {});
  SpreadsheetApp.getUi().alert(r.ok ? "URL: " + (r.result.url || "—") + "\nدر انتظار: " + (r.result.pending_update_count || 0) +
    "\nآخرین خطا: " + (r.result.last_error_message || "ندارد") : JSON.stringify(r));
}
function disconnectWebhook() {
  const r = tg_("deleteWebhook", { drop_pending_updates: false });
  SpreadsheetApp.getUi().alert(r.ok ? "وب‌هوک قطع شد." : JSON.stringify(r));
}
function installAllTriggers() {
  const existing = ScriptApp.getProjectTriggers();
  const wanted = { publishQueueJob: 1, broadcastJob: 1, notifWorkerJob: 1, maintenanceJob: 1 };
  existing.forEach(function (t) { if (wanted[t.getHandlerFunction()]) { try { ScriptApp.deleteTrigger(t); } catch (e) {} } });
  ScriptApp.newTrigger("publishQueueJob").timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger("broadcastJob").timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger("notifWorkerJob").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("maintenanceJob").timeBased().everyDays(1).atHour(4).create();
  try { ScriptApp.newTrigger("installAllTriggers").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create(); } catch (e) {}
  uiToast_("✅ تریگرها نصب شدند.", 8);
}
// The minutely queue: publishes due scheduled tracks, then continues forward jobs.
function publishQueueJob() {
  const started = Date.now();
  let posted = 0;
  const due = rows_(T.TRACKS).filter(function (t) {
    return String(t.status) === "scheduled" && !t.deleted_at && ms_(t.release_at) && ms_(t.release_at) <= Date.now();
  }).sort(function (a, b) { return ms_(a.release_at) - ms_(b.release_at); });
  for (let i = 0; i < due.length && Date.now() - started < 20000; i++) {
    const res = publishTrack_(due[i]);
    if (res.ok) posted++;
    else if (res.error) patch_(T.TRACKS, due[i].track_id, { status: "draft", updated_at: Date.now() });
    sleep_(100);
  }
  // retry failed forward batches (flood control resumes here)
  if (Date.now() - started < 25000) broadcastJob();
  return posted;
}
function notifWorkerJob() { return notifWorker_(30); }
function maintenanceJob_() {
  let n = 0;
  try { n += vipExpiryScan_(); } catch (e) { logError_("vipExpiryScan", e); }
  // expire finished ad schedules
  rows_(T.ADS).forEach(function (a) {
    if (a.end_at && ms_(a.end_at) < Date.now() && a.active === "true") patch_(T.ADS, a.ad_id, { active: "false" });
  });
  // clean old sessions / logs (best effort)
  try {
    rows_(T.SESSIONS).forEach(function (s) { if (s.expires_at && ms_(s.expires_at) < Date.now()) del_(T.SESSIONS, s.session_key); });
  } catch (e) {}
  try {
    const sh = sheet_(T.ERROR_LOG);
    if (sh.getLastRow() > 500) sh.deleteRows(2, sh.getLastRow() - 500);
  } catch (e) {}
  return n;
}
function maintenanceJob() { return maintenanceJob_(); }
function runPublishQueueNow() { const n = publishQueueJob(); uiToast_("صف انتشار اجرا شد: " + n + " پست", 6); }
function runBroadcastNow() { const n = broadcastJob(); uiToast_("Forward: " + n + " پیام", 6); }
function runMaintenanceNow() { maintenanceJob_(); notifWorker_(40); uiToast_("نظافت انجام شد.", 6); }
function runBackupNow() { const u = makeBackup_(); uiToast_(u ? "بکاپ ساخته شد: " + u : "بکاپ ناموفق", 8); }

function makeBackup_() {
  try {
    const ss = db_();
    const name = "REX-Backup-" + Utilities.formatDate(new Date(), tz_(), "yyyyMMdd-HHmm");
    const file = DriveApp.getFileById(ss.getId());
    const copy = file.makeCopy(name);
    let folder = null;
    const it = DriveApp.getFoldersByName("REX-Backups");
    folder = it.hasNext() ? it.next() : DriveApp.createFolder("REX-Backups");
    folder.addFile(copy);
    DriveApp.getRootFolder().removeFile(copy);
    return copy.getUrl();
  } catch (e) { logError_("makeBackup_", e); return ""; }
}
// Sample data so a fresh install has something to show.
function seedDemoData() {
  ensureSheets_();
  if (rows_(T.TRACKS).length) { uiToast_("داده وجود دارد؛ نمونه ساخته نشد.", 6); return; }
  const now = Date.now();
  [["Toxic Remix", "Big Sad 1900", "Trap"], ["Night Drive", "ELIO", "Drill"], ["Lifeline Remix", "ericdoa", "Hip Hop"]].forEach(function (s, i) {
    put_(T.TRACKS, {
      track_id: newTrackId_(), title: s[0], artists: s[1], remixer_name: cfg_("BRAND_NAME"),
      description: "نمونهٔ ریمیکس برای تست ربات.", genre: s[2], duration: 185,
      cover_file_id: "", main_file_id: "", demo_file_id: "", access: "public", status: "published",
      release_at: now - i * 86400000, created_at: now - i * 86400000, updated_at: now,
      published_at: now - i * 86400000, ad_text: "", tags: "Remix PersianRemix",
      channel_id: "", post_message_id: "", post_chat_id: "",
      plays: 120 - i * 30, downloads: 45 - i * 10, likes: 12, favorites: 3, shares: 0, views: 200,
      deleted_at: "", meta: "{}"
    });
  });
  uiToast_("✅ سه ریمیکس نمونه ساخته شد. (فایل‌ها را بعداً با ویزارد جایگزین کن.)", 8);
}
// web app probe used by tests/tools
function healthCheck() {
  const out = { version: APP.VERSION, sheets: {}, bot: "", webhook: "", owner: "" };
  Object.keys(SCHEMA).forEach(function (n) { try { out.sheets[n] = sheet_(n).getLastRow(); } catch (e) { out.sheets[n] = "ERR"; } });
  const me = tg_("getMe", {});
  out.bot = me.ok ? "@" + me.result.username : "no token";
  const wh = tg_("getWebhookInfo", {});
  out.webhook = wh.ok ? (wh.result.url ? "set" : "not set") : "?";
  out.owner = cfg_("OWNER_ID") ? "set" : "missing";
  return out;
}
// «🔍 عیب‌یابی کامل» — one click that answers "why doesn't the bot respond".
function diagnoseAll() {
  const L = [];
  const ok = function (s) { L.push("✅ " + s); };
  const bad = function (s) { L.push("❌ " + s); };
  const warn = function (s) { L.push("⚠️ " + s); };
  // 1) environment
  try { props_(); ok("Script Properties در دسترس"); } catch (e) { bad("Script Properties: " + e.message); }
  let ss = null;
  try { ss = db_(); } catch (e) {}
  if (ss) ok("اتصال به اسپریدشیت" + (scriptProp_("SPREADSHEET_ID") ? " (با SPREADSHEET_ID)" : " (از پروژهٔ متصل)"));
  else bad("دیتابیس در دسترس نیست — پروژه باید از دل یک Google Sheet ساخته شده باشد (Extensions → Apps Script) و «۱) ساخت دیتابیس» خورده باشد.");
  // 2) tables
  try { ensureSheets_(); ok("همه تب‌ها و سرستون‌ها آماده‌اند"); } catch (e) { bad("ساخت تب‌ها: " + String(e.message || e)); }
  // 3) token
  const t = resolveBotToken_();
  if (!t) bad("توکن ربات ثبت نیست — «۲) ثبت توکن ربات»");
  else {
    const me = telegramCallWith_(t, "getMe", {});
    if (me.ok) ok("توکن سالم: @" + me.result.username);
    else bad("تلگرام توکن را قبول نکرد: " + String(me.description || me.error_code));
  }
  // 4) owner + maintenance
  if (cfg_("OWNER_ID")) ok("مالک: " + cfg_("OWNER_ID")); else bad("OWNER_ID ثبت نیست — «۳) ثبت شناسهٔ مالک»");
  if (cfgBool_("MAINTENANCE_MODE")) warn("MAINTENANCE_MODE روشن است — کاربران پیام تعمیر می‌بینند.");
  // 5) webhook
  const wh = tg_("getWebhookInfo", {});
  if (!wh.ok) bad("getWebhookInfo: " + String(wh.description || wh.error_code || "?"));
  else {
    const url = String((wh.result && wh.result.url) || "");
    if (!url) bad("وب‌هوک وصل نیست — «اتصال وب‌هوک» را بزن.");
    else {
      ok("وب‌هوک: " + url.replace(/\?.*$/, ""));
      if (!/\/exec(?:\?|$)/.test(url)) bad("URL وب‌هوک به /exec ختم نمی‌شود.");
      const pend = Number((wh.result.pending_update_count) || 0);
      if (pend) warn(pend + " آپدیت در صف مانده (پردازش نمی‌شوند؟).");
      if (wh.result.last_error_message) {
        bad("آخرین خطای تلگرام: " + wh.result.last_error_message);
        if (/302/.test(String(wh.result.last_error_message))) {
          bad("۳۰۲ یعنی گوگل دارد تلگرام را به صفحهٔ لاگین می‌فرستد ⇒ دسترسی وب‌اپ «Anyone» نیست (یا deployment تازه هنوز منتشر نشده). Deploy → Manage deployments → ویرایش/ New deployment → Who has access: Anyone → بعد«۵) اتصال وب‌هوک».");
        }
      } else ok("تلگرام خطایی گزارش نکرده.");
      const sec = scriptProp_("WEBHOOK_SECRET");
      const m = url.match(/[?&]ws=([^&]+)/);
      if (sec && m && decodeURIComponent(m[1]) !== sec) {
        bad("رمز ws در URL با WEBHOOK_SECRET نمی‌خواند → تلگرام FORBIDDEN می‌گیرد و ربات بی‌صدا جواب نمی‌دهد. «قطع وب‌هوک» بعد «اتصال وب‌هوک».");
      } else if (sec && !m) warn("URL پارامتر ws ندارد (رمز وب‌هوک نادیده گرفته می‌شود).");
      else ok("رمز وب‌هوک هماهنگ است.");
    }
  }
  // 6) background triggers
  try {
    const tr = ScriptApp.getProjectTriggers().map(function (x) { return x.getHandlerFunction(); });
    const need = ["publishQueueJob", "broadcastJob", "notifWorkerJob", "maintenanceJob"];
    const miss = need.filter(function (f) { return tr.indexOf(f) < 0; });
    if (miss.length) warn("تریگر نصب نیست: " + miss.join(", ") + " — «نصب تریگرهای پس‌زمینه».");
    else ok("تریگرهای پس‌زمینه نصب‌اند.");
  } catch (e) { warn("خواندن تریگرها: " + String(e.message || e)); }
  // 7) last internal errors
  try {
    const errs = rows_(T.ERROR_LOG);
    if (errs.length) {
      warn(errs.length + " خطای ثبت‌شده در ErrorLogs — آخرین‌ها:");
      errs.slice(-5).forEach(function (r) {
        L.push("   • [" + String(r.where) + "] " + trunc_(String(r.message), 160) + " — " + relTime_(r.created_at));
      });
      const lastErr = errs[errs.length - 1];
      if (lastErr && /InlineKeyboardButton must be an Object/.test(String(lastErr.message))) {
        warn("جدیدترین خطا کیبورد نامعتبر است ⇒ نشانهٔ کد مستقرِ قدیمی. code.js جدید را پِیست و Deploy → New version کن، بعد /start بزن و دوباره عیب‌یابی کن.");
      }
    } else ok("هیچ خطایی در ErrorLogs نیست.");
  } catch (e) { warn("خواندن ErrorLogs: " + String(e.message || e)); }
  const report = L.join("\n");
  try { console.log("DIAGNOSE\n" + report); } catch (e) {}
  try { SpreadsheetApp.getUi().alert("🔍 عیب‌یابی کامل\n\n" + report); } catch (e) {}
  return report;
}
