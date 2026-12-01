/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  REX REMIX — One Bot. Every Remixer. One Remix Universe.
 *  A central Telegram bot on Google Apps Script + Google Sheets (Persian UI).
 *  Bot: @REXREMIX_BOT
 *
 *  SINGLE FILE — this is the whole bot. Paste it into Code.gs of an Apps Script
 *  project bound to a Google Sheet, then run the menu items in order:
 *    1) setupProject      2) saveBotToken     3) deploy as web app (/exec)
 *    4) connectWebhook    5) installAllTriggers
 *
 *  Contents
 *   00   constants · sheet schemas · default settings · roles · menus · templates
 *   10   text / date / id / crypto helpers
 *   20   Google Sheets data layer (keyed lookups, upserts, counters, settings)
 *   30   Telegram Bot API transport, keyboards, rendering
 *   40   per-user session + navigation stack (back button state)
 *   50   users, platform staff, remixer team roles, plans
 *   60   multi-layer forced membership (global + per remixer/channel)
 *   70   domain models: track pool, ranking, anti-fraud, search, downloads, files
 *   80   REX DISCOVER — public listener experience
 *   90   REX STUDIO — remixer panel, channels, track wizard
 *   100  REX CONTROL — platform admin screens
 *   110  publish engine (coming soon, release, queue, channel posts)
 *   120  notifications, reminders, broadcasts, maintenance jobs
 *   130  support: tickets, reports, suggestions
 *   140  webhook entry (doPost/doGet), update routing, deep links
 *   145  dispatchers: studio / channel / support, wizard + publish actions
 *   150  REX CONTROL dispatcher + admin helpers
 *   155  extra text/media flow states
 *   160  MP3 frame parser + automatic demo cut
 *   170  spreadsheet menu, setup, token, webhook, triggers, backup, health
 * ═══════════════════════════════════════════════════════════════════════════════
 */

/* ═════════════════════════════ 00 — constants · sheet schemas · default settings · roles · menus · templates ═════════════════════════════ */

const APP = {
  VERSION: "1.0.0",
  BRAND: "REX REMIX",
  BOT_USERNAME: "REXREMIX_BOT",
  TZ: "Asia/Tehran",
  EPOCH: Date.UTC(2024, 0, 1)
};

// ───────────────────────────── tables (Google Sheets tabs) ─────────────────────────────
const T = {
  SETTINGS: "Settings", USERS: "Users", REMIXERS: "Remixers", CHANNELS: "Channels",
  TRACKS: "Tracks", TRACK_FILES: "TrackFiles", RELEASES: "Releases",
  MEMBERSHIP_RULES: "MembershipRules", DOWNLOADS: "Downloads", PLAYS: "Plays",
  FOLLOWS: "Follows", FAVORITES: "Favorites", VOTES: "Votes",
  SUBSCRIPTIONS: "Subscriptions", PLANS: "Plans", PAYMENTS: "Payments", STAFF: "Staff",
  NOTIFICATIONS: "Notifications", TICKETS: "SupportTickets", TICKET_MESSAGES: "TicketMessages",
  CAMPAIGNS: "Campaigns", REFERRALS: "Referrals", ADMIN_LOGS: "AdminLogs",
  CATEGORIES: "Categories", SECTIONS: "Sections", DAILY_STATS: "DailyStats", EVENTS: "Events",
  PLAYLISTS: "Playlists", PLAYLIST_ITEMS: "PlaylistItems", SUGGESTIONS: "Suggestions",
  REPORTS: "Reports", REMINDERS: "Reminders", ADS: "Ads", BROADCASTS: "Broadcasts",
  SESSIONS: "Sessions", ERROR_LOG: "ErrorLog", SEARCH_LOG: "SearchLog"
};

// The first column of every table is its primary key.
const SCHEMA = {
  Settings: ["key", "value", "updated_at"],
  Users: ["user_id", "username", "first_name", "last_name", "menu_mode", "status", "joined_at", "last_seen_at",
    "source", "source_ref", "source_remixer", "source_channel", "source_campaign", "ref_code", "invited_by",
    "special_access", "notif_release", "notif_pick", "notif_coming", "notif_suggest", "notif_support",
    "downloads_count", "plays_count", "search_history", "blocked_reason", "meta"],
  Remixers: ["remixer_id", "owner_user_id", "display_name", "slug", "bio", "photo_file_id", "status", "verified",
    "plan_id", "plan_expires_at", "badge", "social", "approved_by", "approved_at", "created_at", "updated_at",
    "deleted_at", "note"],
  Channels: ["channel_id", "remixer_id", "chat_id", "username", "title", "invite_link", "usages", "status",
    "can_post", "can_check", "template_key", "caption_template", "footer_template", "underpost_template",
    "auto_capture", "underpost", "fj_enabled", "fj_sort", "post_settings", "connected_at", "last_check_at",
    "last_error", "last_post_at", "members", "sort"],
  Tracks: ["track_id", "remixer_id", "channel_id", "title", "artists", "remixer_name", "description", "genre",
    "category_id", "duration", "cover_file_id", "main_file_id", "demo_file_id", "status", "is_public",
    "release_at", "created_at", "updated_at", "published_at", "code", "tags", "source", "source_key", "auto_meta",
    "plays", "downloads", "likes", "shares", "views", "entries", "featured", "pinned", "premiere", "reports",
    "license_note", "license_file_id", "deleted_at", "meta"],
  TrackFiles: ["file_key", "track_id", "kind", "file_id", "file_unique_id", "file_name", "mime_type", "file_size",
    "duration", "active", "created_at"],
  Releases: ["release_id", "track_id", "channel_id", "remixer_id", "kind", "status", "scheduled_at", "published_at",
    "message_ids", "attempts", "last_error", "template_key", "caption", "created_at", "updated_at"],
  MembershipRules: ["rule_id", "scope", "remixer_id", "channel_id", "chat_id", "title", "invite_link", "active",
    "sort", "message", "special", "last_check_at", "last_error", "created_at", "updated_at"],
  Downloads: ["download_key", "user_id", "track_id", "remixer_id", "channel_id", "campaign", "first_at", "last_at", "count"],
  Plays: ["play_key", "user_id", "track_id", "remixer_id", "channel_id", "count", "first_at", "last_at"],
  Follows: ["follow_key", "user_id", "remixer_id", "created_at"],
  Favorites: ["fav_key", "user_id", "track_id", "created_at"],
  Votes: ["vote_key", "user_id", "track_id", "value", "created_at"],
  Subscriptions: ["subscription_id", "remixer_id", "user_id", "plan_id", "status", "starts_at", "expires_at",
    "granted_by", "payment_id", "note", "created_at", "updated_at"],
  Plans: ["plan_id", "name", "price", "days", "max_channels", "max_scheduled", "advanced_stats", "max_team",
    "campaigns", "priority_support", "active", "sort", "created_at"],
  Payments: ["payment_id", "user_id", "remixer_id", "plan_id", "amount", "ref_code", "receipt_file_id",
    "discount_code", "status", "admin_note", "created_at", "reviewed_by", "reviewed_at"],
  Staff: ["staff_key", "user_id", "remixer_id", "role", "active", "invited_by", "created_at", "updated_at"],
  Notifications: ["notif_id", "user_id", "type", "text", "payload", "status", "created_at", "sent_at", "read_at", "error"],
  SupportTickets: ["ticket_id", "code", "user_id", "remixer_id", "category", "subject", "priority", "status",
    "assigned_to", "resolution", "created_at", "updated_at", "closed_at"],
  TicketMessages: ["msg_id", "ticket_id", "sender_type", "sender_id", "text", "file_id", "created_at"],
  Campaigns: ["campaign_id", "remixer_id", "track_id", "name", "code", "channels", "start_at", "end_at", "status", "created_at"],
  Referrals: ["code", "owner_user_id", "kind", "discount_percent", "max_uses", "used_count", "active", "expires_at", "created_at"],
  AdminLogs: ["log_id", "actor_id", "actor_role", "remixer_id", "action", "target", "details", "created_at"],
  Categories: ["category_id", "name", "slug", "kind", "active", "sort", "created_at"],
  Sections: ["section_id", "key", "title", "enabled", "sort", "limit", "mode", "manual_tracks", "window_days", "updated_at"],
  DailyStats: ["stat_key", "scope", "date", "plays", "downloads", "views", "shares", "likes", "entries", "new_users"],
  Events: ["event_id", "type", "user_id", "track_id", "remixer_id", "channel_id", "campaign", "source", "meta", "created_at"],
  Playlists: ["playlist_id", "user_id", "name", "created_at", "updated_at"],
  PlaylistItems: ["item_key", "playlist_id", "track_id", "sort", "created_at"],
  Suggestions: ["suggestion_id", "user_id", "kind", "artist", "song", "link", "note", "status", "reviewed_by", "created_at"],
  Reports: ["report_id", "user_id", "target_type", "target_id", "kind", "text", "status", "resolution", "resolved_by",
    "created_at", "resolved_at"],
  Reminders: ["reminder_key", "user_id", "track_id", "created_at"],
  Ads: ["ad_id", "owner_remixer_id", "title", "text", "media_file_id", "placement", "start_param", "start_at", "end_at",
    "price", "status", "payment_status", "clicks", "entries", "created_at"],
  Broadcasts: ["broadcast_id", "target", "text", "media_file_id", "status", "total", "sent", "failed", "cursor",
    "created_by", "scheduled_at", "created_at", "last_error"],
  Sessions: ["session_key", "state", "data", "updated_at", "expires_at"],
  ErrorLog: ["log_id", "where", "message", "extra", "user_id", "created_at"],
  SearchLog: ["search_key", "query", "date", "count"]
};

// ───────────────────────────── default settings ─────────────────────────────
const DEFAULTS = {
  BOT_USERNAME: "REXREMIX_BOT",
  BRAND_NAME: "REX REMIX",
  ADMIN_IDS: "",
  WELCOME_TEXT: "به دنیای ریمیکس‌ها خوش اومدی 🎧\nاینجا می‌تونی ریمیکس‌های تازه رو کشف کنی، بشنوی و دانلود کنی.",
  FORCE_JOIN_TEXT: "برای ادامه، ابتدا در کانال‌های زیر عضو شو و بعد «بررسی عضویت» را بزن:",
  FJ_ERROR_TEXT: "ربات به یکی از کانال‌های عضویت اجباری دسترسی ندارد. لطفاً به پشتیبانی اطلاع بده.",
  FJ_REMIXER_TEXT: "برای دریافت این ریمیکس، در کانال‌های ریمیکسر هم عضو شو:",
  MAINTENANCE_MODE: "false",
  MAINTENANCE_TEXT: "🛠 ربات موقتاً در حال به‌روزرسانی است. کمی بعد دوباره امتحان کن.",
  ERROR_TEXT: "خطایی رخ داد. دوباره تلاش کن یا از «پشتیبانی» کمک بگیر.",
  SUPPORT_CHANNEL: "",
  ANNOUNCEMENT_CHANNEL: "",
  SUPPORT_TEXT: "پیامت را بفرست؛ تیم پشتیبانی در اولین فرصت پاسخ می‌دهد.",
  // forced membership
  FJ_ENABLED: "true",
  FJ_FAIL_OPEN: "true",
  FJ_CACHE_SECONDS: "45",
  // approvals
  REMIXER_APPROVAL_REQUIRED: "true",
  TRACK_APPROVAL_MODE: "unverified", // all | unverified | none
  // publishing
  PUBLISH_ENABLED: "true",
  PUBLISH_INTERVAL_MIN: "1",
  PUBLISH_DAILY_CAP: "80",
  PUBLISH_MAX_ATTEMPTS: "3",
  COMING_SOON_ENABLED: "true",
  COMING_SOON_HOURS: "24",
  COMING_SOON_TEXT: "⏳ به‌زودی",
  DEFAULT_TEMPLATE: "classic",
  POST_DOWNLOAD_TEXT: "⬇️ دریافت ریمیکس",
  POST_LISTEN_TEXT: "▶️ شنیدن",
  POST_LIKE_TEXT: "❤️ پسندیدن",
  POST_SHARE_TEXT: "🔗 اشتراک‌گذاری",
  UNDERPOST_ENABLED: "true",
  UNDERPOST_TEMPLATE: "⬇️ دریافت نسخهٔ کامل «{title}» در ربات {brand}\n🆔 {channel}\n🎛️ {remixer}",
  AUTO_CAPTURE_ENABLED: "true",
  AUTO_DEMO_CLEANUP: "false",
  DEMO_KEEP_DAYS: "30",
  AUTO_PUBLIC: "false",
  DEMO_SECONDS: "30",
  DEMO_REQUIRED: "false",
  DEMO_POSITION_PCT: "30",
  MAX_AUDIO_MB: "50",
  // limits
  RATE_MSG_PER_MIN: "30",
  RATE_DOWNLOADS_PER_HOUR: "30",
  RATE_SEARCH_PER_MIN: "12",
  PAGE_SIZE: "6",
  TIMEZONE: "Asia/Tehran",
  // notifications
  NOTIFY_RELEASE: "true",
  NOTIFY_PICK: "true",
  NOTIFY_SUGGEST: "true",
  NOTIFY_WEEKLY_STATS: "true",
  REMINDER_ENABLED: "true",
  // payments
  PAYMENT_CARD_NUMBER: "",
  PAYMENT_CARD_HOLDER: "",
  PAYMENT_INSTRUCTIONS: "مبلغ را به کارت بالا واریز کن، سپس کد پیگیری یا عکس رسید را بفرست.",
  CURRENCY: "تومان",
  // ranking / public stats
  TREND_WINDOW_DAYS: "7",
  LEADERBOARD_PUBLIC: "true",
  SPIKE_DOWNLOADS_10MIN: "150",
  FRAUD_GUARD_ENABLED: "true",
  FRAUD_MAX_DL_PER_HOUR: "12",
  FRAUD_MIN_AGE_MIN: "5",
  FRAUD_TRACK_HOUR_CAP: "120",
  // housekeeping
  LOG_RETENTION_DAYS: "45",
  BACKUP_ENABLED: "false",
  ADMIN_ERROR_NOTIFY: "true",
  SEARCH_HISTORY_MAX: "8",
  MAX_PLAYLISTS: "20",
  MAX_PLAYLIST_ITEMS: "100",
  TRACK_CODE_PREFIX: "RX",
  DEFAULT_HASHTAGS: "Remix,REXRemix",
  INVITE_BONUS_DAYS: "7",
  STAGING_CHAT_ID: ""
};

// ───────────────────────────── roles & permissions ─────────────────────────────
// Platform staff (REX CONTROL). super_admin has everything.
const ROLE_PERMS = {
  super_admin: ["*"],
  content_admin: ["dashboard", "archive", "sections", "picks", "trends", "remixers", "reports", "suggestions"],
  support_admin: ["dashboard", "tickets", "users", "reports"],
  finance_admin: ["dashboard", "revenue", "subscriptions", "ads", "payments"],
  publish_supervisor: ["dashboard", "releases", "channels", "trends", "remixers"]
};
const ROLE_LABELS = {
  super_admin: "مدیر کل", content_admin: "مدیر محتوا", support_admin: "مدیر پشتیبانی",
  finance_admin: "مدیر مالی", publish_supervisor: "ناظر انتشار"
};
const PERM_LABELS = {
  dashboard: "داشبورد", users: "کاربران", remixers: "ریمیکسرها", archive: "آرشیو آثار", sections: "بخش‌های صفحه اصلی",
  picks: "منتخب‌ها", channels: "کانال‌ها", releases: "انتشارها", trends: "ترندها", revenue: "درآمد",
  subscriptions: "اشتراک‌ها", ads: "تبلیغات", tickets: "پشتیبانی", staff: "مدیران", settings: "تنظیمات",
  broadcast: "پیام همگانی", reports: "گزارش‌ها", suggestions: "پیشنهادها", payments: "پرداخت‌ها"
};

// Team roles inside one remixer panel (REX STUDIO).
const TEAM_PERMS = {
  owner: ["*"],
  admin: ["tracks.add", "tracks.edit", "tracks.delete", "tracks.publish", "channels.add", "channels.manage",
    "fj.manage", "stats.view", "stats.advanced", "links.view", "profile.edit", "team.view"],
  publisher: ["tracks.add", "tracks.edit", "tracks.publish", "stats.view", "links.view"],
  analyst: ["stats.view", "stats.advanced", "links.view"],
  viewer: ["stats.view"]
};
const TEAM_LABELS = { owner: "مالک پنل", admin: "مدیر", publisher: "ناشر", analyst: "تحلیلگر", viewer: "ناظر" };

// ───────────────────────────── channel usage types ─────────────────────────────
const USAGES = {
  demo: { label: "کانال انتشار دمو", icon: "🎧" },
  full: { label: "کانال انتشار نسخه کامل", icon: "💿" },
  force_join: { label: "کانال عضویت اجباری", icon: "🔐" },
  announcement: { label: "کانال اطلاع‌رسانی", icon: "📢" },
  archive: { label: "کانال آرشیو", icon: "🗄" }
};

// ───────────────────────────── post templates ─────────────────────────────
// cover: send cover photo · audio: none | demo | full · audioReply: audio as reply to cover
const TEMPLATES = {
  classic: {
    label: "کلاسیک", cover: true, audio: "demo", audioReply: true,
    caption: "🎧 {title}\n👤 {artists}\n🎛️ ریمیکسر: {remixer}\n{genre}\n{description}\n{tags}"
  },
  story: {
    label: "داستانی", cover: true, audio: "none", audioReply: false,
    caption: "📖 {title}\n👤 {artists}\n🎛️ {remixer}\n{description}\n{tags}"
  },
  audio_only: {
    label: "فقط صوت", cover: false, audio: "demo", audioReply: false,
    caption: "🎧 {title}\n👤 {artists} · 🎛️ {remixer}\n{genre}\n{tags}"
  },
  full_track: {
    label: "نسخه کامل", cover: false, audio: "full", audioReply: false,
    caption: "💿 {title}\n👤 {artists} · 🎛️ {remixer}\n{genre}\n{description}\n{tags}"
  },
  vip: {
    label: "ویژه", cover: true, audio: "demo", audioReply: true,
    caption: "💎 ویژه\n🎧 {title}\n👤 {artists}\n🎛️ ریمیکسر: {remixer}\n{genre}\n{description}\n{tags}"
  },
  remix: {
    label: "ریمیکس", cover: true, audio: "demo", audioReply: true,
    caption: "🔥 REMIX\n🎧 {title}\n👤 {artists}\n🎛️ ریمیکسر: {remixer}\n{genre}\n{description}\n{tags}"
  },
  minimal: {
    label: "مینیمال", cover: false, audio: "none", audioReply: false,
    caption: "🎧 {title} — {artists}\n🎛️ {remixer}\n{tags}"
  }
};
const DEFAULT_FOOTER = "📡 {channel}\n🆔 {channel_id} · {brand}";

// ───────────────────────────── reply-keyboard menus ─────────────────────────────
// Each entry: [button label, action key]
const MENU = {
  discover: [
    ["🔥 پرطرفدارها", "d.trending"], ["🎧 بیشترین شنیده‌شده", "d.played"], ["⬇️ بیشترین دانلود", "d.downloaded"],
    ["🆕 تازه منتشرشده", "d.newest"], ["⏳ به‌زودی", "d.coming"], ["👑 منتخب REX", "d.picks"],
    ["🎲 تصادفی", "d.random"], ["✨ پیشنهادی", "d.recommended"], ["📚 آرشیو ریمیکس", "d.archive"],
    ["🔎 جستجو", "d.search"], ["🎚️ ریمیکسرها", "d.remixers"], ["🏆 رتبه‌بندی", "d.leaderboard"],
    ["❤️ ذخیره‌شده‌ها", "d.saved"], ["👤 حساب من", "u.account"], ["🛠️ پشتیبانی", "sup.home"],
  ["➕ ساخت پنل ریمیکسر", "st.new"]
  ],
  studio: [
    ["➕ ثبت ریمیکس", "s.new"], ["🎵 آثار من", "s.tracks"], ["📡 کانال‌های من", "s.channels"],
    ["🔐 عضویت اجباری", "s.fj"], ["📊 آمار پنل", "s.stats"], ["🔗 لینک اختصاصی", "s.links"],
    ["👥 همکاران", "s.team"], ["👤 پروفایل من", "s.profile"], ["💳 اشتراک", "s.sub"],
    ["🎧 پشتیبانی", "sup.home"], ["🌐 بخش عمومی", "mode.discover"]
  ],
  control: [
    ["📈 داشبورد", "c.home"], ["👤 کاربران", "c.users"], ["🎚️ ریمیکسرها", "c.remixers"],
    ["🎵 آرشیو آثار", "c.archive"], ["📡 کانال‌ها", "c.channels"], ["📤 انتشارها", "c.releases"],
    ["🔥 ترندها", "c.trends"], ["👑 منتخب‌ها", "c.picks"], ["💰 درآمد", "c.revenue"],
    ["💳 اشتراک‌ها", "c.subs"], ["📢 تبلیغات", "c.ads"], ["🎫 پشتیبانی", "c.tickets"],
    ["🛡️ مدیران", "c.staff"], ["⚙️ تنظیمات", "c.settings"], ["🌐 بخش عمومی", "mode.discover"]
  ]
};
const MENU_SWITCH = { "mode.discover": "discover", "mode.studio": "studio", "mode.control": "control" };
const MENU_EXTRA = { studio: ["🎛️ استودیو", "mode.studio"], control: ["🛡️ کنترل", "mode.control"] };

// Track lifecycle
const TRACK_STATUS = {
  draft: "پیش‌نویس", pending: "در انتظار تأیید", scheduled: "زمان‌بندی‌شده", coming_soon: "Coming Soon",
  published: "منتشرشده", stopped: "متوقف‌شده", rejected: "ردشده", archived: "بایگانی‌شده"
};
const FEATURED_TYPES = {
  none: "—", day: "منتخب روز", week: "منتخب هفته", month: "منتخب ماه",
  manager: "پیشنهاد مدیریت", special: "اثر ویژه", ad: "اثر تبلیغاتی"
};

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
  let sh = ss.getSheetByName(name);
  if (!sh) {
    const hdr = SCHEMA[name] || ["key", "value"];
    try { sh = ss.insertSheet(name); } catch (e) { sh = ss.getSheetByName(name); }
    if (!sh) throw new Error("sheet not available: " + name);
    if (sh.getMaxColumns() < hdr.length) sh.insertColumnsAfter(sh.getMaxColumns(), hdr.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, hdr.length).setValues([hdr]);
    sh.setFrozenRows(1);
  }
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
function logAdmin_(actorId, action, target, details, remixerId, role) {
  try {
    const sh = sheet_(T.ADMIN_LOGS);
    sh.appendRow([uid_("L"), String(actorId || ""), String(role || ""), String(remixerId || ""), String(action || ""),
      String(target || ""), trunc_(typeof details === "string" ? details : JSON.stringify(details || {}), 800), Date.now()]);
  } catch (e) {}
}
function putEvent_(type, o) {
  try {
    const sh = sheet_(T.EVENTS);
    sh.appendRow([uid_("V"), type, String(o.user_id || ""), String(o.track_id || ""), String(o.remixer_id || ""),
      String(o.channel_id || ""), String(o.campaign || ""), String(o.source || ""),
      trunc_(JSON.stringify(o.meta || {}), 400), Date.now()]);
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
function copyMsg_(toChatId, fromChatId, messageId) {
  const r = tg_("copyMessage", { chat_id: toChatId, from_chat_id: fromChatId, message_id: messageId });
  return r.ok ? r.result : null;
}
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
  const home = String(ctx && ctx.chatId ? "" : "") + B_("🏠 خانه", "x:home");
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

/* ═════════════════════════════ 50 — users, platform staff, remixer team roles, plans ═════════════════════════════ */

// ───────────────────────────── users, staff, remixers, channels, plans ─────────────────────────────
function user_(userId) { return row_(T.USERS, String(userId || "")); }
function isBlocked_(userId) { const u = user_(userId); return !u || String(u.status) === "blocked"; }
function markBotBlocked_(userId, flag) {
  const u = user_(userId);
  if (!u) return;
  const meta = json_(u.meta, {});
  if (!!meta.botBlocked === !!flag) return;
  meta.botBlocked = !!flag;
  patch_(T.USERS, u.user_id, { meta: JSON.stringify(meta) });
}
function botBlocked_(userId) { const u = user_(userId); return !!(u && json_(u.meta, {}).botBlocked); }
function uniqueRefCode_() {
  for (let i = 0; i < 10; i++) {
    const c = rand_(6).toUpperCase();
    if (!rowBy_(T.USERS, "ref_code", c)) return c;
  }
  return rand_(8).toUpperCase();
}
// Creates the user on first contact, otherwise refreshes the Telegram profile fields.
function ensureUser_(from, src) {
  const id = String(from.id), now = Date.now();
  let u = row_(T.USERS, id);
  if (!u) {
    u = put_(T.USERS, {
      user_id: id, username: from.username || "", first_name: from.first_name || "", last_name: from.last_name || "",
      menu_mode: "discover", status: "active", joined_at: now, last_seen_at: now,
      source: (src && src.type) || "direct", source_ref: (src && src.ref) || "",
      source_remixer: (src && src.remixerId) || "", source_channel: (src && src.channelId) || "",
      source_campaign: (src && src.campaign) || "",
      ref_code: uniqueRefCode_(), invited_by: (src && src.type === "invite") ? src.ref : "",
      special_access: "false", notif_release: "true", notif_pick: "true", notif_coming: "true",
      notif_suggest: "true", notif_support: "true", downloads_count: 0, plays_count: 0,
      search_history: "[]", blocked_reason: "", meta: "{}"
    });
    u._new = true;
    statBump_("g", "new_users", 1);
    if (src && src.remixerId) statBump_("r:" + src.remixerId, "new_users", 1);
    if (src && src.channelId) statBump_("c:" + src.channelId, "new_users", 1);
    if (src && src.campaign) statBump_("k:" + src.campaign, "new_users", 1);
    if (src && src.type === "invite") {
      // referral bookkeeping + the promised trial bonus for the new account's future panel
      const ref = row_(T.REFERRALS, String(src.ref));
      if (ref) {
        patch_(T.REFERRALS, ref.code, { used_count: (Number(ref.used_count) || 0) + 1 });
        const bonus = cfgNum_("INVITE_BONUS_DAYS", 7);
        if (bonus > 0) {
          patch_(T.USERS, id, { meta: JSON.stringify({ invite: { code: ref.code, bonus_days: bonus, by: ref.owner_user_id } }) });
          notifyUser_(ref.owner_user_id, "🎁 یک نفر با کد دعوت تو وارد REX شد.\n" + fa_(bonus) + " روز اعتبار هدیه برای پنل تو ثبت می‌شود.");
        }
      }
    }
  } else {
    const p = {};
    if (from.username && from.username !== u.username) p.username = from.username;
    if (from.first_name && from.first_name !== u.first_name) p.first_name = from.first_name;
    if (from.last_name && from.last_name !== u.last_name) p.last_name = from.last_name;
    if (now - ms_(u.last_seen_at) > 60000) p.last_seen_at = now;
    if (Object.keys(p).length) u = patch_(T.USERS, id, p);
    u._new = false;
  }
  return u;
}
function displayName_(u) {
  if (!u) return "کاربر";
  const n = ((u.first_name || "") + " " + (u.last_name || "")).trim();
  return n || (u.username ? "@" + u.username : String(u.user_id));
}
function specialAccess_(userId) { const u = user_(userId); return !!(u && bool_(u.special_access)); }

// ── platform staff (REX CONTROL)
function adminIds_() { return String(cfg_("ADMIN_IDS") || "").split(/[\s,،]+/).filter(Boolean); }
function staff_(userId) { return row_(T.STAFF, String(userId) + "|"); }
function isSuperAdmin_(userId) {
  if (adminIds_().indexOf(String(userId)) >= 0) return true;
  const s = staff_(userId);
  return !!(s && bool_(s.active) && s.role === "super_admin");
}
function hasPerm_(userId, perm) {
  if (isSuperAdmin_(userId)) return true;
  const s = staff_(userId);
  if (!s || !bool_(s.active)) return false;
  const perms = ROLE_PERMS[s.role] || [];
  return perms.indexOf("*") >= 0 || perms.indexOf(perm) >= 0;
}
function staffRole_(userId) { const s = staff_(userId); return s && bool_(s.active) ? String(s.role) : ""; }
function staffList_() { return rows_(T.STAFF).filter(function (s) { return !s.remixer_id; }); }
function allAdminIds_() {
  const out = adminIds_().slice();
  staffList_().forEach(function (s) { if (bool_(s.active) && out.indexOf(String(s.user_id)) < 0) out.push(String(s.user_id)); });
  return out;
}

// ── remixer accounts & team roles (REX STUDIO)
function remixerById_(id) { return row_(T.REMIXERS, String(id || "")); }
function liveRemixer_(id) { const r = remixerById_(id); return r && r.status !== "deleted" ? r : null; }
function remixerBySlug_(slug) {
  const s = slug_(slug);
  return rows_(T.REMIXERS).find(function (r) { return String(r.slug) === s; }) || null;
}
function remixerByOwner_(userId) {
  return rows_(T.REMIXERS).find(function (r) { return String(r.owner_user_id) === String(userId) && r.status !== "deleted"; }) || null;
}
function publicRemixers_() { return rows_(T.REMIXERS).filter(function (r) { return r.status === "active"; }); }
function teamRole_(userId, remixerId) {
  const r = remixerById_(remixerId);
  if (!r) return "";
  if (String(r.owner_user_id) === String(userId)) return "owner";
  const s = row_(T.STAFF, String(userId) + "|" + String(remixerId));
  return s && bool_(s.active) ? String(s.role) : "";
}
function teamCan_(userId, remixerId, perm) {
  const role = teamRole_(userId, remixerId);
  const p = TEAM_PERMS[role] || [];
  return p.indexOf("*") >= 0 || p.indexOf(perm) >= 0;
}
function teamList_(remixerId) { return rowsWhere_(T.STAFF, "remixer_id", String(remixerId)); }
// [{remixer, role}] for every panel the user can open.
function myRemixers_(userId) {
  const out = [];
  rows_(T.REMIXERS).forEach(function (r) {
    if (r.status === "deleted") return;
    const role = teamRole_(userId, r.remixer_id);
    if (role) out.push({ remixer: r, role: role });
  });
  return out;
}
function studioRemixer_(userId) {
  const list = myRemixers_(userId);
  if (!list.length) return null;
  const pref = cacheGet_("studio:" + userId);
  const hit = pref && list.find(function (x) { return x.remixer.remixer_id === pref; });
  return (hit || list[0]).remixer;
}

// ── channels
function channelById_(id) { return row_(T.CHANNELS, String(id || "")); }
function channelsOf_(remixerId) {
  return rows_(T.CHANNELS).filter(function (c) {
    return String(c.remixer_id) === String(remixerId) && c.status !== "removed";
  }).sort(function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); });
}
function channelByChat_(chatId) {
  return rows_(T.CHANNELS).find(function (c) { return String(c.chat_id) === String(chatId) && c.status !== "removed"; }) || null;
}
function channelUsages_(ch) { return String((ch && ch.usages) || "").split(",").filter(function (u) { return !!USAGES[u]; }); }
function channelHasUsage_(ch, u) { return channelUsages_(ch).indexOf(u) >= 0; }
function postSettings_(ch) {
  const d = { demo: true, cover: true, comingSoon: true, silent: false, protect: false, pin: false };
  return Object.assign(d, json_(ch && ch.post_settings, {}));
}
function channelLabel_(ch) {
  if (!ch) return "";
  const u = String(ch.username || "").replace(/^@/, "");
  return u ? "@" + u : String(ch.title || "کانال");
}
function channelLink_(ch) {
  if (!ch) return "";
  const u = String(ch.username || "").replace(/^@/, "");
  if (u) return "https://t.me/" + u;
  return String(ch.invite_link || "");
}

// ── plans
function seedPlans_() {
  if (rows_(T.PLANS).length) return;
  const now = Date.now();
  [
    { plan_id: "FREE", name: "رایگان", price: 0, days: 0, max_channels: 2, max_scheduled: 5, advanced_stats: "false", max_team: 1, campaigns: "false", priority_support: "false", sort: 1 },
    { plan_id: "PRO", name: "حرفه‌ای", price: 300000, days: 30, max_channels: 5, max_scheduled: 30, advanced_stats: "true", max_team: 3, campaigns: "true", priority_support: "false", sort: 2 },
    { plan_id: "BUSINESS", name: "تجاری", price: 700000, days: 30, max_channels: 15, max_scheduled: 999, advanced_stats: "true", max_team: 10, campaigns: "true", priority_support: "true", sort: 3 }
  ].forEach(function (p) { put_(T.PLANS, Object.assign({ active: "true", created_at: now }, p)); });
}
function plan_(id) {
  let p = row_(T.PLANS, String(id || "FREE")) || row_(T.PLANS, "FREE");
  if (p) return p;
  seedPlans_();
  p = row_(T.PLANS, String(id || "FREE")) || row_(T.PLANS, "FREE");
  return p || { plan_id: "FREE", name: "رایگان", price: 0, days: 0, max_channels: 2, max_scheduled: 5, max_team: 1, advanced_stats: "false", campaigns: "false", priority_support: "false", active: "true", sort: 1 };
}
function planOf_(r) {
  if (!r) return plan_("FREE");
  const pid = String(r.plan_id || "FREE");
  if (pid !== "FREE" && r.plan_expires_at && ms_(r.plan_expires_at) < Date.now()) return plan_("FREE");
  return plan_(pid);
}
function limitOf_(r, key) {
  const p = planOf_(r);
  if (["advanced_stats", "campaigns", "priority_support"].indexOf(key) >= 0) return bool_(p[key]);
  return Number(p[key]) || 0;
}
function planLine_(r) {
  const p = planOf_(r);
  return p.name + (r && r.plan_id && r.plan_id !== "FREE" && r.plan_expires_at ? " (تا " + fmtDate_(r.plan_expires_at, false) + ")" : "");
}

/* ═════════════════════════════ 60 — multi-layer forced membership (global + per remixer/channel) ═════════════════════════════ */

// ───────────────────────────── multi-layer forced membership ─────────────────────────────
// Layer 1: global REX channels. Layer 2: channels of the remixer whose content is being
// accessed. Results are cached briefly; access rules are re-checked right before a file
// is delivered. A channel the bot cannot read is reported (and fails open by default).
function fjRules_(remixerId) {
  const all = rows_(T.MEMBERSHIP_RULES).filter(function (r) { return bool_(r.active); });
  const bySort = function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); };
  const g = cfgBool_("FJ_ENABLED") ? all.filter(function (r) { return r.scope === "global"; }).sort(bySort) : [];
  const l = remixerId ? all.filter(function (r) {
    return r.scope === "remixer" && String(r.remixer_id) === String(remixerId);
  }).sort(bySort) : [];
  return g.concat(l);
}
function fjLink_(rule) {
  if (rule.invite_link) return String(rule.invite_link);
  const ch = rule.channel_id ? channelById_(rule.channel_id) : null;
  if (ch) { const l = channelLink_(ch); if (l) return l; }
  const id = String(rule.chat_id || "");
  if (/^@/.test(id)) return "https://t.me/" + id.slice(1);
  if (/^-100\d+$/.test(id)) {
    const info = getChat_(id);
    if (info && info.username) return "https://t.me/" + info.username;
    const inv = exportInvite_(id) || makeInvite_(id, "REX REMIX");
    if (inv) { patch_(T.MEMBERSHIP_RULES, rule.rule_id, { invite_link: inv }); return inv; }
  }
  return "";
}
function fjRuleError_(rule, err) {
  const now = Date.now();
  try { patch_(T.MEMBERSHIP_RULES, rule.rule_id, { last_check_at: now, last_error: trunc_(err, 200) }); } catch (e) {}
  const ck = "fjerr:" + rule.rule_id + ":" + dayKey_(now);
  if (cacheGet_(ck)) return;
  cachePut_(ck, "1", 86400);
  const txt = "⚠️ ربات به کانال عضویت اجباری «" + (rule.title || rule.chat_id) + "» دسترسی ندارد.\nخطا: " + trunc_(err, 140);
  if (rule.scope === "remixer" && rule.remixer_id) notifyRemixer_(rule.remixer_id, "fj_error", txt);
  notifyAdmins_("fj_error", txt);
}
// -> {ok, missing:[rule], errors:[{rule,error}]}
function fjCheck_(userId, remixerId, force) {
  const res = { ok: true, missing: [], errors: [] };
  const ttl = cfgNum_("FJ_CACHE_SECONDS", 45);
  fjRules_(remixerId).forEach(function (rule) {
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
  res.ok = res.missing.length === 0 && (res.errors.length === 0 || cfgBool_("FJ_FAIL_OPEN"));
  return res;
}
// Shows the join screen when the user is missing a channel. Returns true when access is granted.
function fjGate_(ctx, remixerId, next) {
  const res = fjCheck_(ctx.userId, remixerId, true);
  if (res.ok) return true;
  const lines = ["🚸 " + esc_(cfg_("FORCE_JOIN_TEXT"))];
  const g = res.missing.filter(function (r) { return r.scope === "global"; });
  const l = res.missing.filter(function (r) { return r.scope !== "global"; });
  if (g.length) { lines.push("\n🌐 <b>کانال‌های سراسری REX</b>"); g.forEach(function (r) { lines.push("• " + esc_(r.title || r.chat_id)); }); }
  if (l.length) {
    lines.push("\n🎛️ <b>" + esc_(cfg_("FJ_REMIXER_TEXT")) + "</b>");
    l.forEach(function (r) { lines.push("• " + esc_(r.title || r.chat_id)); });
  }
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
// Remixer whose rules apply to a callback target ("" = only global rules).
function remixerOfCb_(data) {
  const p = String(data || "").split(":");
  try {
    if (p[0] === "r") return ["follow", "tracks"].indexOf(p[1]) >= 0 ? (p[2] || "") : (p[1] || "");
    if (p[0] === "ch") { const c = channelById_(p[1]); return c ? c.remixer_id : ""; }
    if (p[0] === "t") { const t = trackById_(p[1]); return t ? t.remixer_id : ""; }
    if (p[0] === "dl" || p[0] === "ls" || p[0] === "lk") { const t = trackById_(p[2]); return t ? t.remixer_id : ""; }
  } catch (e) {}
  return "";
}
function fjCb_(ctx, parts) {
  const next = parts.slice(2).join(":");
  const res = fjCheck_(ctx.userId, remixerOfCb_(next), true);
  if (!res.ok) {
    toast_(ctx, "هنوز در همهٔ کانال‌ها عضو نشدی.", true);
    fjGate_(ctx, remixerOfCb_(next), next);
    return;
  }
  toast_(ctx, "عضویت تأیید شد ✅");
  if (!next) { showHome_(ctx); return; }
  dispatch_(ctx, next, true);
}
// Bot-side check used by admins: can the bot read membership and post in this chat?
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

/* ═════════════════════════════ 70 — domain models: track pool, ranking, anti-fraud, search, downloads, files ═════════════════════════════ */

// ───────────────────────────── tracks: model, files, stats, ranking, search ─────────────────────────────
function trackById_(id) { return row_(T.TRACKS, String(id || "")); }
function liveTrack_(id) { const t = trackById_(id); return t && t.status !== "archived" && t.status !== "deleted" ? t : null; }
function publicTrack_(id) {
  const t = trackById_(id);
  if (!t) return null;
  if (t.status === "published" || t.status === "coming_soon") { if (bool_(t.is_public) || t.status === "coming_soon") return t; }
  return null;
}
function tracksOfRemixer_(remixerId, statuses) {
  return rows_(T.TRACKS).filter(function (t) {
    return String(t.remixer_id) === String(remixerId) && t.status !== "deleted" &&
      (!statuses || statuses.indexOf(String(t.status)) >= 0);
  });
}
function playlistable_(t) { return t && (t.status === "published" || t.status === "coming_soon"); }

// ── publishable pool for the public side
let PUB_POOL_ = null;
function pubPool_() {
  if (PUB_POOL_) return PUB_POOL_;
  const now = Date.now();
  const rem = {};
  rows_(T.REMIXERS).forEach(function (r) { if (r.status === "active") rem[String(r.remixer_id)] = r; });
  PUB_POOL_ = rows_(T.TRACKS).filter(function (t) {
    if (!rem[String(t.remixer_id)]) return false;
    if (bool_(t.is_public) && (t.status === "published" || t.status === "coming_soon")) return true;
    return false;
  });
  return PUB_POOL_;
}
function poolFresh_() { PUB_POOL_ = null; return pubPool_(); }
function isReleased_(t) { return !!t && t.status === "published" && ms_(t.published_at || t.release_at) <= Date.now(); }
function isComing_(t) { return !!t && (t.status === "coming_soon" || (t.status === "scheduled" && bool_(t.is_public))); }

function count_(t, field) { return Number(t && t[field]) || 0; }
function trackStats_(t, days) {
  if (!days) return { plays: count_(t, "plays"), downloads: count_(t, "downloads"), likes: count_(t, "likes"), shares: count_(t, "shares"), views: count_(t, "views"), entries: count_(t, "entries") };
  return statSum_("t:" + t.track_id + ":", days);
}
// ── anti-fraud: stats that look manufactured are discounted, not deleted ──
// A remixer artificially inflating a track is caught by three cheap signals:
//   1) burst: too many counted downloads inside one rolling window
//   2) concentration: one/few accounts doing most of the downloads
//   3) new-account weight: accounts younger than FRAUD_MIN_AGE_MIN contribute less
// Flags are recorded in Settings (so they survive a cold start) and surfaced to admins.
function fraudKey_(trackId, day) { return "fraud:" + String(trackId) + ":" + String(day || dayKey_(Date.now())); }
function fraudFlag_(trackId) { const v = row_(T.SETTINGS, fraudKey_(trackId)); return v ? { level: Number(v.value) || 0, at: ms_(v.updated_at) } : { level: 0, at: 0 }; }
function fraudSet_(trackId, level) {
  const k = fraudKey_(trackId), cur = fraudFlag_(trackId);
  const lv = Math.max(cur.level, Math.min(3, Number(level) || 0));
  put_(T.SETTINGS, { key: k, value: String(lv), updated_at: Date.now() });
  if (lv > cur.level) {
    const t = trackById_(trackId) || {};
    notifyAdmins_("fraud", "🚨 نشانهٔ ترافیک مصنوعی روی «" + trunc_(t.title || trackId, 50) + "»\n🎛 " + ((remixerById_(t.remixer_id) || {}).display_name || "—") +
      "\nسطح هشدار: " + fa_(lv) + "/۳ · اثر از رتبه‌بندی کم‌امتیاز می‌شود.");
  }
  return lv;
}
function fraudAuditDownload_(userId, t) {
  if (!t || !cfgBool_("FRAUD_GUARD_ENABLED")) return 0;
  try {
    const u = user_(userId) || {};
    const cap = cfgNum_("FRAUD_MAX_DL_PER_HOUR", 12);
    // (a) one account pulling many tracks in an hour
    const hk = "dlh:" + userId;
    const userHour = (Number(cacheGet_(hk) || 0) || 0) + 1;
    cachePut_(hk, userHour, 3600);
    if (userHour > cap) { fraudSet_(t.track_id, 2); return 2; }
    // (b) one track getting an implausible number of downloads in an hour
    const tk = "dlt:" + t.track_id;
    const trackHour = (Number(cacheGet_(tk) || 0) || 0) + 1;
    cachePut_(tk, trackHour, 3600);
    if (trackHour > cap * 10) { fraudSet_(t.track_id, 3); return 3; }
    // (b2) many distinct accounts dumping into one track from the same remixer's link is
    //      still a burst: hard cap per track per hour regardless of account spread
    if (trackHour > cfgNum_("FRAUD_TRACK_HOUR_CAP", 120)) { fraudSet_(t.track_id, 2); return 2; }
    // brand-new accounts weigh less (can be raised with a single setting)
    const ageMin = (Date.now() - ms_(u.joined_at)) / 60000;
    if (ageMin < cfgNum_("FRAUD_MIN_AGE_MIN", 5)) return 1;
    return fraudFlag_(t.track_id).level;
  } catch (e) { return 0; }
}
// Download weight used by trendScore_: 1 for normal, 0.4 for suspicious
function fraudWeight_(trackId) {
  const lv = fraudFlag_(trackId).level;
  return lv >= 3 ? 0.15 : lv === 2 ? 0.4 : lv === 1 ? 0.75 : 1;
}
function trendScore_(t) {
  if (!t) return 0;
  const win = cfgNum_("TREND_WINDOW_DAYS", 7) || 7;
  const now = trackStats_(t, win), prev = statSum_("t:" + t.track_id + ":", win, win);
  const ageDays = Math.max(0, (Date.now() - ms_(t.published_at || t.created_at)) / 86400000);
  const fresh = ageDays < 3 ? 1.35 : ageDays < 10 ? 1.15 : 1;
  const growth = prev.plays + prev.downloads > 0 ? (now.plays + now.downloads) / (prev.plays + prev.downloads) : 1;
  return (now.plays * 1 + now.downloads * 3 * fraudWeight_(t.track_id) + now.likes * 2 + now.shares * 2) * fresh * clamp_(growth, 0.5, 3) / 10;
}
function trendingTracks_(limit) {
  return poolFresh_().filter(isReleased_).map(function (t) { return { t: t, s: trendScore_(t) }; })
    .filter(function (x) { return x.s > 0; })
    .sort(function (a, b) { return b.s - a.s; })
    .slice(0, limit || 50).map(function (x) { return x.t; });
}
function byMetric_(limit, field) {
  return poolFresh_().filter(isReleased_)
    .sort(function (a, b) { return count_(b, field) - count_(a, field) || ms_(b.published_at) - ms_(a.published_at); })
    .slice(0, limit || 50);
}
function newestTracks_(limit) {
  return poolFresh_().filter(isReleased_)
    .sort(function (a, b) { return ms_(b.published_at || b.release_at) - ms_(a.published_at || a.release_at); })
    .slice(0, limit || 50);
}
function comingTracks_(limit) {
  return poolFresh_().filter(isComing_)
    .sort(function (a, b) { return ms_(a.release_at) - ms_(b.release_at); })
    .slice(0, limit || 50);
}
function pickTracks_(limit) {
  return poolFresh_().filter(function (t) { return t.featured && t.featured !== "none" && isReleased_(t); })
    .sort(function (a, b) { return ms_(b.published_at) - ms_(a.published_at); })
    .slice(0, limit || 50);
}
function archiveTracks_(limit) {
  return poolFresh_().filter(isReleased_)
    .sort(function (a, b) { return ms_(a.published_at) - ms_(b.published_at); })
    .slice(0, limit || 50);
}
function randomTracks_(limit) {
  const p = poolFresh_().filter(isReleased_).slice();
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = p[i]; p[i] = p[j]; p[j] = x; }
  return p.slice(0, limit || 1);
}
// Plays+likes weighted by the genres the user listens to (his play/download events).
function recommendedTracks_(userId, limit) {
  const genreScore = {};
  rows_(T.EVENTS).filter(function (e) { return String(e.user_id) === String(userId); })
    .slice(-300).forEach(function (e) {
      const t = trackById_(e.track_id);
      if (!t) return;
      const g = String(t.genre || "").trim();
      if (g) genreScore[g] = (genreScore[g] || 0) + 1;
    });
  const pool = poolFresh_().filter(isReleased_);
  const fav = favSet_(userId);
  const scored = pool.map(function (t) {
    const g = String(t.genre || "").trim();
    const s = (genreScore[g] || 0) * 6 + trendScore_(t) + (fav[String(t.track_id)] ? -50 : 0);
    return { t: t, s: s };
  });
  const out = scored.filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, limit || 12).map(function (x) { return x.t; });
  return out.length ? out : randomTracks_(limit || 6);
}
// Tracks closest to `t` by shared genre / artist words.
function similarTracks_(t, limit) {
  if (!t) return [];
  const src = tokens_((t.genre || "") + " " + (t.artists || "") + " " + (t.title || ""));
  return poolFresh_().filter(function (x) {
    return x.track_id !== t.track_id && isReleased_(x);
  }).map(function (x) {
    const sc = score_(tokens_((x.genre || "") + " " + (x.artists || "")), src);
    return { t: x, s: sc.score + trendScore_(x) / 20 };
  }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, limit || 4).map(function (x) { return x.t; });
}
function listTracks_(opts) {
  opts = opts || {};
  let list = poolFresh_().slice();
  if (opts.mode === "coming") list = comingTracks_(300);
  else if (opts.mode === "trending") list = trendingTracks_(300);
  else if (opts.mode === "played") list = byMetric_(300, "plays");
  else if (opts.mode === "downloaded") list = byMetric_(300, "downloads");
  else if (opts.mode === "newest") list = newestTracks_(300);
  else if (opts.mode === "picks") list = pickTracks_(300);
  else if (opts.mode === "archive") list = archiveTracks_(300);
  else if (opts.mode === "random") list = randomTracks_(6);
  else if (opts.mode === "recommended") list = recommendedTracks_(opts.userId, 40);
  else if (opts.mode === "similar") list = similarTracks_(trackById_(opts.trackId), 30);
  else if (opts.mode === "favorites") list = favoriteTracks_(opts.userId);
  else if (opts.mode === "week") list = trendingTracks_(300);
  else if (opts.mode === "month") list = trendingTracks_(300);
  else if (opts.mode === "remixer") list = tracksOfRemixer_(opts.remixerId, ["published"]).filter(function (t) { return isReleased_(t) || bool_(t.is_public); });
  else list = newestTracks_(300);
  if (opts.year) list = list.filter(function (t) { return String(new Date(ms_(t.published_at)).getFullYear()) === String(opts.year); });
  if (opts.genre) list = list.filter(function (t) { return norm_(t.genre).indexOf(norm_(opts.genre)) >= 0; });
  if (opts.remixerId && opts.mode !== "remixer") list = list.filter(function (t) { return String(t.remixer_id) === String(opts.remixerId); });
  if (opts.status === "published") list = list.filter(isReleased_);
  if (opts.status === "coming") list = list.filter(isComing_);
  return list;
}

// ── search
function searchTracks_(q, limit) {
  const qTokens = tokens_(q);
  if (!qTokens.length) return [];
  const words = qTokens;
  const out = poolFresh_().filter(function (t) { return isReleased_(t) || isComing_(t); }).map(function (t) {
    const hay = tokens_([t.title, t.artists, t.remixer_name, t.genre, t.code, String(t.tags || "").replace(/,/g, " ")].join(" "));
    const sc = score_(hay, words);
    let bonus = 0;
    if (norm_(t.title) === norm_(q)) bonus += 5;
    if (t.code && norm_(t.code) === norm_(q)) bonus += 8;
    const rem = remixerById_(t.remixer_id);
    if (rem && norm_(rem.display_name) === norm_(q)) bonus += 3;
    return { t: t, s: sc.all ? sc.score + 4 + bonus : sc.score * 0.4 + bonus };
  }).filter(function (x) { return x.s > 1; }).sort(function (a, b) { return b.s - a.s; });
  return out.slice(0, limit || 20).map(function (x) { return x.t; });
}
function searchRemixers_(q, limit) {
  const words = tokens_(q);
  if (!words.length) return [];
  return publicRemixers_().map(function (r) {
    const sc = score_(tokens_(r.display_name + " " + (r.bio || "")), words);
    return { r: r, s: sc.all ? sc.score + 3 : sc.score * 0.4 };
  }).filter(function (x) { return x.s > 1; }).sort(function (a, b) { return b.s - a.s; }).slice(0, limit || 10).map(function (x) { return x.r; });
}
function addSearchHistory_(userId, q) {
  const u = user_(userId);
  if (!u) return;
  const max = cfgNum_("SEARCH_HISTORY_MAX", 8);
  let h = json_(u.search_history, []);
  h = h.filter(function (x) { return norm_(x) !== norm_(q); });
  h.unshift(trunc_(q, 60));
  patch_(T.USERS, u.user_id, { search_history: JSON.stringify(h.slice(0, max)) });
  const key = norm_(q).slice(0, 80) + "|" + dayKey_(Date.now());
  const cur = row_(T.SEARCH_LOG, key);
  put_(T.SEARCH_LOG, { search_key: key, query: q, date: dayKey_(Date.now()), count: (cur ? Number(cur.count) || 0 : 0) + 1 });
}
function popularSearches_(n) {
  const map = {};
  rows_(T.SEARCH_LOG).forEach(function (r) { const q = String(r.query || ""); if (q) map[q] = (map[q] || 0) + (Number(r.count) || 0); });
  return Object.keys(map).sort(function (a, b) { return map[b] - map[a]; }).slice(0, n || 8);
}
function searchHistory_(userId) { const u = user_(userId); return json_(u && u.search_history, []); }

// ── favorites / follows / votes
function favKey_(userId, trackId) { return String(userId) + ":" + String(trackId); }
function isFav_(userId, trackId) { return !!row_(T.FAVORITES, favKey_(userId, trackId)); }
function favSet_(userId) {
  const out = {};
  rowsWhere_(T.FAVORITES, "user_id", String(userId)).forEach(function (r) { out[String(r.track_id)] = true; });
  return out;
}
function toggleFav_(userId, trackId) {
  const key = favKey_(userId, trackId);
  if (row_(T.FAVORITES, key)) { del_(T.FAVORITES, key); return false; }
  put_(T.FAVORITES, { fav_key: key, user_id: String(userId), track_id: String(trackId), created_at: Date.now() });
  return true;
}
function favoriteTracks_(userId) {
  return rowsWhere_(T.FAVORITES, "user_id", String(userId))
    .sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); })
    .map(function (r) { return publicTrack_(r.track_id); }).filter(Boolean);
}
function followKey_(userId, remixerId) { return String(userId) + ":" + String(remixerId); }
function isFollowing_(userId, remixerId) { return !!row_(T.FOLLOWS, followKey_(userId, remixerId)); }
function toggleFollow_(userId, remixerId) {
  const key = followKey_(userId, remixerId);
  if (row_(T.FOLLOWS, key)) { del_(T.FOLLOWS, key); return false; }
  put_(T.FOLLOWS, { follow_key: key, user_id: String(userId), remixer_id: String(remixerId), created_at: Date.now() });
  statBump_("r:" + remixerId, "likes", 0);
  return true;
}
function followerCount_(remixerId) { return countWhere_(T.FOLLOWS, "remixer_id", String(remixerId)); }
function followedRemixers_(userId) {
  return rowsWhere_(T.FOLLOWS, "user_id", String(userId)).map(function (r) { return remixerById_(r.remixer_id); }).filter(liveRemixer_);
}
function likedByUser_(userId, trackId) { const v = row_(T.VOTES, String(userId) + ":" + String(trackId)); return !!(v && Number(v.value) > 0); }
function toggleLike_(userId, trackId) {
  const key = String(userId) + ":" + String(trackId);
  const cur = row_(T.VOTES, key);
  if (cur && Number(cur.value) > 0) { del_(T.VOTES, key); bump_(T.TRACKS, trackId, "likes", -1); return false; }
  put_(T.VOTES, { vote_key: key, user_id: String(userId), track_id: String(trackId), value: 1, created_at: Date.now() });
  bump_(T.TRACKS, trackId, "likes", 1);
  statBump_("t:" + trackId, "likes", 1);
  const t = trackById_(trackId);
  if (t) statBump_("r:" + t.remixer_id, "likes", 1);
  return true;
}

// ── downloads / plays (only valid, de-duplicated events)
function recordPlay_(userId, t, channelId) {
  if (!t) return;
  const key = String(userId) + ":" + String(t.track_id);
  const now = Date.now(), cur = row_(T.PLAYS, key);
  if (cur && now - ms_(cur.last_at) < 180000) return; // one play per 3 minutes per user/track
  put_(T.PLAYS, { play_key: key, user_id: String(userId), track_id: String(t.track_id), remixer_id: String(t.remixer_id), channel_id: String(channelId || ""), count: (cur ? Number(cur.count) || 0 : 0) + 1, first_at: cur ? cur.first_at : now, last_at: now });
  bump_(T.TRACKS, t.track_id, "plays", 1);
  const u = user_(userId);
  if (u) patch_(T.USERS, u.user_id, { plays_count: (Number(u.plays_count) || 0) + 1 });
  statBump_("t:" + t.track_id, "plays", 1);
  statBump_("r:" + t.remixer_id, "plays", 1);
  putEvent_("play", { user_id: userId, track_id: t.track_id, remixer_id: t.remixer_id, channel_id: channelId });
}
// -> {ok:true} or {ok:false, reason}
function maybeRecordDownload_(userId, t, channelId, campaign) {
  if (!t) return { ok: false, reason: "not_found" };
  if (!rateAllow_("dl:" + userId, cfgNum_("RATE_DOWNLOADS_PER_HOUR", 30), 3600)) return { ok: false, reason: "rate" };
  const key = String(userId) + ":" + String(t.track_id);
  const now = Date.now(), cur = row_(T.DOWNLOADS, key);
  if (cur && now - ms_(cur.last_at) < 60000) return { ok: true, repeat: true };
  put_(T.DOWNLOADS, { download_key: key, user_id: String(userId), track_id: String(t.track_id), remixer_id: String(t.remixer_id), channel_id: String(channelId || ""), campaign: String(campaign || ""), first_at: cur ? cur.first_at : now, last_at: now, count: (cur ? Number(cur.count) || 0 : 0) + 1 });
  bump_(T.TRACKS, t.track_id, "downloads", 1);
  const u = user_(userId);
  if (u) patch_(T.USERS, u.user_id, { downloads_count: (Number(u.downloads_count) || 0) + 1 });
  statBump_("t:" + t.track_id, "downloads", 1);
  statBump_("r:" + t.remixer_id, "downloads", 1);
  if (channelId) statBump_("c:" + channelId, "downloads", 1);
  if (campaign) statBump_("k:" + campaign, "downloads", 1);
  putEvent_("download", { user_id: userId, track_id: t.track_id, remixer_id: t.remixer_id, channel_id: channelId, campaign: campaign });
  fraudAuditDownload_(userId, t);
  if (cfgBool_("REMINDER_ENABLED")) {
    const f = trackById_(t.track_id);
    if (f && f.remixer_id) {
      const s = statSum_("r:" + f.remixer_id + ":", 1, 0); // today
      if (s.downloads >= cfgNum_("SPIKE_DOWNLOADS_10MIN", 150)) {
        const ck = "spike:" + dayKey_(now) + ":" + f.remixer_id;
        if (!cacheGet_(ck)) { cachePut_(ck, "1", 86400); notifyAdmins_("spike", "📈 افزایش غیرعادی دانلود برای پنل «" + (remixerById_(f.remixer_id) || {}).display_name + "» در ۱۰ دقیقه: " + fa_(s.downloads)); }
      }
    }
  }
  return { ok: true };
}
function recordView_(t) {
  if (!t) return;
  bump_(T.TRACKS, t.track_id, "views", 1);
  statBump_("t:" + t.track_id, "views", 1);
}
function recordShare_(t, userId) {
  if (!t) return;
  bump_(T.TRACKS, t.track_id, "shares", 1);
  statBump_("t:" + t.track_id, "shares", 1);
  statBump_("r:" + t.remixer_id, "shares", 1);
  putEvent_("share", { user_id: userId, track_id: t.track_id, remixer_id: t.remixer_id });
}
function recordEntry_(src) {
  statBump_("g", "entries", 1);
  if (src && src.remixerId) statBump_("r:" + src.remixerId, "entries", 1);
  if (src && src.channelId) statBump_("c:" + src.channelId, "entries", 1);
  if (src && src.campaign) statBump_("k:" + src.campaign, "entries", 1);
}
function conversionLine_(entries, downloads) {
  if (!entries) return "—";
  return fa_(Math.round((downloads / entries) * 100)) + "٪";
}

// ── files
function fileKey_(trackId, kind) { return String(trackId) + ":" + String(kind); }
function fileOf_(trackId, kind) {
  const r = row_(T.TRACK_FILES, fileKey_(trackId, kind));
  return r ? { file_id: r.file_id, tg_kind: String(r.kind || "audio"), file_name: String(r.file_name || ""), mime_type: String(r.mime_type || ""), duration: Number(r.duration) || 0, file_size: Number(r.file_size) || 0 } : null;
}
function putFile_(trackId, kind, f) {
  if (!f || !f.file_id) return null;
  return put_(T.TRACK_FILES, {
    file_key: fileKey_(trackId, kind), track_id: String(trackId), kind: f.tg_kind || "audio", file_id: f.file_id,
    file_unique_id: f.file_unique_id || "", file_name: f.file_name || "", mime_type: f.mime_type || "",
    file_size: f.file_size || 0, duration: f.duration || 0, active: "true", created_at: Date.now()
  });
}
function mainFileOf_(t) {
  if (!t) return null;
  const f = fileOf_(t.track_id, "full");
  if (f) return f;
  if (t.main_file_id) return { file_id: String(t.main_file_id), tg_kind: "audio", file_name: "", mime_type: "", duration: Number(t.duration) || 0 };
  return null;
}
function demoFileOf_(t) {
  if (!t) return null;
  const f = fileOf_(t.track_id, "demo");
  if (f) return f;
  if (t.demo_file_id) return { file_id: String(t.demo_file_id), tg_kind: "audio", file_name: "", mime_type: "", duration: cfgNum_("DEMO_SECONDS", 30) };
  return null;
}
function coverOf_(t) {
  if (!t) return "";
  const f = fileOf_(t.track_id, "cover");
  return f ? f.file_id : String(t.cover_file_id || "");
}

// ── hashtags / templates
function remixTags_(t) {
  const tags = String(t.tags || "").split(",").filter(Boolean);
  if (tags.length) return tags;
  const rem = remixerById_(t.remixer_id);
  return buildTags_([rem && rem.display_name, t.remixer_name, t.genre, "REMIX", cfg_("DEFAULT_HASHTAGS")], 12);
}
function templateVars_(t, ch) {
  const rem = remixerById_(t.remixer_id);
  return {
    title: t.title || "", artists: t.artists || "", remixer: t.remixer_name || (rem && rem.display_name) || "",
    genre: t.genre ? "🎚️ " + t.genre : "", description: trunc_(t.description || "", 500),
    tags: tagsLine_(remixTags_(t)), brand: cfg_("BRAND_NAME"), channel: channelLabel_(ch),
    channel_id: String(ch && ch.username ? ch.username : (ch && ch.chat_id) || ""), bot: "@" + botUsername_(),
    duration: t.duration ? fmtDuration_(t.duration) : "", code: t.code || "", date: fmtDate_(t.published_at || t.created_at, false)
  };
}
function trackCaption_(t, ch) {
  const tpl = (ch && ch.caption_template) || (TEMPLATES[ch && ch.template_key] || TEMPLATES.classic).caption;
  return renderTpl_(tpl, templateVars_(t, ch));
}
function trackFooter_(t, ch) {
  const tpl = (ch && ch.footer_template) || DEFAULT_FOOTER;
  return renderTpl_(tpl, templateVars_(t, ch));
}
function trackUnderpost_(t, ch) {
  const tpl = (ch && ch.underpost_template) || cfg_("UNDERPOST_TEMPLATE");
  return renderTpl_(tpl, templateVars_(t, ch));
}

// ── extra per-user lists
function myDownloads_(userId, n) {
  return rowsWhere_(T.DOWNLOADS, "user_id", String(userId)).sort(function (a, b) { return ms_(b.last_at) - ms_(a.last_at); })
    .slice(0, n || 30).map(function (r) { return { track: trackById_(r.track_id), at: r.last_at }; }).filter(function (x) { return !!x.track; });
}
function playlistsOf_(userId) { return rowsWhere_(T.PLAYLISTS, "user_id", String(userId)); }
function playlistItems_(playlistId) {
  return rows_(T.PLAYLIST_ITEMS).filter(function (i) { return String(i.playlist_id) === String(playlistId); })
    .sort(function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); })
    .map(function (i) { return publicTrack_(i.track_id); }).filter(Boolean);
}

/* ═════════════════════════════ 80 — REX DISCOVER — public listener experience ═════════════════════════════ */

// ───────────────────────────── REX DISCOVER (public / listeners) ─────────────────────────────
const DISCOVER = {
  title: "🔥 <b>پرطرفدارها</b>\nترندهای REX بر اساس پخش، دانلود و رشد",
  played: "🎧 <b>بیشترین شنیده‌شده</b>\nمحبوب‌ترین‌ها بر اساس پخش معتبر",
  downloaded: "⬇️ <b>بیشترین دانلود</b>\nآثاری که بیشترین دریافت موفق را دارند",
  newest: "🆕 <b>تازه منتشرشده</b>\nآخرین انتشارهای شبکه",
  coming: "⏳ <b>به‌زودی</b>\nانتشارهای آینده — دکمهٔ «یادآوری» را بزن",
  picks: "👑 <b>منتخب REX</b>\nانتخاب ویژهٔ مدیریت",
  archive: "📚 <b>آرشیو ریمیکس</b>\nهمهٔ آثار منتشرشده",
  random: "🎲 <b>کشف اتفاقی</b>",
  recommended: "✨ <b>پیشنهادی برای تو</b>",
  favorites: "❤️ <b>ذخیره‌شده‌ها</b>"
};
const MODE_LABEL = {
  trending: "پرطرفدارها", played: "شنیده‌شده‌ها", downloaded: "دانلودها", newest: "تازه‌ها",
  coming: "به‌زودی", picks: "منتخب", archive: "آرشیو", random: "تصادفی", recommended: "پیشنهاد", favorites: "ذخیره‌شده‌ها"
};

function homeKb_() {
  const m = MENU.discover, rows = [];
  for (let i = 0; i < m.length; i += 3) rows.push(m.slice(i, i + 3).map(function (x) { return B_(x[0], x[1]); }));
  return rkb_(rows);
}
function homeInlineKb_() {
  return ikb_([
    [B_("🔥 پرطرفدارها", "d.trending"), B_("🆕 تازه‌ها", "d.newest"), B_("👑 منتخب", "d.picks")],
    [B_("⏳ به‌زودی", "d.coming"), B_("🎚 ریمرکسرها", "d.remixers")],
    [B_("💡 پیشنهاد ریمیکس", "sup.suggest"), B_("📢 درخواست تبلیغ", "ad:new")]
  ]);
}
// ads shown on the public home screen (clearly labelled, never mixed with organic ranks)
function activeAds_() {
  const now = Date.now();
  return rows_(T.ADS).filter(function (a) {
    return a.status === "active" && a.payment_status === "paid" && (!a.start_at || ms_(a.start_at) <= now) && (!a.end_at || ms_(a.end_at) >= now);
  });
}
function showHome_(ctx) {
  const u = user_(ctx.userId);
  const name = trunc_(displayName_(u), 30);
  const text = "🎧 <b>" + esc_(cfg_("BRAND_NAME")) + "</b>\n<blockquote>" + esc_(cfg_("WELCOME_TEXT")) + "</blockquote>\n\n" +
    "سلام " + esc_(name) + " 👋\nاین‌ها تازه‌ترین‌ها و پرطرفدارترین‌های شبکه‌ان.\n\n" +
    "🔥 ترندها · 🎧 پرشنیده‌ها · 👑 منتخب‌ها\n📚 آرشیو کامل و 🔎 جستجوی هوشمند";
  sendMsg_(ctx.chatId, text, homeKb_(), { forceNew: true, preview: true });
  const ad = activeAds_()[0];
  if (ad) {
    const kb = ikb_([[U_("مشاهده", botLink_("ad_" + ad.ad_id))],[B_("📢 تبلیغ در REX", "ad:new")]]);
    if (ad.media_file_id) sendPhoto_(ctx.chatId, ad.media_file_id, "📢 <b>تبلیغ</b>\n" + esc_(trunc_(ad.text, 400)) + "\n\n<i>جایگاه تبلیغاتی — با محبوبیت واقعی اثر اشتباه گرفته نشود.</i>", kb);
    else sendMsg_(ctx.chatId, "📢 <b>تبلیغ</b>\n" + esc_(trunc_(ad.text, 400)) + "\n\n<i>جایگاه تبلیغاتی</i>", kb);
  }
}
function goHome_(ctx) {
  clearSess_(ctx.userId);
  navClear_(ctx.userId);
  showHome_(ctx);
}

// ── track cards
function trackTitle_(t) { return "«" + esc_(trunc_(t.title, 70)) + "»"; }
function trackLine_(t, i) {
  const num = fa_(i + 1) + ". ";
  const badge = t.featured && t.featured !== "none" ? "👑 " : isComing_(t) ? "⏳ " : "";
  let extra = "";
  if (isComing_(t)) extra = "⏳ " + fmtDate_(t.release_at);
  else { const parts = []; const p = count_(t, "plays"), d = count_(t, "downloads"); if (p) parts.push("🎧 " + shortNum_(p)); if (d) parts.push("⬇️ " + shortNum_(d)); extra = parts.join(" · "); }
  return num + badge + trackTitle_(t) + "\n• " + esc_(trunc_(t.artists || "—", 50)) + " · 🎛 " + esc_(trunc_(t.remixer_name || "", 28)) + (extra ? "\n• " + extra : "");
}
function shortNum_(n) { n = Number(n) || 0; return n >= 1000000 ? fa_((n / 1000000).toFixed(1)) + "M" : n >= 1000 ? fa_((n / 1000).toFixed(1)) + "K" : fa_(n); }
function trackListKb_(list, mode, page, total) {
  const rows = list.map(function (t, i) { return [B_("▶️ " + trunc_(t.title, 34), "t:" + t.track_id)]; });
  rows.push(pageRow_("d:" + mode, page, total));
  rows.push([B_("⬅️ بازگشت", "x:back"), B_("🏠 خانه", "x:home")]);
  return ikb_(rows);
}
function showTrackList_(ctx, mode, page, opts) {
  opts = opts || {};
  const label = opts.title || MODE_LABEL[mode] || "آثار";
  setScreen_(ctx.userId, "d:" + mode + ":" + (page || 0));
  const list = listTracks_(Object.assign({ mode: mode, userId: ctx.userId }, opts.filters || {}));
  if (!list.length) {
    render_(ctx, "📭 در حال حاضر اثری در «" + esc_(label) + "» نیست.\nبه‌زودی آثار تازه اضافه می‌شوند.", ikb_([
      [B_("🆕 تازه‌ها", "d:newest")], [B_("🎲 یک اثر تصادفی", "d:random")], navRow_()
    ]));
    return;
  }
  const pg = paginate_(list, page || 0, 5);
  let text = (DISCOVER[mode] || ("🎵 <b>" + esc_(label) + "</b>")) + "\n";
  if (mode === "coming") text += "\n";
  text += "\n" + pg.items.map(function (t, i) { return trackLine_(t, (pg.page * pg.size) + i); }).join("\n\n");
  text += "\n\n📄 " + fa_(pg.count) + " اثر · صفحه " + fa_(pg.page + 1) + " از " + fa_(pg.total);
  render_(ctx, text, trackListKb_(pg.items, mode, pg.page, pg.total));
}

// ── track details
function trackViewText_(ctx, t) {
  const rem = remixerById_(t.remixer_id);
  const soon = isComing_(t);
  const lines = [];
  lines.push("🎧 <b>" + esc_(t.title) + "</b>");
  lines.push("👤 " + esc_(t.artists || "—") + (t.remixer_name ? "\n🎛 ریمیکسر: " + esc_(t.remixer_name) : ""));
  if (t.genre) lines.push("🎚 ژانر: " + esc_(t.genre));
  if (t.description) lines.push("\n<blockquote>" + esc_(trunc_(t.description, 400)) + "</blockquote>");
  lines.push("");
  const st = trackStats_(t);
  lines.push("🎧 پخش: " + fa_(st.plays) + " · ⬇️ دانلود: " + fa_(st.downloads) + " · ❤️ " + fa_(st.likes));
  if (t.duration) lines.push("⏱ مدت: " + fmtDuration_(t.duration));
  lines.push(soon ? "⏳ انتشار: " + fmtDate_(t.release_at) + " (" + remain_(t.release_at) + " دیگر)" : "📅 انتشار: " + fmtDate_(t.published_at || t.created_at, false));
  if (t.code) lines.push("🆔 کد اثر: <code>" + esc_(t.code) + "</code>");
  if (rem) lines.push("🎛 پنل: " + esc_(rem.display_name) + (bool_(rem.verified) ? " ✅" : "") + " · " + fa_(followerCount_(rem.remixer_id)) + " دنبال‌کننده");
  lines.push("\n" + tagsLine_(remixTags_(t).slice(0, 6)));
  return lines.join("\n");
}
function trackViewKb_(ctx, t) {
  const soon = isComing_(t);
  const rows = [];
  if (soon) {
    rows.push([B_("🔔 یادآوری انتشار", "dl:remind:" + t.track_id)]);
  } else {
    const demo = demoFileOf_(t);
    rows.push([B_(demo ? cfg_("POST_LISTEN_TEXT") + " (دمو)" : cfg_("POST_LISTEN_TEXT"), "dl:listen:" + t.track_id), B_("⬇️ دریافت فایل کامل", "dl:full:" + t.track_id)]);
  }
  const fav = isFav_(ctx.userId, t.track_id);
  rows.push([B_(fav ? "💔 حذف از ذخیره‌ها" : "❤️ ذخیره", "dl:save:" + t.track_id), B_("👍 پسندیدن", "dl:like:" + t.track_id)]);
  rows.push([U_("🔗 اشتراک‌گذاری", shareLink_(t)), B_("🎛 صفحهٔ ریمیکسر", "r:" + t.remixer_id)]);
  rows.push([B_("🎼 افزودن به پلی‌لیست", "p:add:" + t.track_id), B_("🎲 آثار مشابه", "d:similar:" + t.track_id)]);
  rows.push([B_("🚩 گزارش مشکل", "rp:menu:" + t.track_id)]);
  rows.push([B_("🏠 خانه", "x:home")]);
  return ikb_(rows);
}
function showTrack_(ctx, trackId) {
  const t = publicTrack_(trackId);
  if (!t) {
    render_(ctx, "⚠️ این اثر در دسترس نیست یا حذف شده است.", ikb_([[B_("🆕 تازه‌ها", "d:newest")], navRow_()]));
    return;
  }
  recordView_(t);
  setScreen_(ctx.userId, "t:" + t.track_id);
  const cover = coverOf_(t);
  const o = cover ? { photo: cover } : {};
  render_(ctx, trackViewText_(ctx, t), trackViewKb_(ctx, t), o);
}
// Deep link to a single track (works even for tracks not in the public archive when the remixer released them).
function showTrackDeep_(ctx, trackId) {
  const t = trackById_(trackId);
  const rem = t && remixerById_(t.remixer_id);
  if (!t || !rem || (t.status !== "published" && t.status !== "coming_soon" && t.status !== "scheduled")) {
    render_(ctx, "⚠️ این ریمیکس در دسترس نیست.", ikb_([[B_("🌐 صفحهٔ اصلی", "x:home")]]));
    return;
  }
  showTrack_(ctx, t.track_id);
}
function shareLink_(t) { return botLink_("track_" + t.track_id); }

// ── delivery
function deliverTrackFile_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t || !isReleased_(t)) { toast_(ctx, "این اثر هنوز منتشر نشده است.", true); return; }
  // re-check access at delivery time (rules may have been re-enabled since the page opened)
  if (!fjGate_(ctx, t.remixer_id, "t:" + t.track_id)) { toast_(ctx, "عضو کانال‌های لازم شو.", true); return; }
  const f = mainFileOf_(t);
  if (!f) { toast_(ctx, "فایل این اثر در دسترس نیست.", true); notifyAdmins_("missing_file", "⚠️ فایل اثر «" + trunc_(t.title, 60) + "» موجود نیست."); return; }
  const res = maybeRecordDownload_(ctx.userId, t, t.channel_id, "");
  if (!res.ok) {
    toast_(ctx, res.reason === "rate" ? "تعداد دانلودهای این ساعت زیاد است. کمی بعد تلاش کن." : "دریافت ممکن نشد.", true);
    return;
  }
  const rem = remixerById_(t.remixer_id);
  const caption = "🎧 <b>" + esc_(t.title) + "</b>\n👤 " + esc_(t.artists || "—") + " · 🎛 " + esc_(t.remixer_name || (rem && rem.display_name) || "") +
    (t.code ? "\n🆔 <code>" + esc_(t.code) + "</code>" : "") + (rem ? "\n🌐 " + esc_(rem.display_name) : "");
  const msg = sendTrackFile_(ctx.chatId, f, caption, ikb_([
    [B_("❤️ ذخیره", "dl:save:" + t.track_id), B_("🎲 مشابه", "d:similar:" + t.track_id)],
    [B_("🎛 صفحهٔ ریمیکسر", "r:" + t.remixer_id), B_("🌐 خانه", "x:home")]
  ]), { protect: !!postSettings_(channelById_(t.channel_id)).protect });
  if (!msg) toast_(ctx, "ارسال فایل ناموفق بود. لطفاً دوباره تلاش کن.", true);
  else toast_(ctx, "✅ فایل ارسال شد");
}
function deliverDemo_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t) { toast_(ctx, "اثر پیدا نشد.", true); return; }
  if (!isReleased_(t)) { showTrack_(ctx, trackId); return; }
  const f = demoFileOf_(t) || mainFileOf_(t);
  if (!f) { toast_(ctx, "دمو در دسترس نیست.", true); return; }
  recordPlay_(ctx.userId, t, t.channel_id);
  const rem = remixerById_(t.remixer_id);
  const caption = "🎧 <b>" + esc_(t.title) + "</b>\n👤 " + esc_(t.artists || "—") + " · 🎛 " + esc_(t.remixer_name || (rem && rem.display_name) || "") + "\n\n⬇️ نسخهٔ کامل: دکمهٔ زیر";
  const msg = sendTrackFile_(ctx.chatId, f, caption, ikb_([
    [B_("⬇️ دریافت فایل کامل", "dl:full:" + t.track_id)],
    [B_("🎛 صفحهٔ ریمیکسر", "r:" + t.remixer_id), B_("🌐 خانه", "x:home")]
  ]));
  if (!msg) toast_(ctx, "پخش ممکن نشد.", true); else toast_(ctx, "▶️ در حال پخش");
}

// ── artists / remixers pages
function remixerPageKb_(ctx, r) {
  const following = isFollowing_(ctx.userId, r.remixer_id);
  const rows = [
    [B_(following ? "💔 لغو دنبال‌کردن" : "🔔 دنبال‌کردن", "r:follow:" + r.remixer_id)],
    [B_("🎵 آثار این ریمیکسر", "r:tracks:" + r.remixer_id + ":0"), B_("🔥 محبوب‌ترین‌ها", "r:tracks:" + r.remixer_id + ":1")],
    [U_("🔗 اشتراک‌گذاری پروفایل", botLink_("remixer_" + r.remixer_id)), B_("🚩 گزارش تخلف", "rp:menu:rmx:" + r.remixer_id)],
    [B_("🏠 خانه", "x:home")]
  ];
  return ikb_(rows);
}
function remixerText_(r) {
  const tracks = tracksOfRemixer_(r.remixer_id, ["published"]);
  const dl = tracks.reduce(function (s, t) { return s + count_(t, "downloads"); }, 0);
  const chs = channelsOf_(r.remixer_id).filter(function (c) { return c.status === "active"; });
  const lines = [
    "🎛 <b>" + esc_(r.display_name) + "</b>" + (bool_(r.verified) ? " ✅" : ""),
    r.badge ? "🏅 " + esc_(r.badge) : "",
    r.bio ? "<blockquote>" + esc_(trunc_(r.bio, 500)) + "</blockquote>" : "",
    "",
    "📊 <b>آمار عمومی</b>",
    "🎵 " + fa_(tracks.length) + " اثر · ⬇️ " + shortNum_(dl) + " دانلود · 👥 " + fa_(followerCount_(r.remixer_id)) + " دنبال‌کننده",
    chs.length ? "📡 " + fa_(chs.length) + " کانال متصل: " + chs.slice(0, 3).map(function (c) { return esc_(channelLabel_(c)); }).join(" · ") : "",
    "💼 پلن: " + esc_(planLine_(r)),
    "🌐 " + botLink_("remixer_" + r.remixer_id)
  ];
  return lines.filter(function (l) { return l !== ""; }).join("\n");
}
function showRemixer_(ctx, remixerId) {
  const r = liveRemixer_(remixerId);
  if (!r || r.status !== "active") {
    render_(ctx, "⚠️ این ریمیکسر در دسترس نیست.", ikb_([[B_("🎚️ ریمیکسرها", "d:remixers")], navRow_()]));
    return;
  }
  setScreen_(ctx.userId, "r:" + r.remixer_id);
  const o = r.photo_file_id ? { photo: r.photo_file_id } : {};
  render_(ctx, remixerText_(r), remixerPageKb_(ctx, r), o);
}
function showRemixersList_(ctx, page) {
  const list = publicRemixers_().sort(function (a, b) { return followerCount_(b.remixer_id) - followerCount_(a.remixer_id); });
  if (!list.length) { render_(ctx, "هنوز ریمیکسری ثبت نشده است.", ikb_([navRow_()])); return; }
  const pg = paginate_(list, page || 0, 6);
  const text = "🎚️ <b>ریمیکسرهای REX</b>\n" + pg.items.map(function (r, i) {
    return fa_(pg.page * pg.size + i + 1) + ". <b>" + esc_(r.display_name) + "</b>" + (bool_(r.verified) ? " ✅" : "") +
      "\n• " + fa_(tracksOfRemixer_(r.remixer_id, ["published"]).length) + " اثر · " + fa_(followerCount_(r.remixer_id)) + " دنبال‌کننده";
  }).join("\n\n");
  const rows = pg.items.map(function (r) { return [B_("🎛 " + trunc_(r.display_name, 32), "r:" + r.remixer_id)]; });
  rows.push(pageRow_("d:remixers", pg.page, pg.total));
  rows.push([B_("⬅️ بازگشت", "x:back"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showRemixerTracks_(ctx, remixerId, page, mode) {
  const r = liveRemixer_(remixerId);
  if (!r) return;
  let list = tracksOfRemixer_(r.remixer_id, ["published"]).filter(isReleased_);
  if (String(mode) === "1") list = list.sort(function (a, b) { return trendScore_(b) - trendScore_(a); });
  else list = list.sort(function (a, b) { return ms_(b.published_at) - ms_(a.published_at); });
  const title = "🎛 <b>" + esc_(r.display_name) + "</b>\n" + (String(mode) === "1" ? "🔥 محبوب‌ترین آثار" : "🆕 آخرین انتشارها");
  if (!list.length) { render_(ctx, title + "\n\n📭 هنوز اثری منتشر نشده است.", ikb_([[B_("🎛 صفحهٔ ریمیکسر", "r:" + r.remixer_id)], navRow_()])); return; }
  const pg = paginate_(list, page || 0, 5);
  const text = title + "\n\n" + pg.items.map(function (t, i) { return trackLine_(t, pg.page * pg.size + i); }).join("\n\n") + "\n\n📄 " + fa_(pg.count) + " اثر";
  const rows = pg.items.map(function (t) { return [B_("▶️ " + trunc_(t.title, 34), "t:" + t.track_id)]; });
  rows.push(pageRow_("r:tracks:" + r.remixer_id + ":" + mode, pg.page, pg.total));
  rows.push([B_("⬅️ صفحهٔ ریمیکسر", "go:r:" + r.remixer_id), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}

// ── archive with filters
const ARCHIVE_FILTERS = ["newest", "trending", "downloaded", "played", "picks", "year"];
function showArchive_(ctx, filter, page) {
  filter = filter || "newest";
  const years = {};
  poolFresh_().filter(isReleased_).forEach(function (t) { const y = new Date(ms_(t.published_at)).getFullYear(); years[y] = (years[y] || 0) + 1; });
  const validYears = Object.keys(years).filter(function (y) { return Number(y) > 2020; }).sort().reverse().slice(0, 8);
  if (filter === "year" && validYears.length) return showArchiveYear_(ctx, validYears[0], page);
  const list = listTracks_({ mode: filter, userId: ctx.userId });
  const text = "📚 <b>آرشیو ریمیکس</b>\nفیلتر: " + esc_(MODE_LABEL[filter] || filter) + "\n📄 " + fa_(list.length) + " اثر";
  const pg = paginate_(list, page || 0, 6);
  const rows = pg.items.map(function (t) { return [B_(trunc_((isComing_(t) ? "⏳ " : "") + t.title + " — " + (t.artists || ""), 44), "t:" + t.track_id)]; });
  rows.push(pageRow_("d:archive:" + filter, pg.page, pg.total));
  const frows = [[B_(filter === "newest" ? "✅ تازه‌ها" : "تازه‌ها", "d:archive:newest"), B_(filter === "trending" ? "✅ پرطرفدار" : "پرطرفدار", "d:archive:trending")],
    [B_(filter === "downloaded" ? "✅ پرس دانلود" : "پر دانلود", "d:archive:downloaded"), B_(filter === "played" ? "✅ پرشنیده" : "پرشنیده", "d:archive:played")],
    [B_(filter === "picks" ? "✅ منتخب" : "منتخب", "d:archive:picks"), B_("🏷 بر اساس سال", "d:archive:year")]];
  rows.push.apply(rows, frows);
  rows.push([B_("🔎 جستجو در آرشیو", "d:search"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showArchiveYear_(ctx, year, page) {
  const list = listTracks_({ mode: "archive", year: year });
  const pg = paginate_(list, page || 0, 6);
  const rows = pg.items.map(function (t) { return [B_(trunc_(t.title + " — " + (t.artists || ""), 44), "t:" + t.track_id)]; });
  rows.push(pageRow_("d:ayear:" + year, pg.page, pg.total));
  rows.push([B_("⬅️ آرشیو", "go:d:archive:newest"), B_("🏠 خانه", "x:home")]);
  render_(ctx, "📚 <b>آرشیو " + fa_(year) + "</b>\n📄 " + fa_(list.length) + " اثر" + (list.length ? "" : "\n\n📭 اثری در این سال نیست."), ikb_(rows));
}

// ── leaderboard (public)
function leaderboardText_() {
  const topTracks = trendingTracks_(5), topRem = publicRemixers_().map(function (r) {
    const s = statSum_("r:" + r.remixer_id + ":", 7, 0);
    return { r: r, s: s.downloads * 3 + s.plays };
  }).sort(function (a, b) { return b.s - a.s; }).slice(0, 5);
  const lines = ["🏆 <b>رتبه‌بندی عمومی REX</b>\n"];
  lines.push("🔥 <b>آثار برتر این هفته</b>");
  topTracks.forEach(function (t, i) { lines.push(fa_(i + 1) + ". " + trackTitle_(t) + " — " + esc_(trunc_(t.remixer_name || "", 20))); });
  lines.push("\n🎛 <b>ریمیکسرهای برتر</b>");
  topRem.forEach(function (x, i) { lines.push(fa_(i + 1) + ". " + esc_(x.r.display_name) + " — " + fa_(x.s) + " امتیاز"); });
  return lines.join("\n");
}

// ── account
function showAccount_(ctx) {
  const u = user_(ctx.userId);
  if (!u) return;
  const dls = myDownloads_(u.user_id, 10), favs = favoriteTracks_(u.user_id), follows = followedRemixers_(u.user_id);
  const text = [
    "👤 <b>حساب من</b>",
    "",
    "🪪 نام: " + esc_(displayName_(u)),
    "🔗 " + (u.username ? "@" + esc_(u.username) : "بدون نام کاربری"),
    "🆔 <code>" + esc_(u.user_id) + "</code>",
    "📅 عضویت: " + fmtDate_(u.joined_at, false),
    "",
    "⬇️ دانلودها: " + fa_(u.downloads_count || 0),
    "❤️ ذخیره‌شده‌ها: " + fa_(favs.length),
    "🎛 دنبال‌شده‌ها: " + fa_(follows.length),
    "",
    "⚙️ <b>اعلان‌ها</b>",
    notifyLine_(u)
  ].join("\n");
  const rows = [
    [B_("⬇️ تاریخچهٔ دریافت‌ها", "u.downloads:0"), B_("❤️ ذخیره‌شده‌ها", "u.favs:0")],
    [B_("🎛 دنبال‌شده‌ها", "u.follows:0"), B_("🎧 پلی‌لیست‌ها", "u.pl:0")],
    [B_("⚙️ تنظیمات اعلان", "u.notif")],
    [B_("➕ ساخت ریمیکسر", "st.new"), B_("🎛 استودیوی من", "mode.studio")],
    [B_("🛠 پشتیبانی", "sup.home"), B_("🏠 خانه", "x:home")]
  ];
  render_(ctx, text, ikb_(rows));
}
function notifyLine_(u) {
  const on = [];
  if (bool_(u.notif_release)) on.push("انتشار");
  if (bool_(u.notif_pick)) on.push("منتخب");
  if (bool_(u.notif_coming)) on.push("به‌زودی");
  if (bool_(u.notif_suggest)) on.push("پیشنهاد");
  return on.length ? "🔔 " + on.join(" · ") : "🔕 همه خاموش";
}
function showNotifSettings_(ctx) {
  const u = user_(ctx.userId);
  if (!u) return;
  const toggle = function (field, label) { return [B_((bool_(u[field]) ? "🟢 " : "⚪️ ") + label, "u.nf:" + field)]; };
  const rows = [
    toggle("notif_release", "انتشار ریمیکس ریمیکسرهای دنبال‌شده"),
    toggle("notif_pick", "منتخب‌های REX"),
    toggle("notif_coming", "یادآوری انتشارهای آینده"),
    toggle("notif_suggest", "پیشنهادهای هوشمند"),
    toggle("notif_support", "پاسخ پشتیبانی"),
    [B_("⬅️ بازگشت", "go:u.account")]
  ];
  render_(ctx, "⚙️ <b>تنظیمات اعلان</b>\nهر قسمت را بزن تا روشن/خاموش شود.\n\n" + notifyLine_(u), ikb_(rows));
}
function showDownloadHistory_(ctx, page) {
  const list = myDownloads_(ctx.userId, 100);
  if (!list.length) { render_(ctx, "⬇️ هنوز چیزی دریافت نکردی.\nاز «تازه‌ها» شروع کن 👇", ikb_([[B_("🆕 تازه‌ها", "d:newest")], navRow_()])); return; }
  const pg = paginate_(list, page || 0, 8);
  const text = "⬇️ <b>تاریخچهٔ دریافت‌ها</b>\n\n" + pg.items.map(function (x, i) {
    return fa_(pg.page * pg.size + i + 1) + ". " + trackTitle_(x.track) + "\n• " + relTime_(x.at);
  }).join("\n");
  const rows = pg.items.map(function (x) { return [B_("🎧 " + trunc_(x.track.title, 34), "t:" + x.track.track_id)]; });
  rows.push(pageRow_("u.downloads", pg.page, pg.total));
  rows.push([B_("⬅️ حساب من", "go:u.account"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showFavorites_(ctx, page) {
  const list = favoriteTracks_(ctx.userId);
  if (!list.length) { render_(ctx, "❤️ هنوز چیزی ذخیره نکردی.\nدر صفحهٔ هر ریمیکس دکمهٔ «ذخیره» را بزن.", ikb_([[B_("🔥 پرطرفدارها", "d:trending")], navRow_()])); return; }
  const pg = paginate_(list, page || 0, 6);
  const text = "❤️ <b>ذخیره‌شده‌ها</b>\n\n" + pg.items.map(function (t, i) { return trackLine_(t, pg.page * pg.size + i); }).join("\n\n");
  const rows = pg.items.map(function (t) { return [B_("🎧 " + trunc_(t.title, 34), "t:" + t.track_id)]; });
  rows.push(pageRow_("u.favs", pg.page, pg.total));
  rows.push([B_("⬅️ حساب من", "go:u.account"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showFollows_(ctx, page) {
  const list = followedRemixers_(ctx.userId);
  if (!list.length) { render_(ctx, "🎛 هنوز ریمیکسری را دنبال نمی‌کنی.", ikb_([[B_("🎚️ ریمیکسرها", "d:remixers")], navRow_()])); return; }
  const pg = paginate_(list, page || 0, 8);
  const text = "🎛 <b>ریمیکسرهای دنبال‌شده</b>\n\n" + pg.items.map(function (r, i) {
    return fa_(pg.page * pg.size + i + 1) + ". <b>" + esc_(r.display_name) + "</b>" + (bool_(r.verified) ? " ✅" : "");
  }).join("\n");
  const rows = pg.items.map(function (r) { return [B_("🎛 " + trunc_(r.display_name, 34), "r:" + r.remixer_id)]; });
  rows.push(pageRow_("u.follows", pg.page, pg.total));
  rows.push([B_("⬅️ حساب من", "go:u.account"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}

// ── playlists
function showPlaylists_(ctx, page) {
  const list = playlistsOf_(ctx.userId);
  const text = "🎼 <b>پلی‌لیست‌های من</b>\nمجموعه‌های شخصی مثل «بهترین ترپ‌ها» یا «ریمیکس‌های شبانه» بساز.";
  const rows = list.slice((page || 0) * 8, (page || 0) * 8 + 8).map(function (p) {
    return [B_("🎼 " + trunc_(p.name, 30) + " (" + fa_(playlistItems_(p.playlist_id).length) + ")", "u.plo:" + p.playlist_id)];
  });
  rows.push([B_("➕ پلی‌لیست جدید", "u.pln")]);
  rows.push([B_("⬅️ حساب من", "go:u.account"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function promptPlaylistName_(ctx) {
  if (playlistsOf_(ctx.userId).length >= cfgNum_("MAX_PLAYLISTS", 20)) { toast_(ctx, "به سقف پلی‌لیست رسیدی.", true); return; }
  setSess_(ctx.userId, "PL_NAME", {});
  sendMsg_(ctx.chatId, "🎼 نام پلی‌لیست جدید را بفرست:", cancelKb_());
}

// ── search
function showSearch_(ctx, opts) {
  opts = opts || {};
  const hist = searchHistory_(ctx.userId), pops = popularSearches_(6);
  const text = "🔎 <b>جستجوی هوشمند</b>\nاسم ریمیکس، آهنگ، آرتیست، ریمیکسر، ژانر یا کد اثر را بنویس.\n\n" +
    (hist.length ? "🕘 آخرین جستجوها:\n" + hist.map(function (h) { return "• " + esc_(h); }).join("\n") + "\n\n" : "") +
    (pops.length ? "🔥 پرجستجوها: " + pops.map(function (p) { return esc_(p); }).join(" · ") : "") +
    "\n\n✍️ عبارت را همین‌جا بنویس.";
  const rows = [];
  if (hist.length) rows.push([B_("🧹 پاک‌کردن تاریخچهٔ جستجو", "d.searchclear")]);
  // "q:<sig>:<encoded query>" — the signature lets the webhook run the phrase without trusting the client
  if (pops.length) rows.push(pops.slice(0, 4).map(function (p) { return B_(trunc_(p, 18), "q:" + sig_(p, 6) + ":" + encodeURIComponent(p).slice(0, 40)); }));
  rows.push([B_("🏠 خانه", "x:home")]);
  setScreen_(ctx.userId, "d:search");
  render_(ctx, text, ikb_(rows));
}
function runSearch_(ctx, q) {
  q = String(q || "").trim();
  if (q.length < 2) { toast_(ctx, "حداقل ۲ حرف بنویس.", true); return; }
  if (!rateAllow_("search:" + ctx.userId, cfgNum_("RATE_SEARCH_PER_MIN", 12), 60)) { toast_(ctx, "کمی صبر کن و دوباره جستجو کن.", true); return; }
  addSearchHistory_(ctx.userId, q);
  const tracks = searchTracks_(q, 20), remixers = searchRemixers_(q, 5);
  navPush_(ctx.userId, "go:d:search");
  if (!tracks.length && !remixers.length) {
    const labels = tokens_(q);
    const guess = poolFresh_().filter(isReleased_).map(function (t) { return score_(tokens_(t.title + " " + t.artists), labels); }).filter(function (s) { return s.matched > 0; }).length;
    sendMsg_(ctx.chatId, "🚫 چیزی برای «" + esc_(trunc_(q, 40)) + "» پیدا نشد." + (guess ? "\nنزدیک‌ترین نتایج را دوباره ببین:" : "") + "\n\n💡 با کد اثر، اسم آرتیست یا ژانر هم جستجو کن.",
      ikb_([[B_("🔎 جستجوی دیگر", "d:search")], [B_("🆕 تازه‌ها", "d:newest")], navRow_()]));
    return;
  }
  const text = "🔎 نتایج «<b>" + esc_(trunc_(q, 40)) + "</b>»\n\n" +
    (remixers.length ? "🎛 <b>ریمیکسرها</b>\n" + remixers.map(function (r) { return "• " + esc_(r.display_name); }).join("\n") + "\n\n" : "") +
    (tracks.length ? "🎧 <b>ریمیکس‌ها</b> (" + fa_(tracks.length) + ")\n" + tracks.slice(0, 8).map(function (t, i) { return trackLine_(t, i); }).join("\n\n") : "🎧 ریمیکسی پیدا نشد.");
  const rows = [];
  if (remixers.length) rows.push([B_("🎛 " + trunc_(remixers[0].display_name, 24), "r:" + remixers[0].remixer_id)]);
  tracks.slice(0, 6).forEach(function (t) { rows.push([B_("🎧 " + trunc_(t.title, 34), "t:" + t.track_id)]); });
  rows.push([B_("🔎 جستجوی دیگر", "d:search"), B_("🏠 خانه", "x:home")]);
  sendMsg_(ctx.chatId, text, ikb_(rows), { forceNew: true });
}

// ── reports from listeners
function reportMenuKb_(target) {
  const rows = [];
  Object.keys(REPORT_KINDS).forEach(function (k) { rows.push([B_(REPORT_KINDS[k], "rp:" + k + ":" + target)]); });
  rows.push([B_("🛠 گفتگو با پشتیبانی", "sup.new"), B_("⬅️ بازگشت", "x:back")]);
  return ikb_(rows);
}

// ── playlist callbacks
function dispatchPlaylist_(ctx, p) {
  const act = p[1];
  if (act === "add") {
    const trackId = p[2];
    const list = playlistsOf_(ctx.userId);
    const rows = list.map(function (pl) { return [B_("🎼 " + trunc_(pl.name, 30) + " (" + fa_(playlistItems_(pl.playlist_id).length) + ")", "p:put:" + pl.playlist_id + ":" + trackId)]; });
    rows.push([B_("➕ پلی‌لیست جدید", "p:new:" + trackId)]);
    rows.push([B_("⬅️ بازگشت به اثر", "go:t:" + trackId)]);
    render_(ctx, "🎼 <b>افزودن به پلی‌لیست</b>\nپلی‌لیست را انتخاب کن یا جدید بساز:", ikb_(rows));
    return;
  }
  if (act === "put") { addToPlaylist_(ctx, p[2], p[3]); render_(ctx, "✅ به پلی‌لیست اضافه شد.", ikb_([[B_("🎼 پلی‌لیست‌ها", "go:u.pl:0")], [B_("🎧 اثر", "go:t:" + p[3])]])); return; }
  if (act === "new") {
    if (playlistsOf_(ctx.userId).length >= cfgNum_("MAX_PLAYLISTS", 20)) { toast_(ctx, "به سقف پلی‌لیست رسیدی.", true); return; }
    setSess_(ctx.userId, "PL_ADD_NAME", { trackId: p[2] });
    sendMsg_(ctx.chatId, "🎼 نام پلی‌لیست جدید را بفرست:", cancelKb_());
    return;
  }
}

/* ═════════════════════════════ 90 — REX STUDIO — remixer panel, channels, track wizard ═════════════════════════════ */

// ───────────────────────────── REX STUDIO (remixers & their teams) ─────────────────────────────
function studioKb_() {
  const m = MENU.studio, rows = [];
  for (let i = 0; i < m.length; i += 2) rows.push(m.slice(i, i + 2).map(function (x) { return B_(x[0], x[1]); }));
  return rkb_(rows);
}
function showStudioHome_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) { showCreateRemixer_(ctx); return; }
  if (r.status === "suspended") { render_(ctx, "⛔️ پنل «" + esc_(r.display_name) + "» توسط مدیریت تعلیق شده است.\nبرای پیگیری از پشتیبانی استفاده کن.", ikb_([[B_("🛠 پشتیبانی", "sup.new")]])); return; }
  const role = teamRole_(ctx.userId, r.remixer_id);
  const tracks = tracksOfRemixer_(r.remixer_id);
  const c = function (st) { return fa_(tracks.filter(function (t) { return t.status === st; }).length); };
  const chs = channelsOf_(r.remixer_id);
  const text = [
    "🎛 <b>REX STUDIO</b>",
    "سلام " + esc_(trunc_(displayName_(user_(ctx.userId)), 24)) + " 👋 | نقش: " + esc_(TEAM_LABELS[role] || role),
    "",
    "🎚 پنل: <b>" + esc_(r.display_name) + "</b>" + (bool_(r.verified) ? " ✅" : " ⏳") + " · " + esc_(planLine_(r)),
    "",
    "📊 <b>خلاصهٔ آثار</b>",
    "🎵 کل ثبت‌شده: " + fa_(tracks.filter(function (t) { return t.status !== "deleted"; }).length),
    "✅ منتشرشده: " + c("published") + " · 🗓 زمان‌بندی: " + c("scheduled") + " · ⏳ Coming Soon: " + c("coming_soon"),
    "📝 پیش‌نویس: " + c("draft") + " · ⏳ در انتظار تأیید: " + c("pending"),
    "",
    "📡 کانال‌های متصل: " + fa_(chs.filter(function (x) { return x.status === "active"; }).length),
    "👥 تیم: " + fa_(teamList_(r.remixer_id).filter(function (s) { return bool_(s.active); }).length) + " نفر",
    "",
    "🔗 " + botLink_("remixer_" + r.remixer_id)
  ].join("\n");
  sendMsg_(ctx.chatId, text, ikb_([
    [B_("➕ ثبت ریمیکس جدید", "s.new")],
    [B_("🎵 آثار من", "s.tracks:0"), B_("📡 کانال‌ها", "s.channels")],
    [B_("🔐 عضویت اجباری", "s.fj"), B_("📊 آمار پنل", "s.stats")],
    [B_("🔗 لینک اختصاصی", "s.links"), B_("👥 همکاران", "s.team")],
    [B_("👤 پروفایل", "s.profile"), B_("💳 اشتراک", "s.sub")],
    [B_("🌐 بخش عمومی", "mode.discover")],
    studioSwitchRow_(ctx.userId),
    [B_("🏠 منوی اصلی", "x:home")]
  ]), { forceNew: true });
  if (myRemixers_(ctx.userId).length > 1) sendMsg_(ctx.chatId, "🔁 برای جابه‌جایی بین پنل‌ها: /switch", null, { silent: true });
}
function studioSwitchRow_(userId) {
  const list = myRemixers_(userId);
  if (list.length < 2) return [];
  return [B_("🔁 تغییر پنل فعال", "s.switch")];
}
function showCreateRemixer_(ctx) {
  const u = user_(ctx.userId);
  const text = "🎛 <b>ساخت پنل ریمیکسر</b>\nهنوز پنلی نداری. با چند مرحلهٔ کوتاه پنل خودت را بساز:\n\n" +
    "1️⃣ نام نمایشی ریمیکسر\n2️⃣ توضیحات کوتاه\n3️⃣ عکس پروفایل\n4️⃣ اولین کانال\n5️⃣ لینک اختصاصی\n\n" +
    "قوانین:\n• هر ریمیکسر فقط اطلاعات پنل خودش را می‌بیند.\n• افزودن کانال نیازمند ادمین‌بودن ربات در کانال است.\n• انتشار فقط در کانال‌هایی انجام می‌شود که خودت انتخاب کنی.";
  sendMsg_(ctx.chatId, text, ikb_([[B_("🚀 شروع ساخت پنل", "st.new")], [B_("🌐 بخش عمومی", "mode.discover")]]));
}
function showStudioProfile_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const can = teamCan_(ctx.userId, r.remixer_id, "profile.edit");
  const text = [
    "👤 <b>پروفایل ریمیکسر</b>",
    "",
    "🎚 نام: " + esc_(r.display_name) + (bool_(r.verified) ? " ✅" : ""),
    "🔗 نام کاربری: " + (r.slug ? "@" + esc_(r.slug) : "—"),
    "🪪 شناسهٔ داخلی: <code>" + esc_(r.remixer_id) + "</code>",
    "📝 توضیحات: " + (r.bio ? esc_(trunc_(r.bio, 300)) : "—"),
    "🏅 نشان: " + esc_(r.badge || "—"),
    "💼 پلن: " + esc_(planLine_(r)),
    "📡 کانال‌ها: " + fa_(channelsOf_(r.remixer_id).length),
    "🎵 آثار: " + fa_(tracksOfRemixer_(r.remixer_id).length) + " · ⬇️ دانلود: " + fa_(tracksOfRemixer_(r.remixer_id).reduce(function (s, t) { return s + count_(t, "downloads"); }, 0)),
    "👥 دنبال‌کننده: " + fa_(followerCount_(r.remixer_id)),
    "🏷 لینک‌های اجتماعی: " + (Object.keys(json_(r.social, {})).length ? Object.keys(json_(r.social, {})).map(function (k) { return k; }).join(" · ") : "—"),
    "🔗 " + botLink_("remixer_" + r.remixer_id)
  ].join("\n");
  const rows = [];
  if (can) {
    rows.push([B_("✏️ نام نمایشی", "s.pe:name"), B_("✏️ توضیحات", "s.pe:bio")]);
    rows.push([B_("✏️ نام کاربری", "s.pe:slug"), B_("🖼 عکس", "s.pe:photo")]);
    rows.push([B_("🔗 لینک‌های اجتماعی", "s.pe:social")]);
  }
  rows.push([B_("📄 مشاهدهٔ صفحهٔ عمومی", "r:" + r.remixer_id)]);
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  if (r.photo_file_id) render_(ctx, text, ikb_(rows), { photo: r.photo_file_id });
  else render_(ctx, text, ikb_(rows));
}

// ───────────────────────────── channels ─────────────────────────────
function usageLine_(ch) {
  const u = channelUsages_(ch).map(function (k) { return (USAGES[k] || {}).icon + " " + (USAGES[k] || {}).label; });
  return u.length ? u.join("\n") : "—";
}
function showChannels_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const chs = channelsOf_(r.remixer_id);
  const max = limitOf_(r, "max_channels");
  const text = "📡 <b>کانال‌های من</b>\n" + fa_(chs.length) + " از " + fa_(max) + " کانال (سقف پلن " + esc_(planOf_(r).name) + ")\n\n" +
    (chs.length ? chs.map(function (ch, i) {
      return fa_(i + 1) + ". <b>" + esc_(ch.title || channelLabel_(ch)) + "</b> " + (ch.status === "active" ? "🟢" : "🔴") +
        "\n• " + esc_(channelLabel_(ch)) + " · " + esc_(ch.status === "active" ? "متصل" : "خطا") +
        "\n• " + usageLine_(ch).replace(/\n/g, " · ") +
        "\n• عضویت اجباری: " + (bool_(ch.fj_enabled) ? "روشن" : "خاموش") + " · خودکار: " + (bool_(ch.auto_capture) ? "روشن" : "خاموش");
    }).join("\n\n") : "هنوز کانالی وصل نکردی. کانالت را به REX وصل کن تا انتشار، عضویت اجباری و آمار کانال فعال شود.");
  const rows = chs.map(function (ch) { return [B_(trunc_((ch.status === "active" ? "🟢 " : "🔴 ") + (ch.title || "کانال"), 34), "ch:" + ch.channel_id)]; });
  if (chs.length < max) rows.push([B_("➕ افزودن کانال", "ch.add")]);
  else rows.push([B_("💳 ارتقای پلن برای کانال بیشتر", "s.sub")]);
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showAddChannel_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  if (channelsOf_(r.remixer_id).filter(function (c) { return c.status !== "removed"; }).length >= limitOf_(r, "max_channels")) {
    render_(ctx, "💳 سقف کانال پلن «" + esc_(planOf_(r).name) + "» پر شده است.\nبرای کانال بیشتر، پلن را ارتقا بده.", ikb_([[B_("💳 اشتراک", "s.sub")], [B_("⬅️ کانال‌ها", "go:s.channels")]]));
    return;
  }
  setSess_(ctx.userId, "CH_ADD", { remixerId: r.remixer_id });
  const text = "➕ <b>افزودن کانال</b>\n\n" +
    "1️⃣ ربات را در کانالت ادمین کن (با دسترسی ارسال پیام).\n" +
    "2️⃣ آیدی یا لینک کانال را بفرست:\n" +
    "   • <code>@mychannel</code>\n   • <code>https://t.me/mychannel</code>\n   • یا آیدی عددی <code>-100…</code>\n\n" +
    "⚠️ اگر کانال خصوصی است، ابتدا ربات را ادمین کن تا بتواند عضویت را بررسی کند.\n" +
    "🔐 هر کاربر فقط با تأیید مالکیت/ادمین‌بودن می‌تواند کانال را به پنل خودش وصل کند.";
  sendMsg_(ctx.chatId, text, cancelKb_());
}
function parseChannelRef_(text) {
  let s = String(text || "").trim();
  const m = s.match(/t\.me\/([A-Za-z0-9_]{4,32})/i);
  if (m) return "@" + m[1];
  if (/^@[A-Za-z0-9_]{4,32}$/.test(s)) return s;
  if (/^-?\d{6,}$/.test(en_(s))) return en_(s);
  s = s.replace(/^https?:\/\//, "").replace(/^telegram\.me\//i, "").replace(/^t\.me\//i, "").replace(/^@/, "");
  if (/^[A-Za-z0-9_]{4,32}$/.test(s)) return "@" + s;
  return "";
}
function handleAddChannelText_(ctx, sess) {
  const r = remixerById_(sess.data.remixerId);
  if (!r || !teamCan_(ctx.userId, r.remixer_id, "channels.add")) { clearSess_(ctx.userId); render_(ctx, "دسترسی افزودن کانال را نداری.", ikb_([navRow_()])); return; }
  const ref = parseChannelRef_(ctx.text);
  if (!ref) { sendMsg_(ctx.chatId, "❌ آیدی معتبر نیست. مثال: <code>@mychannel</code> یا لینک کانال را بفرست.", cancelKb_()); return; }
  const info = getChat_(ref);
  if (!info) { sendMsg_(ctx.chatId, "❌ کانال پیدا نشد.\nمطمئن شو ربات را ادمین کرده‌ای و آیدی درست است.", cancelKb_()); return; }
  if (info.type !== "channel") { sendMsg_(ctx.chatId, "❌ این مقصد یک کانال نیست.", cancelKb_()); return; }
  const chatId = String(info.id);
  const existing = channelByChat_(chatId);
  if (existing && String(existing.remixer_id) !== String(r.remixer_id)) {
    sendMsg_(ctx.chatId, "⛔️ این کانال قبلاً به پنل دیگری وصل شده است.\nبرای انتقال مالکیت کانال باید مدیریت بررسی کند.", ikb_([[B_("🛠 پشتیبانی", "sup.new")]]));
    return;
  }
  if (existing && existing.status !== "removed") {
    sendMsg_(ctx.chatId, "ℹ️ این کانال قبلاً به پنل تو وصل شده است.", ikb_([[B_("📡 مدیریت کانال", "ch:" + existing.channel_id)]]));
    clearSess_(ctx.userId);
    return;
  }
  const rights = botRightsIn_(chatId);
  if (!rights.ok) {
    sendMsg_(ctx.chatId, "❌ <b>دسترسی ناکافی</b>\n" + esc_(rights.error) + "\n\nربات را ادمین کانال کن (با اجازهٔ ارسال پیام) و دوباره امتحان کن.", cancelKb_());
    return;
  }
  // ownership proof: the sender must be an admin of that channel
  const admins = getAdmins_(chatId);
  const isAdminThere = admins.some(function (a) { return a.user && String(a.user.id) === String(ctx.userId); });
  if (!isAdminThere) {
    sendMsg_(ctx.chatId, "⛔️ برای وصل‌کردن این کانال باید خودت ادمین کانال باشی.\nاز یکی از ادمین‌های کانال بخواه این کار را انجام دهد.", cancelKb_());
    return;
  }
  const ch = saveChannel_(r, { chat_id: chatId, username: info.username || "", title: info.title || "", status: "active", can_post: rights.canPost, can_check: rights.canCheck });
  clearSess_(ctx.userId);
  sendMsg_(ctx.chatId, "✅ کانال «" + esc_(ch.title) + "» وصل شد\n" + canMessage_(ch), ikb_([[B_("⚙️ تنظیم کانال", "ch:" + ch.channel_id)], [B_("🎛 استودیو", "s.home")]]));
  logAdmin_(ctx.userId, "channel_connect", ch.channel_id, { title: ch.title }, r.remixer_id, teamRole_(ctx.userId, r.remixer_id));
}
function canMessage_(ch) {
  return "📡 " + esc_(channelLabel_(ch)) + "\n" +
    (bool_(ch.can_post) ? "🚀 ارسال پیام: فعال" : "⚠️ ارسال پیام: غیرفعال") + "\n" +
    (bool_(ch.can_check) ? "🔐 بررسی عضویت: امکان‌پذیر" : "⚠️ بررسی عضویت: بدون دسترسی");
}
// Creates/updates a channel row with sensible defaults (first channel gets demo+fJ on).
function saveChannel_(r, o) {
  const now = Date.now();
  const existing = channelByChat_(o.chat_id);
  const first = channelsOf_(r.remixer_id).length === 0;
  const usages = o.usages || (existing ? channelUsages_(existing).join(",") : [
    "demo", (first ? "force_join" : ""), "archive", first ? "announcement" : ""
  ].filter(Boolean).join(","));
  const cid = existing ? existing.channel_id : uid_("CH");
  const rec = {
    channel_id: cid, remixer_id: String(r.remixer_id), chat_id: String(o.chat_id), username: String(o.username || "").replace(/^@/, ""),
    title: String(o.title || ""), invite_link: o.invite_link || (existing && existing.invite_link) || "",
    usages: usages, status: o.status || "active", can_post: o.can_post ? "true" : "false", can_check: o.can_check ? "true" : "false",
    template_key: o.template_key || (existing && existing.template_key) || cfg_("DEFAULT_TEMPLATE"),
    caption_template: o.caption_template != null ? o.caption_template : (existing && existing.caption_template) || "",
    footer_template: o.footer_template != null ? o.footer_template : (existing && existing.footer_template) || "",
    underpost_template: o.underpost_template != null ? o.underpost_template : (existing && existing.underpost_template) || "",
    auto_capture: o.auto_capture != null ? String(o.auto_capture) : String(existing ? existing.auto_capture : "true"),
    underpost: o.underpost != null ? String(o.underpost) : String(existing ? existing.underpost : "true"),
    fj_enabled: o.fj_enabled != null ? String(o.fj_enabled) : String(existing ? existing.fj_enabled : (first ? "true" : "false")),
    fj_sort: existing ? existing.fj_sort : 100,
    post_settings: o.post_settings != null ? JSON.stringify(o.post_settings) : (existing && existing.post_settings) || "{}",
    connected_at: existing ? existing.connected_at : now, last_check_at: now,
    last_error: rightsToError_(o), last_post_at: existing ? existing.last_post_at : "",
    members: o.members || (existing && existing.members) || 0, sort: existing ? existing.sort : (channelsOf_(r.remixer_id).length + 1)
  };
  const ch = put_(T.CHANNELS, rec);
  syncMembershipRuleForChannel_(ch);
  return ch;
}
function rightsToError_(o) {
  if (o.status === "active") return "";
  return "دسترسی ربات تأیید نشده است.";
}
function syncMembershipRuleForChannel_(ch) {
  const rid = "MR_" + String(ch.channel_id);
  if (!bool_(ch.fj_enabled)) {
    const rule = row_(T.MEMBERSHIP_RULES, rid);
    if (rule) patch_(T.MEMBERSHIP_RULES, rid, { active: "false", updated_at: Date.now() });
    return;
  }
  put_(T.MEMBERSHIP_RULES, {
    rule_id: rid, scope: "remixer", remixer_id: String(ch.remixer_id), channel_id: String(ch.channel_id), chat_id: String(ch.chat_id),
    title: String(ch.title || channelLabel_(ch)), invite_link: String(ch.invite_link || ""), active: ch.status === "active" ? "true" : "false",
    sort: Number(ch.fj_sort) || 100, message: "", special: "false",
    last_check_at: (row_(T.MEMBERSHIP_RULES, rid) || {}).last_check_at || "", last_error: "", created_at: Date.now(), updated_at: Date.now()
  });
}
function showChannel_(ctx, channelId) {
  const ch = channelById_(channelId);
  const r = ch && remixerById_(ch.remixer_id);
  if (!ch || !r || !teamCan_(ctx.userId, r.remixer_id, "channels.manage")) { render_(ctx, "⚠️ کانال پیدا نشد.", ikb_([navRow_()])); return; }
  const ps = postSettings_(ch);
  const st = statSum_("c:" + ch.channel_id + ":", 30, 0);
  const rels = rows_(T.RELEASES).filter(function (x) { return String(x.channel_id) === String(ch.channel_id); });
  const text = [
    "📡 <b>" + esc_(ch.title || channelLabel_(ch)) + "</b>",
    "🔗 " + esc_(channelLabel_(ch)) + " · <code>" + esc_(String(ch.chat_id)) + "</code>",
    "📅 اتصال: " + fmtDate_(ch.connected_at, false),
    "🔄 آخرین بررسی: " + (ch.last_check_at ? relTime_(ch.last_check_at) : "—"),
    "🚦 وضعیت: " + (ch.status === "active" ? "🟢 متصل و سالم" : "🔴 خطای دسترسی"),
    (ch.last_error ? "⚠️ " + esc_(trunc_(ch.last_error, 160)) : ""),
    "",
    "🏷 <b>نوع استفاده</b>",
    usageLine_(ch),
    "",
    "⚙️ <b>تنظیمات انتشار</b>",
    "🎨 قالب: " + esc_((TEMPLATES[normalizeTplKey_(ch.template_key)] || {}).label || ch.template_key),
    "📝 کپشن اختصاصی: " + (ch.caption_template ? "بله" : "پیش‌فرض قالب"),
    "🧷 امضای زیر پست: " + (ch.footer_template ? "اختصاصی" : "پیش‌فرض"),
    "🔽 پیام «دریافت در ربات»: " + (bool_(ch.underpost) ? "روشن" : "خاموش"),
    "📥 دمو خودکار برای پست‌های دستی: " + (bool_(ch.auto_capture) ? "روشن" : "خاموش"),
    "🔐 عضویت اجباری: " + (bool_(ch.fj_enabled) ? "روشن" : "خاموش"),
    "",
    "📊 ۳۰ روز اخیر: ⬇️ " + fa_(st.downloads) + " · 👣 " + fa_(st.entries),
    "📤 آخرین انتشار: " + (ch.last_post_at ? relTime_(ch.last_post_at) : "—") + " · " + fa_(rels.length) + " انتشار ثبت‌شده"
  ].join("\n");
  const rows = [
    [B_("🧪 تست اتصال", "ch:test:" + ch.channel_id), B_("🎨 قالب و کپشن", "ch:tpl:" + ch.channel_id)],
    [B_("🏷 نوع استفاده", "ch:use:" + ch.channel_id), B_("🔐 عضویت اجباری", "ch:fj:" + ch.channel_id)],
    [B_("⚙️ گزینه‌های انتشار", "ch:opt:" + ch.channel_id), B_("🖼 پیش‌نمایش پست", "ch:prev:" + ch.channel_id)],
    [B_("🔗 لینک کانال", "ch:link:" + ch.channel_id), B_("📤 انتشارهای این کانال", "ch:rels:" + ch.channel_id + ":0")],
    [B_("🗑 حذف اتصال", "ch:del:" + ch.channel_id)],
    [B_("⬅️ کانال‌ها", "go:s.channels"), B_("🏠 خانه", "x:home")]
  ];
  render_(ctx, text, ikb_(rows));
}
function showChannelTemplate_(ctx, channelId) {
  const ch = channelById_(channelId);
  const r = ch && remixerById_(ch.remixer_id);
  if (!ch || !r || !teamCan_(ctx.userId, r.remixer_id, "channels.manage")) return;
  const text = "🎨 <b>قالب پست این کانال</b>\nانتخاب قالب فقط روی کانال «" + esc_(channelLabel_(ch)) + "» اثر دارد.\n\n" +
    Object.keys(TEMPLATES).map(function (k) { return (normalizeTplKey_(ch.template_key) === k ? "✅ " : "▫️ ") + "<b>" + esc_(TEMPLATES[k].label) + "</b>"; }).join("\n") +
    "\n\n📝 کپشن اختصاصی: " + (ch.caption_template ? "دارد" : "ندارد (پیش‌فرض قالب)") +
    "\n🧷 امضای زیر پست: " + (ch.footer_template ? "دارد" : "پیش‌فرض") +
    "\n\n<blockquote>پیش‌نمایش کپشن فعلی:\n" + esc_(trunc_(trackCaption_({ title: "نام ریمیکس", artists: "آرتیست", remixer_name: r.display_name, genre: "Trap", description: "توضیحات نمونه", remixer_id: r.remixer_id, tags: "" }, ch), 500)) + "</blockquote>";
  const rows = Object.keys(TEMPLATES).map(function (k) { return [B_((normalizeTplKey_(ch.template_key) === k ? "✅ " : "") + TEMPLATES[k].label, "ch:tplset:" + ch.channel_id + ":" + k)]; });
  rows.push([B_("✏️ کپشن اختصاصی", "ch:cap:" + ch.channel_id), B_("🧷 امضای زیر پست", "ch:foot:" + ch.channel_id)]);
  rows.push([B_("🔽 قالب «دریافت در ربات»", "ch:under:" + ch.channel_id)]);
  rows.push([B_("⬅️ کانال", "go:ch:" + ch.channel_id), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showChannelUsages_(ctx, channelId) {
  const ch = channelById_(channelId);
  const r = ch && remixerById_(ch.remixer_id);
  if (!ch || !r || !teamCan_(ctx.userId, r.remixer_id, "channels.manage")) return;
  const text = "🏷 <b>نوع استفاده از کانال</b>\nهر کانال می‌تواند چند نقش داشته باشد. روی هر نقش بزن تا روشن/خاموش شود.\n\n" +
    "انتخاب فعلی:\n" + usageLine_(ch) + "\n\n" +
    "▫️ <b>انتشار دمو</b>: پست‌های ریمیکس + دمو → ربات\n▫️ <b>انتشار کامل</b>: فایل کامل در خود کانال\n▫️ <b>عضویت اجباری</b>: کاربر برای دریافت فایل باید عضو شود\n▫️ <b>اطلاع‌رسانی</b>: اعلان‌ها و Coming Soon\n▫️ <b>آرشیو</b>: نمایش در آرشیو عمومی REX";
  const rows = Object.keys(USAGES).map(function (k) {
    return [B_((channelHasUsage_(ch, k) ? "✅ " : "▫️ ") + USAGES[k].icon + " " + USAGES[k].label, "ch:usetoggle:" + ch.channel_id + ":" + k)];
  });
  rows.push([B_("⬅️ کانال", "go:ch:" + ch.channel_id), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showChannelOptions_(ctx, channelId) {
  const ch = channelById_(channelId);
  const r = ch && remixerById_(ch.remixer_id);
  if (!ch || !r || !teamCan_(ctx.userId, r.remixer_id, "channels.manage")) return;
  const ps = postSettings_(ch);
  const text = "⚙️ <b>گزینه‌های انتشار</b>\n" +
    "📥 دمو خودکار: " + (bool_(ch.auto_capture) ? "روشن" : "خاموش") + "\n🔽 پیام دریافت: " + (bool_(ch.underpost) ? "روشن" : "خاموش") +
    "\n🖼 ارسال کاور: " + (ps.cover ? "روشن" : "خاموش") + "\n⏳ Coming Soon: " + (ps.comingSoon ? "روشن" : "خاموش") +
    "\n🔔 بدون صدا: " + (ps.silent ? "روشن" : "خاموش") + "\n🔒 محافظت از محتوا: " + (ps.protect ? "روشن" : "خاموش") +
    "\n📌 پین پست: " + (ps.pin ? "روشن" : "خاموش");
  const rows = [
    [B_("📥 دمو خودکار", "ch:opt-toggle:" + ch.channel_id + ":auto_capture"), B_("🔽 پیام دریافت", "ch:opt-toggle:" + ch.channel_id + ":underpost")],
    [B_("🖼 کاور", "ch:opt-toggle:" + ch.channel_id + ":cover"), B_("⏳ Coming Soon", "ch:opt-toggle:" + ch.channel_id + ":comingSoon")],
    [B_("🔔 بدون صدا", "ch:opt-toggle:" + ch.channel_id + ":silent"), B_("🔒 محافظت", "ch:opt-toggle:" + ch.channel_id + ":protect")],
    [B_("📌 پین پست", "ch:opt-toggle:" + ch.channel_id + ":pin")],
    [B_("⬅️ کانال", "go:ch:" + ch.channel_id), B_("🏠 خانه", "x:home")]
  ];
  render_(ctx, text, ikb_(rows));
}
function showChannelReleases_(ctx, channelId, page) {
  const list = rows_(T.RELEASES).filter(function (x) { return String(x.channel_id) === String(channelId); })
    .sort(function (a, b) { return ms_(b.updated_at) - ms_(a.updated_at); });
  const pg = paginate_(list, page || 0, 6);
  const stLabel = { pending: "در صف", coming_sent: "Coming Soon ارسال شد", coming_failed: "خطای Coming Soon", published: "منتشر شده", failed: "ناموفق", removed: "حذف‌شده" };
  const text = "📤 <b>انتشارهای این کانال</b>\n\n" + (pg.items.length ? pg.items.map(function (rel) {
    const t = trackById_(rel.track_id);
    return "• " + esc_(t ? trunc_(t.title, 30) : rel.track_id) + "\n  وضعیت: " + esc_(stLabel[rel.status] || rel.status) +
      (rel.last_error ? "\n  ⚠️ " + esc_(trunc_(rel.last_error, 100)) : "");
  }).join("\n\n") : "هنوز انتشار ثبت نشده است.");
  const rows = [];
  pg.items.forEach(function (rel) { if (trackById_(rel.track_id)) rows.push([B_("🎧 " + trunc_(trackById_(rel.track_id).title, 34), "s.track:" + rel.track_id)]); });
  if (list.some(function (x) { return x.status === "failed" || x.status === "coming_failed"; })) rows.push([B_("🔁 تلاش مجدد ناموفق‌ها", "ch:retry:" + channelId)]);
  rows.push(pageRow_("ch:rels:" + channelId, pg.page, pg.total));
  rows.push([B_("⬅️ کانال", "go:ch:" + channelId), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function testChannel_(ctx, channelId) {
  const ch = channelById_(channelId);
  if (!ch) return;
  const rights = botRightsIn_(ch.chat_id);
  const info = getChat_(ch.chat_id);
  patch_(T.CHANNELS, ch.channel_id, {
    can_post: rights.canPost ? "true" : "false", can_check: rights.canCheck ? "true" : "false",
    status: rights.ok ? "active" : "broken", last_check_at: Date.now(), last_error: rights.ok ? "" : rights.error,
    title: (info && info.title) || ch.title, username: (info && info.username) || ch.username
  });
  syncMembershipRuleForChannel_(channelById_(ch.channel_id));
  if (rights.ok) {
    const msg = sendMsg_(ch.chat_id, "✅ <b>تست اتصال REX</b>\nربات به این کانال دسترسی سالم دارد و آمادهٔ انتشار است.\n\n📡 " + esc_(channelLabel_(ch)) + "\n🆔 " + esc_(cfg_("BRAND_NAME")), null, { silent: true });
    toast_(ctx, msg ? "اتصال سالم است ✅" : "ارسال پیام ممکن نشد ⚠️", true);
    showChannel_(ctx, channelId);
  } else {
    toast_(ctx, rights.error, true);
    showChannel_(ctx, channelId);
  }
}
function showChannelPreview_(ctx, channelId) {
  const ch = channelById_(channelId);
  if (!ch) return;
  const t = tracksOfRemixer_(ch.remixer_id).filter(function (x) { return x.status === "published"; })[0] ||
    { title: "نام ریمیکس", artists: "آرتیست", remixer_name: (remixerById_(ch.remixer_id) || {}).display_name, genre: "Trap", description: "توضیحات نمونه", remixer_id: ch.remixer_id, tags: "Remix" };
  const body = trackCaption_(t, ch) + "\n\n" + trackFooter_(t, ch) + "\n\n" + trackUnderpost_(t, ch);
  render_(ctx, "👁 <b>پیش‌نمایش پست کانال</b>\n<blockquote>" + esc_(trunc_(body, 900)) + "</blockquote>", ikb_([
    [B_("🎨 تغییر قالب", "ch:tpl:" + ch.channel_id), B_("🧪 تست اتصال", "ch:test:" + ch.channel_id)],
    [B_("⬅️ کانال", "go:ch:" + ch.channel_id), B_("🏠 خانه", "x:home")]
  ]));
}

// ───────────────────────────── force-join management (studio) ─────────────────────────────
function showStudioFj_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const chs = channelsOf_(r.remixer_id);
  const active = chs.filter(function (c) { return bool_(c.fj_enabled) && c.status === "active"; });
  const text = "🔐 <b>عضویت اجباری اختصاصی</b>\n\n" +
    "هر کاربر، قبل از دریافت فایل‌های پنل تو، باید در این کانال‌ها عضو شود.\n(علاوه بر کانال‌های سراسری REX)\n\n" +
    (active.length ? "کانال‌های فعال:\n" + active.map(function (c, i) { return fa_(i + 1) + ". " + esc_(c.title || channelLabel_(c)); }).join("\n") : "هنوز هیچ کانالی فعال نیست.");
  const rows = chs.map(function (c) {
    return [B_((bool_(c.fj_enabled) ? "✅ " : "⚪️ ") + trunc_(c.title || "کانال", 30), "ch:fj-toggle:" + c.channel_id)];
  });
  rows.push([B_("🧪 تست بررسی عضویت", "ch:fj-test")]);
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}

// ───────────────────────────── tracks in the studio ─────────────────────────────
function showStudioTracks_(ctx, page) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const list = tracksOfRemixer_(r.remixer_id).filter(function (t) { return t.status !== "deleted"; })
    .sort(function (a, b) { return ms_(b.updated_at || b.created_at) - ms_(a.updated_at || a.created_at); });
  const pg = paginate_(list, page || 0, 5);
  const text = "🎵 <b>آثار من</b> (" + fa_(list.length) + ")\n\n" + (pg.items.length ? pg.items.map(function (t) {
    return statusIcon_(t.status) + " <b>" + esc_(trunc_(t.title, 50)) + "</b>\n" +
      "👤 " + esc_(trunc_(t.artists || "—", 40)) + (t.genre ? " · 🎚 " + esc_(t.genre) : "") + "\n" +
      "📌 " + esc_(TRACK_STATUS[t.status] || t.status) + (t.release_at ? " · " + fmtDate_(t.release_at) : "") +
      (t.caption_failed ? " · ⚠️" : "") + " · ⬇️ " + fa_(count_(t, "downloads")) + " · ▶️ " + fa_(count_(t, "plays"));
  }).join("\n\n") : "هنوز ریمیکسی ثبت نکردی.\nدکمهٔ «ثبت ریمیکس» را بزن.");
  const rows = pg.items.map(function (t) { return [B_(statusIcon_(t.status) + " " + trunc_(t.title, 32), "s.track:" + t.track_id)]; });
  rows.push(pageRow_("s.tracks", pg.page, pg.total));
  rows.push([B_("➕ ثبت ریمیکس", "s.new")]);
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function statusIcon_(st) {
  return ({ draft: "📝", pending: "⏳", scheduled: "🗓", coming_soon: "⏰", published: "✅", stopped: "⏸", rejected: "❌", archived: "🗄", deleted: "🗑" })[st] || "•";
}
function showStudioTrack_(ctx, trackId) {
  const t = trackById_(trackId), r = t && remixerById_(t.remixer_id);
  if (!t || !r || !teamCan_(ctx.userId, r.remixer_id, "tracks.edit") && !teamCan_(ctx.userId, r.remixer_id, "stats.view")) { render_(ctx, "⚠️ اثر پیدا نشد.", ikb_([navRow_()])); return; }
  const canEdit = teamCan_(ctx.userId, r.remixer_id, "tracks.edit");
  const rels = rows_(T.RELEASES).filter(function (x) { return String(x.track_id) === String(trackId); });
  const st = trackStats_(t);
  const text = [
    statusIcon_(t.status) + " <b>" + esc_(t.title) + "</b>",
    "📌 وضعیت: " + esc_(TRACK_STATUS[t.status] || t.status) + (bool_(t.is_public) ? " · 🌐 عمومی" : " · 🔒 فقط کانال"),
    "👤 آرتیست: " + esc_(t.artists || "—") + (t.remixer_name ? " · 🎛 " + esc_(t.remixer_name) : ""),
    "🎚 ژانر: " + esc_(t.genre || "—") + " · ⏱ " + (t.duration ? fmtDuration_(t.duration) : "—"),
    t.code ? "🆔 کد اثر: <code>" + esc_(t.code) + "</code>" : "",
    t.release_at ? "📅 انتشار: " + fmtDate_(t.release_at) + (isComing_(t) ? " (⏳ " + remain_(t.release_at) + ")" : "") : "",
    "",
    "📊 پخش " + fa_(st.plays) + " · دانلود " + fa_(st.downloads) + " · ❤️ " + fa_(st.likes) + " · 👁 " + fa_(st.views) + " · 🔗 " + fa_(st.shares),
    "📡 کانال‌ها: " + (t.channel_id ? esc_((channelById_(t.channel_id) || {}).title || "—") : "—") + " · 📤 " + fa_(rels.filter(function (x) { return x.status === "published"; }).length) + " پست موفق",
    rels.some(function (x) { return x.last_error; }) ? "⚠️ " + esc_(trunc_(rels.filter(function (x) { return x.last_error; })[0].last_error, 140)) : "",
    "",
    "🔗 " + botLink_("track_" + t.track_id)
  ].filter(function (x) { return x !== ""; }).join("\n");
  const rows = [];
  if (canEdit) {
    rows.push([B_("✏️ ویرایش اطلاعات", "s.tedit:" + t.track_id), B_("🖼 کاور", "s.tedit:" + t.track_id + ":cover")]);
    rows.push([B_("🎵 دمو", "s.tedit:" + t.track_id + ":demo"), B_("💿 فایل کامل", "s.tedit:" + t.track_id + ":full")]);
    rows.push([B_("📡 کانال مقصد", "s.tch:" + t.track_id), B_("⏱ زمان", "s.tsch:" + t.track_id)]);
    rows.push([B_("👁 پیش‌نمایش پست", "s.tprev:" + t.track_id), B_("🔁 کپی لینک", "s.tlink:" + t.track_id)]);
    if (t.status === "draft" || t.status === "rejected") rows.push([B_("🚀 ارسال برای انتشار", "s.tsub:" + t.track_id)]);
    rows.push([B_("▶️ انتشار فوری", "s.tpub:" + t.track_id), B_("⏸ توقف", "s.tstop:" + t.track_id)]);
    rows.push([B_(bool_(t.is_public) ? "🌐 حذف از آرشیو عمومی" : "🌐 افزودن به آرشیو عمومی", "s.tpub-toggle:" + t.track_id)]);
    rows.push([B_("🗑 حذف", "s.tdel:" + t.track_id)]);
  }
  rows.push([B_("⬅️ آثار من", "go:s.tracks:0"), B_("🏠 خانه", "x:home")]);
  const cover = coverOf_(t);
  render_(ctx, text, ikb_(rows), cover ? { photo: cover } : {});
}

// ───────────────────────────── stats ─────────────────────────────
function showStudioStats_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const adv = limitOf_(r, "advanced_stats") || teamCan_(ctx.userId, r.remixer_id, "stats.advanced");
  const week = statSum_("r:" + r.remixer_id + ":", 7, 0), month = statSum_("r:" + r.remixer_id + ":", 30, 0), prevWeek = statSum_("r:" + r.remixer_id + ":", 7, 7);
  const tracks = tracksOfRemixer_(r.remixer_id, ["published"]);
  const best = tracks.slice().sort(function (a, b) { return count_(b, "downloads") - count_(a, "downloads"); })[0];
  const chGroup = statGroup_("c:", 30, 0);
  const bestCh = Object.keys(chGroup).filter(function (k) { return String((channelById_(k.slice(2)) || {}).remixer_id) === String(r.remixer_id); })
    .sort(function (a, b) { return chGroup[b].entries - chGroup[a].entries; })[0];
  const growth = prevWeek.downloads ? Math.round(((week.downloads - prevWeek.downloads) / prevWeek.downloads) * 100) : 0;
  const text = [
    "📊 <b>آمار پنل</b> — " + esc_(r.display_name) + " · " + esc_(planLine_(r)),
    "",
    "📅 <b>۷ روز اخیر</b>",
    "👣 ورودی: " + fa_(week.entries) + " · 🆕 کاربر جدید: " + fa_(week.new_users) + " · 🔁 بازگشتی: " + fa_(Math.max(0, week.entries - week.new_users)),
    "👁 بازدید صفحهٔ آثار: " + fa_(week.views) + " · ▶️ پخش معتبر: " + fa_(week.plays),
    "⬇️ دانلود موفق: " + fa_(week.downloads) + " · ❤️ لایک: " + fa_(week.likes) + " · 🔗 اشتراک: " + fa_(week.shares),
    "📈 نرخ تبدیل ورود→دانلود: " + conversionLine_(week.entries, week.downloads) + " · رشد دانلود: " + (growth >= 0 ? "+" : "") + fa_(growth) + "٪",
    "",
    adv ? "📆 <b>۳۰ روز اخیر</b>\n👣 " + fa_(month.entries) + " ورودی · ▶️ " + fa_(month.plays) + " پخش · ⬇️ " + fa_(month.downloads) + " دانلود\n" : "",
    "🏆 محبوب‌ترین ریمیکس: " + (best ? "«" + esc_(trunc_(best.title, 40)) + "» — " + fa_(count_(best, "downloads")) + " دانلود" : "—"),
    "📡 بهترین کانال جذب: " + (bestCh ? esc_((channelById_(bestCh.slice(2)) || {}).title || "—") + " — " + fa_(chGroup[bestCh].entries) + " ورودی" : "—"),
    "",
    "👥 دنبال‌کننده: " + fa_(followerCount_(r.remixer_id)),
    adv ? "" : "\n🔒 آمار پیشرفتهٔ ۳۰ روزه در پلن‌های حرفه‌ای فعال است."
  ].filter(function (x) { return x !== ""; }).join("\n");
  const rows = [[B_("🏆 برترین آثار", "s.top:0"), B_("📡 کانال‌ها", "s.chstats")], [B_("📈 رتبه‌بندی عمومی", "d.leaderboard")], [B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]];
  render_(ctx, text, ikb_(rows));
}
function showTopTracks_(ctx, page) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const list = tracksOfRemixer_(r.remixer_id, ["published"]).sort(function (a, b) { return count_(b, "downloads") - count_(a, "downloads"); });
  const pg = paginate_(list, page || 0, 8);
  const text = "🏆 <b>برترین آثار</b>\n\n" + (pg.items.length ? pg.items.map(function (t, i) {
    return fa_(pg.page * pg.size + i + 1) + ". " + esc_(trunc_(t.title, 40)) + "\n⬇️ " + fa_(count_(t, "downloads")) + " · ▶️ " + fa_(count_(t, "plays")) + " · ❤️ " + fa_(count_(t, "likes"));
  }).join("\n\n") : "هنوز اثر منتشرشده‌ای نداری.");
  const rows = pg.items.map(function (t) { return [B_("📊 " + trunc_(t.title, 32), "s.track:" + t.track_id)]; });
  rows.push(pageRow_("s.top", pg.page, pg.total));
  rows.push([B_("⬅️ آمار", "go:s.stats"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showChannelStats_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const chs = channelsOf_(r.remixer_id);
  const text = "📡 <b>آمار کانال‌ها</b> (۳۰ روز)\n\n" + (chs.length ? chs.map(function (c) {
    const s = statSum_("c:" + c.channel_id + ":", 30, 0);
    return "• " + esc_(trunc_(c.title || channelLabel_(c), 30)) + "\n👣 " + fa_(s.entries) + " ورودی · ⬇️ " + fa_(s.downloads) + " دانلود · 🆕 " + fa_(s.new_users) + " کاربر جدید";
  }).join("\n\n") : "کانالی نداری.");
  render_(ctx, text, ikb_([[B_("⬅️ آمار", "go:s.stats"), B_("📡 کانال‌ها", "s.channels")], [B_("🏠 خانه", "x:home")]]));
}

// ───────────────────────────── links ─────────────────────────────
function showStudioLinks_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const entries = statSum_("r:" + r.remixer_id + ":", 30, 0).entries;
  const newUsers = statSum_("r:" + r.remixer_id + ":", 30, 0).new_users;
  const text = [
    "🔗 <b>لینک اختصاصی</b>",
    "",
    "🌐 صفحهٔ ریمیکسر:\n" + botLink_("remixer_" + r.remixer_id),
    "",
    "📊 ۳۰ روز: 👣 " + fa_(entries) + " ورودی · 🆕 " + fa_(newUsers) + " کاربر جدید",
    "",
    "🔗 <b>لینک‌های اختصاصی</b>",
    "• لینک هر اثر: از صفحهٔ اثر → «کپی لینک»",
    "• لینک هر کانال: یک کمپین بساز تا ورودی‌های همان کانال جدا شمرده شود",
    "",
    "💡 در کمپین می‌توانی تعیین کنی کاربر از کدام کانال آمده و هر لینک چند ورودی و دانلود داشته."
  ].join("\n");
  render_(ctx, text, ikb_([
    [B_("📋 کپی لینک صفحه", "s.copylink:remixer"), B_("📤 اشتراک‌گذاری", "s.share:remixer")],
    [B_("🚀 کمپین‌های من", "s.camps")],
    [B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]
  ]));
}

// ───────────────────────────── team ─────────────────────────────
function showTeam_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const members = teamList_(r.remixer_id).filter(function (s) { return bool_(s.active); });
  const isOwner = teamRole_(ctx.userId, r.remixer_id) === "owner";
  const max = limitOf_(r, "max_team");
  const text = "👥 <b>همکاران پنل</b>\n" + fa_(members.length) + " از " + fa_(max) + " نفر (سقف پلن)\n\n" +
    [r.owner_user_id].map(function (id) { const u = user_(id); return "👑 " + esc_(displayName_(u)) + " · مالک پنل"; }).join("\n") + "\n" +
    members.filter(function (s) { return String(s.user_id) !== String(r.owner_user_id); }).map(function (s) {
      const u = user_(s.user_id);
      return "👤 " + esc_(displayName_(u)) + " · " + esc_(TEAM_LABELS[s.role] || s.role);
    }).join("\n") +
    "\n\n<b>دسترسی نقش‌ها</b>\n" +
    "👑 مالک: همه امکانات\n🛡 مدیر: آثار و کانال‌ها\n📤 ناشر: انتشار و زمان‌بندی\n📊 تحلیلگر: مشاهدهٔ آمار\n👁 ناظر: گزارش‌ها";
  const rows = [];
  if (isOwner) {
    rows.push([B_("➕ دعوت همکار", "s.teamadd"), B_("🗑 مدیریت اعضا", "s.teamlist")]);
    rows.push([B_("📜 گزارش فعالیت", "s.teamlog")]);
  }
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}
function showTeamInvite_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r || teamRole_(ctx.userId, r.remixer_id) !== "owner") return;
  if (teamList_(r.remixer_id).filter(function (s) { return bool_(s.active); }).length >= limitOf_(r, "max_team")) {
    toast_(ctx, "سقف همکاران پلن پر شده است. پلن را ارتقا بده.", true);
    return;
  }
  setSess_(ctx.userId, "TEAM_ADD_ID", { remixerId: r.remixer_id });
  sendMsg_(ctx.chatId, "➕ <b>دعوت همکار</b>\nشناسهٔ عددی تلگرام همکار یا نام کاربری (@username) او را بفرست:\n\n" +
    "⚠️ همکار باید قبلاً یک بار بات را باز کرده باشد.", cancelKb_());
}
function showTeamLog_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const list = rows_(T.ADMIN_LOGS).filter(function (l) { return String(l.remixer_id) === String(r.remixer_id); })
    .sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); }).slice(0, 20);
  const text = "📜 <b>گزارش فعالیت پنل</b>\n\n" + (list.length ? list.map(function (l) {
    return "• " + relTime_(l.created_at) + " — " + esc_(trunc_(displayName_(user_(l.actor_id)), 20)) + "\n  " + esc_(trunc_(l.action, 40)) + (l.target ? " → " + esc_(trunc_(l.target, 30)) : "");
  }).join("\n") : "هنوز فعالیتی ثبت نشده است.");
  render_(ctx, text, ikb_([[B_("⬅️ همکاران", "go:s.team"), B_("🏠 خانه", "x:home")]]));
}

// ───────────────────────────── subscription ─────────────────────────────
function showStudioSub_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  const plans = rows_(T.PLANS).filter(function (p) { return bool_(p.active); }).sort(function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); });
  const text = "💳 <b>اشتراک و پلن</b>\nپلن فعلی: <b>" + esc_(planLine_(r)) + "</b>\n\n" +
    plans.map(function (p) {
      return "🔹 <b>" + esc_(p.name) + "</b> — " + (Number(p.price) ? fa_(fmtNum_(p.price)) + " " + esc_(cfg_("CURRENCY")) : "رایگان") + " / " + fa_(p.days || 0) + " روز\n" +
        "📡 " + fa_(p.max_channels) + " کانال · ⏱ " + fa_(p.max_scheduled) + " انتشار زمان‌بندی‌شده · 👥 " + fa_(p.max_team) + " همکار" +
        (bool_(p.advanced_stats) ? "\n📊 آمار پیشرفته" : "") + (bool_(p.campaigns) ? " · 🚀 کمپین" : "") + (bool_(p.priority_support) ? " · 🎧 پشتیبانی اولویت‌دار" : "");
    }).join("\n\n") +
    "\n\nاطلاعات پرداخت:\n💳 " + esc_(cfg_("PAYMENT_CARD_NUMBER") || "—") + "\n" + esc_(cfg_("PAYMENT_INSTRUCTIONS"));
  const rows = plans.filter(function (p) { return p.plan_id !== "FREE"; }).map(function (p) { return [B_("🛒 خرید " + p.name + " — " + fa_(fmtNum_(p.price)) + " " + cfg_("CURRENCY"), "s.buy:" + p.plan_id)]; });
  rows.push([B_("🎫 کد تخفیف", "s.discount"), B_("🧾 پرداخت‌های من", "s.pays")]);
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}

// ───────────────────────────── campaigns ─────────────────────────────
function showCampaigns_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) return;
  if (!limitOf_(r, "campaigns")) { render_(ctx, "🚀 کمپین‌ها در پلن حرفه‌ای و تجاری فعال هستند.", ikb_([[B_("💳 ارتقای پلن", "s.sub")], [B_("⬅️ لینک‌ها", "go:s.links")]])); return; }
  const list = rowsWhere_(T.CAMPAIGNS, "remixer_id", String(r.remixer_id));
  const text = "🚀 <b>کمپین‌های انتشار</b>\nبرای هر ریمیکس می‌توانی کمپین بسازی: لینک اختصاصی، کانال‌های مقصد و آمار ورودی هر کانال.\n\n" +
    (list.length ? list.map(function (c) {
      const s = statSum_("k:" + c.code + ":", 30, 0);
      return "• <b>" + esc_(trunc_(c.name, 32)) + "</b> (" + esc_(c.code) + ")\n  👣 " + fa_(s.entries) + " ورودی · ⬇️ " + fa_(s.downloads) + " دانلود · 📈 " + conversionLine_(s.entries, s.downloads) + "\n  " + botLink_("c_" + c.code);
    }).join("\n\n") : "هنوز کمپینی نساختی.");
  const rows = list.map(function (c) { return [B_("📈 " + trunc_(c.name, 32), "s.camp:" + c.campaign_id)]; });
  rows.push([B_("➕ کمپین جدید", "s.campnew")]);
  rows.push([B_("⬅️ استودیو", "s.home"), B_("🏠 خانه", "x:home")]);
  render_(ctx, text, ikb_(rows));
}

// ───────────────────────────── the add-remix wizard ─────────────────────────────
const WIZ_STEPS = ["file", "demo", "cover", "title", "artists", "remixer", "desc", "genre", "duration", "release", "channels", "public", "confirm"];
const STEP_PROMPT = {
  file: "🎵 <b>مرحلهٔ ۱ — فایل اصلی</b>\nفایل کامل ریمیکس را به‌صورت MP3 (یا فایل صوتی) بفرست:",
  demo: "🎧 <b>مرحلهٔ ۲ — فایل دمو</b>\nیک دمو/پیش‌نمایش کوتاه بفرست، یا «ندارد» بنویس تا ربات خودش دمو بسازد:",
  cover: "🖼 <b>مرحلهٔ ۳ — کاور</b>\nتصویر کاور ریمیکس را بفرست، یا «رد شو» بنویس:",
  title: "✍️ <b>مرحلهٔ ۴ — عنوان</b>\nنام ریمیکس را بنویس:",
  artists: "👤 <b>مرحلهٔ ۵ — آرتیست‌ها</b>\nنام آرتیست اصلی (چند نفر با ویرگول):",
  remixer: "🎛 <b>مرحلهٔ ۶ — ریمیکسر</b>\nنام ریمیکسر/تهیه‌کننده؟ (اگر نمی‌خواهی، «ندارد»):",
  desc: "📝 <b>مرحلهٔ ۷ — توضیحات</b>\nتوضیحات/داستان این ریمیکس را بنویس (یا «ندارد»):",
  genre: "🎚 <b>مرحلهٔ ۸ — ژانر</b>\nژانر را انتخاب کن یا بنویس (چند ژانر با ویرگول):",
  duration: "⏱ <b>مرحلهٔ ۹ — مدت زمان</b>\nمدت را به‌صورت mm:ss بنویس، یا «خودکار» تا از فایل خوانده شود:",
  release: "📅 <b>مرحلهٔ ۱۰ — زمان انتشار</b>\n یکی را انتخاب کن:",
  channels: "📡 <b>مرحلهٔ ۱۱ — کانال‌های مقصد</b>\nکانال‌هایی که این ریمیکس منتشر می‌شود را انتخاب کن:",
  public: "🌐 <b>مرحلهٔ ۱۲ — آرشیو عمومی</b>\nاین ریمیکس در آرشیو عمومی REX نمایش داده شود؟",
  confirm: "✅ <b>مرحلهٔ ۱۳ — تأیید و انتشار</b>"
};
function newTrackId_() { return uid_("T"); }
function showWizardStep_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t) return;
  const wiz = json_(t.meta, {}).wiz || {};
  const step = wiz.step || "file";
  const kb = ikb_([[B_("❌ لغو", "s.wcancel:" + trackId), B_("💾 ذخیرهٔ پیش‌نویس", "s.wsave:" + trackId)], [B_("🎛 استودیو", "s.home")]]);
  if (step === "release") {
    render_(ctx, STEP_PROMPT.release, ikb_([
      [B_("🚀 انتشار فوری", "s.wrel:" + trackId + ":now"), B_("⏳ به‌زودی (Coming Soon)", "s.wrel:" + trackId + ":soon")],
      [B_("🗓 زمان‌بندی", "s.wrel:" + trackId + ":schedule"), B_("📝 نگه‌داشتن به‌عنوان پیش‌نویس", "s.wrel:" + trackId + ":draft")],
      [B_("❌ لغو", "s.wcancel:" + trackId)]
    ]));
    return;
  }
  if (step === "genre") {
    const genres = ["Trap", "Drill", "Hip-Hop", "Rap", "Gang", "Love", "Social", "Freestyle", "Dark Trap", "Speed Up"];
    const rows = [];
    for (let i = 0; i < genres.length; i += 3) rows.push(genres.slice(i, i + 3).map(function (g) { return B_((wiz.genres || []).indexOf(g) >= 0 ? "✅ " + g : g, "s.wgenre:" + trackId + ":" + g); }));
    rows.push([B_("✅ ادامه", "s.wnext:" + trackId)]);
    render_(ctx, STEP_PROMPT.genre, ikb_(rows));
    return;
  }
  if (step === "duration") {
    sendMsg_(ctx.chatId, STEP_PROMPT.duration + (t.duration ? "\n\nخوانده‌شده از فایل: " + fmtDuration_(t.duration) : ""),
      ikb_([[B_("⏭ رد کن (خودکار)", "s.wskip:" + trackId)], [B_("❌ لغو", "s.wcancel:" + trackId), B_("🎛 استودیو", "s.home")]]));
    return;
  }
  if (step === "channels") {
    const r = remixerById_(t.remixer_id);
    const chs = channelsOf_(r.remixer_id).filter(function (c) { return c.status === "active"; });
    if (!chs.length) { render_(ctx, "📡 هنوز کانال فعالی نداری.\nمی‌توانی اثر را منتشر کنی و در آرشیو عمومی REX نمایش دهی، یا اول کانال اضافه کنی.", ikb_([[B_("📡 افزودن کانال", "ch.add")], [B_("⏭ ادامه بدون کانال", "s.wnext:" + trackId)]])); return; }
    const cur = String(t.channel_id || "");
    const rows = chs.map(function (c) { return [B_((cur === c.channel_id ? "✅ " : "▫️ ") + (c.title || channelLabel_(c)), "s.wch:" + trackId + ":" + c.channel_id)]; });
    rows.push([B_("✅ تأیید کانال", "s.wnext:" + trackId)]);
    render_(ctx, STEP_PROMPT.channels, ikb_(rows));
    return;
  }
  if (step === "public") {
    render_(ctx, STEP_PROMPT.public + (t.featured && t.featured !== "none" ? "\n\n👑 این اثر قبلاً به‌عنوان منتخب ثبت شده است." : ""), ikb_([
      [B_("🌐 بله، در آرشیو عمومی REX", "s.wpub:" + trackId + ":yes"), B_("🔒 فقط کانال‌های من", "s.wpub:" + trackId + ":no")],
      [B_("⬅️ بازگشت", "s.wback:" + trackId)]
    ]));
    return;
  }
  if (step === "confirm") {
    const ch = channelById_(t.channel_id);
    const auto = json_(t.auto_meta, {});
    const text = "✅ <b>تأیید نهایی</b>\n\n" +
      "🎧 عنوان: <b>" + esc_(t.title) + "</b>\n👤 آرتیست: " + esc_(t.artists) + "\n🎛 ریمیکسر: " + esc_(t.remixer_name || "—") +
      "\n🎚 ژانر: " + esc_(t.genre || "—") + "\n⏱ مدت: " + (t.duration ? fmtDuration_(t.duration) : "—") +
      "\n📝 توضیحات: " + (t.description ? esc_(trunc_(t.description, 120)) : "—") +
      "\n\n💿 فایل اصلی: " + (mainFileOf_(t) ? "✅" : "❌") + " · 🎧 دمو: " + (demoFileOf_(t) ? "✅" : "❌") + (auto.demo ? " (خودکار)" : "") + " · 🖼 کاور: " + (coverOf_(t) ? "✅" : "❌") +
      "\n📡 کانال: " + (ch ? esc_(ch.title || channelLabel_(ch)) : "بدون کانال") +
      "\n🌐 آرشیو عمومی: " + (bool_(t.is_public) ? "بله" : "خیر") +
      "\n📅 زمان: " + (t.release_at ? fmtDate_(t.release_at) : "—") +
      "\n🏷 تگ‌ها: " + esc_(tagsLine_(remixTags_(t)));
    render_(ctx, text, ikb_([
      [B_("🚀 ارسال برای انتشار", "s.wsubmit:" + trackId)],
      [B_("👁 پیش‌نمایش پست", "s.tprev:" + trackId), B_("💾 ذخیرهٔ پیش‌نویس", "s.wsave:" + trackId)],
      [B_("✏️ ویرایش مراحل", "s.wedit:" + trackId), B_("❌ لغو", "s.wcancel:" + trackId)]
    ]));
    return;
  }
  const body = STEP_PROMPT[step] || "ادامه بده:";
  // every wizard step keeps an escape row: cancel, studio home
  const withNav = function (extra) { return (extra || []).concat([[B_("❌ لغو", "s.wcancel:" + trackId), B_("🎛 استودیو", "s.home")]]); };
  if (step === "cover") {
    render_(ctx, body, ikb_(withNav([[B_("⏭ بدون کاور", "s.wskip:" + trackId)]])));
  } else if (step === "demo") {
    render_(ctx, body, ikb_(withNav([[B_("⏭ ندارد / ساخت خودکار", "s.wskip:" + trackId)]])));
  } else {
    sendMsg_(ctx.chatId, body, ikb_(withNav([])));
  }
}
function wizSetStep_(t, step, extra) {
  const meta = json_(t.meta, {});
  meta.wiz = Object.assign(meta.wiz || {}, extra || {}, { step: step });
  return patch_(T.TRACKS, t.track_id, { meta: JSON.stringify(meta), updated_at: Date.now() });
}
function wizNext_(t, from) {
  const i = WIZ_STEPS.indexOf(from);
  return WIZ_STEPS[Math.min(WIZ_STEPS.length - 1, i + 1)];
}
function startTrackWizard_(ctx) {
  const r = studioRemixer_(ctx.userId);
  if (!r) { showCreateRemixer_(ctx); return; }
  if (!teamCan_(ctx.userId, r.remixer_id, "tracks.add")) { toast_(ctx, "اجازهٔ افزودن ریمیکس نداری.", true); return; }
  if (r.status !== "active") { render_(ctx, "⛔️ پنل در دسترس نیست (در انتظار تأیید یا تعلیق).", ikb_([[B_("🛠 پشتیبانی", "sup.new")]])); return; }
  const chs = channelsOf_(r.remixer_id).filter(function (c) { return c.status === "active"; });
  const t = put_(T.TRACKS, {
    track_id: newTrackId_(), remixer_id: String(r.remixer_id), channel_id: chs[0] ? chs[0].channel_id : "", title: "", artists: "",
    remixer_name: r.display_name, description: "", genre: "", category_id: "", duration: 0, cover_file_id: "", main_file_id: "",
    demo_file_id: "", status: "draft", is_public: String(cfgBool_("AUTO_PUBLIC")), release_at: "", created_at: Date.now(), updated_at: Date.now(),
    published_at: "", code: uniqueCode_(cfg_("TRACK_CODE_PREFIX") || "RX", "code", T.TRACKS), tags: "", source: "studio", source_key: "",
    auto_meta: "{}", plays: 0, downloads: 0, likes: 0, shares: 0, views: 0, entries: 0, featured: "none", pinned: "false",
    premiere: "false", reports: 0, license_note: "", license_file_id: "", deleted_at: "",
    meta: JSON.stringify({ wiz: { step: "file" } })
  });
  logAdmin_(ctx.userId, "track_create", t.track_id, { title: "" }, r.remixer_id, teamRole_(ctx.userId, r.remixer_id));
  setSess_(ctx.userId, "WIZ", { trackId: t.track_id });
  showWizardStep_(ctx, t.track_id);
}
// Text input handler for the wizard steps.
function wizHandleText_(ctx, sess) {
  const t = trackById_(sess.data.trackId);
  if (!t) { clearSess_(ctx.userId); return; }
  const wiz = json_(t.meta, {}).wiz || {};
  const step = wiz.step, text = ctx.text.trim();
  const skip = /^(ندارد|رد شو|skip|-|⏭)$/i.test(text);
  if (step === "title") {
    if (text.length < 2) { sendMsg_(ctx.chatId, "نام ریمیکس باید حداقل ۲ نویسه باشد.", cancelKb_()); return; }
    patch_(T.TRACKS, t.track_id, { title: trunc_(text, 160) });
  } else if (step === "artists") {
    if (text.length < 2) { sendMsg_(ctx.chatId, "نام آرتیست را کامل بنویس.", cancelKb_()); return; }
    patch_(T.TRACKS, t.track_id, { artists: trunc_(text, 240) });
  } else if (step === "remixer") {
    patch_(T.TRACKS, t.track_id, { remixer_name: skip ? (remixerById_(t.remixer_id) || {}).display_name || "" : trunc_(text, 160) });
  } else if (step === "desc") {
    patch_(T.TRACKS, t.track_id, { description: skip ? "" : trunc_(text, 2500) });
  } else if (step === "genre") {
    const genres = text.split(/[,،|]/).map(function (g) { return String(g).trim(); }).filter(Boolean).slice(0, 3);
    patch_(T.TRACKS, t.track_id, { genre: genres.join(", ") });
  } else if (step === "duration") {
    let dur = 0;
    const m = en_(text).match(/^(\d{1,2}):(\d{2})$/);
    if (m) dur = Number(m[1]) * 60 + Number(m[2]);
    else if (/^\d+$/.test(en_(text))) dur = Number(en_(text));
    if (!dur) { sendMsg_(ctx.chatId, "قالب درست نیست. مثال: 03:25", cancelKb_()); return; }
    patch_(T.TRACKS, t.track_id, { duration: dur });
  } else if (step === "demo" && skip) {
    // typed "ندارد/رد شو" is promised by the prompt: skip the demo (auto-cut is attempted on submit)
    patch_(T.TRACKS, t.track_id, { demo_file_id: "", auto_meta: JSON.stringify({ demo: false }) });
    wizSetStep_(trackById_(t.track_id), "cover");
    showWizardStep_(ctx, t.track_id);
    return;
  } else if (step === "cover" && skip) {
    patch_(T.TRACKS, t.track_id, { cover_file_id: "" });
    wizSetStep_(trackById_(t.track_id), "title");
    showWizardStep_(ctx, t.track_id);
    return;
  } else if (step === "release") {
    const when = parseWhen_(text);
    if (!when) { sendMsg_(ctx.chatId, "زمان معتبر نیست. مثال: 1405/09/15 20:30 یا +2h", cancelKb_()); return; }
    patch_(T.TRACKS, t.track_id, { release_at: when });
  } else { sendMsg_(ctx.chatId, "در این مرحله از دکمه‌ها استفاده کن.", cancelKb_()); return; }
  const fresh = trackById_(t.track_id);
  wizSetStep_(fresh, wizNext_(fresh, step));
  showWizardStep_(ctx, t.track_id);
}
// File/photo input for the wizard.
function wizHandleMedia_(ctx, sess) {
  const t = trackById_(sess.data.trackId);
  if (!t) { clearSess_(ctx.userId); return; }
  const wiz = json_(t.meta, {}).wiz || {};
  const step = wiz.step;
  if (step === "file") {
    const a = audioFromMessage_(ctx.msg);
    if (!a) { sendMsg_(ctx.chatId, "فایل صوتی (MP3) بفرست.", cancelKb_()); return; }
    if (a.file_size > cfgNum_("MAX_AUDIO_MB", 50) * 1024 * 1024) { sendMsg_(ctx.chatId, "حجم فایل از " + fa_(cfgNum_("MAX_AUDIO_MB", 50)) + " مگابایت بیشتر است.", cancelKb_()); return; }
    putFile_(t.track_id, "full", { tg_kind: a.kind, file_id: a.file_id, file_unique_id: a.file_unique_id, file_name: a.file_name, mime_type: a.mime_type, file_size: a.file_size, duration: a.duration });
    patch_(T.TRACKS, t.track_id, { main_file_id: a.file_id, duration: a.duration || t.duration, title: t.title || trunc_(a.title || "", 160), artists: t.artists || trunc_(a.performer || "", 240) });
    wizSetStep_(trackById_(t.track_id), "demo");
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (step === "demo") {
    const a = audioFromMessage_(ctx.msg);
    if (!a) { sendMsg_(ctx.chatId, "فایل دمو را بفرست یا دکمهٔ «ندارد / ساخت خودکار» را بزن.", cancelKb_()); return; }
    putFile_(t.track_id, "demo", { tg_kind: a.kind, file_id: a.file_id, file_unique_id: a.file_unique_id, file_name: a.file_name, mime_type: a.mime_type, file_size: a.file_size, duration: a.duration });
    patch_(T.TRACKS, t.track_id, { demo_file_id: a.file_id, auto_meta: JSON.stringify({ demo: false }) });
    wizSetStep_(trackById_(t.track_id), "cover");
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (step === "cover") {
    const p = photoFromMessage_(ctx.msg);
    if (!p) { sendMsg_(ctx.chatId, "تصویر کاور بفرست یا «بدون کاور» را بزن.", cancelKb_()); return; }
    putFile_(t.track_id, "cover", { tg_kind: "photo", file_id: p.file_id, file_unique_id: p.file_unique_id });
    patch_(T.TRACKS, t.track_id, { cover_file_id: p.file_id });
    wizSetStep_(trackById_(t.track_id), "title");
    showWizardStep_(ctx, t.track_id);
    return;
  }
  sendMsg_(ctx.chatId, "در این مرحله فایل لازم نیست.", cancelKb_());
}

// ───────────────────────────── remixer onboarding steps ─────────────────────────────
function startRemixerWizard_(ctx) {
  if (myRemixers_(ctx.userId).length && remixerByOwner_(ctx.userId)) { toast_(ctx, "پنل داری. فعلاً هر حساب یک پنل اصلی دارد.", true); showStudioHome_(ctx); return; }
  setSess_(ctx.userId, "RM_NAME", {});
  sendMsg_(ctx.chatId, "🎛 <b>ساخت پنل — مرحله ۱/۵</b>\nنام نمایشی ریمیکسر را بنویس (مثلاً Remix Paashaa):", cancelKb_());
}
function submitRemixer_(ctx, o) {
  const r = put_(T.REMIXERS, {
    remixer_id: uid_("R"), owner_user_id: String(ctx.userId), display_name: trunc_(o.name, 60), slug: o.slug || slug_(o.name) || ("rmx" + rand_(4)),
    bio: trunc_(o.bio || "", 600), photo_file_id: o.photo || "", status: cfgBool_("REMIXER_APPROVAL_REQUIRED") ? "pending" : "active",
    verified: "false", plan_id: "FREE", plan_expires_at: "", badge: "", social: "{}", approved_by: "",
    approved_at: "", created_at: Date.now(), updated_at: Date.now(), deleted_at: "", note: ""
  });
  put_(T.STAFF, { staff_key: String(ctx.userId) + "|" + r.remixer_id, user_id: String(ctx.userId), remixer_id: r.remixer_id, role: "owner", active: "true", invited_by: String(ctx.userId), created_at: Date.now(), updated_at: Date.now() });
  logAdmin_(ctx.userId, "remixer_register", r.remixer_id, { name: r.display_name }, r.remixer_id, "owner");
  notifyAdmins_("remixer_new", "🎛 ثبت‌نام ریمیکسر جدید: «" + r.display_name + "»\n@ " + (user_(ctx.userId).username || "—"));
  cachePut_("studio:" + ctx.userId, r.remixer_id, 3600);
  if (r.status === "pending") {
    sendMsg_(ctx.chatId, "✅ پنل «" + esc_(r.display_name) + "» ساخته شد و برای تأیید مدیریت ارسال شد.\nپس از تأیید می‌توانی کانال وصل کنی و ریمیکس منتشر کنی.", ikb_([[B_("🎛 استودیوی من", "s.home")], [B_("🌐 بخش عمومی", "mode.discover")], [B_("🏠 منوی اصلی", "x:home")]]));
  } else {
    sendMsg_(ctx.chatId, "✅ پنل «" + esc_(r.display_name) + "» آماده است.\nالان اولین کانالت را وصل کن تا انتشار فعال شود.", ikb_([[B_("📡 افزودن کانال", "ch.add")], [B_("🎛 استودیو", "s.home")], [B_("🏠 منوی اصلی", "x:home")]]));
  }
  return r;
}

/* ═════════════════════════════ 100 — REX CONTROL — platform admin screens ═════════════════════════════ */

// ───────────────────────────── REX CONTROL (platform staff) ─────────────────────────────
function controlKb_() {
  const m = MENU.control, rows = [];
  for (let i = 0; i < m.length; i += 2) rows.push(m.slice(i, i + 2).map(function (x) { return B_(x[0], x[1]); }));
  return rkb_(rows);
}
function showControlHome_(ctx) {
  if (!hasPerm_(ctx.userId, "dashboard")) { render_(ctx, "⛔️ دسترسی پنل مدیریت نداری.", ikb_([[B_("🏠 خانه", "x:home")]])); return; }
  const all = rows_(T.USERS), today = dayKey_(Date.now()), monthStart = dayKey_(Date.now() - 30 * 86400000);
  const dau = all.filter(function (u) { return dayKey_(u.last_seen_at) === today; }).length;
  const mau = all.filter(function (u) { return ms_(u.last_seen_at) > Date.now() - 30 * 86400000; }).length;
  const remixers = rows_(T.REMIXERS).filter(function (r) { return r.status !== "deleted"; });
  const chs = rows_(T.CHANNELS).filter(function (c) { return c.status === "active"; });
  const tracks = rows_(T.TRACKS).filter(function (t) { return t.status !== "deleted"; });
  const g = statSum_("g", 1, 0);
  const openTickets = rows_(T.TICKETS).filter(function (t) { return t.status !== "closed"; }).length;
  const failed = rows_(T.RELEASES).filter(function (r) { return r.status === "failed" || r.status === "coming_failed"; }).length;
  const paid = rows_(T.SUBSCRIPTIONS).filter(function (s) { return s.status === "active"; });
  const revenue = rows_(T.PAYMENTS).filter(function (p) { return p.status === "approved"; }).reduce(function (a, p) { return a + (Number(p.amount) || 0); }, 0);
  const text = [
    "🛡 <b>REX CONTROL</b> — " + esc_(ROLE_LABELS[staffRole_(ctx.userId)] || "مدیر کل"),
    "",
    "👥 کاربران: " + fa_(all.length) + " · فعال امروز: " + fa_(dau) + " · فعال ماه: " + fa_(mau),
    "🎛 ریمیکسرها: " + fa_(remixers.length) + " · 📡 کانال‌ها: " + fa_(chs.length),
    "🎵 آثار: " + fa_(tracks.length) + " (✅ " + fa_(tracks.filter(function (t) { return t.status === "published"; }).length) + ")",
    "",
    "📊 امروز\n▶️ پخش: " + fa_(g.plays) + " · ⬇️ دانلود: " + fa_(g.downloads) + " · 👣 ورودی: " + fa_(g.entries) + " · 🆕 کاربر: " + fa_(g.new_users),
    "",
    "💳 اشتراک فعال: " + fa_(paid.length) + " · 💰 درآمد تأییدشده: " + fa_(fmtNum_(revenue)) + " " + esc_(cfg_("CURRENCY")),
    "🎫 تیکت باز: " + fa_(openTickets) + " · ⚠️ خطای انتشار: " + fa_(failed),
    "🖥 وضعیت: " + (cfgBool_("MAINTENANCE_MODE") ? "🛠 حالت تعمیرات" : "🟢 فعال") + " · نسخه " + esc_(APP.VERSION)
  ].join("\n");
  sendMsg_(ctx.chatId, text, controlKb_(), { forceNew: true });
}

// ── users
function showControlUsers_(ctx, page, q) {
  if (!hasPerm_(ctx.userId, "users")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  let list = rows_(T.USERS).slice().sort(function (a, b) { return ms_(b.last_seen_at) - ms_(a.last_seen_at); });
  if (q) {
    const qs = tokens_(q);
    list = list.filter(function (u) { return score_(tokens_(u.user_id + " " + u.username + " " + u.first_name + " " + u.last_name), qs).matched > 0; });
  }
  const pg = paginate_(list, page || 0, 8);
  const text = "👤 <b>کاربران</b> (" + fa_(list.length) + ")\n\n" + pg.items.map(function (u) {
    return "• " + esc_(trunc_(displayName_(u), 28)) + " " + (String(u.status) === "blocked" ? "⛔️" : "") + "\n  <code>" + esc_(u.user_id) + "</code> · " + (u.username ? "@" + esc_(u.username) : "—") + "\n  عضویت: " + fmtDate_(u.joined_at, false) + " · منبع: " + esc_(srcLabel_(u)) + " · آخرین فعالیت: " + relTime_(u.last_seen_at);
  }).join("\n\n");
  const rows = pg.items.map(function (u) { return [B_("👤 " + trunc_(displayName_(u), 30), "c.user:" + u.user_id)]; });
  rows.push(pageRow_("c.users", pg.page, pg.total));
  rows.push([B_("🔎 جستجو با شناسه", "c.usersearch"), B_("🏠 کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}
function srcLabel_(u) {
  const m = { direct: "مستقیم", remixer: "لینک ریمیکسر", track: "لینک اثر", bot_link: "لینک کانال", ad: "تبلیغ", invite: "دعوت", campaign: "کمپین", deep_link: "لینک عمیق" };
  return m[String(u.source)] || String(u.source || "—");
}
function showControlUser_(ctx, userId) {
  if (!hasPerm_(ctx.userId, "users")) return;
  const u = user_(userId);
  if (!u) { render_(ctx, "کاربر پیدا نشد.", ikb_([[B_("⬅️ کاربران", "go:c.users"), B_("🏠 کنترل", "c.home")]])); return; }
  const favs = favoriteTracks_(userId), follows = followedRemixers_(userId);
  const rem = remixerByOwner_(userId);
  const text = [
    "👤 <b>" + esc_(displayName_(u)) + "</b>",
    "🆔 <code>" + esc_(u.user_id) + "</code> · " + (u.username ? "@" + esc_(u.username) : "—"),
    "📅 عضویت: " + fmtDate_(u.joined_at) + " · آخربازی: " + relTime_(u.last_seen_at),
    "🚦 وضعیت: " + (String(u.status) === "blocked" ? "⛔️ مسدود" : "🟢 فعال") + (specialAccess_(userId) ? " · ⭐️ دسترسی ویژه" : ""),
    "📥 منبع ورود: " + esc_(srcLabel_(u)) + (u.source_remixer ? "\n🎛 ریمیکسر مبدأ: " + esc_(trunc_((remixerById_(u.source_remixer) || {}).display_name || "", 30)) : "") +
    (u.source_campaign ? "\n🚀 کمپین: " + esc_(u.source_campaign) : ""),
    "👤 دعوت‌کننده: " + (u.invited_by ? esc_(u.invited_by) : "—"),
    "",
    "⬇️ دانلود: " + fa_(u.downloads_count) + " · ▶️ پخش: " + fa_(u.plays_count),
    "❤️ ذخیره: " + fa_(favs.length) + " · 🎛 دنبال‌شده: " + fa_(follows.length),
    rem ? "🎛 پنل ریمیکسر: " + esc_(rem.display_name) : "",
    u.blocked_reason ? "⛔️ دلیل مسدودی: " + esc_(trunc_(u.blocked_reason, 120)) : ""
  ].filter(Boolean).join("\n");
  const rows = [
    [B_(String(u.status) === "blocked" ? "✅ رفع مسدودی" : "⛔️ مسدودکردن", "c.ublock:" + userId), B_("⭐️ دسترسی ویژه", "c.uspecial:" + userId)],
    [B_("💬 ارسال پیام", "c.umessage:" + userId), B_("📥 تاریخچهٔ دریافت", "c.udls:" + userId)],
    [B_("🎛 دنبال‌شده‌ها", "c.ufollows:" + userId)],
    [B_("⬅️ کاربران", "go:c.users"), B_("🏠 کنترل", "c.home")]
  ];
  render_(ctx, text, ikb_(rows));
}

// ── remixers
function showControlRemixers_(ctx, page) {
  if (!hasPerm_(ctx.userId, "remixers")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.REMIXERS).filter(function (r) { return r.status !== "deleted"; }).sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const pg = paginate_(list, page || 0, 6);
  const stL = { pending: "⏳ در انتظار تأیید", active: "🟢 فعال", suspended: "⛔️ معلق", rejected: "❌ ردشده" };
  const text = "🎚 <b>ریمیکسرها</b> (" + fa_(list.length) + ")\n\n" + pg.items.map(function (r) {
    return "• <b>" + esc_(r.display_name) + "</b> " + (bool_(r.verified) ? "✅" : "") + " · " + (stL[r.status] || r.status) +
      "\n  🎵 " + fa_(tracksOfRemixer_(r.remixer_id).length) + " اثر · 📡 " + fa_(channelsOf_(r.remixer_id).length) + " کانال · 👥 " + fa_(followerCount_(r.remixer_id)) +
      "\n  💼 " + esc_(planLine_(r)) + " · 👤 <code>" + esc_(r.owner_user_id) + "</code>";
  }).join("\n\n");
  const rows = pg.items.map(function (r) { return [B_((r.status === "active" ? "🟢 " : "⏳ ") + trunc_(r.display_name, 30), "c.rem:" + r.remixer_id)]; });
  rows.push(pageRow_("c.remixers", pg.page, pg.total));
  rows.push([B_("➕ ایجاد حساب از سمت مدیریت", "c.remnew"), B_("🏠 کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}
function showControlRemixer_(ctx, remixerId) {
  if (!hasPerm_(ctx.userId, "remixers")) return;
  const r = remixerById_(remixerId);
  if (!r) return;
  const chs = channelsOf_(r.remixer_id), tracks = tracksOfRemixer_(r.remixer_id);
  const s = statSum_("r:" + r.remixer_id + ":", 30, 0);
  const stL = { pending: "⏳ در انتظار تأیید", active: "🟢 فعال", suspended: "⛔️ معلق", rejected: "❌ ردشده" };
  const text = [
    "🎚 <b>" + esc_(r.display_name) + "</b> " + (bool_(r.verified) ? "✅ تأییدشده" : ""),
    "🪪 <code>" + esc_(r.remixer_id) + "</code> · 👤 <code>" + esc_(r.owner_user_id) + "</code>",
    "🚦 " + (stL[r.status] || r.status) + " · 💼 " + esc_(planLine_(r)) + " · 🏅 " + esc_(r.badge || "—"),
    "📅 ثبت: " + fmtDate_(r.created_at, false) + " · 🔗 " + esc_(r.slug ? "@" + r.slug : "—"),
    r.bio ? "📝 " + esc_(trunc_(r.bio, 220)) : "",
    "",
    "🎵 " + fa_(tracks.length) + " اثر · 📡 " + fa_(chs.length) + " کانال · 👥 " + fa_(followerCount_(r.remixer_id)) + " دنبال‌کننده",
    "📊 ۳۰ روز: ⬇️ " + fa_(s.downloads) + " · ▶️ " + fa_(s.plays) + " · 👣 " + fa_(s.entries) + " · 🆕 " + fa_(s.new_users),
    "",
    "📡 کانال‌ها:\n" + (chs.length ? chs.map(function (c) { return "• " + esc_(trunc_(c.title || channelLabel_(c), 30)) + " " + (c.status === "active" ? "🟢" : "🔴"); }).join("\n") : "—")
  ].filter(function (x) { return x !== ""; }).join("\n");
  const rows = [
    [B_(bool_(r.verified) ? "❌ حذف نشان تأیید" : "✅ تأیید", "c.remverify:" + r.remixer_id), B_(r.status === "active" ? "⏸ تعلیق پنل" : "▶️ فعال‌سازی", "c.remsuspend:" + r.remixer_id)],
    [B_("💼 تغییر پلن", "c.remplan:" + r.remixer_id), B_("🏅 نشان", "c.rembadge:" + r.remixer_id)],
    [B_("🎵 آثار", "c.remtracks:" + r.remixer_id + ":0"), B_("📡 کانال‌ها", "c.remchs:" + r.remixer_id)],
    [B_("👥 مدیران حساب", "c.remteam:" + r.remixer_id), B_("💬 پیام به مالک", "c.remmsg:" + r.remixer_id)],
    [B_("🔗 مشاهدهٔ صفحهٔ عمومی", "r:" + r.remixer_id)],
    [B_("⬅️ ریمیکسرها", "go:c.remixers"), B_("🏠 کنترل", "c.home")]
  ];
  render_(ctx, text, ikb_(rows));
}

// ── archive
function showControlArchive_(ctx, page) {
  if (!hasPerm_(ctx.userId, "archive")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.TRACKS).filter(function (t) { return t.status !== "deleted"; }).sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const pg = paginate_(list, page || 0, 6);
  const text = "🎵 <b>آرشیو آثار</b> (" + fa_(list.length) + ")\n\n" + pg.items.map(function (t) {
    return statusIcon_(t.status) + " <b>" + esc_(trunc_(t.title || "بدون عنوان", 40)) + "</b> · " + esc_(trunc_(t.artists || "", 24)) +
      "\n  🎛 " + esc_(trunc_(t.remixer_name || "", 20)) + " · " + esc_(TRACK_STATUS[t.status] || t.status) + (bool_(t.is_public) ? " · 🌐" : "") +
      (t.featured && t.featured !== "none" ? " · 👑 " + esc_(FEATURED_TYPES[t.featured]) : "") +
      "\n  ⬇️ " + fa_(count_(t, "downloads")) + " · ▶️ " + fa_(count_(t, "plays")) + (t.reports ? " · 🚩 " + fa_(t.reports) : "");
  }).join("\n\n");
  const rows = pg.items.map(function (t) { return [B_(statusIcon_(t.status) + " " + trunc_(t.title || t.track_id, 32), "c.track:" + t.track_id)]; });
  rows.push(pageRow_("c.archive", pg.page, pg.total));
  rows.push([B_("➕ آپلود ریمیکس", "c.tnew"), B_("🏠 کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}
function showControlTrack_(ctx, trackId) {
  if (!hasPerm_(ctx.userId, "archive")) return;
  const t = trackById_(trackId);
  if (!t) return;
  const rem = remixerById_(t.remixer_id);
  const st = trackStats_(t);
  const text = [
    statusIcon_(t.status) + " <b>" + esc_(t.title || "بدون عنوان") + "</b>",
    "👤 " + esc_(t.artists || "—") + " · 🎛 " + esc_(t.remixer_name || (rem && rem.display_name) || "—"),
    "📌 " + esc_(TRACK_STATUS[t.status] || t.status) + " · 🌐 عمومی: " + (bool_(t.is_public) ? "بله" : "خیر") + (bool_(t.pinned) ? " · 📌 پین" : ""),
    "👑 منتخب: " + esc_(FEATURED_TYPES[t.featured] || "—") + (bool_(t.premiere) ? " · 🎬 پرمیر" : ""),
    "🎚 ژانر: " + esc_(t.genre || "—") + " · ⏱ " + (t.duration ? fmtDuration_(t.duration) : "—") + (t.code ? " · 🆔 <code>" + esc_(t.code) + "</code>" : ""),
    t.release_at ? "📅 " + fmtDate_(t.release_at) : "",
    "",
    "📊 ▶️ " + fa_(st.plays) + " · ⬇️ " + fa_(st.downloads) + " · 👁 " + fa_(st.views) + " · ❤️ " + fa_(st.likes) + " · 🔗 " + fa_(st.shares) + (t.reports ? " · 🚩 " + fa_(t.reports) : ""),
    "📡 کانال: " + esc_((channelById_(t.channel_id) || {}).title || "—")
  ].filter(function (x) { return x !== ""; }).join("\n");
  const rows = [
    [B_("👑 منتخب REX", "c.tfeature:" + trackId), B_("📌 پین", "c.tpin:" + trackId)],
    [B_(bool_(t.is_public) ? "🌐 خارج از آرشیو عمومی" : "🌐 افزودن به آرشیو عمومی", "c.tpublic:" + trackId), B_("🎬 پرمیر", "c.tpremiere:" + trackId)],
    [B_("✏️ ویرایش", "c.tedit:" + trackId), B_("📊 آمار", "c.tstats:" + trackId)],
    [B_("📤 انتشار مجدد", "c.trepublish:" + trackId), B_("⏸ توقف", "c.tstop:" + trackId)],
    [B_("🗑 حذف / بایگانی", "c.tdel:" + trackId)],
    [B_("⬅️ آرشیو", "go:c.archive"), B_("🏠 کنترل", "c.home")]
  ];
  const cover = coverOf_(t);
  render_(ctx, text, ikb_(rows), cover ? { photo: cover } : {});
}

// ── sections (home rows)
const SECTION_TITLES = [
  ["trending", "hot", "پرطرفدارها"], ["played", "headphones", "بیشترین شنیده‌شده"], ["downloaded", "download", "بیشترین دانلود"],
  ["newest", "sparkles", "تازه منتشرشده"], ["coming", "hourglass", "به‌زودی"], ["picks", "crown", "منتخب REX"],
  ["recommended", "magic", "پیشنهادی"], ["random", "dice", "تصادفی"], ["week", "calendar", "محبوب این هفته"], ["month", "calendar", "محبوب این ماه"]
];
function topPicks_() { return pickTracks_(20); }
function showControlSections_(ctx) {
  if (!hasPerm_(ctx.userId, "sections")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const text = "🧩 <b>مدیریت بخش‌های صفحه اصلی</b>\nهر بخش را می‌توانی فعال/غیرفعال کنی، عنوان و ترتیب و تعداد نمایشش را عوض کنی.\n\n" +
    SECTION_TITLES.map(function (s) { return "• " + s[2]; }).join("\n");
  const rows = SECTION_TITLES.map(function (s) { return [B_("⚙️ " + s[2], "c.sec:" + s[0])]; });
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── picks
function showControlPicks_(ctx) {
  if (!hasPerm_(ctx.userId, "picks")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const picks = topPicks_();
  const text = "👑 <b>سیستم منتخب REX</b>\nترند خودکار از داده‌ها می‌آید؛ منتخب را تو تعیین می‌کنی.\n\n" +
    "انواع: " + Object.keys(FEATURED_TYPES).filter(function (k) { return k !== "none"; }).map(function (k) { return FEATURED_TYPES[k]; }).join(" · ") + "\n\n" +
    (picks.length ? "منتخب‌های فعلی:\n" + picks.map(function (t) { return "👑 " + esc_(trunc_(t.title, 40)) + " — " + esc_(FEATURED_TYPES[t.featured] || ""); }).join("\n") : "هنوز اثری منتخب نشده است.");
  const rows = picks.slice(0, 8).map(function (t) { return [B_("✏️ " + trunc_(t.title, 30), "c.tfeature:" + t.track_id)]; });
  rows.push([B_("🔎 انتخاب اثر از آرشیو", "go:c.archive")]);
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── global force-join rules
function showControlFj_(ctx) {
  if (!hasPerm_(ctx.userId, "settings")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const rules = rows_(T.MEMBERSHIP_RULES).filter(function (r) { return r.scope === "global"; });
  const text = "🔐 <b>عضویت اجباری سراسری</b>\n" + (cfgBool_("FJ_ENABLED") ? "🟢 فعال" : "⚪️ غیرفعال") +
    "\n\nاین کانال‌ها برای همهٔ کاربران (به‌جز اعضای ویژه) بررسی می‌شوند.\n" +
    (rules.length ? rules.map(function (r, i) { return fa_(i + 1) + ". " + esc_(r.title || r.chat_id) + " " + (bool_(r.active) ? "🟢" : "⚪️") + (r.last_error ? "\n⚠️ " + esc_(trunc_(r.last_error, 80)) : ""); }).join("\n") : "کانالی ثبت نشده است.");
  const rows = rules.map(function (r) { return [B_((bool_(r.active) ? "✅ " : "⚪️ ") + trunc_(r.title || r.chat_id, 30), "c.fjrule:" + r.rule_id)]; });
  rows.push([B_("➕ افزودن کانال سراسری", "c.fjadd")]);
  rows.push([B_(cfgBool_("FJ_ENABLED") ? "⚪️ غیرفعال‌کردن کل لایهٔ سراسری" : "🟢 فعال‌کردن لایهٔ سراسری", "c.fjtoggle")]);
  rows.push([B_("✏️ متن پیام عضویت", "c.fjtext")]);
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── releases / queue
function showControlReleases_(ctx, page) {
  if (!hasPerm_(ctx.userId, "releases")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.RELEASES).slice().sort(function (a, b) { return ms_(b.updated_at) - ms_(a.updated_at); });
  const pg = paginate_(list, page || 0, 8);
  const stL = { pending: "در صف", coming_sent: "Coming Soon ارسال شد", coming_failed: "خطای Coming Soon", published: "منتشر شد", failed: "ناموفق", removed: "حذف شد" };
  const text = "📤 <b>صف انتشار</b>\n\n" + (pg.items.length ? pg.items.map(function (rel) {
    const t = trackById_(rel.track_id), ch = channelById_(rel.channel_id);
    return "• " + esc_(t ? trunc_(t.title, 32) : rel.track_id) + "\n  📡 " + esc_(ch ? trunc_(ch.title || channelLabel_(ch), 24) : "—") + " · " + esc_(stL[rel.status] || rel.status) +
      " · تلاش " + fa_(Number(rel.attempts) || 0) + (rel.last_error ? "\n  ⚠️ " + esc_(trunc_(rel.last_error, 100)) : "");
  }).join("\n\n") : "صف خالی است.");
  const rows = [[B_("🔁 تلاش مجدد ناموفق‌ها", "c.retry"), B_("🚀 اجرای صف الان", "c.runqueue")]];
  rows.push([B_("🔢 فاصلهٔ انتشار", "c.set:PUBLISH_INTERVAL_MIN"), B_("📊 سقف روزانه", "c.set:PUBLISH_DAILY_CAP")]);
  rows.push([B_("⏳ Coming Soon", "c.set:COMING_SOON_ENABLED"), B_("🎨 قالب پیش‌فرض", "c.set:DEFAULT_TEMPLATE")]);
  if (pg.total > 1) rows.push([B_("◀️", "c.releases:" + Math.max(0, pg.page - 1)), B_("صفحه " + fa_(pg.page + 1) + "/" + fa_(pg.total), "x:noop"), B_("▶️", "c.releases:" + Math.min(pg.total - 1, pg.page + 1))]);
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── trends
function showControlTrends_(ctx) {
  if (!hasPerm_(ctx.userId, "trends")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const t = trendingTracks_(10);
  const text = "🔥 <b>ترندهای REX</b>\nپنجرهٔ محاسبه: " + fa_(cfgNum_("TREND_WINDOW_DAYS", 7)) + " روز\n\n" +
    (t.length ? t.map(function (x, i) {
      const s = trackStats_(x, cfgNum_("TREND_WINDOW_DAYS", 7));
      return fa_(i + 1) + ". " + trackTitle_(x) + "\n• ▶️ " + fa_(s.plays) + " · ⬇️ " + fa_(s.downloads) + " · ❤️ " + fa_(s.likes) + " · امتیاز " + fa_(Math.round(trendScore_(x)));
    }).join("\n\n") : "داده‌ای برای ترند نیست.");
  render_(ctx, text, ikb_([[B_("⬅️ کنترل", "c.home")]]));
}

// ── revenue / subscriptions / ads
function showControlRevenue_(ctx) {
  if (!hasPerm_(ctx.userId, "revenue")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const pays = rows_(T.PAYMENTS);
  const approved = pays.filter(function (p) { return p.status === "approved"; });
  const pending = pays.filter(function (p) { return p.status === "pending"; });
  const month = approved.filter(function (p) { return ms_(p.created_at) > Date.now() - 30 * 86400000; });
  const sum = function (a) { return a.reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0); };
  const ads = rows_(T.ADS).filter(function (a) { return a.payment_status === "paid"; });
  const text = [
    "💰 <b>درآمد</b>",
    "",
    "✅ تأییدشده (کل): " + fa_(fmtNum_(sum(approved))) + " " + esc_(cfg_("CURRENCY")),
    "📆 ۳۰ روز: " + fa_(fmtNum_(sum(month))) + " " + esc_(cfg_("CURRENCY")),
    "⏳ در انتظار تأیید: " + fa_(pending.length) + " پرداخت (" + fa_(fmtNum_(sum(pending))) + ")",
    "📢 تبلیغات پرداخت‌شده: " + fa_(ads.length) + " · کلیک: " + fa_(ads.reduce(function (s, a) { return s + (Number(a.clicks) || 0); }, 0)) + " · ورودی: " + fa_(ads.reduce(function (s, a) { return s + (Number(a.entries) || 0); }, 0)),
    "",
    "💳 اشتراک‌های فعال: " + fa_(rows_(T.SUBSCRIPTIONS).filter(function (s) { return s.status === "active"; }).length)
  ].join("\n");
  render_(ctx, text, ikb_([
    [B_("🧾 پرداخت‌های در انتظار", "c.pays:pending"), B_("✅ همهٔ پرداخت‌ها", "c.pays:all")],
    [B_("💳 پلن‌ها", "c.plans"), B_("🎟 کدهای تخفیف", "c.refs")],
    [B_("⬅️ کنترل", "c.home")]
  ]));
}
function showControlPlans_(ctx) {
  if (!hasPerm_(ctx.userId, "subscriptions")) return;
  const plans = rows_(T.PLANS).sort(function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); });
  const text = "💳 <b>پلن‌های اشتراک</b>\n\n" + plans.map(function (p) {
    return "🔹 <b>" + esc_(p.name) + "</b> · " + (Number(p.price) ? fa_(fmtNum_(p.price)) + " " + esc_(cfg_("CURRENCY")) : "رایگان") +
      "\n📡 " + fa_(p.max_channels) + " کانال · ⏱ " + fa_(p.max_scheduled) + " زمان‌بندی · 👥 " + fa_(p.max_team) + " همکار · " + (bool_(p.active) ? "🟢" : "⚪️");
  }).join("\n\n");
  const rows = plans.map(function (p) { return [B_("⚙️ " + p.name, "c.plan:" + p.plan_id)]; });
  rows.push([B_("⬅️ درآمد", "go:c.revenue")]);
  render_(ctx, text, ikb_(rows));
}

// ── ads
function showControlAds_(ctx) {
  if (!hasPerm_(ctx.userId, "ads")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.ADS).sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); });
  const stL = { draft: "پیش‌نویس", active: "🟢 فعال", paused: "⏸ متوقف", ended: "پایان‌یافته" };
  const text = "📢 <b>تبلیغات</b>\nمحل نمایش: صفحهٔ اصلی / بین نتایج جستجو / کانال‌ها (با برچسب تبلیغاتی)\n\n" +
    (list.length ? list.map(function (a) {
      return "• <b>" + esc_(trunc_(a.title, 30)) + "</b> · " + esc_(stL[a.status] || a.status) + " · 💰 " + (Number(a.price) ? fa_(fmtNum_(a.price)) : "—") +
        "\n  👆 " + fa_(a.clicks) + " کلیک · 👣 " + fa_(a.entries) + " ورودی · تا " + (a.end_at ? fmtDate_(a.end_at, false) : "—");
    }).join("\n\n") : "تبلیغی ثبت نشده است.");
  const rows = list.slice(0, 8).map(function (a) { return [B_("⚙️ " + trunc_(a.title, 30), "c.ad:" + a.ad_id)]; });
  rows.push([B_("➕ آگهی جدید", "c.adnew")]);
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── tickets
function showControlTickets_(ctx, filter) {
  if (!hasPerm_(ctx.userId, "tickets")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  let list = rows_(T.TICKETS).slice();
  if (filter === "open") list = list.filter(function (t) { return t.status !== "closed"; });
  else if (filter === "high") list = list.filter(function (t) { return t.priority === "high" && t.status !== "closed"; });
  list = list.sort(function (a, b) { return ms_(b.updated_at) - ms_(a.updated_at); }).slice(0, 40);
  const text = "🎫 <b>تیکت‌های پشتیبانی</b>\n\n" + (list.length ? list.map(function (t) {
    const u = user_(t.user_id);
    return "• <code>" + esc_(t.code) + "</code> · " + esc_((SUPPORT_CATEGORIES[t.category] || {}).label || t.category) +
      "\n  👤 " + esc_(trunc_(displayName_(u), 22)) + " · " + (t.status === "closed" ? "✅ بسته" : t.priority === "high" ? "🔴 فوری" : "🟡 باز") + " · " + relTime_(t.created_at);
  }).join("\n\n") : "تیکتی نیست.");
  const rows = list.slice(0, 12).map(function (t) {
    return [B_((t.status === "closed" ? "✅ " : t.priority === "high" ? "🔴 " : "🎫 ") + trunc_(t.code + " · " + ((SUPPORT_CATEGORIES[t.category] || {}).label || ""), 38), "c.ticket:" + t.ticket_id)];
  });
  rows.push([B_("🔓 باز", "c.tickets:open"), B_("🔴 فوری", "c.tickets:high")]);
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}
function showTicket_(ctx, ticketId) {
  if (!hasPerm_(ctx.userId, "tickets")) return;
  const t = ticket_(ticketId);
  if (!t) return;
  const msgs = ticketMessages_(ticketId);
  const text = "🎫 <b>تیکت " + esc_(t.code) + "</b>\n" +
    "📂 " + esc_((SUPPORT_CATEGORIES[t.category] || {}).label || t.category) + " · 👤 " + esc_(displayName_(user_(t.user_id))) +
    "\n🚦 " + (t.status === "closed" ? "بسته" : t.status === "pending" ? "منتظر پاسخ" : "باز") + (t.assigned_to ? " · مسئول: " + esc_(displayName_(user_(t.assigned_to))) : "") +
    (t.remixer_id ? "\n🎛 پنل: " + esc_((remixerById_(t.remixer_id) || {}).display_name || "") : "") +
    "\n🕐 " + fmtDate_(t.created_at) +
    (t.resolution ? "\n📝 نتیجه: " + esc_(trunc_(t.resolution, 200)) : "") +
    "\n\n" + msgs.map(function (m) {
      return (m.sender_type === "admin" ? "🛡 " : "👤 ") + esc_(trunc_(displayName_(user_(m.sender_id)) || m.sender_type, 20)) + ":\n" + esc_(trunc_(m.text, 400));
    }).join("\n\n");
  const rows = [
    [B_("💬 پاسخ", "c.treply:" + t.ticket_id), B_("🔀 ارجاع", "c.tassign:" + t.ticket_id)],
    [B_(t.priority === "high" ? "🟡 اولویت عادی" : "🔴 اولویت فوری", "c.tpriority:" + t.ticket_id)],
    [B_("✅ بستن تیکت", "c.tclose:" + t.ticket_id)],
    [B_("⬅️ تیکت‌ها", "go:c.tickets"), B_("🏠 کنترل", "c.home")]
  ];
  render_(ctx, text, ikb_(rows));
}

// ── suggestions / reports
function showControlSuggestions_(ctx) {
  if (!hasPerm_(ctx.userId, "suggestions")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.SUGGESTIONS).filter(function (s) { return s.status === "open"; }).slice(-15).reverse();
  const text = "💡 <b>پیشنهادهای کاربران</b>\n\n" + (list.length ? list.map(function (s) {
    return "• " + esc_(trunc_(s.artist || "", 30)) + (s.song ? " — " + esc_(trunc_(s.song, 30)) : "") + (s.note ? "\n  " + esc_(trunc_(s.note, 100)) : "");
  }).join("\n") : "پیشنهادی نیست.");
  const rows = list.slice(0, 10).map(function (s) { return [B_("✅ " + trunc_((s.artist || "") + " " + (s.song || ""), 30), "c.suggok:" + s.suggestion_id)]; });
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}
function showControlReports_(ctx) {
  if (!hasPerm_(ctx.userId, "reports")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.REPORTS).filter(function (r) { return r.status === "open"; }).slice(-15).reverse();
  const text = "🚩 <b>گزارش‌های باز</b>\n\n" + (list.length ? list.map(function (r) {
    const t = trackById_(r.target_id);
    return "• " + esc_(REPORT_KINDS[r.kind] || r.kind) + (t ? "\n  اثر: " + esc_(trunc_(t.title, 40)) : "") + (r.text ? "\n  📝 " + esc_(trunc_(r.text, 100)) : "");
  }).join("\n\n") : "گزارشی نیست.");
  const rows = list.slice(0, 8).map(function (r) { const t = trackById_(r.target_id); return [B_("⚙️ " + trunc_(t ? t.title : r.target_id, 30), "c.report:" + r.report_id)]; });
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── staff
function showControlStaff_(ctx) {
  if (!isSuperAdmin_(ctx.userId)) { toast_(ctx, "فقط مدیر کل.", true); return; }
  const list = staffList_();
  const text = "🛡 <b>مدیران</b>\n\n" + (list.length ? list.map(function (s) {
    return "• " + esc_(displayName_(user_(s.user_id))) + " · " + esc_(ROLE_LABELS[s.role] || s.role) + (bool_(s.active) ? " 🟢" : " ⚪️");
  }).join("\n") : "مدیر دیگری ثبت نشده.") + "\n\n➕ مدیر کل: " + fa_(adminIds_().length) + " نفر (از تنظیمات ADMIN_IDS)";
  const rows = [[B_("➕ افزودن مدیر", "c.staffadd")]];
  list.forEach(function (s) { rows.push([B_("⚙️ " + trunc_(displayName_(user_(s.user_id)), 24), "c.staff:" + s.user_id)]); });
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}

// ── settings
function showControlSettings_(ctx) {
  if (!hasPerm_(ctx.userId, "settings")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const keys = ["BRAND_NAME", "BOT_USERNAME", "WELCOME_TEXT", "FORCE_JOIN_TEXT", "FJ_ERROR_TEXT", "SUPPORT_CHANNEL", "ANNOUNCEMENT_CHANNEL", "MAINTENANCE_MODE", "MAINTENANCE_TEXT", "ERROR_TEXT", "PAYMENT_CARD_NUMBER", "CURRENCY", "PAGE_SIZE"];
  const text = "⚙️ <b>تنظیمات عمومی</b>\n\n" + keys.map(function (k) { return "• " + esc_(k) + ": " + esc_(trunc_(cfg_(k), 40)); }).join("\n") +
    "\n\n🛠 وضعیت: " + (cfgBool_("MAINTENANCE_MODE") ? "حالت تعمیرات" : "فعال");
  const rows = [];
  for (let i = 0; i < keys.length; i += 2) rows.push(keys.slice(i, i + 2).map(function (k) { return B_("✏️ " + k, "c.set:" + k); }));
  rows.push([B_("🔐 عضویت سراسری", "c.fj"), B_("📢 پیام همگانی", "c.broadcast")]);
  rows.push([B_("📊 آمار کل", "c.analytics"), B_("🧹 نظافت و بکاپ", "c.maint")]);
  rows.push([B_("⬅️ کنترل", "c.home")]);
  render_(ctx, text, ikb_(rows));
}
function showControlMaint_(ctx) {
  const text = "🧹 <b>نگهداری</b>\n\n" +
    "🗂 لاگ‌ها: " + fa_(rows_(T.ERROR_LOG).length) + " خطا · " + fa_(rows_(T.EVENTS).length) + " رویداد\n" +
    "💾 بکاپ: " + (cfgBool_("BACKUP_ENABLED") ? "روشن" : "خاموش") + "\n" +
    "🛠 حالت تعمیرات: " + (cfgBool_("MAINTENANCE_MODE") ? "روشن" : "خاموش") + "\n" +
    "🧽 نگه‌داری لاگ تا " + fa_(cfgNum_("LOG_RETENTION_DAYS", 45)) + " روز";
  render_(ctx, text, ikb_([
    [B_("🧽 اجرای نظافت الان", "c.cleanup"), B_("📦 بکاپ در Drive", "c.backup")],
    [B_(cfgBool_("MAINTENANCE_MODE") ? "🟢 خروج از تعمیرات" : "🛠 حالت تعمیرات", "c.maint-toggle")],
    [B_("🧪 تست ارسال گزارش", "c.testerror")],
    [B_("⬅️ تنظیمات", "go:c.settings")]
  ]));
}

/* ═════════════════════════════ 110 — publish engine (coming soon, release, queue, channel posts) ═════════════════════════════ */

// ───────────────────────────── publish engine ─────────────────────────────
// A track flows: draft → pending → scheduled → coming_soon → published (→ stopped/archived).
// Each (track, channel) pair is one Release row; its status/message ids are tracked so
// retries never post twice. The channel's own caption/footer template and inline
// keyboard are always used, so every remixer's channel keeps its identity.
const RELEASE_DEFAULT_TEMPLATE = "classic";

function publishTargets_(t) {
  if (!t) return [];
  const all = [channelById_(t.channel_id)].concat(channelsOf_(t.remixer_id));
  const seen = {}, out = [];
  all.forEach(function (ch) {
    if (!ch || ch.status !== "active" || !bool_(ch.can_post)) return;
    if (!channelHasUsage_(ch, "demo") && !channelHasUsage_(ch, "full") && !channelHasUsage_(ch, "archive")) return;
    if (seen[String(ch.channel_id)]) return;
    seen[String(ch.channel_id)] = 1;
    out.push(ch);
  });
  return out;
}
function releaseFor_(trackId, channelId) {
  return rows_(T.RELEASES).find(function (r) {
    return String(r.track_id) === String(trackId) && String(r.channel_id) === String(channelId);
  }) || null;
}
function ensureRelease_(t, ch) {
  let rel = releaseFor_(t.track_id, ch.channel_id);
  if (rel) return rel;
  const now = Date.now();
  return put_(T.RELEASES, {
    release_id: uid_("RL"), track_id: String(t.track_id), channel_id: String(ch.channel_id), remixer_id: String(t.remixer_id),
    kind: channelHasUsage_(ch, "full") ? "full" : "coming", status: "pending", scheduled_at: Number(t.release_at) || now,
    published_at: "", message_ids: "", attempts: 0, last_error: "", template_key: String(ch.template_key || cfg_("DEFAULT_TEMPLATE")),
    caption: "", created_at: now, updated_at: now
  });
}
function releaseButtons_(t, ch, withDownload) {
  const rows = [];
  if (withDownload) {
    rows.push([B_(cfg_("POST_DOWNLOAD_TEXT"), "dl:full:" + t.track_id)]);
    rows.push([B_(cfg_("POST_LIKE_TEXT"), "dl:like:" + t.track_id),
      U_(cfg_("POST_SHARE_TEXT"), shareLink_(t))]);
  } else {
    rows.push([B_("🔔 یادآوری انتشار", "dl:remind:" + t.track_id), B_("🎧 اطلاعات اثر", "t:" + t.track_id)]);
  }
  const rem = remixerById_(t.remixer_id);
  const chUrl = channelLink_(ch);
  const row2 = [];
  if (rem) row2.push(U_("🎛 ریمیکسر", botLink_("remixer_" + rem.remixer_id)));
  if (chUrl) row2.push(U_("📡 کانال", chUrl));
  if (row2.length) rows.push(row2);
  return rows;
}
function postTrackToChannel_(t, ch, phase) {
  // phase: "coming" | "release"
  const release = phase === "release";
  const tplKey = normalizeTplKey_(ch.template_key || cfg_("DEFAULT_TEMPLATE"));
  const tpl = TEMPLATES[tplKey] || TEMPLATES.classic;
  const ps = postSettings_(ch);
  const cover = coverOf_(t);
  const footer = trackFooter_(t, ch);
  const under = trackUnderpost_(t, ch);
  const sendUnder = bool_(ch.underpost) && cfgBool_("UNDERPOST_ENABLED") && under;
  let caption;
  if (!release) {
    caption = "⏳ <b>" + esc_(cfg_("COMING_SOON_TEXT")) + "</b>\n🎧 <b>" + esc_(t.title) + "</b>\n👤 " + esc_(t.artists || "—") +
      "\n🎛 " + esc_(t.remixer_name || "") + "\n📅 " + fmtDate_(t.release_at) + "\n\n" + under;
  } else {
    caption = trackCaption_(t, ch) + (footer ? "\n\n" + footer : "");
    if (sendUnder) caption += "\n\n" + under;
  }
  const kb = ikb_(releaseButtons_(t, ch, release));
  const out = { messages: [], errors: [], fileIds: [] };
  const useCover = release ? (tpl.cover && cover) : !!cover;
  let srcMsg = null;
  if (useCover) srcMsg = sendPhoto_(ch.chat_id, cover, trunc_(caption, 1000), kb);
  if (!srcMsg) {
    if (release && (tpl.audio === "full" || tpl.audio === "demo")) {
      const f = tpl.audio === "full" ? mainFileOf_(t) : (demoFileOf_(t) || mainFileOf_(t));
      if (f) srcMsg = sendTrackFile_(ch.chat_id, f, trunc_(caption, 1000), kb);
    }
  }
  if (!srcMsg && !useCover) srcMsg = sendMsg_(ch.chat_id, caption, kb);
  if (!srcMsg) { out.errors.push("ارسال پیام به " + channelLabel_(ch) + " ناموفق بود"); return out; }
  out.fileIds.push(String(srcMsg.file_id || ""));
  out.messages.push({ kind: "main", message_id: srcMsg.message_id, file_id: srcMsg.file_id || "" });
  if (release && tpl.audioReply && tpl.audio !== "none") {
    const f = tpl.audio === "full" ? mainFileOf_(t) : demoFileOf_(t);
    if (f) {
      const a = sendTrackFile_(ch.chat_id, f, null, null, {
        replyTo: srcMsg.message_id, title: t.title, performer: t.artists || t.remixer_name, duration: Number(f.duration) || t.duration
      });
      if (a) { out.messages.push({ kind: "audio", message_id: a.message_id, file_id: a.file_id || "" }); out.fileIds.push(String(a.file_id || "")); }
    }
  }
  if (ps.pin && srcMsg) { try { tg_("pinChatMessage", { chat_id: ch.chat_id, message_id: srcMsg.message_id, disable_notification: true }); } catch (e) {} }
  return out;
}
function normalizeTplKey_(k) { const key = String(k || "").trim().toLowerCase(); return TEMPLATES[key] ? key : "classic"; }

// Publishes a track to all its channels (idempotent per release row).
function publishTrack_(t, opts) {
  opts = opts || {};
  if (!t) return { ok: false, reason: "no_track" };
  if (!cfgBool_("PUBLISH_ENABLED")) return { ok: false, reason: "disabled" };
  const targets = publishTargets_(t);
  if (!targets.length) {
    if (opts.phase === "coming") {
      // no channel to announce on — publish directly in the bot
      patch_(T.TRACKS, t.track_id, { status: "published", published_at: Date.now() });
      announceNewTrack_(trackById_(t.track_id));
      return { ok: true, posts: 0 };
    }
    patch_(T.TRACKS, t.track_id, { status: "published", published_at: Date.now(), main_file_id: t.main_file_id });
    announceNewTrack_(trackById_(t.track_id));
    return { ok: true, posts: 0 };
  }
  let posted = 0, failed = 0, lastErr = "";
  targets.forEach(function (ch) {
    let rel = releaseFor_(t.track_id, ch.channel_id);
    // a release row per track × channel is created on first touch (coming or release)
    if (!rel) rel = ensureRelease_(t, ch);
    if (!rel) return;
    const relPatch = {};
    if (opts.phase === "coming") {
      if (rel.status === "coming_sent" || rel.status === "published") return;
      const r = postTrackToChannel_(t, ch, "coming");
      if (r.errors.length) { failed++; lastErr = r.errors[0]; relPatch.last_error = lastErr; relPatch.attempts = (Number(rel.attempts) || 0) + 1; relPatch.status = "coming_failed"; }
      else { posted++; relPatch.status = "coming_sent"; relPatch.message_ids = JSON.stringify(r.messages); relPatch.last_error = ""; }
    } else {
      if (rel.status === "published") return;
      const r = postTrackToChannel_(t, ch, "release");
      if (r.errors.length) { failed++; lastErr = r.errors[0]; relPatch.last_error = lastErr; relPatch.attempts = (Number(rel.attempts) || 0) + 1; relPatch.status = "failed"; }
      else { posted++; relPatch.status = "published"; relPatch.message_ids = JSON.stringify(r.messages); relPatch.published_at = Date.now(); relPatch.last_error = ""; }
    }
    relPatch.updated_at = Date.now();
    patch_(T.RELEASES, rel.release_id, relPatch);
  });
  if (failed) {
    const tries = Math.max.apply(null, rows_(T.RELEASES).filter(function (r) { return String(r.track_id) === String(t.track_id); })
      .map(function (r) { return Number(r.attempts) || 0; }).concat([0]));
    if (tries >= cfgNum_("PUBLISH_MAX_ATTEMPTS", 3)) {
      patch_(T.TRACKS, t.track_id, { status: "stopped" });
      notifyRemixer_(t.remixer_id, "publish_failed", "❌ انتشار «" + trunc_(t.title, 50) + "» ناموفق بود و متوقف شد.\nخطا: " + trunc_(lastErr, 200));
      notifyAdmins_("publish_failed", "انتشار ناموفق: «" + trunc_(t.title, 60) + "» — " + trunc_(lastErr, 150));
    }
  }
  if (opts.phase === "coming") {
    if (posted && !failed) patch_(T.TRACKS, t.track_id, { status: "coming_soon" });
  } else {
    patch_(T.TRACKS, t.track_id, { status: "published", published_at: Date.now() });
    announceNewTrack_(trackById_(t.track_id));
  }
  return { ok: !failed, posted: posted, failed: failed, error: lastErr };
}

// Queue a track: coming-soon notice when it is close, release at its time.
function queueTrack_(t) {
  if (!t) return;
  const ttl = Number(t.release_at) || Date.now();
  put_(T.TRACKS, Object.assign({}, t, { status: ms_(ttl) > Date.now() ? "scheduled" : "published" }));
}
// Called by the minutely worker. Publishes due releases in small batches.
function publishQueueJob() {
  const started = Date.now(), now = Date.now();
  const cap = cfgNum_("PUBLISH_DAILY_CAP", 80);
  const windowKey = "pubcap:" + dayKey_(now);
  let posted = Number(cacheGet_(windowKey) || 0);
  const tracks = rows_(T.TRACKS).filter(function (t) {
    if (t.status !== "scheduled" && t.status !== "coming_soon") return false;
    if (!ms_(t.release_at)) return false;
    return bool_(t.is_public) || !!String(t.channel_id);
  }).sort(function (a, b) { return ms_(a.release_at) - ms_(b.release_at); });
  for (let i = 0; i < tracks.length && Date.now() - started < 22000 && posted < cap; i++) {
    const t = tracks[i], rel = ms_(t.release_at), soonHours = cfgNum_("COMING_SOON_HOURS", 24);
    if (rel <= now) {
      const res = publishTrack_(t, { phase: "release" });
      posted += res.posted || 0;
      sleep_(120);
    } else if (t.status === "scheduled" && bool_(t.is_public) && cfgBool_("COMING_SOON_ENABLED") && rel - now <= soonHours * 3600000) {
      publishTrack_(t, { phase: "coming" });
      sleep_(120);
    }
  }
  if (posted) cachePut_(windowKey, posted, 90000);
  retryFailedReleases_(6);
  return posted;
}
// Re-posts releases that failed due to temporary Telegram errors.
function retryFailedReleases_(limit) {
  const now = Date.now();
  const failed = rows_(T.RELEASES).filter(function (r) {
    return (r.status === "failed" || r.status === "coming_failed") && (Number(r.attempts) || 0) < cfgNum_("PUBLISH_MAX_ATTEMPTS", 3) &&
      now - ms_(r.updated_at) > 5 * 60000;
  }).slice(0, limit || 5);
  failed.forEach(function (rel) {
    const t = trackById_(rel.track_id), ch = channelById_(rel.channel_id);
    if (!t || !ch || ch.status !== "active") return;
    const phase = rel.status === "coming_failed" ? "coming" : "release";
    const r = postTrackToChannel_(t, ch, phase);
    if (r.errors.length) {
      patch_(T.RELEASES, rel.release_id, { status: rel.status, attempts: (Number(rel.attempts) || 0) + 1, last_error: r.errors[0], updated_at: Date.now() });
    } else {
      patch_(T.RELEASES, rel.release_id, {
        status: phase === "coming" ? "coming_sent" : "published", message_ids: JSON.stringify(r.messages),
        published_at: phase === "coming" ? "" : Date.now(), last_error: "", updated_at: Date.now()
      });
    }
  });
  return failed.length;
}
function unpublishTrack_(t) {
  if (!t) return;
  rows_(T.RELEASES).filter(function (r) { return String(r.track_id) === String(t.track_id) && r.status !== "draft_deleted"; }).forEach(function (r) {
    let msgs = [];
    try { msgs = JSON.parse(r.message_ids || "[]"); } catch (e) {}
    const ch = channelById_(r.channel_id);
    if (ch && ch.chat_id) msgs.forEach(function (m) { try { delMsg_(ch.chat_id, m.message_id); } catch (e) {} });
    patch_(T.RELEASES, r.release_id, { status: "removed", updated_at: Date.now() });
  });
}

/* ═════════════════════════════ 120 — notifications, reminders, broadcasts, maintenance jobs ═════════════════════════════ */

// ───────────────────────────── notifications & broadcasts ─────────────────────────────
function notifPrefKey_(type) {
  if (type === "new_track") return "notif_release";
  if (type === "pick") return "notif_pick";
  if (type === "coming_soon") return "notif_coming";
  if (type === "suggestion") return "notif_suggest";
  if (type === "ticket") return "notif_support";
  return "";
}
function queueNotif_(userId, type, text, payload, silent) {
  const u = user_(userId);
  if (!u) return null;
  // per-user preference (defaults to the platform NOTIFY_* switch when the column is blank)
  const pref = notifPrefKey_(type);
  if (pref) {
    const defKey = pref === "notif_release" ? "NOTIFY_RELEASE" : pref === "notif_pick" ? "NOTIFY_PICK" : pref === "notif_suggest" ? "NOTIFY_SUGGEST" : "";
    const raw = String(u[pref] == null ? "" : u[pref]);
    const on = raw === "" ? (defKey ? cfgBool_(defKey) : true) : bool_(raw);
    if (!on) return null;
  }
  if (String(u.status) === "blocked") return null;
  return put_(T.NOTIFICATIONS, {
    notif_id: uid_("N"), user_id: String(userId), type: type, text: text, payload: JSON.stringify(payload || {}),
    status: silent ? "queued_silent" : "queued", created_at: Date.now(), sent_at: "", read_at: "", error: ""
  });
}
function notifyUser_(userId, text, kb) {
  const u = user_(userId);
  if (!u || String(u.status) === "blocked") return false;
  const r = sendMsg_(userId, text, kb, { userId: String(userId) });
  if (r) markBotBlocked_(userId, false);
  return !!r;
}
function notifyRemixer_(remixerId, type, text) {
  const r = remixerById_(remixerId);
  if (!r) return;
  teamList_(remixerId).forEach(function (s) {
    if (!bool_(s.active)) return;
    if (type === "support_reply" && String(s.role) === "analyst") return;
    notifyUser_(s.user_id, text);
  });
}
function notifyAdmins_(type, text) {
  const ck = "admnotif:" + sig_(type + text, 10);
  if (cacheGet_(ck)) return;
  cachePut_(ck, "1", 600);
  allAdminIds_().forEach(function (id) { notifyUser_(id, "🛡 " + text); });
}
function markNotifSent_(n, ok, err) {
  patch_(T.NOTIFICATIONS, n.notif_id, { status: ok ? "sent" : "failed", sent_at: Date.now(), error: trunc_(err || "", 200) });
}

// ── release notifications: who should hear about a track?
function announceNewTrack_(t) {
  if (!t) return;
  const rem = remixerById_(t.remixer_id);
  if (t.featured && t.featured !== "none") {
    rows_(T.USERS).forEach(function (u) {
      if (String(u.status) !== "active") return;
      if (!u.source_remixer && !rows_(T.FOLLOWS).some(function (f) { return f.user_id === u.user_id && f.remixer_id === t.remixer_id; })) {
        // pick notifications only go to: followers of any remixer (broad enough) and users with notif_pick
        if (norm_(u.menu_mode) === "control") return;
      }
      queueNotif_(u.user_id, "pick", "👑 منتخب REX\n«" + trunc_(t.title, 60) + "» — " + esc_(t.artists || ""), { kind: "track", track_id: t.track_id });
    });
  }
  rowsWhere_(T.FOLLOWS, "remixer_id", String(t.remixer_id)).forEach(function (f) {
    queueNotif_(f.user_id, "new_track", "🆕 ریمیکس تازه از " + esc_(rem && rem.display_name || t.remixer_name || "ریمیکسر") + "\n«" + trunc_(t.title, 60) + "» — " + esc_(t.artists || ""), { kind: "track", track_id: t.track_id });
  });
  rowsWhere_(T.REMINDERS, "track_id", String(t.track_id)).forEach(function (r) {
    queueNotif_(r.user_id, "coming_soon", "🎧 ریمیکسی که منتظرش بودی منتشر شد:\n«" + trunc_(t.title, 60) + "» — " + esc_(t.artists || ""), { kind: "track", track_id: t.track_id });
  });
  notifyRemixer_(t.remixer_id, "release_ok", "✅ ریمیکس «" + trunc_(t.title, 60) + "» با موفقیت منتشر شد.");
}

// ── background jobs (time based triggers)
function notifWorkerJob() { notifWorker_(80); }
function notifWorker_(limit) {
  const list = rows_(T.NOTIFICATIONS).filter(function (n) { return n.status === "queued" || n.status === "queued_silent"; }).slice(0, limit || 60);
  list.forEach(function (n) {
    const payload = json_(n.payload, {});
    const kb = payload.track_id ? ikb_([[B_("🎧 مشاهدهٔ ریمیکس", "t:" + payload.track_id)]]) : null;
    const r = sendMsg_(n.user_id, n.text, kb, { silent: n.status === "queued_silent", userId: String(n.user_id) });
    if (r) markNotifSent_(n, true);
    else markNotifSent_(n, false, "send failed");
    sleep_(120);
  });
  return list.length;
}
// Coming-soon reminders: public tracks releasing within the coming-soon window.
function reminderJob_() {
  if (!cfgBool_("REMINDER_ENABLED")) return 0;
  const hours = cfgNum_("COMING_SOON_HOURS", 24) || 24;
  let n = 0;
  rowsWhere_(T.REMINDERS, "reminder_key", "", 0);
  const tracks = poolFresh_().filter(function (t) {
    return (t.status === "scheduled" || t.status === "coming_soon") && bool_(t.is_public) && ms_(t.release_at) > Date.now();
  });
  tracks.forEach(function (t) {
    const rem = remixerById_(t.remixer_id);
    if (!rem) return;
    const rems = rows_(T.REMINDERS).filter(function (r) { return String(r.track_id) === String(t.track_id); });
    const ck = "rem:" + t.track_id + ":" + hours;
    if (cacheGet_(ck)) return;
    if (ms_(t.release_at) - Date.now() <= hours * 3600000) {
      cachePut_(ck, "1", 86400);
      rems.forEach(function (r) {
        queueNotif_(r.user_id, "coming_soon", "⏳ تا " + remain_(t.release_at) + " دیگر «" + trunc_(t.title, 60) + "» منتشر می‌شود.", { kind: "track", track_id: t.track_id });
        n++;
      });
    }
  });
  return n;
}
// Weekly stats digest for every remixer owner.
function weeklyDigestJob_() {
  if (!cfgBool_("NOTIFY_WEEKLY_STATS")) return 0;
  let n = 0;
  rows_(T.REMIXERS).forEach(function (r) {
    if (r.status === "deleted") return;
    const s = statSum_("r:" + r.remixer_id + ":", 7, 0);
    const prev = statSum_("r:" + r.remixer_id + ":", 7, 7);
    const growth = prev.downloads ? Math.round(((s.downloads - prev.downloads) / prev.downloads) * 100) : 0;
    if (!s.downloads && !s.plays && !s.entries) return;
    notifyUser_(r.owner_user_id, "📊 آمار هفتگی پنل «" + esc_(r.display_name) + "»\n\n" +
      "👣 ورودی: " + fa_(s.entries) + "\n▶️ پخش: " + fa_(s.plays) + "\n⬇️ دانلود: " + fa_(s.downloads) +
      "\n📈 رشد دانلود نسبت به هفتهٔ قبل: " + fa_(growth) + "٪",
      ikb_([[B_("📊 آمار پنل", "s.stats"), B_("🏠 خانه", "x:home")]]));
    n++;
  });
  return n;
}
// Retention: soft reminders for users who have not opened the bot in a while; prune old logs.
function maintenanceJob_() {
  const days = cfgNum_("LOG_RETENTION_DAYS", 45);
  const cutoff = Date.now() - days * 86400000;
  [T.ERROR_LOG, T.EVENTS, T.ADMIN_LOGS].forEach(function (name) {
    try {
      const sh = sheet_(name), last = sh.getLastRow();
      if (last < 2) return;
      const col = name === T.ERROR_LOG ? 6 : name === T.EVENTS ? 10 : 8;
      const vals = sh.getRange(2, col, last - 1, 1).getValues();
      let removed = 0;
      for (let i = vals.length - 1; i >= 0; i--) {
        if (ms_(vals[i][0]) && ms_(vals[i][0]) < cutoff) { sh.deleteRow(i + 2); removed++; if (removed > 1500) break; }
      }
      invalidate_(name);
    } catch (e) { logError_("maintenanceJob_:" + name, e); }
  });
  // expired sessions
  try {
    const sh = sheet_(T.SESSIONS), last = sh.getLastRow();
    if (last > 1) {
      const vals = sh.getRange(2, 5, last - 1, 1).getValues();
      for (let i = vals.length - 1; i >= 0; i--) {
        if (ms_(vals[i][0]) && ms_(vals[i][0]) < Date.now()) { sh.deleteRow(i + 2); }
      }
      invalidate_(T.SESSIONS);
    }
  } catch (e) {}
  // expired plan reminders (3 days before, once per day)
  try {
    const soon = Date.now() + 3 * 86400000;
    rows_(T.REMIXERS).forEach(function (r) {
      const exp = ms_(r.plan_expires_at);
      if (!exp || exp > soon || exp < Date.now()) return;
      const ck = "planexp:" + r.remixer_id + ":" + dayKey_(Date.now());
      if (cacheGet_(ck)) return;
      cachePut_(ck, "1", 86400);
      notifyRemixer_(r.remixer_id, "plan_expiry", "⏳ اعتبار پلن «" + ((plan_(r.plan_id) || {}).name || r.plan_id) + "» تا " + fmtDate_(exp, false) + " است.\nبرای تمدید از «💳 اشتراک» اقدام کن.");
    });
  } catch (e) {}
  // demo/full files that were only kept for the staging window can be released by admins
  if (cfgBool_("AUTO_DEMO_CLEANUP")) {
    try {
      const ttl = cfgNum_("DEMO_KEEP_DAYS", 30);
      if (ttl > 0) {
        const limit = Date.now() - ttl * 86400000;
        rows_(T.TRACK_FILES).forEach(function (f) {
          if (f.kind !== "demo" || !f.created_at || ms_(f.created_at) > limit) return;
          if (String(f.keep) === "true") return;
          del_(T.TRACK_FILES, f.file_key);
          const t = trackById_(f.track_id);
          if (t) patch_(T.TRACKS, t.track_id, { demo_file_id: "" });
        });
      }
    } catch (e) { logError_("maintenanceJob_:demoCleanup", e); }
  }
}

// ── broadcasts (targeted or all; chunked with a cursor so no execution times out)
function broadcastTargets_(target) {
  if (target === "all") return rows_(T.USERS).filter(function (u) { return String(u.status) === "active"; }).map(function (u) { return u.user_id; });
  if (target === "remixers") {
    const out = [];
    rows_(T.REMIXERS).forEach(function (r) { if (r.status !== "deleted") out.push(r.owner_user_id); });
    return out;
  }
  if (target && target.indexOf("followers:") === 0) return rowsWhere_(T.FOLLOWS, "remixer_id", target.slice(10)).map(function (f) { return f.user_id; });
  return [];
}
function createBroadcast_(actorId, target, text, mediaFileId) {
  const ids = broadcastTargets_(target);
  return put_(T.BROADCASTS, {
    broadcast_id: uid_("B"), target: target, text: text, media_file_id: mediaFileId || "", status: "running",
    total: ids.length, sent: 0, failed: 0, cursor: 0, created_by: String(actorId), scheduled_at: "", created_at: Date.now(), last_error: ""
  });
}
function broadcastWorker_(limit) {
  const list = rows_(T.BROADCASTS).filter(function (b) { return b.status === "running"; });
  let total = 0;
  list.forEach(function (b) {
    const ids = broadcastTargets_(b.target);
    let cursor = Number(b.cursor) || 0, sent = Number(b.sent) || 0, failed = Number(b.failed) || 0, n = 0;
    while (cursor < ids.length && n < (limit || 25)) {
      const uid = ids[cursor++];
      const r = b.media_file_id
        ? sendAudio_(uid, b.media_file_id, b.text, null, { userId: String(uid) })
        : sendMsg_(uid, b.text, null, { userId: String(uid) });
      if (r) sent++; else failed++;
      n++; total++;
      sleep_(60);
    }
    const status = cursor >= ids.length ? "done" : "running";
    patch_(T.BROADCASTS, b.broadcast_id, { cursor: cursor, sent: sent, failed: failed, total: ids.length, status: status });
  });
  return total;
}
function broadcastJob() { broadcastWorker_(40); }

/* ═════════════════════════════ 130 — support: tickets, reports, suggestions ═════════════════════════════ */

// ───────────────────────────── tickets, reports, suggestions ─────────────────────────────
const SUPPORT_CATEGORIES = {
  broken_file: { label: "فایل خراب / لینک نامعتبر", target: "track" },
  wrong_info: { label: "اطلاعات اشتباه", target: "track" },
  illegal: { label: "محتوای غیرمجاز", target: "track" },
  rights: { label: "شکایت حقوقی / مالکیت", target: "track" },
  channel_issue: { label: "مشکل اتصال کانال", target: "studio" },
  publish_issue: { label: "مشکل انتشار", target: "studio" },
  fj_issue: { label: "مشکل عضویت اجباری", target: "studio" },
  file_issue: { label: "مشکل دریافت فایل", target: "studio" },
  payment_issue: { label: "مشکل پرداخت", target: "studio" },
  ownership: { label: "درخواست تغییر مالکیت پنل", target: "studio" },
  upgrade: { label: "درخواست ارتقای پلن", target: "studio" },
  suggestion: { label: "پیشنهاد / انتقاد", target: "any" },
  other: { label: "سایر موارد", target: "any" }
};
const REPORT_KINDS = {
  broken: "فایل خراب", wrong: "اطلاعات اشتباه", illegal: "محتوای غیرمجاز",
  rights: "شکایت حقوقی", bad_link: "لینک نامعتبر"
};
function teamCategories_() {
  return Object.keys(SUPPORT_CATEGORIES).filter(function (k) {
    const tg = SUPPORT_CATEGORIES[k].target;
    return tg === "studio" || tg === "any";
  });
}
function createTicket_(userId, category, subject, o) {
  o = o || {};
  const tid = uid_("TK"), now = Date.now();
  const code = uniqueCode_("REX", "code", T.TICKETS);
  put_(T.TICKETS, {
    ticket_id: tid, code: code, user_id: String(userId), remixer_id: String(o.remixerId || ""), category: category,
    subject: trunc_(subject, 200), priority: o.priority || "normal", status: "open", assigned_to: "", resolution: "",
    created_at: now, updated_at: now, closed_at: ""
  });
  addTicketMessage_(tid, "user", userId, o.text || subject);
  notifyAdmins_("ticket", "🎫 تیکت جدید «" + (SUPPORT_CATEGORIES[category] || {}).label + "»\nکد پیگیری: " + code + "\nاز: " + String(userId));
  return { id: tid, code: code };
}
function addTicketMessage_(ticketId, senderType, senderId, text) {
  return put_(T.TICKET_MESSAGES, {
    msg_id: uid_("TM"), ticket_id: String(ticketId), sender_type: senderType, sender_id: String(senderId || ""),
    text: trunc_(text, 3000), file_id: "", created_at: Date.now()
  });
}
function ticketMessages_(ticketId) {
  return rows_(T.TICKET_MESSAGES).filter(function (m) { return String(m.ticket_id) === String(ticketId); })
    .sort(function (a, b) { return ms_(a.created_at) - ms_(b.created_at); });
}
function ticket_(id) { return row_(T.TICKETS, String(id || "")); }
function ticketByCode_(code) { return rowBy_(T.TICKETS, "code", String(code || "").trim().toUpperCase()); }
function openTickets_(userId) { return rowsWhere_(T.TICKETS, "user_id", String(userId)).filter(function (t) { return t.status !== "closed"; }); }
function closeTicket_(ticketId, actorId, resolution) {
  return patch_(T.TICKETS, ticketId, { status: "closed", resolution: trunc_(resolution || "", 500), closed_at: Date.now(), updated_at: Date.now() });
}
// Creates a moderation report for a track; notifies the platform and the remixer.
function createReport_(userId, trackId, kind, text) {
  const t = trackById_(trackId);
  const id = uid_("RP");
  put_(T.REPORTS, {
    report_id: id, user_id: String(userId), target_type: "track", target_id: String(trackId), kind: kind,
    text: trunc_(text || "", 1000), status: "open", resolution: "", resolved_by: "", created_at: Date.now(), resolved_at: ""
  });
  if (t) {
    bump_(T.TRACKS, t.track_id, "reports", 1);
    if (kind === "illegal" || kind === "rights") {
      patch_(T.TRACKS, t.track_id, { status: "stopped" });
      notifyRemixer_(t.remixer_id, "report", "⚠️ اثر «" + trunc_(t.title, 50) + "» به دلیل گزارش «" + (REPORT_KINDS[kind] || kind) + "» موقتاً متوقف شد.");
    }
  }
  notifyAdmins_("report", "🚩 گزارش جدید: " + (REPORT_KINDS[kind] || kind) + (t ? "\nاثر: " + trunc_(t.title, 60) : "\nشناسه: " + trackId));
  return id;
}

/* ═════════════════════════════ 140 — webhook entry (doPost/doGet), update routing, deep links ═════════════════════════════ */

// ───────────────────────────── webhook entry points ─────────────────────────────
function doPost(e) {
  let out = "OK";
  try {
    if (!e || !e.postData || !e.postData.contents) return ContentService.createTextOutput("OK");
    const ws = String(PropertiesService.getScriptProperties().getProperty("WEBHOOK_SECRET") || "");
    if (ws && e.parameter && e.parameter.ws && String(e.parameter.ws) !== ws) return ContentService.createTextOutput("FORBIDDEN");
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
  return HtmlService.createHtmlOutput("<h3>" + esc_(cfg_("BRAND_NAME")) + "</h3><p>One Bot. Every Remixer. One Remix Universe.</p><p>" +
    "<a href='" + botLink_("") + "'>@" + esc_(botUsername_()) + "</a></p>");
}
function handleUpdate_(u) {
  const id = String((u && u.update_id) || "");
  if (id && cacheGet_("upd:" + id)) return;
  if (id) cachePut_("upd:" + id, "1", 120);
  try {
    if (u.callback_query) handleCallback_(u.callback_query);
    else if (u.message) handleMessage_(u.message);
    else if (u.channel_post) handleChannelPost_(u.channel_post);
    else if (u.edited_channel_post) handleChannelPost_(u.edited_channel_post);
    else if (u.my_chat_member) handleChatMember_(u.my_chat_member);
    else if (u.message_reaction) handleReaction_(u.message_reaction);
  } catch (err) { logError_("handleUpdate", err); }
}
function handleChatMember_(evt) {
  try {
    const chatId = String(evt.chat.id), status = String(evt.new_chat_member && evt.new_chat_member.status || "");
    const ch = channelByChat_(chatId);
    if (!ch) return;
    if (status === "left" || status === "kicked") {
      patch_(T.CHANNELS, ch.channel_id, { status: "broken", can_post: "false", can_check: "false", last_error: "ربات از کانال حذف شد." });
      const rule = row_(T.MEMBERSHIP_RULES, "MR_" + ch.channel_id);
      if (rule) patch_(T.MEMBERSHIP_RULES, rule.rule_id, { active: "false", last_error: "ربات از کانال حذف شد." });
      notifyRemixer_(ch.remixer_id, "channel_lost", "⚠️ ربات از کانال «" + trunc_(ch.title || channelLabel_(ch), 40) + "» حذف شد.\nانتشار و بررسی عضویت این کانال متوقف شد.");
      return;
    }
    if (status === "administrator" || status === "member") {
      const rights = botRightsIn_(chatId);
      patch_(T.CHANNELS, ch.channel_id, {
        status: rights.ok ? "active" : "broken", can_post: rights.canPost ? "true" : "false", can_check: rights.canCheck ? "true" : "false",
        last_error: rights.ok ? "" : rights.error, last_check_at: Date.now()
      });
      syncMembershipRuleForChannel_(channelById_(ch.channel_id));
    }
  } catch (e) { logError_("handleChatMember_", e); }
}

// ───────────────────────────── deep links ─────────────────────────────
function parseStart_(payload) {
  const p = String(payload || "").trim();
  if (!p) return { type: "direct", ref: "" };
  let m = p.match(/^remixer_([A-Za-z0-9]+)$/);
  if (m) { const r = remixerById_(m[1]); return { type: "remixer", ref: m[1], remixerId: r ? r.remixer_id : "" }; }
  m = p.match(/^track_([A-Za-z0-9]+)$/);
  if (m) { const t = trackById_(m[1]); return { type: "track", ref: m[1], remixerId: t ? t.remixer_id : "" }; }
  m = p.match(/^c_([A-Za-z0-9]+)$/);
  if (m) {
    const c = rowBy_(T.CAMPAIGNS, "code", m[1]);
    return { type: "campaign", ref: c ? c.code : "", remixerId: c ? c.remixer_id : "", campaign: c ? c.code : "" };
  }
  m = p.match(/^ch_([A-Za-z0-9]+)$/);
  if (m) { const ch = channelById_(m[1]); return { type: "channel", ref: m[1], remixerId: ch ? ch.remixer_id : "", channelId: m[1] }; }
  m = p.match(/^ad_([A-Za-z0-9]+)$/);
  if (m) { const a = row_(T.ADS, m[1]); return { type: "ad", ref: m[1], remixerId: a ? a.owner_remixer_id : "" }; }
  m = p.match(/^(?:inv|invite)_([A-Za-z0-9]+)$/);
  if (m) { const ref = row_(T.REFERRALS, m[1].toUpperCase()); return { type: "invite", ref: ref ? ref.code : m[1], remixerId: "" }; }
  return { type: "deep_link", ref: p.slice(0, 80) };
}
function handleStart_(ctx, payload) {
  const src = parseStart_(payload);
  const wasNew = !user_(ctx.userId);
  const u = ensureUser_(ctx.from, src);
  recordEntry_(src);
  if (String(u.status) === "blocked") { reply_(ctx, "⛔️ حساب شما مسدود شده است.\nبرای پیگیری: <code>" + esc_(u.user_id) + "</code>"); return; }
  if (cfgBool_("MAINTENANCE_MODE") && !isSuperAdmin_(ctx.userId) && !specialAccess_(ctx.userId)) { reply_(ctx, "🛠 " + esc_(cfg_("MAINTENANCE_TEXT"))); return; }
  // warm welcome (only on first contact)
  if (wasNew) {
    sendMsg_(ctx.chatId, "🎧 <b>خوش اومدی به " + esc_(cfg_("BRAND_NAME")) + "!</b>\n" +
      "«One Bot. Every Remixer. One Remix Universe.»\n\n" + esc_(cfg_("WELCOME_TEXT")), discoverIntroKb_());
  }
  if (!fjGate_(ctx, src.remixerId, "")) return;
  routeStartTarget_(ctx, src);
}
function discoverIntroKb_() {
  return ikb_([[B_("🎧 شروع کشف ریمیکس‌ها", "d.newest"), B_("🔥 پرطرفدارها", "d.trending")], [B_("🏠 منوی اصلی", "x:home")]]);
}
function routeStartTarget_(ctx, src) {
  if (src.type === "remixer" && src.remixerId) { showRemixer_(ctx, src.remixerId); return; }
  if (src.type === "track" && src.ref) { showTrackDeep_(ctx, src.ref); return; }
  if (src.type === "campaign" && src.campaign) {
    const c = rowBy_(T.CAMPAIGNS, "code", src.campaign);
    if (c && c.track_id) { showTrackDeep_(ctx, c.track_id); return; }
  }
  if (src.type === "channel") {
    const ch = channelById_(src.channelId);
    if (ch) { showRemixer_(ctx, ch.remixer_id); return; }
  }
  if (src.type === "ad") { showAdTarget_(ctx, src.ref); return; }
  if (src.type === "invite") { showHome_(ctx); return; }
  showHome_(ctx);
}

// ───────────────────────────── messages ─────────────────────────────
function handleMessage_(m) {
  if (!m.chat || m.chat.type !== "private" || !m.from) return;
  const ctx = ctxFromMsg_(m);
  const text = ctx.text;
  if (m.from.is_bot) return;
  const u = user_(ctx.userId);
  if (u && String(u.status) === "blocked") { if (!text) return; reply_(ctx, "⛔️ حساب شما مسدود شده است."); return; }
  const isAdm = hasPerm_(ctx.userId, "dashboard");
  if (cfgBool_("MAINTENANCE_MODE") && !isAdm && !specialAccess_(ctx.userId)) { reply_(ctx, "🛠 " + esc_(cfg_("MAINTENANCE_TEXT"))); return; }
  if (!rateAllow_("msg:" + ctx.userId, cfgNum_("RATE_MSG_PER_MIN", 30), 60)) { if (Math.random() < 0.5) reply_(ctx, "⏳ کمی آرام‌تر! چند لحظه بعد دوباره تلاش کن."); return; }
  const sw = text.match(/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?$/i);
  if (sw) { handleStart_(ctx, sw[1] || ""); return; }
  if (/^\/(cancel|reset)$/i.test(text) || text === "❌ لغو") { cancelFlow_(ctx); return; }
  if (/^\/(switch)$/i.test(text)) { showPanelSwitcher_(ctx); return; }
  if (/^\/(admin|panel|control)$/i.test(text) && isAdm) { setMode_(ctx, "control"); showControlHome_(ctx); return; }
  if (/^\/(studio)$/i.test(text) && myRemixers_(ctx.userId).length) { setMode_(ctx, "studio"); showStudioHome_(ctx); return; }
  if (/^\/(id|myid)$/i.test(text)) { reply_(ctx, "🆔 شناسهٔ تلگرام تو: <code>" + esc_(ctx.userId) + "</code>"); return; }
  if (/^\/help$/i.test(text)) { reply_(ctx, helpText_(), ikb_([[B_("🏠 خانه", "x:home")]])); return; }
  if (!u) { ensureUser_(ctx.from, { type: "direct" }); }
  // session-driven text input
  const sess = getSess_(ctx.userId);
  if (sess && sess.state && handleFlowInput_(ctx, sess)) return;
  // reply-keyboard menus
  const action = menuActionOf_(text);
  if (action) { if (action.indexOf("mode.") === 0) { setMode_(ctx, MENU_SWITCH[action] || "discover"); onMode_(ctx); return; } dispatch_(ctx, action, false); return; }
  if (hasMedia_(m)) { reply_(ctx, "📎 فایل/عکس دریافت شد ولی در این مرحله انتظارش را نداریم.\nاز منو یکی از گزینه‌ها را انتخاب کن.", ikb_([[B_("🏠 خانه", "x:home")]])); return; }
  if (text) {
    // any plain text (no pending flow) is a search; add "نوشتن" style hint once
    if (text.indexOf("/") !== 0) runSearch_(ctx, ctx.text || text);
    return;
  }
}
function helpText_() {
  return "🧭 <b>راهنما</b>\n\n" +
    "🎧 <b>شنونده</b>\n«🔥 پرطرفدارها»، «🆕 تازه‌ها» و «🔎 جستجو» را بزن. هر متن که بنویسی هم جستجو می‌شود.\n\n" +
    "🎛 <b>ریمیکسر</b>\nاز «➕ ساخت پنل ریمیکسر» شروع کن، کانالت را وصل کن و ریمیکس بفرست. هر کانال قالب و عضویت اجباری خودش را دارد.\n\n" +
    "🛡 <b>مدیر</b>\nدستور /admin پنل کنترل را باز می‌کند.\n\n" +
    "دستورها: /start · /switch · /cancel · /id · /help\n" +
    "پشتیبانی: دکمهٔ «🛠 پشتیبانی» در همهٔ صفحه‌ها هست.";
}
function menuActionOf_(text) {
  const t = String(text || "").trim();
  if (!t) return "";
  let found = "";
  ["discover", "studio", "control"].forEach(function (k) {
    MENU[k].forEach(function (row) { if (!found && row[0] === t) found = row[1]; });
  });
  Object.keys(MENU_EXTRA).forEach(function (k) { if (!found && MENU_EXTRA[k][0] === t) found = MENU_EXTRA[k][1]; });
  return found;
}
function setMode_(ctx, mode) { cachePut_("mode:" + ctx.userId, mode, 86400); }
function modeOf_(userId) {
  const m = cacheGet_("mode:" + userId);
  if (m) return m;
  if (hasPerm_(userId, "dashboard")) return "discover";
  return "discover";
}
function onMode_(ctx) {
  const mode = modeOf_(ctx.userId);
  navClear_(ctx.userId);
  if (mode === "studio" && myRemixers_(ctx.userId).length) {
    showStudioHome_(ctx);
  } else if (mode === "control" && hasPerm_(ctx.userId, "dashboard")) {
    showControlHome_(ctx);
  } else {
    showHome_(ctx);
  }
}
function cancelFlow_(ctx) {
  const sess = getSess_(ctx.userId);
  if (sess && sess.state && sess.data && sess.data.trackId) {
    const t = trackById_(sess.data.trackId);
    if (t && t.status === "draft" && !mainFileOf_(t)) { patch_(T.TRACKS, t.track_id, { status: "deleted", deleted_at: Date.now() }); }
  }
  clearSess_(ctx.userId);
  reply_(ctx, "❎ عملیات لغو شد.", ikb_([[B_("🏠 خانه", "x:home")]]));
}
function showPanelSwitcher_(ctx) {
  const list = myRemixers_(ctx.userId);
  const rows = list.map(function (x) { return [B_("🎛 " + trunc_(x.remixer.display_name, 30) + " · " + (TEAM_LABELS[x.role] || x.role), "s.switchto:" + x.remixer.remixer_id)]; });
  if (hasPerm_(ctx.userId, "dashboard")) rows.push([B_("🛡 پنل کنترل", "mode.control")]);
  rows.push([B_("🌐 بخش عمومی", "mode.discover")]);
  reply_(ctx, list.length || hasPerm_(ctx.userId, "dashboard") ? "🔁 پنل موردنظر را انتخاب کن:" : "پنلی نداری. اول یک پنل بساز.", ikb_(rows));
}

// ───────────────────────────── callback queries ─────────────────────────────
function handleCallback_(cb) {
  if (!cb.from) return;
  const ctx = ctxFromCb_(cb);
  ensureUser_(cb.from, { type: "direct" });
  const u = user_(ctx.userId);
  if (u && String(u.status) === "blocked") { answerCb_(cb.id, "حساب شما مسدود است.", true); return; }
  const isAdm = hasPerm_(ctx.userId, "dashboard");
  if (cfgBool_("MAINTENANCE_MODE") && !isAdm && !specialAccess_(ctx.userId)) { answerCb_(cb.id, cfg_("MAINTENANCE_TEXT"), true); return; }
  const data = String(cb.data || "");
  // forced membership is checked once, for any deep link into a remixer's content
  if (!data || data.indexOf("fj:") !== 0) {
    const rm = remixerOfCb_(data);
    if (rm && !fjGate_(ctx, rm, data)) return;
  }
  if (data === "x:noop") { answerCb_(cb.id); return; }
  if (data === "x:home") { answerCb_(cb.id); goHome_(ctx); return; }
  if (data === "x:back") { answerCb_(cb.id); goBack_(ctx); return; }
  if (data.indexOf("fj:check") === 0) { answerCb_(cb.id); fjCb_(ctx, data.split(":")); return; }
  if (data.indexOf("mode.") === 0) { answerCb_(cb.id); setMode_(ctx, MENU_SWITCH[data] || "discover"); onMode_(ctx); return; }
  answerCb_(cb.id);
  if (data.indexOf("go:") === 0) { dispatch_(ctx, data.slice(3), true); return; }
  dispatch_(ctx, data, false);
}
function goBack_(ctx) {
  const prev = navPop_(ctx.userId);
  if (prev) { dispatch_(ctx, prev, true); return; }
  const mode = modeOf_(ctx.userId);
  if (mode === "studio" && studioRemixer_(ctx.userId)) showStudioHome_(ctx);
  else if (mode === "control" && hasPerm_(ctx.userId, "dashboard")) showControlHome_(ctx);
  else showHome_(ctx);
}

// ───────────────────────────── dispatcher ─────────────────────────────
function dispatch_(ctx, data, isBack) {
  const p = String(data || "").split(":");
  // verbs are emitted as "<ns>.<action>" (s.wrel:t1:now, c.remverify:t1, d.search),
  // so the first segment is split on the dot and the action becomes p[1].
  const hp = String(p[0] || "").split(".");
  if (hp.length === 2 && hp[0] && hp[1]) p.splice(0, 1, hp[0], hp[1]);
  const head = p[0];
  try {
    switch (head) {
      case "d": return dispatchDiscover_(ctx, p, isBack);
      case "t": recordView_(trackById_(p[1])); return showTrack_(ctx, p[1]);
      case "r": return dispatchRemixer_(ctx, p, isBack);
      case "dl": return dispatchDelivery_(ctx, p);
      case "q": return dispatchPopularSearch_(ctx, p);
      case "u": return dispatchAccount_(ctx, p, isBack);
      case "sup": return dispatchSupport_(ctx, p);
      case "rp": return dispatchReport_(ctx, p);
      case "st": return startRemixerWizard_(ctx);
      case "p": return dispatchPlaylist_(ctx, p);
      case "ad": return dispatchAdRequest_(ctx, p);
      case "c": return dispatchControl_(ctx, p, data, isBack, head);
      case "s": return dispatchStudio_(ctx, p, data, isBack);
      case "ch": return dispatchChannel_(ctx, p, data, isBack);
      case "x": return dispatchControl_(ctx, p, data, isBack, head);
      case "lg": return;
      default: if (!isBack) reply_(ctx, "این دکمه قدیمی است. از منو دوباره شروع کن.", ikb_([[B_("🏠 خانه", "x:home")]]));
    }
  } catch (err) {
    logError_("dispatch:" + data, err, null, ctx.userId);
    reply_(ctx, "⚠️ خطایی رخ داد. دوباره تلاش کن.", ikb_([[B_("🏠 خانه", "x:home")]]));
  }
}
function dispatchDiscover_(ctx, p, isBack) {
  const action = p[1] || "";
  if (action === "ad") return;
  const push = function () { if (!isBack) navPush_(ctx.userId, screen_(ctx.userId) || "x:home"); };
  if (action === "search") { push(); showSearch_(ctx); return; }
  if (action === "searchclear") { patch_(T.USERS, ctx.userId, { search_history: "[]" }); toast_(ctx, "تاریخچه پاک شد."); showSearch_(ctx); return; }
  if (action === "remixers") { push(); showRemixersList_(ctx, Number(p[2]) || 0); return; }
  if (action === "leaderboard") { push(); render_(ctx, leaderboardText_(), ikb_([[B_("🎚️ ریمیکسرها", "d:remixers")], navRow_()])); return; }
  if (action === "archive") { push(); showArchive_(ctx, p[2] || "newest", Number(p[3]) || 0); return; }
  if (action === "ayear") { push(); showArchiveYear_(ctx, p[2], Number(p[3]) || 0); return; }
  if (action === "similar") { push(); const t = trackById_(p[2]); showTrackList_(ctx, "similar", 0, { title: "🎲 آثار مشابه «" + trunc_((t || {}).title || "", 30) + "»", filters: { trackId: p[2] } }); return; }
  if (action === "saved" || action === "favorites") { showFavorites_(ctx, 0); return; }
  const modes = ["trending", "played", "downloaded", "newest", "coming", "picks", "random", "recommended", "week", "month"];
  if (modes.indexOf(action) >= 0) { push(); showTrackList_(ctx, action, Number(p[2]) || 0); return; }
  showHome_(ctx);
}
function dispatchRemixer_(ctx, p, isBack) {
  // both "r:<id>" (page) and "r:<action>:<id>[:…]" (actions) are accepted
  const act = REMIXER_ACTS_.indexOf(p[1]) >= 0 ? p[1] : "";
  const id = act ? p[2] : p[1];
  if (act === "follow") {
    const on = toggleFollow_(ctx.userId, id);
    toast_(ctx, on ? "🔔 دنبال شد" : "لغو دنبال‌کردن");
    showRemixer_(ctx, id);
    return;
  }
  if (act === "tracks") { if (!isBack) navPush_(ctx.userId, "r:" + id); showRemixerTracks_(ctx, id, Number(p[3]) || 0, p[4] || "0"); return; }
  if (!isBack) navPush_(ctx.userId, screen_(ctx.userId) || "x:home");
  showRemixer_(ctx, id);
}
const REMIXER_ACTS_ = ["follow", "tracks"];
function dispatchDelivery_(ctx, p) {
  const act = p[1], id = p[2];
  const t = trackById_(id);
  if (!t) { toast_(ctx, "اثر پیدا نشد.", true); return; }
  if (act === "full") return deliverTrackFile_(ctx, id);
  if (act === "listen") return deliverDemo_(ctx, id);
  if (act === "save") {
    const on = toggleFav_(ctx.userId, id);
    toast_(ctx, on ? "❤️ ذخیره شد" : "از ذخیره‌ها حذف شد");
    showTrack_(ctx, id);
    return;
  }
  if (act === "like") {
    const on = toggleLike_(ctx.userId, id);
    toast_(ctx, on ? "👍 پسندیده شد" : "پسندیدن برداشته شد");
    return;
  }
  if (act === "remind") {
    if (!row_(T.REMINDERS, String(ctx.userId) + ":" + String(id))) {
      put_(T.REMINDERS, { reminder_key: String(ctx.userId) + ":" + String(id), user_id: String(ctx.userId), track_id: String(id), created_at: Date.now() });
      toast_(ctx, "🔔 هنگام انتشار خبرت می‌کنیم");
    } else toast_(ctx, "قبلاً یادآور فعال کرده‌ای");
    return;
  }
}
function dispatchPopularSearch_(ctx, p) {
  // new form: "q:<sig>:<encoded>" · legacy form: "q:<index>"
  if (p.length < 3) return runPopularSearch_(ctx, Number(p[1]) || 0);
  let q = "";
  try { q = decodeURIComponent(p.slice(2).join(":")); } catch (e) { q = ""; }
  if (!q || !safeEq_(sig_(q, 6), String(p[1]))) { render_(ctx, "⌛️ این دکمه منقضی شده است.\nدوباره از «🔎 جستجو» استفاده کن.", ikb_([[B_("🔎 جستجو", "d.search")], navRow_()])); return; }
  runSearch_(ctx, q);
}
function runPopularSearch_(ctx, idx) {
  const pops = popularSearches_(8);
  if (!pops[idx]) { toast_(ctx, "عبارت در دسترس نیست."); return; }
  runSearch_(ctx, pops[idx]);
}
function dispatchAccount_(ctx, p, isBack) {
  const act = p[1] || "";
  if (act === "") return showAccount_(ctx);
  if (act === "account") return showAccount_(ctx);
  if (act === "downloads") { if (!isBack) navPush_(ctx.userId, "u.account"); return showDownloadHistory_(ctx, Number(p[2]) || 0); }
  if (act === "favs") { if (!isBack) navPush_(ctx.userId, "u.account"); return showFavorites_(ctx, Number(p[2]) || 0); }
  if (act === "follows") { if (!isBack) navPush_(ctx.userId, "u.account"); return showFollows_(ctx, Number(p[2]) || 0); }
  if (act === "notif") return showNotifSettings_(ctx);
  if (act === "nf") {
    const field = p[2], u = user_(ctx.userId);
    if (!u || ["notif_release", "notif_pick", "notif_coming", "notif_suggest", "notif_support"].indexOf(field) < 0) return;
    patch_(T.USERS, u.user_id, { [field]: bool_(u[field]) ? "false" : "true" });
    showNotifSettings_(ctx);
    return;
  }
  if (act === "pl") return showPlaylists_(ctx, Number(p[2]) || 0);
  if (act === "pln") return promptPlaylistName_(ctx);
  if (act === "plo") return showPlaylist_(ctx, p[2], 0);
  if (act === "pladd") { addToPlaylist_(ctx, p[2], p[3]); return; }
  if (act === "pldel") { del_(T.PLAYLIST_ITEMS, String(p[2]) + ":" + String(p[3])); toast_(ctx, "از پلی‌لیست حذف شد"); showPlaylist_(ctx, p[2], 0); return; }
  if (act === "pldelall") {
    // confirm before deleting: "u.pldelall:<id>" opens the confirm, "u.pldelok:<id>" deletes
    const pl = row_(T.PLAYLISTS, p[2]);
    if (!pl || String(pl.user_id) !== String(ctx.userId)) { toast_(ctx, "پلی‌لیست پیدا نشد.", true); return; }
    render_(ctx, "🗑 پلی‌لیست «" + esc_(trunc_(pl.name, 40)) + "» و همهٔ آثارش حذف شود؟", ikb_([
      [B_("✅ بله، حذف کن", "u.pldelok:" + pl.playlist_id), B_("❌ انصراف", "go:u.plo:" + pl.playlist_id)]
    ]));
    return;
  }
  if (act === "pldelok") {
    const pl = row_(T.PLAYLISTS, p[2]);
    if (!pl || String(pl.user_id) !== String(ctx.userId)) { toast_(ctx, "پلی‌لیست پیدا نشد.", true); return; }
    rows_(T.PLAYLIST_ITEMS).filter(function (i) { return String(i.playlist_id) === String(pl.playlist_id); }).forEach(function (i) { del_(T.PLAYLIST_ITEMS, i.item_key); });
    del_(T.PLAYLISTS, pl.playlist_id);
    logAdmin_(ctx.userId, "playlist_delete", pl.playlist_id, { name: pl.name });
    toast_(ctx, "پلی‌لیست حذف شد");
    showPlaylists_(ctx, 0);
    return;
  }
  if (act === "saved") return showFavorites_(ctx, 0);
}
function addToPlaylist_(ctx, playlistId, trackId) {
  const pl = row_(T.PLAYLISTS, playlistId);
  if (!pl || String(pl.user_id) !== String(ctx.userId)) { toast_(ctx, "پلی‌لیست پیدا نشد.", true); return; }
  const key = String(playlistId) + ":" + String(trackId);
  if (row_(T.PLAYLIST_ITEMS, key)) { toast_(ctx, "قبلاً در این پلی‌لیست هست."); return; }
  const items = playlistItems_(playlistId);
  if (items.length >= cfgNum_("MAX_PLAYLIST_ITEMS", 100)) { toast_(ctx, "پلی‌لیست پر است.", true); return; }
  put_(T.PLAYLIST_ITEMS, { item_key: key, playlist_id: String(playlistId), track_id: String(trackId), sort: items.length + 1, created_at: Date.now() });
  toast_(ctx, "به پلی‌لیست اضافه شد ✅");
}
function showPlaylist_(ctx, playlistId, page) {
  const pl = row_(T.PLAYLISTS, playlistId);
  if (!pl || String(pl.user_id) !== String(ctx.userId)) { render_(ctx, "پلی‌لیست پیدا نشد.", ikb_([navRow_()])); return; }
  const list = playlistItems_(playlistId);
  const pg = paginate_(list, page || 0, 8);
  const text = "🎼 <b>" + esc_(pl.name) + "</b>\n" + fa_(list.length) + " اثر\n\n" + (pg.items.length ? pg.items.map(function (t, i) { return trackLine_(t, pg.page * pg.size + i); }).join("\n\n") : "خالی است. از صفحهٔ هر ریمیکس به پلی‌لیست اضافه کن.");
  const rows = [];
  pg.items.forEach(function (t) { rows.push([B_("🎧 " + trunc_(t.title, 30), "t:" + t.track_id), B_("🗑", "u.pldel:" + playlistId + ":" + t.track_id)]); });
  rows.push(pageRow_("u.plo:" + playlistId, pg.page, pg.total));
  rows.push([B_("🗑 حذف پلی‌لیست", "u.pldelall:" + playlistId), B_("⬅️ پلی‌لیست‌ها", "go:u.pl:0")]);
  render_(ctx, text, ikb_(rows));
}
function dispatchReport_(ctx, p) {
  // rp:menu:<target>  |  rp:menu:rmx:<id>  |  rp:<kind>:<target>  |  rp:<kind>:rmx:<id>
  if (p[1] === "menu") {
    const target = p.slice(2).join(":");
    navPush_(ctx.userId, screen_(ctx.userId) || "x:home");
    render_(ctx, "🚩 <b>گزارش مشکل</b>\nمشکل را انتخاب کن:", reportMenuKb_(target));
    return;
  }
  const kind = p[1], target = p.slice(2).join(":");
  if (target.indexOf("rmx:") === 0) {
    const rid = target.slice(4);
    const r = remixerById_(rid);
    const tk = createTicket_(ctx.userId, kind === "rights" ? "rights" : "suggestion", "گزارش ریمیکسر", { remixerId: rid, text: (REPORT_KINDS[kind] || "") + " — " + ((r || {}).display_name || rid) });
    render_(ctx, "✅ گزارش شما ثبت شد.\nکد پیگیری: <code>" + esc_(tk.code) + "</code>\nتیم پشتیبانی بررسی می‌کند.", ikb_([[B_("🏠 خانه", "x:home")]]));
    return;
  }
  const t = trackById_(target);
  const id = createReport_(ctx.userId, target, kind, "");
  logAdmin_(ctx.userId, "report", target, { kind: kind, report: id });
  toast_(ctx, "گزارش ثبت شد ✅");
  render_(ctx, "🚩 گزارش شما برای اثر " + (t ? "«" + esc_(trunc_(t.title, 40)) + "» " : "") + "ثبت شد.\nتیم REX بررسی می‌کند. ممنون که کمک کردی 🙏", ikb_([[B_("🎧 بازگشت به اثر", "go:t:" + target)], [B_("🏠 خانه", "x:home")]]));
}

// ── advertising requests (remixers / channels) ──
function dispatchAdRequest_(ctx, p) {
  if (p[1] !== "new") return;
  const r = studioRemixer_(ctx.userId);
  setSess_(ctx.userId, "AD_TARGET", { remixerId: r ? r.remixer_id : "" });
  sendMsg_(ctx.chatId, "📢 <b>درخواست تبلیغ</b>\nجایگاه‌ها:\n• صفحهٔ اصلی بخش عمومی REX\n• بین نتایج جستجو\n• کانال‌های متصل (با برچسب تبلیغاتی)\n\n" +
    "تصویر یا متن آگهی را بفرست؛ مدیریت بعد از هماهنگی مبلغ، آن را فعال می‌کند.\n" +
    "⚠️ تبلیغ پولی همیشه از رتبه‌بندی ارگانیک جدا و با برچسب «تبلیغ» نمایش داده می‌شود.", kbCancelOnly());
}
function kbCancelOnly() { return ikb_([[B_("❌ لغو", "x:home")]]); }

/* ═════════════════════════════ 145 — dispatchers: studio / channel / support, wizard + publish actions ═════════════════════════════ */

// ───────────────────────────── studio callbacks ─────────────────────────────
function studioCtx_(ctx) { return studioRemixer_(ctx.userId); }
function needTeam_(ctx, perm) {
  const r = studioCtx_(ctx);
  if (!r) { showCreateRemixer_(ctx); return null; }
  if (perm && !teamCan_(ctx.userId, r.remixer_id, perm)) { toast_(ctx, "این بخش برای نقش شما مجاز نیست.", true); return null; }
  return r;
}
function dispatchStudio_(ctx, p, data, isBack) {
  const act = p[1] || "";
  const pushScreen = function () { if (!isBack) navPush_(ctx.userId, screen_(ctx.userId) || "s.home"); };
  if (act === "home") { setMode_(ctx, "studio"); showStudioHome_(ctx); return; }
  if (act === "switch") { showPanelSwitcher_(ctx); return; }
  if (act === "switchto") {
    const rid = p[2];
    if (!teamRole_(ctx.userId, rid)) { toast_(ctx, "دسترسی ندارید.", true); return; }
    cachePut_("studio:" + ctx.userId, rid, 3600); setMode_(ctx, "studio"); showStudioHome_(ctx); return;
  }
  if (act === "new") { startTrackWizard_(ctx); return; }
  if (act === "tracks") { const r = needTeam_(ctx, "stats.view"); if (!r) return; pushScreen(); showStudioTracks_(ctx, Number(p[2]) || 0); return; }
  if (act === "track") {
    const t = trackById_(p[2]);
    if (!t) { toast_(ctx, "پیدا نشد.", true); return; }
    pushScreen(); showStudioTrack_(ctx, t.track_id); return;
  }
  if (act === "channels") { const r = needTeam_(ctx, "stats.view"); if (!r) return; pushScreen(); showChannels_(ctx); return; }
  if (act === "fj") { const r = needTeam_(ctx, "channels.manage"); if (!r) return; pushScreen(); showStudioFj_(ctx); return; }
  if (act === "stats") { const r = needTeam_(ctx, "stats.view"); if (!r) return; pushScreen(); showStudioStats_(ctx); return; }
  if (act === "top") { const r = needTeam_(ctx, "stats.view"); if (!r) return; showTopTracks_(ctx, Number(p[2]) || 0); return; }
  if (act === "chstats") { const r = needTeam_(ctx, "stats.view"); if (!r) return; showChannelStats_(ctx); return; }
  if (act === "links") { const r = needTeam_(ctx, "links.view"); if (!r) return; pushScreen(); showStudioLinks_(ctx); return; }
  if (act === "camps") { const r = needTeam_(ctx, "links.view"); if (!r) return; showCampaigns_(ctx); return; }
  if (act === "camp") { showCampaign_(ctx, p[2]); return; }
  if (act === "campnew") { startCampaignWizard_(ctx); return; }
  if (act === "copylink") { reply_(ctx, "🔗 لینک اختصاصی:\n<code>" + esc_(botLink_("remixer_" + studioCtx_(ctx).remixer_id)) + "</code>", ikb_([[B_("⬅️ لینک‌ها", "go:s.links")]])); return; }
  if (act === "share") { const r = studioCtx_(ctx); if (!r) return; reply_(ctx, "📤 لینک صفحه‌ات را برای مخاطبان بفرست:\n" + botLink_("remixer_" + r.remixer_id), ikb_([[U_("اشتراک‌گذاری در تلگرام", "https://t.me/share/url?url=" + encodeURIComponent(botLink_("remixer_" + r.remixer_id)) + "&text=" + encodeURIComponent(r.display_name))]])); return; }
  if (act === "team") {
    // owners always see their own team; other roles need team.view
    const r = studioCtx_(ctx);
    if (!r) { showCreateRemixer_(ctx); return; }
    if (teamRole_(ctx.userId, r.remixer_id) !== "owner" && !teamCan_(ctx.userId, r.remixer_id, "team.view")) { toast_(ctx, "این بخش برای نقش شما مجاز نیست.", true); return; }
    showTeam_(ctx);
    return;
  }
  if (act === "teamadd") { showTeamInvite_(ctx); return; }
  if (act === "teamlog") { showTeamLog_(ctx); return; }
  if (act === "teamlist") { showTeamList_(ctx); return; }
  if (act === "teamdel") { removeTeamMember_(ctx, p[2]); return; }
  if (act === "profile") { pushScreen(); showStudioProfile_(ctx); return; }
  if (act === "pe") { startProfileEdit_(ctx, p[2]); return; }
  if (act === "sub") { pushScreen(); showStudioSub_(ctx); return; }
  if (act === "buy") { startPayment_(ctx, p[2]); return; }
  if (act === "discount") { promptDiscount_(ctx); return; }
  if (act === "pays") { showMyPayments_(ctx); return; }
  if (act === "wiz") { showWizardStep_(ctx, p[2]); return; }
  if (act.indexOf("w") === 0) { return wizardAction_(ctx, act, p); }
  if (act === "tedit") { startTrackEdit_(ctx, p[2], p[3] || ""); return; }
  if (act === "tch") { showTrackChannelPicker_(ctx, p[2]); return; }
  if (act === "tsch") { startTrackSchedule_(ctx, p[2]); return; }
  if (act === "tprev") { previewStudioTrack_(ctx, p[2]); return; }
  if (act === "tlink") { const t = trackById_(p[2]); reply_(ctx, "🔗 لینک اختصاصی اثر:\n<code>" + esc_(botLink_("track_" + t.track_id)) + "</code>", ikb_([[U_("📤 اشتراک‌گذاری", "https://t.me/share/url?url=" + encodeURIComponent(botLink_("track_" + t.track_id)) + "&text=" + encodeURIComponent(t.title))], [B_("⬅️ اثر", "go:s.track:" + t.track_id)]])); return; }
  if (act === "tsub") { submitStudioTrack_(ctx, p[2]); return; }
  if (act === "tpub") { publishStudioTrack_(ctx, p[2]); return; }
  if (act === "tstop") { patch_(T.TRACKS, p[2], { status: "stopped" }); toast_(ctx, "اثر متوقف شد"); showStudioTrack_(ctx, p[2]); return; }
  if (act === "tpub-toggle") { const t = trackById_(p[2]); patch_(T.TRACKS, t.track_id, { is_public: bool_(t.is_public) ? "false" : "true" }); toast_(ctx, bool_(t.is_public) ? "از آرشیو عمومی خارج شد" : "به آرشیو عمومی اضافه شد"); showStudioTrack_(ctx, t.track_id); return; }
  if (act === "tdel") {
    render_(ctx, "🗑 حذف اثر «" + esc_(trunc_((trackById_(p[2]) || {}).title || "", 40)) + "» قطعی است.\nآیا مطمئنی؟", ikb_([
      [B_("✅ بله، حذف کن", "s.tdelok:" + p[2])], [B_("❌ انصراف", "go:s.track:" + p[2])]
    ]));
    return;
  }
  if (act === "tdelok") {
    const t = trackById_(p[2]);
    if (!t) return;
    patch_(T.TRACKS, t.track_id, { status: "deleted", deleted_at: Date.now(), is_public: "false" });
    logAdmin_(ctx.userId, "track_delete", t.track_id, { title: t.title }, t.remixer_id);
    toast_(ctx, "حذف شد");
    showStudioTracks_(ctx, 0);
    return;
  }
}
function wizardAction_(ctx, act, p) {
  const t = trackById_(p[2]);
  if (!t) { toast_(ctx, "پیش‌نویس پیدا نشد.", true); return; }
  const step = (json_(t.meta, {}).wiz || {}).step || "";
  if (act === "wcancel") {
    if (t.status === "draft") { patch_(T.TRACKS, t.track_id, { status: "deleted", deleted_at: Date.now() }); }
    clearSess_(ctx.userId);
    toast_(ctx, "لغو شد");
    showStudioHome_(ctx);
    return;
  }
  if (act === "wsave") { clearSess_(ctx.userId); toast_(ctx, "پیش‌نویس ذخیره شد"); showStudioTrack_(ctx, t.track_id); return; }
  if (act === "wskip") {
    if (step === "demo") {
      const auto = { wiz: { demo: "auto" } };
      patcha_(t, { auto_meta: JSON.stringify({ demo: true }) });
      wizSetStep_(trackById_(t.track_id), "cover");
      showWizardStep_(ctx, t.track_id);
      toast_(ctx, "دمو به‌صورت خودکار ساخته می‌شود");
      return;
    }
    if (step === "cover") {
      patch_(T.TRACKS, t.track_id, { cover_file_id: "" });
      wizSetStep_(trackById_(t.track_id), "title");
      showWizardStep_(ctx, t.track_id);
      return;
    }
    if (step === "duration") {
      wizSetStep_(trackById_(t.track_id), "release");
      showWizardStep_(ctx, t.track_id);
      return;
    }
    return;
  }
  if (act === "wgenre") {
    const g = p[3], wiz = json_(t.meta, {}).wiz || {};
    let genres = Array.isArray(wiz.genres) ? wiz.genres : [];
    genres = genres.indexOf(g) >= 0 ? genres.filter(function (x) { return x !== g; }) : genres.concat([g]).slice(0, 3);
    patch_(T.TRACKS, t.track_id, { genre: genres.join(", ") });
    wizSetStep_(trackById_(t.track_id), "genre", { genres: genres });
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (act === "wnext") {
    const nxt = wizNext_(t, step);
    wizSetStep_(t, nxt);
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (act === "wback") {
    const idx = WIZ_STEPS.indexOf(step);
    wizSetStep_(t, WIZ_STEPS[Math.max(0, idx - 1)]);
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (act === "wch") {
    const ch = channelById_(p[3]);
    if (!ch || String(ch.remixer_id) !== String(t.remixer_id)) { toast_(ctx, "کانال معتبر نیست.", true); return; }
    patch_(T.TRACKS, t.track_id, { channel_id: ch.channel_id });
    wizSetStep_(trackById_(t.track_id), "channels");
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (act === "wrel") {
    const kind = p[3];
    if (kind === "now") {
      patch_(T.TRACKS, t.track_id, { release_at: Date.now(), is_public: "true" });
      wizSetStep_(trackById_(t.track_id), "public");
      showWizardStep_(ctx, t.track_id);
      return;
    }
    if (kind === "soon") {
      const when = Date.now() + 24 * 3600000;
      patch_(T.TRACKS, t.track_id, { release_at: when, is_public: "true" });
      wizSetStep_(trackById_(t.track_id), "public");
      showWizardStep_(ctx, t.track_id);
      toast_(ctx, "زمان انتشار: " + fmtDate_(when) + " (قابل ویرایش)");
      return;
    }
    if (kind === "schedule") {
      setSess_(ctx.userId, "WIZ_RELEASE_TIME", { trackId: t.track_id });
      sendMsg_(ctx.chatId, "🗓 زمان را بفرست:\n• <code>1405/09/15 20:30</code>\n• <code>2026-12-05 21:00</code>\n• <code>+2h</code> · <code>+3d</code>", cancelKb_());
      return;
    }
    if (kind === "draft") { clearSess_(ctx.userId); toast_(ctx, "به‌عنوان پیش‌نویس ذخیره شد"); showStudioTrack_(ctx, t.track_id); return; }
  }
  if (act === "wpub") {
    patch_(T.TRACKS, t.track_id, { is_public: p[3] === "yes" ? "true" : "false" });
    wizSetStep_(trackById_(t.track_id), "confirm");
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (act === "wedit") {
    setSess_(ctx.userId, "WIZ_EDIT", { trackId: t.track_id });
    render_(ctx, "✏️ کدام مرحله را ویرایش می‌کنی؟", ikb_([
      [B_("عنوان", "s.wto:" + t.track_id + ":title"), B_("آرتیست", "s.wto:" + t.track_id + ":artists")],
      [B_("توضیحات", "s.wto:" + t.track_id + ":desc"), B_("ژانر", "s.wto:" + t.track_id + ":genre")],
      [B_("مدت", "s.wto:" + t.track_id + ":duration"), B_("زمان انتشار", "s.wto:" + t.track_id + ":release")],
      [B_("دمو", "s.wto:" + t.track_id + ":demo"), B_("کاور", "s.wto:" + t.track_id + ":cover")],
      [B_("⬅️ تأیید", "s.wto:" + t.track_id + ":confirm")]
    ]));
    return;
  }
  if (act === "wto") {
    const target = p[3];
    if (target === "confirm") { wizSetStep_(t, "confirm"); showWizardStep_(ctx, t.track_id); return; }
    wizSetStep_(t, target);
    setSess_(ctx.userId, "WIZ", { trackId: t.track_id });
    showWizardStep_(ctx, t.track_id);
    return;
  }
  if (act === "wsubmit") {
    submitStudioTrack_(ctx, t.track_id);
    return;
  }
}
function patcha_(t, fields) { return patch_(T.TRACKS, t.track_id, Object.assign({ updated_at: Date.now() }, fields)); }

// ───────────────────────────── studio: track actions ─────────────────────────────
function submitStudioTrack_(ctx, trackId) {
  const t = trackById_(trackId);
  if (!t) return;
  const r = remixerById_(t.remixer_id);
  if (!teamCan_(ctx.userId, r.remixer_id, "tracks.publish")) { toast_(ctx, "اجازهٔ انتشار نداری.", true); return; }
  if (!t.title || !t.artists) { toast_(ctx, "عنوان و آرتیست الزامی است.", true); return; }
  if (!mainFileOf_(t)) { toast_(ctx, "فایل اصلی را فرستاده‌ای؟", true); return; }
  if (!coverOf_(t)) { toast_(ctx, "کاور را اضافه کن.", true); return; }
  // demo: cut automatically when missing
  if (!demoFileOf_(t) && cfgBool_("DEMO_REQUIRED")) { toast_(ctx, "فایل دمو لازم است.", true); return; }
  if (!demoFileOf_(t) && cfgBool_("AUTO_CAPTURE_ENABLED")) { /* cut lazily at publish */ }
  patch_(T.TRACKS, t.track_id, { status: "pending", updated_at: Date.now() });
  clearSess_(ctx.userId);
  const approval = cfg_("TRACK_APPROVAL_MODE");
  if (approval === "all" || (approval === "unverified" && !bool_(r.verified))) {
    sendMsg_(ctx.chatId, "✅ «" + esc_(trunc_(t.title, 40)) + "» برای بررسی مدیریت ثبت شد.\nپس از تأیید، انتشار خودکار انجام می‌شود.", ikb_([[B_("🎵 آثار من", "s.tracks:0")], [B_("⬅️ استودیو", "s.home")]]));
    notifyAdmins_("track_pending", "🎵 اثر جدید در انتظار تأیید:\n«" + trunc_(t.title, 60) + "» — " + (r.display_name || ""));
    return;
  }
  approveAndSchedule_(t.track_id);
  const fresh = trackById_(t.track_id);
  sendMsg_(ctx.chatId, "🚀 «" + esc_(trunc_(fresh.title, 40)) + "» تأیید و در صف انتشار قرار گرفت.\n" +
    "📌 وضعیت: " + esc_(TRACK_STATUS[fresh.status] || fresh.status) + (fresh.release_at ? "\n📅 " + fmtDate_(fresh.release_at) : ""),
    ikb_([[B_("🎵 آثار من", "s.tracks:0")], [B_("⬅️ استودیو", "s.home")]]));
}
function approveAndSchedule_(trackId) {
  const t = trackById_(trackId);
  if (!t) return null;
  const now = Date.now(), rel = Number(t.release_at) || now;
  const fresh = patch_(T.TRACKS, t.track_id, { status: rel > now ? "scheduled" : "published", approved_at: now });
  if (rel <= now) {
    publishTrack_(fresh, { phase: "release" });
    return trackById_(trackId);
  }
  publishTrack_(fresh, { phase: "coming" });
  return trackById_(trackId);
}
function showTrackChannelPicker_(ctx, trackId) {
  const t = trackById_(trackId);
  const r = t && remixerById_(t.remixer_id);
  if (!t || !r || !teamCan_(ctx.userId, r.remixer_id, "tracks.edit")) return;
  const chs = channelsOf_(r.remixer_id).filter(function (c) { return c.status === "active"; });
  if (!chs.length) { toast_(ctx, "کانال فعالی نداری. اول کانال اضافه کن.", true); render_(ctx, "📡 کانال فعالی نداری.", ikb_([[B_("➕ افزودن کانال", "ch.add")], [B_("⬅️ اثر", "go:s.track:" + trackId)]])); return; }
  render_(ctx, "📡 <b>کانال مقصد</b>\nکانالی که این اثر در آن منتشر می‌شود:", ikb_(chs.map(function (c) {
    return [B_((String(t.channel_id) === String(c.channel_id) ? "✅ " : "▫️ ") + (c.title || channelLabel_(c)), "s.tchset:" + trackId + ":" + c.channel_id)];
  }).concat([[B_("⬅️ اثر", "go:s.track:" + trackId)]])));
}
function startTrackSchedule_(ctx, trackId) {
  setSess_(ctx.userId, "TRACK_SCHEDULE", { trackId: trackId });
  sendMsg_(ctx.chatId, "⏱ زمان انتشار را بفرست:\n• <code>1405/09/15 20:30</code>\n• <code>+3h</code>\nبرای فوری، «فوری» بنویس.", cancelKb_());
}
function startTrackEdit_(ctx, trackId, field) {
  const t = trackById_(trackId);
  const r = t && remixerById_(t.remixer_id);
  if (!t || !r || !teamCan_(ctx.userId, r.remixer_id, "tracks.edit")) return;
  if (field === "cover") {
    setSess_(ctx.userId, "TRACK_COVER", { trackId: trackId });
    sendMsg_(ctx.chatId, "🖼 کاور جدید را بفرست:", cancelKb_());
    return;
  }
  if (field === "demo" || field === "full") {
    setSess_(ctx.userId, field === "demo" ? "TRACK_DEMO" : "TRACK_FULL", { trackId: trackId });
    sendMsg_(ctx.chatId, "🎵 فایل صوتی جدید را بفرست:", cancelKb_());
    return;
  }
  if (!field) {
    render_(ctx, "✏️ کدام مورد را ویرایش می‌کنی؟", ikb_([
      [B_("عنوان", "s.te:title:" + trackId), B_("آرتیست", "s.te:artists:" + trackId)],
      [B_("توضیحات", "s.te:desc:" + trackId), B_("ژانر", "s.te:genre:" + trackId)],
      [B_("مدت", "s.te:duration:" + trackId), B_("کد اثر", "s.te:code:" + trackId)],
      [B_("⬅️ اثر", "go:s.track:" + trackId)]
    ]));
    return;
  }
  setSess_(ctx.userId, "TRACK_EDIT_" + field.toUpperCase(), { trackId: trackId });
  const prompts = { title: "عنوان جدید:", artists: "آرتیست جدید (چند نفر با ویرگول):", desc: "توضیحات جدید (یا «ندارد»):", genre: "ژانر جدید:", duration: "مدت (mm:ss):", code: "کد اختصاصی جدید (فقط حروف/اعداد):" };
  sendMsg_(ctx.chatId, (prompts[field] || "مقدار جدید:") , cancelKb_());
}
function previewStudioTrack_(ctx, trackId) {
  const t = trackById_(trackId), ch = channelById_(t.channel_id) || channelsOf_(t.remixer_id)[0];
  if (!t) return;
  if (!ch) { toast_(ctx, "اول کانال انتخاب کن.", true); return; }
  const body = trackCaption_(t, ch) + "\n\n" + trackFooter_(t, ch) + "\n\n" + trackUnderpost_(t, ch);
  const kb = ikb_([[B_(cfg_("POST_DOWNLOAD_TEXT"), "x:noop")], [B_("🎛 " + (t.remixer_name || "ریمیکسر"), "x:noop")], [B_("⬅️ اثر", "go:s.track:" + trackId)]]);
  const cover = coverOf_(t);
  render_(ctx, "👁 <b>پیش‌نمایش پست در " + esc_(channelLabel_(ch)) + "</b>\n\n<blockquote>" + esc_(trunc_(body, 800)) + "</blockquote>", kb, cover ? { photo: cover } : {});
}
function publishStudioTrack_(ctx, trackId) {
  const t = trackById_(trackId), r = t && remixerById_(t.remixer_id);
  if (!t || !r) return;
  if (!teamCan_(ctx.userId, r.remixer_id, "tracks.publish")) { toast_(ctx, "اجازه نداری.", true); return; }
  patch_(T.TRACKS, t.track_id, { release_at: Date.now() });
  const res = publishTrack_(trackById_(t.track_id), { phase: "release" });
  toast_(ctx, res.ok ? "منتشر شد ✅" : "انتشار با خطا مواجه شد", !res.ok);
  logAdmin_(ctx.userId, "track_publish", t.track_id, res, t.remixer_id);
  showStudioTrack_(ctx, t.track_id);
}

// ───────────────────────────── studio: team ─────────────────────────────
function showTeamList_(ctx) {
  const r = needTeam_(ctx, null);
  if (!r) return;
  const list = teamList_(r.remixer_id).filter(function (s) { return bool_(s.active) && String(s.user_id) !== String(r.owner_user_id); });
  if (!list.length) { render_(ctx, "👥 همکار دیگری نداری.", ikb_([[B_("➕ دعوت", "s.teamadd")], [B_("⬅️ همکاران", "go:s.team")]])); return; }
  const rows = list.map(function (s) { return [B_("🗑 " + trunc_(displayName_(user_(s.user_id)), 22) + " · " + (TEAM_LABELS[s.role] || s.role), "s.teamdel:" + s.user_id)]; });
  rows.push([B_("⬅️ همکاران", "go:s.team")]);
  render_(ctx, "🗑 برای حذف هر همکار روی او بزن:", ikb_(rows));
}
function removeTeamMember_(ctx, userId) {
  const r = studioCtx_(ctx);
  if (!r || teamRole_(ctx.userId, r.remixer_id) !== "owner") { toast_(ctx, "فقط مالک پنل.", true); return; }
  const s = row_(T.STAFF, String(userId) + "|" + r.remixer_id);
  if (!s) { toast_(ctx, "عضو پیدا نشد."); return; }
  patch_(T.STAFF, s.staff_key, { active: "false", updated_at: Date.now() });
  notifyUser_(userId, "ℹ️ دسترسی شما به پنل «" + esc_(r.display_name) + "» برداشته شد.");
  logAdmin_(ctx.userId, "team_remove", userId, { remixer: r.display_name }, r.remixer_id);
  showTeamList_(ctx);
}
function startProfileEdit_(ctx, field) {
  const r = needTeam_(ctx, "profile.edit");
  if (!r) return;
  if (field === "photo") {
    setSess_(ctx.userId, "RM_PHOTO", { remixerId: r.remixer_id });
    sendMsg_(ctx.chatId, "🖼 عکس پروفایل جدید را بفرست:", cancelKb_());
    return;
  }
  if (field === "social") {
    setSess_(ctx.userId, "RM_SOCIAL", { remixerId: r.remixer_id });
    sendMsg_(ctx.chatId, "🔗 لینک‌های اجتماعی را در یک خط به این قالب بفرست:\n<code>instagram=https://instagram.com/…, soundcloud=https://soundcloud.com/…</code>\nبرای خالی‌کردن «ندارد» بنویس.", cancelKb_());
    return;
  }
  setSess_(ctx.userId, "RM_EDIT_" + String(field).toUpperCase(), { remixerId: r.remixer_id });
  const prompts = { name: "نام نمایشی جدید:", bio: "توضیحات جدید (یا «ندارد»):", slug: "نام کاربری جدید (فقط a-z و _ و 0-9):" };
  sendMsg_(ctx.chatId, prompts[field] || "مقدار جدید:", cancelKb_());
}

// ───────────────────────────── subscriptions & payments ─────────────────────────────
function startPayment_(ctx, planId) {
  const r = studioCtx_(ctx), p = plan_(planId);
  if (!r || !p || p.plan_id === "FREE") return;
  setSess_(ctx.userId, "PAY_REF", { planId: planId, remixerId: r.remixer_id });
  sendMsg_(ctx.chatId, "💳 <b>خرید " + esc_(p.name) + "</b>\nمبلغ: " + fa_(fmtNum_(p.price)) + " " + esc_(cfg_("CURRENCY")) +
    "\n\n" + esc_(cfg_("PAYMENT_INSTRUCTIONS")) +
    "\n\n💳 کارت: <code>" + esc_(cfg_("PAYMENT_CARD_NUMBER") || "—") + "</code>\n👤 به نام: " + esc_(cfg_("PAYMENT_CARD_HOLDER") || "—") +
    "\n\nپس از واریز، کد پیگیری/۴ رقم آخر کارت را بفرست:", cancelKb_());
}
function promptDiscount_(ctx) {
  setSess_(ctx.userId, "DISCOUNT", { remixerId: (studioCtx_(ctx) || {}).remixer_id });
  sendMsg_(ctx.chatId, "🎟 کد تخفیف را بفرست:", cancelKb_());
}
function showMyPayments_(ctx) {
  const list = rowsWhere_(T.PAYMENTS, "user_id", String(ctx.userId)).sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); }).slice(0, 10);
  const stL = { pending: "⏳ در انتظار", approved: "✅ تأیید شد", rejected: "❌ رد شد" };
  render_(ctx, "🧾 <b>پرداخت‌های من</b>\n\n" + (list.length ? list.map(function (p) {
    return "• " + esc_(p.plan_id || "—") + " · " + fa_(fmtNum_(p.amount)) + " " + esc_(cfg_("CURRENCY")) + " · " + (stL[p.status] || p.status) + "\n  " + fmtDate_(p.created_at);
  }).join("\n\n") : "پرداختی ثبت نشده."), ikb_([[B_("⬅️ اشتراک", "go:s.sub")]]));
}
function promptPlanSelection_(ctx) {
  const plans = rows_(T.PLANS).filter(function (p) { return bool_(p.active); });
  render_(ctx, "💳 پلن را انتخاب کن:", ikb_(plans.map(function (p) { return [B_(p.name + " — " + (Number(p.price) ? fa_(fmtNum_(p.price)) : "رایگان"), "s.buy:" + p.plan_id)]; })));
}

// ───────────────────────────── campaigns ─────────────────────────────
function startCampaignWizard_(ctx) {
  const r = studioCtx_(ctx);
  if (!r) return;
  if (!limitOf_(r, "campaigns")) { toast_(ctx, "کمپین در پلن فعلی فعال نیست.", true); return; }
  const tracks = tracksOfRemixer_(r.remixer_id, ["published", "scheduled"]).slice(0, 10);
  if (!tracks.length) { toast_(ctx, "اول یک ریمیکس ثبت کن.", true); return; }
  render_(ctx, "🚀 <b>کمپین جدید</b>\nبرای کدام ریمیکس؟", ikb_(tracks.map(function (t) { return [B_("🎧 " + trunc_(t.title, 32), "s.campnewtrack:" + t.track_id)]; })));
}
function showCampaign_(ctx, id) {
  const c = row_(T.CAMPAIGNS, id);
  const r = c && remixerById_(c.remixer_id);
  if (!c || !r || !teamCan_(ctx.userId, r.remixer_id, "links.view")) return;
  const s = statSum_("k:" + c.code + ":", 30, 0);
  const chs = json_(c.channels, []);
  const text = "🚀 <b>" + esc_(c.name) + "</b>\nکد: <code>" + esc_(c.code) + "</code>\n🔗 " + botLink_("c_" + c.code) +
    "\n\n📊 ۳۰ روز: 👣 " + fa_(s.entries) + " ورودی · ⬇️ " + fa_(s.downloads) + " دانلود · 🆕 " + fa_(s.new_users) + " کاربر جدید · 📈 " + conversionLine_(s.entries, s.downloads) +
    "\n\n📡 کانال‌های مقصد: " + (chs.length ? chs.map(function (id) { return esc_((channelById_(id) || {}).title || id); }).join(" · ") : "—") +
    "\n📅 شروع: " + fmtDate_(c.start_at, false) + " · پایان: " + fmtDate_(c.end_at, false) + "\n🚦 " + esc_(c.status === "active" ? "فعال" : c.status);
  render_(ctx, text, ikb_([[U_("📤 اشتراک لینک", "https://t.me/share/url?url=" + encodeURIComponent(botLink_("c_" + c.code)))],
    [B_("⏸ توقف کمپین", "s.campstop:" + c.campaign_id), B_("⬅️ کمپین‌ها", "go:s.camps")]]));
}

// ───────────────────────────── channel callbacks ─────────────────────────────
function dispatchChannel_(ctx, p, data, isBack) {
  const act = p[1] || "";
  const ch = p[2] && p[2] !== "test" && p[2] !== "add" ? channelById_(p[2]) : null;
  const r = ch && remixerById_(ch.remixer_id);
  const guard = function () {
    if (!ch || !r) { toast_(ctx, "کانال پیدا نشد.", true); return false; }
    if (!teamCan_(ctx.userId, r.remixer_id, "channels.manage")) { toast_(ctx, "دسترسی مدیریت پنل نداری.", true); return false; }
    return true;
  };
  if (act === "add") { showAddChannel_(ctx); return; }
  if (act === "test") { if (guard()) testChannel_(ctx, ch.channel_id); return; }
  if (act === "tpl") { if (guard()) showChannelTemplate_(ctx, ch.channel_id); return; }
  if (act === "tplset") {
    if (!guard()) return;
    patch_(T.CHANNELS, ch.channel_id, { template_key: normalizeTplKey_(p[3]) });
    toast_(ctx, "قالب تغییر کرد");
    showChannelTemplate_(ctx, ch.channel_id);
    return;
  }
  if (act === "cap" || act === "foot" || act === "under") {
    if (!guard()) return;
    const map = { cap: "CH_EDIT_cap", foot: "CH_EDIT_foot", under: "CH_EDIT_under" };
    setSess_(ctx.userId, map[act], { channelId: ch.channel_id });
    const prompts = {
      cap: "📝 کپشن اختصاصی این کانال را بفرست.\nمتغیرها: {title} {artists} {remixer} {genre} {description} {tags} {channel} {brand}\nبرای برگشت به پیش‌فرض «پیش‌فرض» بنویس.",
      foot: "🧷 امضای زیر پست (مثلاً آیدی کانال) را بفرست:\nمتغیرها: {channel} {channel_id} {brand} {bot}\nبرای حذف «ندارد» بنویس.",
      under: "🔽 متن «دریافت نسخهٔ کامل در ربات» را بفرست:\nمتغیرها: {title} {channel} {remixer} {brand}\nبرای خاموش‌کردن «ندارد» بنویس."
    };
    sendMsg_(ctx.chatId, prompts[act], cancelKb_());
    return;
  }
  if (act === "use") { if (guard()) showChannelUsages_(ctx, ch.channel_id); return; }
  if (act === "usetoggle") {
    if (!guard()) return;
    const u = p[3];
    if (!USAGES[u]) return;
    let us = channelUsages_(ch);
    if (us.indexOf(u) >= 0) us = us.filter(function (x) { return x !== u; }); else us.push(u);
    patch_(T.CHANNELS, ch.channel_id, { usages: us.join(",") });
    if (u === "force_join") {
      patch_(T.CHANNELS, ch.channel_id, { usages: us.join(","), fj_enabled: us.indexOf("force_join") >= 0 ? "true" : "false" });
      syncMembershipRuleForChannel_(channelById_(ch.channel_id));
    }
    toast_(ctx, us.indexOf(u) >= 0 ? "نقش اضافه شد" : "نقش برداشته شد");
    showChannelUsages_(ctx, ch.channel_id);
    return;
  }
  if (act === "fj") { if (guard()) showChannelFjDetail_(ctx, ch); return; }
  if (act === "fj-toggle") {
    if (!guard()) return;
    patch_(T.CHANNELS, ch.channel_id, { fj_enabled: bool_(ch.fj_enabled) ? "false" : "true" });
    syncMembershipRuleForChannel_(channelById_(ch.channel_id));
    toast_(ctx, bool_(ch.fj_enabled) ? "عضویت اجباری خاموش شد" : "عضویت اجباری روشن شد");
    // stay on whichever screen opened the toggle (studio-wide list or one channel)
    if (screen_(ctx.userId) === "s.fj") showStudioFj_(ctx); else showChannel_(ctx, ch.channel_id);
    return;
  }
  if (act === "fj-test") {
    const res = fjCheck_(ctx.userId, (studioCtx_(ctx) || {}).remixer_id, true);
    render_(ctx, "🧪 <b>تست بررسی عضویت</b>\n\n" + (res.ok ? "✅ عضویت شما در همهٔ کانال‌های لازم تأیید شد." : "⛔️ در " + fa_(res.missing.length) + " کانال عضو نیستی:\n" + res.missing.map(function (x) { return "• " + esc_(x.title || x.chat_id); }).join("\n")) +
      (res.errors.length ? "\n⚠️ خطای دسترسی: " + res.errors.map(function (x) { return esc_(trunc_(x.error, 60)); }).join("؛ ") : ""), ikb_([[B_("⬅️ عضویت اجباری", "go:s.fj")]]));
    return;
  }
  if (act === "opt") { if (guard()) showChannelOptions_(ctx, ch.channel_id); return; }
  if (act === "opt-toggle") {
    if (!guard()) return;
    const field = p[3], ps = postSettings_(ch);
    if (["auto_capture", "underpost"].indexOf(field) >= 0) patch_(T.CHANNELS, ch.channel_id, { [field]: bool_(ch[field]) ? "false" : "true" });
    else { ps[field] = !ps[field]; patch_(T.CHANNELS, ch.channel_id, { post_settings: JSON.stringify(ps) }); }
    showChannelOptions_(ctx, ch.channel_id);
    return;
  }
  if (act === "prev") { if (guard()) showChannelPreview_(ctx, ch.channel_id); return; }
  if (act === "link") {
    if (!guard()) return;
    const link = channelLink_(ch);
    reply_(ctx, "🔗 لینک کانال " + esc_(ch.title || "") + ":\n<code>" + esc_(link || "لینک عمومی ندارد") + "</code>\n🆔 <code>" + esc_(ch.chat_id) + "</code>", ikb_([[B_("⬅️ کانال", "go:ch:" + ch.channel_id)]]));
    return;
  }
  if (act === "rels") { if (guard()) showChannelReleases_(ctx, ch.channel_id, Number(p[3]) || 0); return; }
  if (act === "retry") {
    if (!guard()) return;
    retryFailedReleases_(20);
    toast_(ctx, "تلاش مجدد انجام شد");
    showChannelReleases_(ctx, ch.channel_id, 0);
    return;
  }
  if (act === "del") {
    if (!guard()) return;
    render_(ctx, "🗑 اتصال کانال «" + esc_(ch.title || "") + "» قطع شود؟\nپست‌های منتشرشده حذف نمی‌شوند، اما انتشار و بررسی عضویت متوقف می‌شود.", ikb_([
      [B_("✅ قطع اتصال", "ch:delok:" + ch.channel_id)], [B_("❌ انصراف", "go:ch:" + ch.channel_id)]
    ]));
    return;
  }
  if (act === "delok") {
    if (!guard()) return;
    patch_(T.CHANNELS, ch.channel_id, { status: "removed" });
    const rule = row_(T.MEMBERSHIP_RULES, "MR_" + ch.channel_id);
    if (rule) patch_(T.MEMBERSHIP_RULES, rule.rule_id, { active: "false" });
    toast_(ctx, "اتصال قطع شد");
    showChannels_(ctx);
    return;
  }
  if (guard()) showChannel_(ctx, ch.channel_id);
}
function showChannelFjDetail_(ctx, ch) {
  const rule = row_(T.MEMBERSHIP_RULES, "MR_" + ch.channel_id);
  const text = "🔐 <b>عضویت اجباری این کانال</b>\nکانال: " + esc_(ch.title || channelLabel_(ch)) +
    "\nوضعیت: " + (bool_(ch.fj_enabled) ? "🟢 فعال" : "⚪️ خاموش") +
    "\nبررسی ربات: " + (bool_(ch.can_check) ? "امکان‌پذیر" : "بدون دسترسی") +
    (rule && rule.last_error ? "\n⚠️ آخرین خطا: " + esc_(trunc_(rule.last_error, 120)) : "") +
    "\n\nکاربر قبل از دریافت فایل این پنل، باید در این کانال عضو شود.";
  render_(ctx, text, ikb_([
    [B_(bool_(ch.fj_enabled) ? "⚪️ خاموش‌کردن" : "🟢 روشن‌کردن", "ch:fj-toggle:" + ch.channel_id)],
    [B_("🧪 تست عضویت من", "ch:fj-test")],
    [B_("⬅️ کانال", "go:ch:" + ch.channel_id), B_("🏠 خانه", "x:home")]
  ]));
}

// ───────────────────────────── support flows ─────────────────────────────
function dispatchSupport_(ctx, p) {
  const act = p[1] || "";
  if (act === "home") {
    const open = openTickets_(ctx.userId);
    render_(ctx, "🛠 <b>پشتیبانی REX</b>\n\n" + (open.length ? "🎫 تیکت‌های باز تو:\n" + open.map(function (t) { return "• <code>" + esc_(t.code) + "</code> — " + esc_((SUPPORT_CATEGORIES[t.category] || {}).label || t.category); }).join("\n") : "تیکت بازی نداری.") +
      "\n\nدستهٔ درخواستت را انتخاب کن:", ikb_([
      [B_("💬 گفتگو با پشتیبانی", "sup.new")],
      [B_("🎫 تیکت‌های من", "sup.mine")],
      [B_("💡 پیشنهاد ریمیکس", "sup.suggest"), B_("📄 قوانین", "sup.rules")],
      [B_("🏠 خانه", "x:home")]
    ]));
    return;
  }
  if (act === "new") {
    const teamR = studioCtx_(ctx);
    const cats = Object.keys(SUPPORT_CATEGORIES).filter(function (k) {
      const tg = SUPPORT_CATEGORIES[k].target;
      if (tg === "studio") return !!teamR;
      return true;
    });
    setSess_(ctx.userId, "SUP_CAT", {});
    const rows = [];
    for (let i = 0; i < cats.length; i += 2) rows.push(cats.slice(i, i + 2).map(function (k) { return B_(SUPPORT_CATEGORIES[k].label, "sup.cat:" + k); }));
    rows.push([B_("⬅️ پشتیبانی", "go:sup.home")]);
    render_(ctx, "🛠 <b>پشتیبانی</b>\nموضوع درخواست را انتخاب کن:", ikb_(rows));
    return;
  }
  if (act === "cat") {
    const cat = p[2];
    setSess_(ctx.userId, "SUP_TEXT", { category: cat });
    sendMsg_(ctx.chatId, "📝 توضیح " + esc_((SUPPORT_CATEGORIES[cat] || {}).label || "") + " را بنویس؛ هر جزئیاتی که کمک کند:", cancelKb_());
    return;
  }
  if (act === "mine") {
    const list = rowsWhere_(T.TICKETS, "user_id", String(ctx.userId)).slice(-10).reverse();
    render_(ctx, "🎫 <b>تیکت‌های من</b>\n\n" + (list.length ? list.map(function (t) { return "• <code>" + esc_(t.code) + "</code> · " + esc_((SUPPORT_CATEGORIES[t.category] || {}).label || t.category) + " · " + (t.status === "closed" ? "✅ بسته" : "🟡 باز") + "\n  " + relTime_(t.created_at); }).join("\n") : "تیکتی نداری."), ikb_([[B_("➕ تیکت جدید", "sup.new")], [B_("⬅️ پشتیبانی", "go:sup.home")]]));
    return;
  }
  if (act === "suggest") {
    setSess_(ctx.userId, "SUG_TEXT", {});
    sendMsg_(ctx.chatId, "💡 آرتیست و آهنگ پیشنهادی برای ریمیکس بعدی را بنویس:", cancelKb_());
    return;
  }
  if (act === "rules") {
    const text = "📄 <b>قوانین REX</b>\n\n" +
      "• آثار ارسالی باید مجوز انتشار داشته باشند و مسئولیت حقوقی با منتشرکننده است.\n" +
      "• ریمیکس‌ها فقط از طریق ربات و کانال‌های متصل توزیع می‌شوند.\n" +
      "• هر حساب ریمیکسر فقط اطلاعات پنل خودش را می‌بیند.\n" +
      "• گزارش حقوقی/محتوای غیرمجاز بررسی و در صورت نیاز اثر متوقف می‌شود.\n" +
      "• تبلیغ پولی از رتبه‌بندی عادی جدا و با برچسب تبلیغاتی نمایش داده می‌شود.\n" +
      "• سوءاستفاده از آمار (کلیک/دانلود تکراری) باعث حذف از رتبه‌بندی می‌شود.";
    render_(ctx, text, ikb_([[B_("🛠 پشتیبانی", "go:sup.home")], [B_("🏠 خانه", "x:home")]]));
    return;
  }
  if (act === "msg") {
    setSess_(ctx.userId, "SUP_TEXT", { category: "other" });
    sendMsg_(ctx.chatId, esc_(cfg_("SUPPORT_TEXT")), cancelKb_());
    return;
  }
  render_(ctx, "🛠 پشتیبانی", ikb_([[B_("⬅️ پشتیبانی", "go:sup.home")]]));
}

// ───────────────────────────── admin-side flows & channel automation ─────────────────────────────
function showAdTarget_(ctx, adId) {
  const a = row_(T.ADS, adId);
  if (!a) { showHome_(ctx); return; }
  patch_(T.ADS, adId, { clicks: (Number(a.clicks) || 0) + 1 });
  statBump_("a:" + adId, "entries", 1);
  if (a.media_file_id) sendPhoto_(ctx.chatId, a.media_file_id, a.text, null);
  else sendMsg_(ctx.chatId, a.text, null);
  showHome_(ctx);
}
// Automatic publishing: a manual post in a connected channel becomes a track with a
// downloadable file, so users can get it in the bot (attributed under the post).
function handleChannelPost_(post) {
  try {
    const chatId = String(post.chat.id);
    const ch = channelByChat_(chatId);
    if (!ch) return;
    if (ch.status !== "active") return;
    if (!bool_(ch.auto_capture) || !cfgBool_("AUTO_CAPTURE_ENABLED")) return;
    const rem = remixerById_(ch.remixer_id);
    if (!rem) return;
    const file = post.audio || (post.document && /^audio\//i.test(String(post.document.mime_type || "")) ? post.document : null);
    if (!file) return;
    const uniq = "cap:" + chatId + ":" + String(file.file_unique_id || post.message_id);
    if (rowBy_(T.TRACKS, "source_key", uniq)) return;
    const key = uniq;
    const caption = String(post.caption || "");
    const title = String(file.title || (caption.split("\n")[0] || "ریمیکس تازه")).slice(0, 120);
    let artists = String(file.performer || "");
    if (!artists) {
      const m = caption.match(/(?:آرتیست|Artist|👤)[:：]?\s*([^\n]+)/i);
      artists = m ? m[1].trim().slice(0, 120) : "";
    }
    const trackId = newTrackId_(), now = Date.now();
    const t = put_(T.TRACKS, {
      track_id: trackId, remixer_id: String(ch.remixer_id), channel_id: String(ch.channel_id), title: title, artists: artists || rem.display_name,
      remixer_name: rem.display_name, description: caption.slice(0, 1500), genre: "", category_id: "", duration: Number(file.duration) || 0,
      cover_file_id: post.audio && post.audio.thumbnail ? String(post.audio.thumbnail.file_id || "") : "", main_file_id: String(file.file_id),
      demo_file_id: "", status: "published", is_public: String(cfgBool_("AUTO_PUBLIC")), release_at: now, created_at: now,
      updated_at: now, published_at: now, code: uniqueCode_(cfg_("TRACK_CODE_PREFIX") || "RX", "code", T.TRACKS), tags: "",
      source: "channel", source_key: key, auto_meta: JSON.stringify({ captured: { chat: chatId, message: post.message_id } }),
      plays: 0, downloads: 0, likes: 0, shares: 0, views: 0, entries: 0, featured: "none", pinned: "false", premiere: "false",
      reports: 0, license_note: "", license_file_id: "", deleted_at: "", meta: "{}"
    });
    putFile_(trackId, "full", { tg_kind: "audio", file_id: file.file_id, file_unique_id: file.file_unique_id, file_name: file.file_name || "", mime_type: file.mime_type || "", file_size: file.file_size || 0, duration: file.duration || 0 });
    // the under-post download card gives every channel post a way into the bot
    if (bool_(ch.underpost) && cfgBool_("UNDERPOST_ENABLED")) {
      const url = botLink_("track_" + trackId);
      const card = renderTpl_(cfg_("UNDERPOST_TEMPLATE"), templateVars_(t, ch)) + "\n\n" + botLink_("track_" + trackId);
      sendMsg_(chatId, card, ikb_([[U_("⬇️ " + cfg_("POST_DOWNLOAD_TEXT"), url)]]), { replyTo: post.message_id });
    }
    statBump_("c:" + ch.channel_id, "views", 1);
    patch_(T.CHANNELS, ch.channel_id, { last_post_at: now });
    poolFresh_();
    logAdmin_("auto", "channel_capture", trackId, { channel: ch.channel_id, title: title });
  } catch (e) { logError_("handleChannelPost_", e); }
}
function handleReaction_(r) {
  try {
    const chatId = String(r.chat.id);
    const ch = channelByChat_(chatId);
    if (!ch) return;
    // a reaction on a channel post for a captured track counts as a play signal
    const t = rows_(T.TRACKS).find(function (x) { return String(x.source) === "channel" && json_(x.auto_meta, {}).captured && String(json_(x.auto_meta, {}).captured.message) === String(r.message_id) && String(x.channel_id) === String(ch.channel_id); });
    if (t) statBump_("t:" + t.track_id, "plays", 1);
  } catch (e) {}
}

// ───────────────────────────── text/media flow input ─────────────────────────────
function handleFlowInput_(ctx, sess) {
  const st = String(sess.state || "");
  if (handleAdText_(ctx, sess)) return true;
  if (typeof flowExtra_ === "function" && flowExtra_(ctx, sess)) return true;
  const R = function (text, kb) { render_(ctx, text, kb); };
  const askCancel = function (text) { sendMsg_(ctx.chatId, text, cancelKb_()); };
  // discovery
  if (st === "SEARCH") { clearSess_(ctx.userId); runSearch_(ctx, ctx.text); return true; }
  if (st === "PL_ADD_NAME") {
    if (ctx.text.length < 2) { askCancel("نام پلی‌لیست حداقل ۲ نویسه باشد."); return true; }
    const pl = put_(T.PLAYLISTS, { playlist_id: uid_("PL"), user_id: String(ctx.userId), name: trunc_(ctx.text, 60), created_at: Date.now(), updated_at: Date.now() });
    addToPlaylist_(ctx, pl.playlist_id, sess.data.trackId);
    clearSess_(ctx.userId);
    R("✅ پلی‌لیست «" + esc_(pl.name) + "» ساخته و اثر به آن اضافه شد.", ikb_([[B_("🎼 پلی‌لیست‌ها", "go:u.pl:0")], [B_("🎧 اثر", "go:t:" + sess.data.trackId)]]));
    return true;
  }
  if (st === "PL_NAME") {
    if (ctx.text.length < 2) { askCancel("نام پلی‌لیست حداقل ۲ نویسه باشد."); return true; }
    const pl = put_(T.PLAYLISTS, { playlist_id: uid_("PL"), user_id: String(ctx.userId), name: trunc_(ctx.text, 60), created_at: Date.now(), updated_at: Date.now() });
    clearSess_(ctx.userId);
    R("✅ پلی‌لیست «" + esc_(pl.name) + "» ساخته شد.", ikb_([[B_("🎼 پلی‌لیست‌ها", "go:u.pl:0")], [B_("🏠 خانه", "x:home")]]));
    return true;
  }
  // support
  if (st === "SUP_TEXT") {
    if (ctx.text.length < 3) { askCancel("توضیح کوتاه است؛ کمی بیشتر بنویس."); return true; }
    const r = studioCtx_(ctx);
    const tk = createTicket_(ctx.userId, sess.data.category || "other", trunc_(ctx.text, 120), { text: ctx.text, remixerId: r ? r.remixer_id : "" });
    clearSess_(ctx.userId);
    R("✅ تیکت ثبت شد.\nکد پیگیری: <code>" + esc_(tk.code) + "</code>\nتیم پشتیبانی به‌زودی پاسخ می‌دهد.", ikb_([[B_("🎫 تیکت‌های من", "sup.mine")], [B_("🏠 خانه", "x:home")]]));
    return true;
  }
  if (st === "SUG_TEXT") {
    put_(T.SUGGESTIONS, { suggestion_id: uid_("SG"), user_id: String(ctx.userId), kind: "track", artist: trunc_(ctx.text, 100), song: "", link: "", note: ctx.text.slice(0, 500), status: "open", reviewed_by: "", created_at: Date.now() });
    clearSess_(ctx.userId);
    R("💡 ممنون! پیشنهادت ثبت شد و در فهرست بررسی مدیریت قرار گرفت.", ikb_([[B_("🏠 خانه", "x:home")]]));
    return true;
  }
  // remixer onboarding
  if (st === "RM_NAME") {
    if (ctx.text.length < 2 || ctx.text.length > 60) { askCancel("نام را بین ۲ تا ۶۰ نویسه بنویس."); return true; }
    setSess_(ctx.userId, "RM_BIO", { name: ctx.text.trim() });
    askCancel("🎛 <b>مرحله ۲/۵</b>\nتوضیح کوتاه دربارهٔ خودت و ریمیکس‌هایت را بنویس:");
    return true;
  }
  if (st === "RM_BIO") {
    setSess_(ctx.userId, "RM_PHOTO", { name: sess.data.name, bio: /^(ندارد|skip|-)$/i.test(ctx.text) ? "" : ctx.text.trim().slice(0, 600) });
    askCancel("🎛 <b>مرحله ۳/۵</b>\nعکس پروفایل/پنل را بفرست یا «رد شو»:");
    return true;
  }
  if (st === "RM_PHOTO") {
    const p = photoFromMessage_(ctx.msg);
    if (!p) {
      if (/^(رد شو|ندارد|skip|-)$/i.test(ctx.text)) {
        const r = submitRemixer_(ctx, { name: sess.data.name, bio: sess.data.bio, photo: "" });
        clearSess_(ctx.userId);
        return true;
      }
      askCancel("عکس را به‌صورت تصویر بفرست یا «رد شو» بنویس.");
      return true;
    }
    submitRemixer_(ctx, { name: sess.data.name, bio: sess.data.bio, photo: p.file_id });
    clearSess_(ctx.userId);
    return true;
  }
  if (st === "RM_EDIT_NAME" || st === "RM_EDIT_BIO" || st === "RM_EDIT_SLUG") {
    const r = remixerById_(sess.data.remixerId);
    if (!r) { clearSess_(ctx.userId); return true; }
    if (st === "RM_EDIT_NAME") {
      if (ctx.text.length < 2) { askCancel("نام معتبر نیست."); return true; }
      patch_(T.REMIXERS, r.remixer_id, { display_name: trunc_(ctx.text, 60), updated_at: Date.now() });
    } else if (st === "RM_EDIT_BIO") {
      patch_(T.REMIXERS, r.remixer_id, { bio: /^(ندارد|-)$/i.test(ctx.text) ? "" : trunc_(ctx.text, 600), updated_at: Date.now() });
    } else {
      if (!/^[a-z0-9_]{3,24}$/.test(norm_(ctx.text).replace(/\s+/g, "_"))) { askCancel("فقط حروف انگلیسی کوچک، عدد و _ (۳ تا ۲۴ نویسه)."); return true; }
      const slug = norm_(ctx.text).replace(/\s+/g, "_");
      const other = remixerBySlug_(slug);
      if (other && other.remixer_id !== r.remixer_id) { askCancel("این نام کاربری قبلاً استفاده شده است."); return true; }
      patch_(T.REMIXERS, r.remixer_id, { slug: slug, updated_at: Date.now() });
    }
    clearSess_(ctx.userId);
    showStudioProfile_(ctx);
    return true;
  }
  if (st === "RM_PHOTO") return true;
  if (st === "RM_SOCIAL") {
    const r = remixerById_(sess.data.remixerId);
    if (!r) { clearSess_(ctx.userId); return true; }
    const social = {};
    if (!/^(ندارد|-)$/i.test(ctx.text)) {
      String(ctx.text).split(/[,،\n]+/).forEach(function (pair) {
        const m = pair.match(/^\s*([a-zA-Z]+)\s*[=:]\s*(\S+)\s*$/);
        if (m) social[m[1].toLowerCase()] = m[2];
      });
    }
    patch_(T.REMIXERS, r.remixer_id, { social: JSON.stringify(social), updated_at: Date.now() });
    clearSess_(ctx.userId);
    showStudioProfile_(ctx);
    return true;
  }
  // channel add / edit
  if (st === "CH_ADD") { handleAddChannelText_(ctx, sess); return true; }
  if (st === "CH_EDIT_cap" || st === "CH_EDIT_foot" || st === "CH_EDIT_under") {
    const ch = channelById_(sess.data.channelId);
    if (!ch) { clearSess_(ctx.userId); return true; }
    const field = st.slice(-3) === "cap" ? "caption_template" : st.slice(-3) === "foo" ? "footer_template" : st.slice(-5) === "under" ? "underpost_template" : "";
    const key = st === "CH_EDIT_cap" ? "caption_template" : st === "CH_EDIT_foot" ? "footer_template" : "underpost_template";
    const val = /^(ندارد|-|پیش‌فرض)$/i.test(ctx.text) ? "" : trunc_(ctx.text, 900);
    patch_(T.CHANNELS, ch.channel_id, { [key]: val });
    clearSess_(ctx.userId);
    toast_(ctx, "ذخیره شد");
    showChannelTemplate_(ctx, ch.channel_id);
    return true;
  }
  // track wizard
  if (st === "WIZ") {
    const t = trackById_(sess.data.trackId);
    if (!t) { clearSess_(ctx.userId); return true; }
    if (hasMedia_(ctx.msg)) {
      const step = (json_(t.meta, {}).wiz || {}).step;
      if (["file", "demo", "cover"].indexOf(step) >= 0) { wizHandleMedia_(ctx, sess); return true; }
    }
    if (ctx.text) { wizHandleText_(ctx, sess); return true; }
    return true;
  }
  if (st === "WIZ_RELEASE_TIME") {
    const t = trackById_(sess.data.trackId);
    if (!t) { clearSess_(ctx.userId); return true; }
    const when = parseWhen_(ctx.text);
    if (!when) { askCancel("زمان معتبر نیست. مثال: 1405/09/15 20:30 یا +2h"); return true; }
    patch_(T.TRACKS, t.track_id, { release_at: when });
    wizSetStep_(trackById_(t.track_id), "public");
    setSess_(ctx.userId, "WIZ", { trackId: t.track_id });
    showWizardStep_(ctx, t.track_id);
    return true;
  }
  // track edits
  if (st.indexOf("TRACK_EDIT_") === 0) {
    const field = st.slice(11).toLowerCase(), t = trackById_(sess.data.trackId);
    if (!t) { clearSess_(ctx.userId); return true; }
    if (field === "title" && ctx.text.length < 2) { askCancel("عنوان معتبر نیست."); return true; }
    if (field === "duration") {
      const m = en_(ctx.text).match(/^(\d{1,2}):(\d{2})$/);
      if (!m) { askCancel("قالب: mm:ss"); return true; }
      patch_(T.TRACKS, t.track_id, { duration: Number(m[1]) * 60 + Number(m[2]) });
    } else if (field === "code") {
      patch_(T.TRACKS, t.track_id, { code: cleanTag_(ctx.text).slice(0, 20) });
    } else if (field === "desc") {
      patch_(T.TRACKS, t.track_id, { description: /^(ندارد|-)$/i.test(ctx.text) ? "" : trunc_(ctx.text, 2500) });
    } else if (field === "genre") {
      patch_(T.TRACKS, t.track_id, { genre: ctx.text.split(/[,،|]/).map(function (g) { return g.trim(); }).filter(Boolean).slice(0, 3).join(", ") });
    } else if (field === "artists") {
      patch_(T.TRACKS, t.track_id, { artists: trunc_(ctx.text, 240) });
    } else {
      patch_(T.TRACKS, t.track_id, { title: trunc_(ctx.text, 160) });
    }
    clearSess_(ctx.userId);
    toast_(ctx, "ذخیره شد ✅");
    showStudioTrack_(ctx, t.track_id);
    return true;
  }
  if (st === "TRACK_COVER" || st === "TRACK_DEMO" || st === "TRACK_FULL") {
    const t = trackById_(sess.data.trackId);
    if (!t) { clearSess_(ctx.userId); return true; }
    if (st === "TRACK_COVER") {
      const p = photoFromMessage_(ctx.msg);
      if (!p) { askCancel("تصویر کاور را بفرست."); return true; }
      putFile_(t.track_id, "cover", { tg_kind: "photo", file_id: p.file_id, file_unique_id: p.file_unique_id });
      patch_(T.TRACKS, t.track_id, { cover_file_id: p.file_id });
    } else {
      const a = audioFromMessage_(ctx.msg);
      if (!a) { askCancel("فایل صوتی بفرست."); return true; }
      const kind = st === "TRACK_DEMO" ? "demo" : "full";
      putFile_(t.track_id, kind, { tg_kind: a.kind, file_id: a.file_id, file_unique_id: a.file_unique_id, file_name: a.file_name, mime_type: a.mime_type, file_size: a.file_size, duration: a.duration });
      patch_(T.TRACKS, t.track_id, kind === "demo" ? { demo_file_id: a.file_id } : { main_file_id: a.file_id, duration: t.duration || a.duration });
    }
    clearSess_(ctx.userId);
    toast_(ctx, "فایل ذخیره شد ✅");
    showStudioTrack_(ctx, t.track_id);
    return true;
  }
  if (st === "TRACK_SCHEDULE") {
    const t = trackById_(sess.data.trackId);
    if (!t) { clearSess_(ctx.userId); return true; }
    let when = 0;
    if (/^(فوری|now)$/i.test(ctx.text)) when = Date.now();
    else when = parseWhen_(ctx.text);
    if (!when) { askCancel("زمان معتبر نیست."); return true; }
    patch_(T.TRACKS, t.track_id, { release_at: when, status: when > Date.now() ? "scheduled" : "published" });
    clearSess_(ctx.userId);
    if (when > Date.now()) {
      publishTrack_(trackById_(t.track_id), { phase: "coming" });
      toast_(ctx, "زمان‌بندی شد");
    } else {
      publishTrack_(trackById_(t.track_id), { phase: "release" });
      toast_(ctx, "منتشر شد");
    }
    showStudioTrack_(ctx, t.track_id);
    return true;
  }
  // team invite
  if (st === "TEAM_ADD_ID") {
    const r = remixerById_(sess.data.remixerId);
    if (!r || teamRole_(ctx.userId, r.remixer_id) !== "owner") { clearSess_(ctx.userId); return true; }
    let uid = en_(ctx.text).replace(/^@/, "").trim();
    let target = null;
    if (/^\d{5,}$/.test(uid)) target = user_(uid);
    else { const found = rows_(T.USERS).find(function (u) { return String(u.username).toLowerCase() === uid.toLowerCase(); }); target = found || null; }
    if (!target) { askCancel("کاربر پیدا نشد. شناسهٔ عددی یا @username دقیق را بفرست.\n(همکار باید یک بار بات را باز کرده باشد.)"); return true; }
    if (String(target.user_id) === String(r.owner_user_id)) { askCancel("خودت مالک پنل هستی."); return true; }
    const existing = row_(T.STAFF, String(target.user_id) + "|" + r.remixer_id);
    if (existing && bool_(existing.active)) { askCancel("این کاربر قبلاً عضو تیم است."); return true; }
    put_(T.STAFF, { staff_key: String(target.user_id) + "|" + r.remixer_id, user_id: String(target.user_id), remixer_id: r.remixer_id, role: "publisher", active: "true", invited_by: String(ctx.userId), created_at: Date.now(), updated_at: Date.now() });
    notifyUser_(target.user_id, "🎛 به پنل «" + esc_(r.display_name) + "» اضافه شدی (نقش: ناشر).\nاز منوی «🎛 استودیو» وارد شو.", ikb_([[B_("🎛 استودیو", "mode.studio")]]));
    clearSess_(ctx.userId);
    toast_(ctx, "همکار اضافه شد ✅");
    showTeam_(ctx);
    return true;
  }
  // payments & discounts
  if (st === "PAY_REF") {
    if (ctx.text.length < 3) { askCancel("کد پیگیری معتبر نیست."); return true; }
    const r = remixerById_(sess.data.remixerId), p = plan_(sess.data.planId);
    const pay = put_(T.PAYMENTS, {
      payment_id: uid_("PAY"), user_id: String(ctx.userId), remixer_id: r ? r.remixer_id : "", plan_id: p.plan_id,
      amount: Number(p.price) || 0, ref_code: trunc_(ctx.text, 80), receipt_file_id: "", discount_code: "",
      status: "pending", admin_note: "", created_at: Date.now(), reviewed_by: "", reviewed_at: ""
    });
    clearSess_(ctx.userId);
    notifyAdmins_("payment", "💰 درخواست پرداخت جدید\n🎛 " + ((r || {}).display_name || "—") + "\n💼 " + p.name + " · " + fa_(fmtNum_(p.price)) + " " + cfg_("CURRENCY") + "\nکد پیگیری: " + ctx.text);
    R("✅ درخواست پرداخت ثبت شد.\n🎫 کد: <code>" + esc_(pay.payment_id) + "</code>\nپس از تأیید مدیریت، اشتراک فعال می‌شود.", ikb_([[B_("💳 اشتراک", "go:s.sub")], [B_("🏠 خانه", "x:home")]]));
    return true;
  }
  if (st === "DISCOUNT") {
    const ref = row_(T.REFERRALS, en_(ctx.text).trim().toUpperCase());
    if (!ref || !bool_(ref.active) || (ref.expires_at && ms_(ref.expires_at) < Date.now()) || (Number(ref.max_uses) && Number(ref.used_count) >= Number(ref.max_uses))) {
      askCancel("کد تخفیف معتبر نیست."); return true;
    }
    clearSess_(ctx.userId);
    R("🎟 کد «" + esc_(ref.code) + "» پذیرفته شد: " + fa_(ref.discount_percent) + "٪ تخفیف.\nهنگام پرداخت، این کد را به پشتیبانی اعلام کن.", ikb_([[B_("💳 خرید پلن", "go:s.sub")]]));
    return true;
  }
  // campaigns
  if (st === "CAMP_NAME" || st === "CAMP_NAME_SRC") {
    const r = remixerById_(sess.data.remixerId);
    if (!r) { clearSess_(ctx.userId); return true; }
    const code = ("CMP" + rand_(5)).toUpperCase();
    const c = put_(T.CAMPAIGNS, {
      campaign_id: uid_("CP"), remixer_id: r.remixer_id, track_id: String(sess.data.trackId || ""), name: trunc_(ctx.text, 60), code: code,
      channels: JSON.stringify(sess.data.channels || []), start_at: Date.now(), end_at: "",
      status: "active", created_at: Date.now()
    });
    clearSess_(ctx.userId);
    R("🚀 کمپین «" + esc_(c.name) + "» ساخته شد.\n🔗 لینک اختصاصی:\n<code>" + esc_(botLink_("c_" + c.code)) + "</code>\n\nهر ورودی و دانلودِ این لینک، به همین کمپین نسبت داده می‌شود.", ikb_([[B_("🚀 کمپین‌ها", "go:s.camps")], [B_("🏠 خانه", "x:home")]]));
    return true;
  }
  if (st === "AD_TARGET") return false; // handled in handleAdText_
  // platform admin text flows
  if (st.indexOf("C_SET") === 0) {
    if (!hasPerm_(ctx.userId, "settings")) { clearSess_(ctx.userId); return true; }
    const key = sess.data.key;
    setCfg_(key, ctx.text.trim());
    clearSess_(ctx.userId);
    toast_(ctx, "تنظیم شد ✅");
    showControlSettings_(ctx);
    return true;
  }
  if (st === "C_FJ_ADD") {
    if (!hasPerm_(ctx.userId, "settings")) { clearSess_(ctx.userId); return true; }
    const ref = parseChannelRef_(ctx.text);
    if (!ref) { askCancel("آیدی کانال معتبر نیست."); return true; }
    const info = getChat_(ref);
    if (!info) { askCancel("کانال پیدا نشد. ربات باید ادمین باشد."); return true; }
    const rights = botRightsIn_(String(info.id));
    const rid = "MRG_" + String(info.id).replace(/-/g, "");
    put_(T.MEMBERSHIP_RULES, {
      rule_id: rid, scope: "global", remixer_id: "", channel_id: "", chat_id: String(info.id), title: String(info.title || ref),
      invite_link: "", active: "true", sort: rows_(T.MEMBERSHIP_RULES).filter(function (x) { return x.scope === "global"; }).length + 1,
      message: "", special: "false", last_check_at: Date.now(), last_error: rights.ok ? "" : rights.error, created_at: Date.now(), updated_at: Date.now()
    });
    clearSess_(ctx.userId);
    toast_(ctx, rights.ok ? "کانال اضافه شد ✅" : "اضافه شد، اما ربات دسترسی کامل ندارد ⚠️", !rights.ok);
    showControlFj_(ctx);
    return true;
  }
  if (st === "C_MSG_USER") {
    if (!hasPerm_(ctx.userId, "users")) { clearSess_(ctx.userId); return true; }
    const targetId = sess.data.userId;
    const ok = notifyUser_(targetId, "📩 پیام از تیم REX:\n\n" + esc_(ctx.text));
    clearSess_(ctx.userId);
    toast_(ctx, ok ? "پیام ارسال شد ✅" : "ارسال ناموفق", !ok);
    showControlUser_(ctx, targetId);
    return true;
  }
  if (st === "C_TICKET_REPLY") {
    if (!hasPerm_(ctx.userId, "tickets")) { clearSess_(ctx.userId); return true; }
    const t = ticket_(sess.data.ticketId);
    if (!t) { clearSess_(ctx.userId); return true; }
    addTicketMessage_(t.ticket_id, "admin", ctx.userId, ctx.text);
    patch_(T.TICKETS, t.ticket_id, { status: "pending", updated_at: Date.now(), assigned_to: String(ctx.userId) });
    notifyUser_(t.user_id, "🎫 پاسخ پشتیبانی REX (تیکت <code>" + esc_(t.code) + "</code>):\n\n" + esc_(ctx.text), ikb_([[B_("🎫 تیکت‌های من", "sup.mine"), B_("🏠 خانه", "x:home")]]));
    clearSess_(ctx.userId);
    toast_(ctx, "پاسخ ارسال شد ✅");
    showTicket_(ctx, t.ticket_id);
    return true;
  }
  if (st === "C_BADGE") {
    if (!hasPerm_(ctx.userId, "remixers")) { clearSess_(ctx.userId); return true; }
    patch_(T.REMIXERS, sess.data.remixerId, { badge: /^(ندارد|-)$/i.test(ctx.text) ? "" : trunc_(ctx.text, 40), updated_at: Date.now() });
    clearSess_(ctx.userId);
    showControlRemixer_(ctx, sess.data.remixerId);
    return true;
  }
  if (st === "C_REM_MSG") {
    if (!hasPerm_(ctx.userId, "remixers")) { clearSess_(ctx.userId); return true; }
    const r = remixerById_(sess.data.remixerId);
    if (r) { notifyUser_(r.owner_user_id, "📩 پیام از مدیریت REX دربارهٔ پنل «" + esc_(r.display_name) + "»:\n\n" + esc_(ctx.text)); }
    clearSess_(ctx.userId);
    toast_(ctx, "پیام ارسال شد ✅");
    showControlRemixer_(ctx, sess.data.remixerId);
    return true;
  }
  if (st === "C_BC_TEXT") {
    if (!hasPerm_(ctx.userId, "broadcast")) { clearSess_(ctx.userId); return true; }
    setSess_(ctx.userId, "C_BC_CONFIRM", { target: sess.data.target, text: ctx.text });
    R("📢 <b>پیش‌نمایش پیام همگانی</b>\nمخاطب: " + esc_(sess.data.target) + "\nتعداد: " + fa_(broadcastTargets_(sess.data.target).length) + "\n\n<blockquote>" + esc_(trunc_(ctx.text, 600)) + "</blockquote>", ikb_([
      [B_("🚀 ارسال", "c.bcsend"), B_("❌ لغو", "c.home")]
    ]));
    return true;
  }
  if (st === "C_SEC_TITLE") {
    if (!hasPerm_(ctx.userId, "sections")) { clearSess_(ctx.userId); return true; }
    const key = sess.data.key;
    const cur = rows_(T.SECTIONS).find(function (s) { return s.key === key; });
    if (cur) patch_(T.SECTIONS, cur.section_id, { title: trunc_(ctx.text, 40), updated_at: Date.now() });
    clearSess_(ctx.userId);
    toast_(ctx, "عنوان تغییر کرد");
    showControlSections_(ctx);
    return true;
  }
  if (st === "C_PLAN_EDIT") {
    if (!hasPerm_(ctx.userId, "subscriptions")) { clearSess_(ctx.userId); return true; }
    const planId = sess.data.planId, field = sess.data.field;
    const v = en_(ctx.text).replace(/[,،٬\s]/g, "");
    patch_(T.PLANS, planId, { [field]: field === "name" ? trunc_(ctx.text, 40) : (num_(v, 0)), created_at: (row_(T.PLANS, planId) || {}).created_at || Date.now() });
    clearSess_(ctx.userId);
    toast_(ctx, "ذخیره شد ✅");
    showControlPlans_(ctx);
    return true;
  }
  return false;
}

/* ═════════════════════════════ 150 — REX CONTROL dispatcher + admin helpers ═════════════════════════════ */

// ───────────────────────────── REX CONTROL callbacks ─────────────────────────────
function dispatchControl_(ctx, p, data, isBack, head) {
  // "c" = control panel · "x" = legacy dotted admin verbs (x.adnew, x.backup, …) map onto the same switch
  const legacy = head === "x";
  const act = legacy ? String(data || "").split(".")[1] || "" : (p[1] || "");
  if (legacy && act) p = ["c", act].concat(p.slice(1));
  const push = function () { if (!isBack) navPush_(ctx.userId, screen_(ctx.userId) || "c.home"); };
  if (!hasPerm_(ctx.userId, "dashboard")) { toast_(ctx, "دسترسی پنل مدیریت نداری.", true); return; }
  switch (act) {
    case "home": showControlHome_(ctx); return;
    case "users": push(); showControlUsers_(ctx, Number(p[2]) || 0); return;
    case "usersearch": setSess_(ctx.userId, "C_USER_SEARCH", {}); sendMsg_(ctx.chatId, "🔎 شناسه، نام یا آیدی کاربر را بفرست:", cancelKb_()); return;
    case "user": push(); showControlUser_(ctx, p[2]); return;
    case "ublock": {
      const u = user_(p[2]);
      if (!u) return;
      const blocked = String(u.status) === "blocked";
      patch_(T.USERS, u.user_id, { status: blocked ? "active" : "blocked", blocked_reason: blocked ? "" : "blocked by admin" });
      logAdmin_(ctx.userId, blocked ? "unblock_user" : "block_user", u.user_id);
      toast_(ctx, blocked ? "رفع مسدودی شد" : "مسدود شد");
      if (!blocked) notifyUser_(u.user_id, "⛔️ حساب شما توسط مدیریت مسدود شد.");
      showControlUser_(ctx, u.user_id);
      return;
    }
    case "uspecial": {
      const u = user_(p[2]);
      if (!u) return;
      patch_(T.USERS, u.user_id, { special_access: bool_(u.special_access) ? "false" : "true" });
      toast_(ctx, bool_(u.special_access) ? "دسترسی ویژه داده شد" : "دسترسی ویژه برداشته شد");
      showControlUser_(ctx, u.user_id);
      return;
    }
    case "umessage": setSess_(ctx.userId, "C_MSG_USER", { userId: p[2] }); sendMsg_(ctx.chatId, "💬 پیامی که برای کاربر " + esc_("`" + p[2] + "`") + " فرستاده می‌شود:", cancelKb_()); return;
    case "udls": {
      const list = myDownloads_(p[2], 20);
      render_(ctx, "📥 <b>تاریخچهٔ دریافت</b>\n" + (list.length ? list.map(function (x) { return "• " + esc_(trunc_(x.track.title, 40)) + " · " + relTime_(x.at); }).join("\n") : "—"), ikb_([[B_("⬅️ کاربر", "go:c.user:" + p[2])]]));
      return;
    }
    case "ufollows": {
      const list = followedRemixers_(p[2]);
      render_(ctx, "🎛 <b>دنبال‌شده‌ها</b>\n" + (list.length ? list.map(function (r) { return "• " + esc_(r.display_name); }).join("\n") : "—"), ikb_([[B_("⬅️ کاربر", "go:c.user:" + p[2])]]));
      return;
    }
    case "remixers": push(); showControlRemixers_(ctx, Number(p[2]) || 0); return;
    case "rem": push(); showControlRemixer_(ctx, p[2]); return;
    case "remverify": {
      const r = remixerById_(p[2]);
      if (!r) return;
      patch_(T.REMIXERS, r.remixer_id, { verified: bool_(r.verified) ? "false" : "true", updated_at: Date.now() });
      if (!bool_(r.verified)) { notifyRemixer_(r.remixer_id, "verify", "✅ پنل «" + esc_(r.display_name) + "» تأیید شد. نشان تأیید فعال شد."); logAdmin_(ctx.userId, "remixer_verify", r.remixer_id); }
      toast_(ctx, bool_(r.verified) ? "نشان حذف شد" : "تأیید شد ✅");
      showControlRemixer_(ctx, r.remixer_id);
      return;
    }
    case "remsuspend": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const nxt = r.status === "active" ? "suspended" : "active";
      patch_(T.REMIXERS, r.remixer_id, { status: nxt, updated_at: Date.now() });
      logAdmin_(ctx.userId, "remixer_" + nxt, r.remixer_id);
      notifyRemixer_(r.remixer_id, "status", nxt === "suspended" ? "⛔️ پنل «" + esc_(r.display_name) + "» توسط مدیریت تعلیق شد." : "✅ پنل «" + esc_(r.display_name) + "» فعال شد.");
      toast_(ctx, nxt === "suspended" ? "تعلیق شد" : "فعال شد");
      showControlRemixer_(ctx, r.remixer_id);
      return;
    }
    case "remplan": {
      const plans = rows_(T.PLANS);
      render_(ctx, "💼 پلن جدید برای پنل:", ikb_(plans.map(function (pl) { return [B_(pl.name + " (" + fa_(pl.days || 0) + " روز)", "c.remplanset:" + p[2] + ":" + pl.plan_id)]; }).concat([[B_("⬅️ پنل", "go:c.rem:" + p[2])]])));
      return;
    }
    case "remplanset": {
      const r = remixerById_(p[2]), pl = plan_(p[3]);
      if (!r || !pl) return;
      const exp = pl.plan_id === "FREE" ? "" : Date.now() + (Number(pl.days) || 30) * 86400000;
      patch_(T.REMIXERS, r.remixer_id, { plan_id: pl.plan_id, plan_expires_at: exp, updated_at: Date.now() });
      logAdmin_(ctx.userId, "plan_change", r.remixer_id, { plan: pl.plan_id });
      notifyRemixer_(r.remixer_id, "plan", "💼 پلن پنل «" + esc_(r.display_name) + "» به «" + esc_(pl.name) + "» تغییر کرد" + (exp ? " (تا " + fmtDate_(exp, false) + ")" : "") + ".");
      toast_(ctx, "پلن تغییر کرد");
      showControlRemixer_(ctx, r.remixer_id);
      return;
    }
    case "rembadge": setSess_(ctx.userId, "C_BADGE", { remixerId: p[2] }); sendMsg_(ctx.chatId, "🏅 نشان پنل را بفرست (مثلاً «ریمیکسر برگزیده»):", cancelKb_()); return;
    case "remtracks": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const list = tracksOfRemixer_(r.remixer_id);
      const pg = paginate_(list, Number(p[3]) || 0, 8);
      render_(ctx, "🎵 <b>آثار " + esc_(r.display_name) + "</b> (" + fa_(list.length) + ")", ikb_(pg.items.map(function (t) { return [B_(statusIcon_(t.status) + " " + trunc_(t.title || t.track_id, 32), "c.track:" + t.track_id)]; })
        .concat([pageRow_("c.remtracks:" + p[2], pg.page, pg.total), [B_("⬅️ پنل", "go:c.rem:" + p[2])]])));
      return;
    }
    case "remchs": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const chs = channelsOf_(r.remixer_id);
      render_(ctx, "📡 <b>کانال‌های " + esc_(r.display_name) + "</b>\n" + (chs.length ? chs.map(function (c) {
        return "• " + esc_(c.title || channelLabel_(c)) + " " + (c.status === "active" ? "🟢" : "🔴") + "\n  " + esc_(usageLine_(c).replace(/\n/g, " · "));
      }).join("\n") : "—"), ikb_([[B_("⬅️ پنل", "go:c.rem:" + p[2])]]));
      return;
    }
    case "remteam": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const list = teamList_(r.remixer_id);
      render_(ctx, "👥 <b>مدیران حساب " + esc_(r.display_name) + "</b>\n👑 مالک: <code>" + esc_(r.owner_user_id) + "</code>\n" +
        list.filter(function (s) { return String(s.user_id) !== String(r.owner_user_id); }).map(function (s) { return "• " + esc_(displayName_(user_(s.user_id))) + " · " + esc_(TEAM_LABELS[s.role] || s.role); }).join("\n"), ikb_([[B_("⬅️ پنل", "go:c.rem:" + p[2])]]));
      return;
    }
    case "remmsg": setSess_(ctx.userId, "C_REM_MSG", { remixerId: p[2] }); sendMsg_(ctx.chatId, "💬 پیام به مالک پنل:", cancelKb_()); return;
    case "remnew": setSess_(ctx.userId, "C_REM_NEW", {}); sendMsg_(ctx.chatId, "➕ ایجاد پنل برای یک کاربر\nشناسهٔ عددی مالک را بفرست (کاربر باید یک بار بات را باز کرده باشد):", cancelKb_()); return;
    case "archive": push(); showControlArchive_(ctx, Number(p[2]) || 0); return;
    case "tnew": startAdminUpload_(ctx); return;
    case "track": push(); showControlTrack_(ctx, p[2]); return;
    case "tfeature": {
      const t = trackById_(p[2]);
      if (!t) return;
      const rows = Object.keys(FEATURED_TYPES).map(function (k) { return [B_((t.featured === k ? "✅ " : "") + FEATURED_TYPES[k], "c.feat:" + t.track_id + ":" + k)]; });
      rows.push([B_("⬅️ اثر", "go:c.track:" + t.track_id)]);
      render_(ctx, "👑 <b>منتخب REX</b>\nاثر: " + esc_(trunc_(t.title, 50)) + "\nنوع انتخاب را مشخص کن:", ikb_(rows));
      return;
    }
    case "feat": {
      const t = trackById_(p[2]);
      if (!t) return;
      patch_(T.TRACKS, t.track_id, { featured: p[3], updated_at: Date.now() });
      logAdmin_(ctx.userId, "feature", t.track_id, { type: p[3] });
      if (p[3] !== "none") {
        notifyRemixer_(t.remixer_id, "pick", "👑 اثر «" + trunc_(t.title, 60) + "» به‌عنوان «" + FEATURED_TYPES[p[3]] + "» انتخاب شد.");
      }
      toast_(ctx, p[3] === "none" ? "از منتخب‌ها خارج شد" : "ثبت شد 👑");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tpin": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { pinned: bool_(t.pinned) ? "false" : "true" });
      toast_(ctx, bool_(t.pinned) ? "از پین خارج شد" : "پین شد 📌");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tpublic": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { is_public: bool_(t.is_public) ? "false" : "true" });
      poolFresh_();
      toast_(ctx, bool_(t.is_public) ? "از آرشیو عمومی خارج شد" : "به آرشیو عمومی اضافه شد");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tpremiere": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { premiere: bool_(t.premiere) ? "false" : "true" });
      toast_(ctx, "به‌روز شد");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tedit": {
      const t = trackById_(p[2]);
      if (!t) return;
      setSess_(ctx.userId, "C_TRACK_EDIT", { trackId: t.track_id });
      render_(ctx, "✏️ ویرایش اثر — کدام مورد؟", ikb_([
        [B_("عنوان", "c.te:title:" + t.track_id), B_("آرتیست", "c.te:artists:" + t.track_id)],
        [B_("همه‌کاره (یک خط)", "c.te:all:" + t.track_id), B_("توضیحات", "c.te:desc:" + t.track_id)],
        [B_("⬅️ اثر", "go:c.track:" + t.track_id)]
      ]));
      return;
    }
    case "te": {
      setSess_(ctx.userId, "C_TRACK_EDIT_" + String(p[2]).toUpperCase(), { trackId: p[3] });
      const pr = { title: "عنوان جدید:", artists: "آرتیست‌های جدید:", desc: "توضیحات جدید:", all: "یک خط به این قالب بفرست:\nعنوان | آرتیست | ژانر | توضیحات" };
      sendMsg_(ctx.chatId, pr[p[2]] || "مقدار جدید:", cancelKb_());
      return;
    }
    case "tstats": {
      const t = trackById_(p[2]);
      if (!t) return;
      const s = trackStats_(t), w = trackStats_(t, 7);
      render_(ctx, "📊 <b>آمار " + esc_(trunc_(t.title, 40)) + "</b>\n\nکل:\n▶️ " + fa_(s.plays) + " · ⬇️ " + fa_(s.downloads) + " · 👁 " + fa_(s.views) + " · ❤️ " + fa_(s.likes) + " · 🔗 " + fa_(s.shares) +
        "\n\n۷ روز:\n▶️ " + fa_(w.plays) + " · ⬇️ " + fa_(w.downloads) + " · 👁 " + fa_(w.views) + "\n\n📈 امتیاز ترند: " + fa_(Math.round(trendScore_(t))) +
        "\n👣 ورودی: " + fa_(count_(t, "entries")) + " · 📊 تبدیل: " + conversionLine_(count_(t, "entries"), count_(t, "downloads")), ikb_([[B_("⬅️ اثر", "go:c.track:" + p[2])]]));
      return;
    }
    case "trepublish": {
      const t = trackById_(p[2]);
      if (!t) return;
      patch_(T.TRACKS, t.track_id, { status: "published", release_at: Date.now() });
      const res = publishTrack_(trackById_(t.track_id), { phase: "release" });
      toast_(ctx, res.ok ? "انتشار دوباره انجام شد ✅" : "با خطا مواجه شد", !res.ok);
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tstop": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { status: "stopped" });
      logAdmin_(ctx.userId, "track_stop", t.track_id);
      toast_(ctx, "متوقف شد");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tdel": {
      const t = trackById_(p[2]);
      if (!t) return;
      render_(ctx, "🗑 «" + esc_(trunc_(t.title, 40)) + "» بایگانی/حذف شود؟\n(پست‌های کانال دست نمی‌خورند)", ikb_([
        [B_("🗄 بایگانی", "c.tdelok:" + t.track_id + ":arch"), B_("🗑 حذف کامل", "c.tdelok:" + t.track_id + ":del")],
        [B_("❌ انصراف", "go:c.track:" + t.track_id)]
      ]));
      return;
    }
    case "tdelok": {
      const t = trackById_(p[2]), mode = p[3];
      patch_(T.TRACKS, t.track_id, mode === "arch" ? { status: "archived", is_public: "false" } : { status: "deleted", is_public: "false", deleted_at: Date.now() });
      if (mode === "del") unpublishTrack_(trackById_(t.track_id));
      poolFresh_();
      logAdmin_(ctx.userId, "track_" + mode, t.track_id);
      toast_(ctx, "انجام شد");
      showControlArchive_(ctx, 0);
      return;
    }
    case "sections": push(); showControlSections_(ctx); return;
    case "sec": showSectionEditor_(ctx, p[2]); return;
    case "sec-toggle": {
      const sec = sectionRow_(p[2]);
      patch_(T.SECTIONS, sec.section_id, { enabled: bool_(sec.enabled) ? "false" : "true", updated_at: Date.now() });
      showSectionEditor_(ctx, p[2]);
      return;
    }
    case "sec-plus": case "sec-minus": {
      const sec = sectionRow_(p[2]);
      const n = clamp_((Number(sec.limit) || 6) + (act === "sec-plus" ? 2 : -2), 2, 20);
      patch_(T.SECTIONS, sec.section_id, { limit: n, updated_at: Date.now() });
      showSectionEditor_(ctx, p[2]);
      return;
    }
    case "sec-title": setSess_(ctx.userId, "C_SEC_TITLE", { key: p[2] }); sendMsg_(ctx.chatId, "عنوان جدید بخش:", cancelKb_()); return;
    case "releases": push(); showControlReleases_(ctx, Number(p[2]) || 0); return;
    case "retry": retryFailedReleases_(20); toast_(ctx, "تلاش مجدد انجام شد"); showControlReleases_(ctx, 0); return;
    case "runqueue": { const n = publishQueueJob(); toast_(ctx, "صف اجرا شد (" + fa_(n) + " پست)"); showControlReleases_(ctx, 0); return; }
    case "trends": push(); showControlTrends_(ctx); return;
    case "picks": push(); showControlPicks_(ctx); return;
    case "revenue": push(); showControlRevenue_(ctx); return;
    case "subs": push(); showControlSubs_(ctx, Number(p[2]) || 0); return;
    case "pays": showPaymentsList_(ctx, p[2] || "all"); return;
    case "pay": showPayment_(ctx, p[2]); return;
    case "payok": case "payno": reviewPayment_(ctx, p[2], act === "payok"); return;
    case "plans": push(); showControlPlans_(ctx); return;
    case "plan": showPlanEditor_(ctx, p[2]); return;
    case "plan-edit": setSess_(ctx.userId, "C_PLAN_EDIT", { planId: p[2], field: p[3] }); sendMsg_(ctx.chatId, "مقدار جدید را بفرست:", cancelKb_()); return;
    case "refs": showReferrals_(ctx); return;
    case "refnew": {
      const code = rand_(7).toUpperCase();
      put_(T.REFERRALS, { code: code, owner_user_id: String(ctx.userId), kind: "discount", discount_percent: 10, max_uses: 0, used_count: 0, active: "true", expires_at: "", created_at: Date.now() });
      toast_(ctx, "کد ساخته شد: " + code);
      showReferrals_(ctx);
      return;
    }
    case "ads": push(); showControlAds_(ctx); return;
    case "adnew": setSess_(ctx.userId, "C_AD_TEXT", {}); sendMsg_(ctx.chatId, "📢 آگهی جدید:\nیک خط با قالب زیر بفرست:\n<code>عنوان | متن | مبلغ | روزهای نمایش</code>", cancelKb_()); return;
    case "ad": showAdEditor_(ctx, p[2]); return;
    case "ad-toggle": {
      const a = row_(T.ADS, p[2]);
      patch_(T.ADS, a.ad_id, { status: a.status === "active" ? "paused" : "active" });
      showAdEditor_(ctx, p[2]);
      return;
    }
    case "ad-pay": {
      const a = row_(T.ADS, p[2]);
      patch_(T.ADS, a.ad_id, { payment_status: a.payment_status === "paid" ? "unpaid" : "paid" });
      showAdEditor_(ctx, p[2]);
      return;
    }
    case "tickets": push(); showControlTickets_(ctx, p[2] || "open"); return;
    case "ticket": push(); showTicket_(ctx, p[2]); return;
    case "treply": setSess_(ctx.userId, "C_TICKET_REPLY", { ticketId: p[2] }); sendMsg_(ctx.chatId, "💬 پاسخ خود را بنویس:", cancelKb_()); return;
    case "tassign": {
      const staffs = staffList_().filter(function (s) { return bool_(s.active); });
      const rows = staffs.map(function (s) { return [B_(ROLE_LABELS[s.role] || s.role, "c.tassignset:" + p[2] + ":" + s.user_id)]; });
      rows.push([B_("⬅️ تیکت", "go:c.ticket:" + p[2])]);
      render_(ctx, "🔀 ارجاع تیکت به:", ikb_(rows));
      return;
    }
    case "tassignset": {
      patch_(T.TICKETS, p[2], { assigned_to: p[3], updated_at: Date.now() });
      const t = ticket_(p[2]);
      notifyUser_(p[3], "🎫 تیکت <code>" + esc_(t.code) + "</code> به تو ارجاع داده شد.");
      toast_(ctx, "ارجاع شد");
      showTicket_(ctx, p[2]);
      return;
    }
    case "tpriority": {
      const t = ticket_(p[2]);
      patch_(T.TICKETS, t.ticket_id, { priority: t.priority === "high" ? "normal" : "high", updated_at: Date.now() });
      showTicket_(ctx, t.ticket_id);
      return;
    }
    case "tclose": {
      const t = ticket_(p[2]);
      patch_(T.TICKETS, t.ticket_id, { status: "closed", closed_at: Date.now(), updated_at: Date.now(), resolution: "بسته شد توسط " + displayName_(user_(ctx.userId)) });
      notifyUser_(t.user_id, "✅ تیکت <code>" + esc_(t.code) + "</code> بسته شد.\nاگر مشکل ادامه دارد، تیکت جدیدی باز کن.", ikb_([[B_("🎫 تیکت‌ها", "sup.mine")]]));
      toast_(ctx, "تیکت بسته شد");
      showControlTickets_(ctx, "open");
      return;
    }
    case "suggestions": push(); showControlSuggestions_(ctx); return;
    case "suggok": {
      patch_(T.SUGGESTIONS, p[2], { status: "done", reviewed_by: String(ctx.userId) });
      showControlSuggestions_(ctx);
      return;
    }
    case "reports": push(); showControlReports_(ctx); return;
    case "report": {
      const rep = row_(T.REPORTS, p[2]);
      if (!rep) return;
      const t = trackById_(rep.target_id);
      render_(ctx, "🚩 <b>گزارش</b>\nنوع: " + esc_(REPORT_KINDS[rep.kind] || rep.kind) + "\nاثر: " + esc_(t ? t.title : rep.target_id) +
        (rep.text ? "\n📝 " + esc_(rep.text) : "") + "\n👤 " + esc_(displayName_(user_(rep.user_id))) + "\n🕐 " + fmtDate_(rep.created_at), ikb_([
        [B_("✅ رسیدگی شد", "c.repclose:" + rep.report_id + ":ok"), B_("❌ رد گزارش", "c.repclose:" + rep.report_id + ":no")],
        [B_("🎵 اثر", "c.track:" + rep.target_id)],
        [B_("⬅️ گزارش‌ها", "go:c.reports")]
      ]));
      return;
    }
    case "repclose": {
      const rep = row_(T.REPORTS, p[2]);
      if (!rep) return;
      patch_(T.REPORTS, rep.report_id, { status: "resolved", resolution: p[3] === "ok" ? "رسیدگی شد" : "رد شد", resolved_by: String(ctx.userId), resolved_at: Date.now() });
      if (p[3] === "ok") {
        const t = trackById_(rep.target_id);
        if (t) patch_(T.TRACKS, t.track_id, { status: "stopped" });
      }
      notifyUser_(rep.user_id, "🚩 گزارش شما بررسی شد و نتیجه ثبت گردید. ممنون از همکاریت.");
      toast_(ctx, "ثبت شد");
      showControlReports_(ctx);
      return;
    }
    case "staff": showStaffEditor_(ctx, p[2]); return;
    case "staffadd": showStaffAdd_(ctx); return;
    case "staff-new": setSess_(ctx.userId, "C_STAFF_ADD", { role: p[2] || "support_admin" }); sendMsg_(ctx.chatId, "شناسهٔ عددی مدیر جدید را بفرست:", cancelKb_()); return;
    case "staff-perm": {
      const s = staff_(p[2]);
      if (!s) return;
      patch_(T.STAFF, s.staff_key, { active: bool_(s.active) ? "false" : "true", updated_at: Date.now() });
      showStaffEditor_(ctx, p[2]);
      return;
    }
    case "settings": push(); showControlSettings_(ctx); return;
    case "set": setSess_(ctx.userId, "C_SET", { key: p[2] }); sendMsg_(ctx.chatId, "✏️ مقدار جدید برای <code>" + esc_(p[2]) + "</code>:\nمقدار فعلی: " + esc_(trunc_(cfg_(p[2]), 100)), cancelKb_()); return;
    case "maint": showControlMaint_(ctx); return;
    case "cleanup": maintenanceJob_(); toast_(ctx, "نظافت انجام شد 🧽"); showControlMaint_(ctx); return;
    case "backup": { const url = makeBackup_(); toast_(ctx, url ? "بکاپ ساخته شد" : "بکاپ ناموفق", !url); showControlMaint_(ctx); return; }
    case "maint-toggle": setCfg_("MAINTENANCE_MODE", cfgBool_("MAINTENANCE_MODE") ? "false" : "true"); showControlMaint_(ctx); return;
    case "testerror": logError_("manual_test", new Error("تست گزارش خطا توسط مدیر"), { by: ctx.userId }); toast_(ctx, "ثبت شد؛ در ErrorLog ببین."); return;
    case "fj": push(); showControlFj_(ctx); return;
    case "fjadd": setSess_(ctx.userId, "C_FJ_ADD", {}); sendMsg_(ctx.chatId, "آیدی یا لینک کانال سراسری را بفرست (ربات باید ادمین باشد):", cancelKb_()); return;
    case "fjtoggle": setCfg_("FJ_ENABLED", cfgBool_("FJ_ENABLED") ? "false" : "true"); showControlFj_(ctx); return;
    case "fjtext": setSess_(ctx.userId, "C_SET", { key: "FORCE_JOIN_TEXT" }); sendMsg_(ctx.chatId, "متن پیام عضویت اجباری:", cancelKb_()); return;
    case "fjrule": {
      const rule = row_(T.MEMBERSHIP_RULES, p[2]);
      if (!rule) return;
      render_(ctx, "🔐 " + esc_(rule.title || rule.chat_id) + "\n<code>" + esc_(rule.chat_id) + "</code>\nوضعیت: " + (bool_(rule.active) ? "🟢" : "⚪️") + (rule.last_error ? "\n⚠️ " + esc_(rule.last_error) : ""), ikb_([
        [B_(bool_(rule.active) ? "⚪️ غیرفعال" : "🟢 فعال", "c.fjruletoggle:" + rule.rule_id)],
        [B_("🧪 تست دسترسی ربات", "c.fjruletest:" + rule.rule_id)],
        [B_("🗑 حذف کانال", "c.fjruledel:" + rule.rule_id)],
        [B_("⬅️ عضویت سراسری", "go:c.fj")]
      ]));
      return;
    }
    case "fjruletoggle": { const r0 = row_(T.MEMBERSHIP_RULES, p[2]); patch_(T.MEMBERSHIP_RULES, r0.rule_id, { active: bool_(r0.active) ? "false" : "true" }); showControlFj_(ctx); return; }
    case "fjruletest": {
      const r0 = row_(T.MEMBERSHIP_RULES, p[2]);
      const info = getChat_(r0.chat_id), me = getMember_(r0.chat_id, botId_() || 0);
      render_(ctx, "🧪 <b>تست کانال</b>\n" + (info ? "✅ کانال: " + esc_(info.title) : "❌ کانال در دسترس نیست") + "\n" + (me.ok ? "✅ وضعیت ربات: " + esc_(me.result.status) : "❌ ربات ادمین نیست: " + esc_(me.description || "")), ikb_([[B_("⬅️ عضویت سراسری", "go:c.fj")]]));
      return;
    }
    case "fjruledel": { del_(T.MEMBERSHIP_RULES, p[2]); toast_(ctx, "حذف شد"); showControlFj_(ctx); return; }
    case "broadcast": {
      render_(ctx, "📢 <b>پیام همگانی</b>\nمخاطب را انتخاب کن:", ikb_([
        [B_("👥 همه کاربران", "c.bctarget:all"), B_("🎛 ریمیکسرها", "c.bctarget:remixers")],
        [B_("⬅️ تنظیمات", "go:c.settings")]
      ]));
      return;
    }
    case "bctarget": setSess_(ctx.userId, "C_BC_TEXT", { target: p[2] }); sendMsg_(ctx.chatId, "متن پیام همگانی را بفرست:", cancelKb_()); return;
    case "bcsend": {
      const sess = getSess_(ctx.userId);
      if (!sess || !sess.data.text) { toast_(ctx, "متنی برای ارسال نیست.", true); return; }
      const b = createBroadcast_(ctx.userId, sess.data.target, sess.data.text, "");
      clearSess_(ctx.userId);
      broadcastWorker_(10);
      toast_(ctx, "ارسال آغاز شد (" + fa_(b.total) + " مخاطب)");
      showControlHome_(ctx);
      return;
    }
    case "analytics": showAnalytics_(ctx); return;
    case "camps": showControlCampaigns_(ctx); return;
    default: toast_(ctx, "دکمه نامعتبر است.");
  }
}

// ───────────────────────────── helpers used by control ─────────────────────────────
function sectionRow_(key) {
  const list = rows_(T.SECTIONS);
  let sec = list.find(function (s) { return s.key === key; });
  if (!sec) {
    const meta = SECTION_TITLES.find(function (s) { return s[0] === key; }) || [key, "", key];
    sec = put_(T.SECTIONS, { section_id: "SEC_" + key, key: key, title: meta[2], enabled: "true", sort: (SECTION_TITLES.findIndex(function (s) { return s[0] === key; }) + 1), limit: 6, mode: "auto", manual_tracks: "", window_days: "", updated_at: Date.now() });
  }
  return sec;
}
function showSectionEditor_(ctx, key) {
  if (!hasPerm_(ctx.userId, "sections")) return;
  const sec = sectionRow_(key);
  const meta = SECTION_TITLES.find(function (s) { return s[0] === key; }) || [key, "", key];
  render_(ctx, "🧩 <b>بخش «" + esc_(sec.title) + "»</b>\n" + esc_(meta[2]) + "\n\nوضعیت: " + (bool_(sec.enabled) ? "🟢 فعال" : "⚪️ غیرفعال") +
    "\nتعداد نمایش: " + fa_(sec.limit) + "\nحالت: " + (sec.mode === "manual" ? "دستی" : "خودکار") + "\nمحدودکردن آثار گزارش‌شده: خودکار", ikb_([
    [B_(bool_(sec.enabled) ? "⚪️ غیرفعال‌کردن" : "🟢 فعال‌کردن", "c.sec-toggle:" + key)],
    [B_("➖ کمتر", "c.sec-minus:" + key), B_("➕ بیشتر", "c.sec-plus:" + key)],
    [B_("✏️ تغییر عنوان", "c.sec-title:" + key)],
    [B_("⬅️ بخش‌ها", "go:c.sections")]
  ]));
}
function showPaymentsList_(ctx, filter) {
  if (!hasPerm_(ctx.userId, "payments") && !hasPerm_(ctx.userId, "revenue")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  let list = rows_(T.PAYMENTS).slice();
  if (filter === "pending") list = list.filter(function (p) { return p.status === "pending"; });
  list = list.sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); }).slice(0, 30);
  const stL = { pending: "⏳", approved: "✅", rejected: "❌" };
  render_(ctx, "🧾 <b>پرداخت‌ها</b> (" + fa_(list.length) + ")\n\n" + (list.length ? list.map(function (p) {
    return (stL[p.status] || "•") + " " + esc_(p.plan_id) + " · " + fa_(fmtNum_(p.amount)) + " " + esc_(cfg_("CURRENCY")) + "\n  👤 " + esc_(trunc_(displayName_(user_(p.user_id)), 24)) + " · " + relTime_(p.created_at) + (p.ref_code ? " · کد " + esc_(trunc_(p.ref_code, 20)) : "");
  }).join("\n") : "—"), ikb_(list.slice(0, 10).map(function (p) { return [B_((stL[p.status] || "") + " " + trunc_(p.plan_id + " · " + displayName_(user_(p.user_id)), 32), "c.pay:" + p.payment_id)]; })
    .concat([[B_("⏳ در انتظار", "c.pays:pending"), B_("همه", "c.pays:all")], [B_("⬅️ درآمد", "go:c.revenue")]])));
}
function showControlSubs_(ctx, page) {
  if (!hasPerm_(ctx.userId, "payments") && !hasPerm_(ctx.userId, "revenue")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const now = Date.now();
  const list = rows_(T.SUBSCRIPTIONS).filter(function (s) { return s.status === "active" || s.status === "pending"; })
    .sort(function (a, b) { return ms_(b.started_at) - ms_(a.started_at); });
  const pg = paginate_(list, page || 0, 8);
  const lines = pg.items.map(function (s) {
    const u = user_(s.user_id), r = remixerById_(s.remixer_id);
    return "💳 <b>" + esc_(s.plan_id) + "</b> — " + esc_(trunc_(r ? r.display_name : displayName_(u), 28)) +
      (s.remixer_id ? "" : " (فردی)") +
      "\n  📅 " + fmtDate_(s.started_at, false) + " تا " + (s.expires_at ? fmtDate_(s.expires_at, false) : "—") +
      (ms_(s.expires_at) && ms_(s.expires_at) < now ? " · ⏳ منقضی" : " · 🟢 فعال");
  });
  const rows = [];
  const pr = pageRow_("c.subs", pg.page, pg.total);
  if (pr.length) rows.push(pr);
  rows.push([B_("🧾 پرداخت‌ها", "c.pays:pending"), B_("💼 پلن‌ها", "c.plans")]);
  rows.push([B_("⬅️ داشبورد", "c.home")]);
  render_(ctx, "💳 <b>اشتراک‌ها</b> (" + fa_(list.length) + ")\n\n" + (lines.length ? lines.join("\n\n") : "اشتراک فعالی ثبت نشده است."), ikb_(rows));
}
function showPayment_(ctx, id) {
  const p = row_(T.PAYMENTS, id);
  if (!p) return;
  const r = remixerById_(p.remixer_id);
  render_(ctx, "🧾 <b>پرداخت</b>\n👤 " + esc_(displayName_(user_(p.user_id))) + (r ? "\n🎛 " + esc_(r.display_name) : "") +
    "\n💼 " + esc_(p.plan_id) + " · " + fa_(fmtNum_(p.amount)) + " " + esc_(cfg_("CURRENCY")) +
    "\n🔢 کد پیگیری: " + esc_(p.ref_code || "—") + "\n🚦 " + esc_(p.status) + "\n🕐 " + fmtDate_(p.created_at), ikb_([
    [B_("✅ تأیید", "c.payok:" + p.payment_id), B_("❌ رد", "c.payno:" + p.payment_id)],
    [B_(r ? "🎛 پنل ریمیکسر" : "👤 کاربر", r ? "c.rem:" + r.remixer_id : "c.user:" + p.user_id)],
    [B_("⬅️ پرداخت‌ها", "go:c.pays:all")]
  ]));
}
function reviewPayment_(ctx, id, approve) {
  const p = row_(T.PAYMENTS, id);
  if (!p || p.status !== "pending") { toast_(ctx, "این پرداخت قبلاً بررسی شده.", true); return; }
  patch_(T.PAYMENTS, p.payment_id, { status: approve ? "approved" : "rejected", reviewed_by: String(ctx.userId), reviewed_at: Date.now() });
  const plan = plan_(p.plan_id), r = remixerById_(p.remixer_id);
  if (approve && plan && r) {
    const exp = Date.now() + (Number(plan.days) || 30) * 86400000;
    patch_(T.REMIXERS, r.remixer_id, { plan_id: plan.plan_id, plan_expires_at: exp, updated_at: Date.now() });
    put_(T.SUBSCRIPTIONS, { subscription_id: uid_("SB"), remixer_id: r.remixer_id, user_id: String(p.user_id), plan_id: plan.plan_id, status: "active", starts_at: Date.now(), expires_at: exp, granted_by: String(ctx.userId), payment_id: p.payment_id, note: "", created_at: Date.now(), updated_at: Date.now() });
    notifyRemixer_(r.remixer_id, "payment", "✅ پرداخت تأیید شد.\nپلن «" + plan.name + "» برای «" + r.display_name + "» تا " + fmtDate_(exp, false) + " فعال شد.");
  } else if (!approve) {
    notifyUser_(p.user_id, "❌ پرداخت شما تأیید نشد.\nبرای پیگیری از پشتیبانی استفاده کن.", ikb_([[B_("🛠 پشتیبانی", "sup.new")]]));
  }
  logAdmin_(ctx.userId, approve ? "payment_approve" : "payment_reject", p.payment_id, { plan: p.plan_id, amount: p.amount });
  toast_(ctx, approve ? "تأیید شد ✅" : "رد شد");
  showPaymentsList_(ctx, "all");
}
function showPlanEditor_(ctx, planId) {
  const p = plan_(planId);
  if (!p) return;
  render_(ctx, "💳 <b>" + esc_(p.name) + "</b>\n" + (Number(p.price) ? fa_(fmtNum_(p.price)) + " " + esc_(cfg_("CURRENCY")) : "رایگان") +
    "\n📅 " + fa_(p.days) + " روز · 📡 " + fa_(p.max_channels) + " کانال · ⏱ " + fa_(p.max_scheduled) + " زمان‌بندی · 👥 " + fa_(p.max_team) + " همکار" +
    "\n📊 آمار پیشرفته: " + (bool_(p.advanced_stats) ? "✅" : "—") + " · 🚀 کمپین: " + (bool_(p.campaigns) ? "✅" : "—") + " · 🎧 پشتیبانی اولویت‌دار: " + (bool_(p.priority_support) ? "✅" : "—") +
    "\n🚦 " + (bool_(p.active) ? "فعال" : "غیرفعال"), ikb_([
    [B_("✏️ نام", "c.plan-edit:" + planId + ":name"), B_("💰 قیمت", "c.plan-edit:" + planId + ":price")],
    [B_("📅 روز", "c.plan-edit:" + planId + ":days"), B_("📡 کانال", "c.plan-edit:" + planId + ":max_channels")],
    [B_("⏱ زمان‌بندی", "c.plan-edit:" + planId + ":max_scheduled"), B_("👥 همکار", "c.plan-edit:" + planId + ":max_team")],
    [B_("⬅️ پلن‌ها", "go:c.plans")]
  ]));
}
function showReferrals_(ctx) {
  const list = rows_(T.REFERRALS);
  render_(ctx, "🎟 <b>کدهای تخفیف / دعوت</b>\n\n" + (list.length ? list.map(function (r) {
    return "• <code>" + esc_(r.code) + "</code> · " + fa_(r.discount_percent) + "٪ · " + fa_(r.used_count) + "/" + (Number(r.max_uses) ? fa_(r.max_uses) : "∞") + " · " + (bool_(r.active) ? "🟢" : "⚪️");
  }).join("\n") : "کدی ثبت نشده."), ikb_([[B_("➕ کد تخفیف ۱۰٪", "c.refnew")], [B_("⬅️ درآمد", "go:c.revenue")]]));
}
function showAdEditor_(ctx, adId) {
  const a = row_(T.ADS, adId);
  if (!a) return;
  render_(ctx, "📢 <b>" + esc_(a.title) + "</b>\n" + esc_(trunc_(a.text, 300)) +
    "\n\n💰 " + (Number(a.price) ? fa_(fmtNum_(a.price)) : "—") + " · 💳 " + (a.payment_status === "paid" ? "پرداخت‌شده" : "پرداخت‌نشده") +
    "\n🚦 " + esc_(a.status) + " · 👆 " + fa_(a.clicks) + " کلیک · 👣 " + fa_(a.entries) + " ورودی" +
    "\n🔗 " + botLink_("ad_" + a.ad_id), ikb_([
    [B_(a.status === "active" ? "⏸ توقف" : "▶️ فعال‌سازی", "c.ad-toggle:" + a.ad_id)],
    [B_(a.payment_status === "paid" ? "💳 پرداخت‌نشده" : "💳 پرداخت شد", "c.ad-pay:" + a.ad_id)],
    [B_("⬅️ تبلیغات", "go:c.ads")]
  ]));
}
function showStaffAdd_(ctx) {
  if (!isSuperAdmin_(ctx.userId)) { toast_(ctx, "فقط مدیر کل.", true); return; }
  render_(ctx, "🛡 <b>افزودن مدیر</b>\nنقش را انتخاب کن:", ikb_(Object.keys(ROLE_LABELS).map(function (k) { return [B_(ROLE_LABELS[k], "c.staff-new:" + k)]; }).concat([[B_("⬅️ مدیران", "go:c.staff")]])));
}
function showStaffEditor_(ctx, userId) {
  if (!isSuperAdmin_(ctx.userId)) return;
  const s = staff_(userId);
  if (!s) return;
  render_(ctx, "🛡 <b>مدیر</b> " + esc_(displayName_(user_(userId))) + "\nنقش: " + esc_(ROLE_LABELS[s.role] || s.role) + "\nوضعیت: " + (bool_(s.active) ? "🟢 فعال" : "⚪️ غیرفعال") +
    "\n\nدسترسی‌ها: " + esc_((ROLE_PERMS[s.role] || []).map(function (x) { return x === "*" ? "همه" : (PERM_LABELS[x] || x); }).join(" · ")), ikb_([
    [B_(bool_(s.active) ? "⚪️ غیرفعال‌کردن" : "🟢 فعال‌کردن", "c.staff-perm:" + userId)],
    [B_("⬅️ مدیران", "go:c.staff")]
  ]));
}
function showAnalytics_(ctx) {
  if (!hasPerm_(ctx.userId, "dashboard")) return;
  const g7 = statSum_("g", 7, 0), g30 = statSum_("g", 30, 0), prev7 = statSum_("g", 7, 7);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const k = dayKey_(Date.now() - i * 86400000);
    const row = rows_(T.DAILY_STATS).find(function (r) { return r.scope === "g" && r.date === k; });
    days.push(fa_(fmtDate_(Date.now() - i * 86400000, false).slice(5)) + ": " + fa_(row ? Number(row.downloads) || 0 : 0));
  }
  render_(ctx, "📊 <b>گزارش عملکرد</b>\n\n📅 ۷ روز: 👣 " + fa_(g7.entries) + " · ▶️ " + fa_(g7.plays) + " · ⬇️ " + fa_(g7.downloads) + " · 🆕 " + fa_(g7.new_users) +
    "\n📆 ۳۰ روز: 👣 " + fa_(g30.entries) + " · ▶️ " + fa_(g30.plays) + " · ⬇️ " + fa_(g30.downloads) + " · 🆕 " + fa_(g30.new_users) +
    "\n📈 رشد دانلود نسبت به هفتهٔ قبل: " + fa_(prev7.downloads ? Math.round(((g7.downloads - prev7.downloads) / prev7.downloads) * 100) : 0) + "٪" +
    "\n\n⬇️ <b>دانلود روزانه</b>\n" + days.join("\n"), ikb_([[B_("👑 منتخب‌ها", "c.picks"), B_("📈 ترندها", "c.trends")], [B_("⬅️ کنترل", "c.home")]]));
}
function showControlCampaigns_(ctx) {
  const list = rows_(T.CAMPAIGNS);
  render_(ctx, "🚀 <b>کمپین‌ها</b> (" + fa_(list.length) + ")\n" + (list.slice(-10).reverse().map(function (c) {
    const s = statSum_("k:" + c.code + ":", 30, 0);
    return "• " + esc_(trunc_(c.name, 30)) + " · 👣 " + fa_(s.entries) + " · ⬇️ " + fa_(s.downloads);
  }).join("\n") || "—"), ikb_([[B_("⬅️ کنترل", "c.home")]]));
}
// platform upload: a track added by the platform on behalf of a remixer
function startAdminUpload_(ctx) {
  if (!hasPerm_(ctx.userId, "archive")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.REMIXERS).filter(function (r) { return r.status === "active"; }).slice(0, 10);
  if (!list.length) { toast_(ctx, "اول یک ریمیکسر فعال لازم است.", true); return; }
  render_(ctx, "➕ <b>آپلود ریمیکس</b>\nصاحب اثر را انتخاب کن:", ikb_(list.map(function (r) { return [B_("🎛 " + trunc_(r.display_name, 30), "c.upfor:" + r.remixer_id)]; }).concat([[B_("⬅️ آرشیو", "go:c.archive")]])));
}
function campaignChannels_(remixerId) { return channelsOf_(remixerId).filter(function (c) { return c.status === "active"; }); }

/* ═════════════════════════════ 155 — extra text/media flow states ═════════════════════════════ */

// ───────────────────────────── remaining flows (control text states, uploads, campaigns) ─────────────────────────────
// Text states handled here in addition to 145_dispatch's handleFlowInput_ cases.
// They are wired through flowExtra_ so a single dispatcher stays readable.
function flowExtra_(ctx, sess) {
  const st = String(sess.state || ""), text = ctx.text;
  if (st === "C_USER_SEARCH") {
    if (!hasPerm_(ctx.userId, "users")) { clearSess_(ctx.userId); return true; }
    const list = rows_(T.USERS);
    const q = tokens_(text), byId = user_(en_(text).replace(/[^\d]/g, ""));
    let hits = byId ? [byId] : list.filter(function (u) { return score_(tokens_(u.user_id + " " + u.username + " " + u.first_name + " " + u.last_name), q).matched > 0; });
    hits = hits.slice(0, 8);
    clearSess_(ctx.userId);
    render_(ctx, "🔎 " + fa_(hits.length) + " نتیجه:", ikb_(hits.map(function (u) { return [B_("👤 " + trunc_(displayName_(u), 30) + " · " + u.user_id, "c.user:" + u.user_id)]; }).concat([[B_("⬅️ کاربران", "go:c.users")]])));
    return true;
  }
  if (st === "C_STAFF_ADD") {
    if (!isSuperAdmin_(ctx.userId)) { clearSess_(ctx.userId); return true; }
    const id = en_(text).replace(/[^\d]/g, "");
    if (!user_(id)) { sendMsg_(ctx.chatId, "کاربر پیدا نشد. کاربر باید یک بار بات را باز کرده باشد.", cancelKb_()); return true; }
    put_(T.STAFF, { staff_key: id + "|", user_id: id, remixer_id: "", role: sess.data.role, active: "true", invited_by: String(ctx.userId), created_at: Date.now(), updated_at: Date.now() });
    notifyUser_(id, "🛡 دسترسی «" + esc_(ROLE_LABELS[sess.data.role] || sess.data.role) + "» در پنل کنترل REX به تو داده شد.\nاز /admin وارد شو.", ikb_([[B_("🛡 پنل کنترل", "mode.control")]]));
    clearSess_(ctx.userId);
    toast_(ctx, "مدیر اضافه شد ✅");
    showControlStaff_(ctx);
    return true;
  }
  if (st === "C_REM_NEW") {
    if (!hasPerm_(ctx.userId, "remixers")) { clearSess_(ctx.userId); return true; }
    const id = en_(text).replace(/[^\d]/g, "");
    const u = user_(id);
    if (!u) { sendMsg_(ctx.chatId, "کاربر پیدا نشد.", cancelKb_()); return true; }
    if (remixerByOwner_(id)) { sendMsg_(ctx.chatId, "این کاربر قبلاً پنل دارد.", cancelKb_()); return true; }
    const r = put_(T.REMIXERS, {
      remixer_id: uid_("R"), owner_user_id: id, display_name: trunc_(displayName_(u), 60), slug: "", bio: "", photo_file_id: "",
      status: "active", verified: "false", plan_id: "FREE", plan_expires_at: "", badge: "", social: "{}", approved_by: String(ctx.userId),
      approved_at: Date.now(), created_at: Date.now(), updated_at: Date.now(), deleted_at: "", note: "created by platform"
    });
    put_(T.STAFF, { staff_key: id + "|" + r.remixer_id, user_id: id, remixer_id: r.remixer_id, role: "owner", active: "true", invited_by: String(ctx.userId), created_at: Date.now(), updated_at: Date.now() });
    notifyUser_(id, "🎛 پنل ریمیکسر برای تو ساخته شد.\nاز «🎛 استودیو» کانالت را وصل کن.", ikb_([[B_("🎛 استودیو", "mode.studio")]]));
    logAdmin_(ctx.userId, "remixer_create", r.remixer_id, { owner: id });
    clearSess_(ctx.userId);
    showControlRemixer_(ctx, r.remixer_id);
    return true;
  }
  if (st === "C_TRACK_EDIT" || st.indexOf("C_TRACK_EDIT_") === 0) {
    if (!hasPerm_(ctx.userId, "archive")) { clearSess_(ctx.userId); return true; }
    const t = trackById_(sess.data.trackId);
    if (!t) { clearSess_(ctx.userId); return true; }
    const field = st === "C_TRACK_EDIT" ? "all" : st.slice(13).toLowerCase();
    if (field === "all") {
      const parts = text.split(/\s*\|\s*/);
      patch_(T.TRACKS, t.track_id, { title: trunc_(parts[0] || t.title, 160), artists: trunc_(parts[1] || t.artists, 240), genre: trunc_(parts[2] || t.genre, 80), description: trunc_(parts[3] || t.description, 2500), updated_at: Date.now() });
    } else if (field === "title") patch_(T.TRACKS, t.track_id, { title: trunc_(text, 160) });
    else if (field === "artists") patch_(T.TRACKS, t.track_id, { artists: trunc_(text, 240) });
    else if (field === "desc") patch_(T.TRACKS, t.track_id, { description: trunc_(text, 2500) });
    clearSess_(ctx.userId);
    toast_(ctx, "ذخیره شد ✅");
    showControlTrack_(ctx, t.track_id);
    return true;
  }
  if (st === "C_AD_TEXT") {
    if (!hasPerm_(ctx.userId, "ads")) { clearSess_(ctx.userId); return true; }
    const parts = text.split("|").map(function (x) { return x.trim(); });
    if (parts.length < 2) { sendMsg_(ctx.chatId, "قالب: عنوان | متن | مبلغ | روزها", cancelKb_()); return true; }
    const a = put_(T.ADS, {
      ad_id: uid_("AD"), owner_remixer_id: "", title: trunc_(parts[0], 60), text: trunc_(parts[1], 600), media_file_id: "",
      placement: "home", start_param: "ad_" + rand_(5), start_at: Date.now(), end_at: Date.now() + (num_(parts[3], 3) || 3) * 86400000,
      price: num_(parts[2], 0), status: "active", payment_status: "unpaid", clicks: 0, entries: 0, created_at: Date.now()
    });
    clearSess_(ctx.userId);
    toast_(ctx, "آگهی ثبت شد");
    showAdEditor_(ctx, a.ad_id);
    return true;
  }
  if (st === "AD_TARGET") {
    // handled by handleAdText_ (needs media too), safeguard
    return false;
  }
  return false;
}

// Ads submitted by remixers through the "+" inline button are approved by staff here.
function handleAdText_(ctx, sess) {
  const st = String((sess && sess.state) || "");
  if (st !== "AD_TARGET") return false;
  if (!hasMedia_(ctx.msg) && !ctx.text) return true;
  const caption = String(ctx.msg.caption || ctx.text || "").trim();
  if (caption.length < 3) { sendMsg_(ctx.chatId, "متن یا تصویر آگهی را بفرست.", cancelKb_()); return true; }
  const photo = photoFromMessage_(ctx.msg);
  const a = put_(T.ADS, {
    ad_id: uid_("AD"), owner_remixer_id: String((sess.data || {}).remixerId || ""), title: trunc_(caption.split("\n")[0], 60),
    text: trunc_(caption, 600), media_file_id: photo ? photo.file_id : "", placement: "home", start_param: "ad_" + rand_(5),
    start_at: Date.now(), end_at: Date.now() + 7 * 86400000, price: 0, status: "paused", payment_status: "unpaid",
    clicks: 0, entries: 0, created_at: Date.now()
  });
  clearSess_(ctx.userId);
  notifyAdmins_("ad_new", "📢 درخواست آگهی جدید:\n" + trunc_(caption, 200));
  render_(ctx, "✅ درخواست تبلیغ ثبت شد (کد <code>" + esc_(a.ad_id) + "</code>).\nمدیریت پس از تأیید پرداخت، آن را فعال می‌کند.", ikb_([[B_("🎛 استودیو", "s.home")], [B_("🏠 خانه", "x:home")]]));
  return true;
}

// platform upload (track on behalf of a remixer) + reminder that channel post capture exists
function showAdminUploadForm_(ctx, remixerId) {
  const r = remixerById_(remixerId);
  if (!r) return;
  const t = put_(T.TRACKS, {
    track_id: newTrackId_(), remixer_id: r.remixer_id, channel_id: "", title: "", artists: "", remixer_name: r.display_name,
    description: "", genre: "", category_id: "", duration: 0, cover_file_id: "", main_file_id: "", demo_file_id: "",
    status: "draft", is_public: "false", release_at: "", created_at: Date.now(), updated_at: Date.now(), published_at: "",
    code: uniqueCode_(cfg_("TRACK_CODE_PREFIX") || "RX", "code", T.TRACKS), tags: "", source: "platform", source_key: "",
    auto_meta: "{}", plays: 0, downloads: 0, likes: 0, shares: 0, views: 0, entries: 0, featured: "none", pinned: "false",
    premiere: "false", reports: 0, license_note: "", license_file_id: "", deleted_at: "", meta: JSON.stringify({ wiz: { step: "file" } })
  });
  setSess_(ctx.userId, "WIZ", { trackId: t.track_id });
  showWizardStep_(ctx, t.track_id);
}

/* ═════════════════════════════ 160 — MP3 frame parser + automatic demo cut ═════════════════════════════ */

// ───────────────────────────── automatic demo cutting ─────────────────────────────
// A 30-second demo is cut from the actual MP3 (around the hook when possible) and
// shipped to a small staging channel; the returned message/audio file_id is stored in
// TrackFiles so the demo can be re-sent any number of times without re-uploading.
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
// Returns per-frame info for an MP3 byte array: {offset,len,averageEnergy}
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
    // avoid the intro
    startIdx = Math.max(startIdx, frameIndexAt_(frames, 4));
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
// Downloads the full audio of a track, cuts a demo, uploads it and stores file ids.
function autoCutDemo_(trackId, opts) {
  opts = opts || {};
  const t = trackById_(trackId);
  if (!t) return null;
  const full = mainFileOf_(t);
  if (!full) return null;
  const chat = String(opts.chatId || stagingChatId_());
  if (!chat) return null;
  const info = getFile_(full.file_id);
  if (!info || !info.file_path) return null;
  if (Number(info.file_size) > 18 * 1024 * 1024) {
    notifyUser_(chat, "ℹ️ حجم فایل «" + trunc_(t.title, 50) + "» برای ساخت دمو بیش از ۲۰ مگابایت است؛ دموی خودکار ساخته نشد.\nدمو را دستی بفرست.", null);
    return null;
  }
  const blob = downloadFileBlob_(info.file_path);
  if (!blob) return null;
  const cut = buildDemoCut_(blob.getBytes(), Number(t.duration) || Number(full.duration) || 0);
  if (!cut || !cut.bytes.length) return null;
  const uploaded = tgUpload_("sendAudio", {
    chat_id: chat,
    audio: Utilities.newBlob(cut.bytes, "audio/mpeg", "demo_" + t.track_id + ".mp3"),
    caption: "🎧 دموی خودکار «" + trunc_(t.title || "", 40) + "» · " + fa_(cut.seconds) + " ثانیه (از " + fa_(cut.fromSec) + "s)",
    title: "Demo — " + (t.title || ""),
    performer: t.artists || t.remixer_name || "",
    duration: String(cut.seconds)
  });
  if (!uploaded.ok || !uploaded.result || !uploaded.result.audio) return null;
  const a = uploaded.result.audio;
  putFile_(t.track_id, "demo", { tg_kind: "audio", file_id: a.file_id, file_unique_id: a.file_unique_id, file_name: "demo.mp3", mime_type: "audio/mpeg", file_size: a.file_size || cut.bytes.length, duration: cut.seconds });
  patch_(T.TRACKS, t.track_id, { demo_file_id: a.file_id });
  // keep the staging copy tidy
  if (uploaded.result.message_id && !opts.keepMessage) { /* the message doubles as staging storage */ }
  return { fileId: a.file_id, seconds: cut.seconds, fromSec: cut.fromSec };
}
// Called on submit/publish when a demo is missing.
function ensureDemo_(trackId) {
  const t = trackById_(trackId);
  if (!t || demoFileOf_(t)) return demoFileOf_(t);
  if (!cfgBool_("AUTO_CAPTURE_ENABLED")) return null;
  try { autoCutDemo_(trackId); } catch (e) { logError_("ensureDemo_", e); }
  return demoFileOf_(trackById_(trackId));
}

/* ═════════════════════════════ 170 — spreadsheet menu, setup, token, webhook, triggers, backup, health ═════════════════════════════ */

// ───────────────────────────── setup, webhook, triggers, backup ─────────────────────────────
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu("🎛 REX REMIX")
      .addItem("۱) ساخت دیتابیس", "setupProject")
      .addItem("۲) ثبت توکن ربات", "saveBotToken")
      .addItem("🔎 بررسی توکن ربات", "tokenStatus")
      .addSeparator()
      .addItem("اتصال وب‌هوک", "connectWebhook")
      .addItem("بررسی وب‌هوک", "checkWebhook")
      .addItem("قطع وب‌هوک", "disconnectWebhook")
      .addSeparator()
      .addItem("نصب تریگرهای پس‌زمینه", "installAllTriggers")
      .addItem("اجرای صف انتشار الان", "runPublishQueueNow")
      .addItem("نظافت فوری", "runMaintenanceNow")
      .addItem("بکاپ فوری", "runBackupNow")
      .addItem("ساخت دستهٔ ریمیکس نمونه", "seedDemoData")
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
  seedPlans_();
  ensureDefaultCategories_();
  seedSections_();
  ensureGlobalFjRule_();
  [T.EVENTS, T.ADMIN_LOGS, T.ERROR_LOG].forEach(function (n) { try { invalidate_(n); } catch (e) {} });
  styleSheets_();
  SpreadsheetApp.toast("✅ دیتابیس REX ساخته شد. حالا توکن ربات را ثبت و وب‌هوک را وصل کن.", "REX REMIX", 10);
}
function ensureDefaultCategories_() {
  if (rows_(T.CATEGORIES).length) return;
  [["trap", "ترپ"], ["drill", "دریل"], ["lap", "لپ"], ["gang", "گنگ"], ["love", "عاشقانه"],
    ["social", "اجتماعی"], ["mashup", "مشاپ"], ["speedup", "اسپیدآپ"], ["slowed", "اسلود"], ["other", "سایر"]]
    .forEach(function (c, i) { put_(T.CATEGORIES, { category_id: "CAT_" + c[0].toUpperCase(), name: c[1], slug: c[0], kind: "genre", active: "true", sort: i + 1, created_at: Date.now() }); });
}
function seedSections_() {
  SECTION_TITLES.forEach(function (s, i) {
    const key = s[0];
    if (rows_(T.SECTIONS).some(function (x) { return x.key === key; })) return;
    put_(T.SECTIONS, { section_id: "SEC_" + key, key: key, title: s[2], enabled: "true", sort: i + 1, limit: 6, mode: "auto", manual_tracks: "", window_days: "", updated_at: Date.now() });
  });
}
function ensureGlobalFjRule_() {
  const ch = String(cfg_("ANNOUNCEMENT_CHANNEL") || cfg_("SUPPORT_CHANNEL") || "").trim();
  if (!ch) return;
  if (rows_(T.MEMBERSHIP_RULES).some(function (r) { return r.scope === "global"; })) return;
  put_(T.MEMBERSHIP_RULES, {
    rule_id: "MRG_MAIN", scope: "global", remixer_id: "", channel_id: "", chat_id: ch, title: ch, invite_link: "", active: "true",
    sort: 1, message: "", special: "false", last_check_at: "", last_error: "", created_at: Date.now(), updated_at: Date.now()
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
// «۲) ثبت توکن ربات» — the token is validated against the value you just typed
// (not whatever was stored before), then written to Script Properties.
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
      "\n\nقدم بعدی: Deploy به‌صورت Web app با دسترسی Anyone، بعد «اتصال وب‌هوک».");
  } catch (e) {
    ui.alert("❌ " + String((e && e.message) || e));
  }
}
// Same operation from the editor (no spreadsheet UI needed); prints a masked result in the log.
function saveBotTokenFromEditor() {
  try {
    const out = setBotTokenStrict_(Browser.inputBox("REX REMIX — توکن", "توکن BotFather را بچسبان:", Browser.Buttons.OK_CANCEL));
    console.log("✅ BOT_TOKEN ذخیره شد (" + out.storedIn + ") برای @" + out.username + " — " + maskToken_(out.token));
  } catch (e) { console.error("❌ " + String((e && e.message) || e)); }
}
// «🔎 بررسی توکن ربات» — says in plain words whether the stored token really works.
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
// Explains, in plain words, why token operations fail.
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
  const out = tg_("setWebhook", {
    url: finalUrl, max_connections: 40, drop_pending_updates: false,
    allowed_updates: ["message", "callback_query", "channel_post", "edited_channel_post", "my_chat_member"],
    secret_token: sec
  });
  if (out.ok) ui.alert("✅ وب‌هوک وصل شد.\nحالا داخل ربات /start را بزن.");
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
  const wanted = { publishQueueJob: "min", notifWorkerJob: "min5", broadcastJob: "min10", reminderJob: "hour",
    maintenanceJob: "day4", weeklyDigestJob: "mon" };
  existing.forEach(function (t) { if (wanted[t.getHandlerFunction()]) { try { ScriptApp.deleteTrigger(t); } catch (e) {} } });
  ScriptApp.newTrigger("publishQueueJob").timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger("notifWorkerJob").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("broadcastJob").timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger("reminderJob").timeBased().everyHours(1).create();
  ScriptApp.newTrigger("maintenanceJob").timeBased().everyDays(1).atHour(4).create();
  ScriptApp.newTrigger("weeklyDigestJob").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(10).create();
  try { ScriptApp.newTrigger("installAllTriggers").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create(); } catch (e) {}
  SpreadsheetApp.toast("✅ تریگرها نصب شدند.", "REX REMIX", 8);
}
function runPublishQueueNow() { const n = publishQueueJob(); SpreadsheetApp.toast("صف انتشار اجرا شد: " + n + " پست", "REX REMIX", 6); }
function runMaintenanceNow() { maintenanceJob_(); notifWorker_(40); SpreadsheetApp.toast("نظافت انجام شد.", "REX REMIX", 6); }
function runBackupNow() { const u = makeBackup_(); SpreadsheetApp.toast(u ? "بکاپ ساخته شد: " + u : "بکاپ ناموفق", "REX REMIX", 8); }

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
// One sample track so a fresh install has something to show.
function seedDemoData() {
  ensureSheets_();
  if (rows_(T.TRACKS).length) { SpreadsheetApp.toast("داده وجود دارد؛ نمونه ساخته نشد.", "REX REMIX", 6); return; }
  const now = Date.now();
  const r = put_(T.REMIXERS, {
    remixer_id: uid_("R"), owner_user_id: allAdminIds_()[0] || "", display_name: "REX Demo Remixer", slug: "rex_demo",
    bio: "پنل نمونه برای تست REX.", photo_file_id: "", status: "active", verified: "true", plan_id: "PRO",
    plan_expires_at: now + 30 * 86400000, badge: "پنل نمونه", social: "{}", approved_by: "setup", approved_at: now,
    created_at: now, updated_at: now, deleted_at: "", note: "seed"
  });
  [["Toxic Remix", "Big Sad 1900", "Trap"], ["Night Drive", "ELIO", "Drill"], ["Lifeline Remix", "ericdoa", "Hip-Hop"]].forEach(function (s, i) {
    put_(T.TRACKS, {
      track_id: newTrackId_(), remixer_id: r.remixer_id, channel_id: "", title: s[0], artists: s[1], remixer_name: r.display_name,
      description: "نمونهٔ ریمیکس برای تست صفحهٔ عمومی.", genre: s[2], category_id: "", duration: 185, cover_file_id: "",
      main_file_id: "", demo_file_id: "", status: "published", is_public: "true", release_at: now - i * 86400000,
      created_at: now - i * 86400000, updated_at: now, published_at: now - i * 86400000,
      code: uniqueCode_("RX", "code", T.TRACKS), tags: "Remix,REXDemo", source: "seed", source_key: "",
      auto_meta: "{}", plays: 120 - i * 30, downloads: 45 - i * 10, likes: 12, shares: 3, views: 200, entries: 30,
      featured: i === 0 ? "week" : "none", pinned: "false", premiere: "false", reports: 0, license_note: "", license_file_id: "",
      deleted_at: "", meta: "{}"
    });
  });
  SpreadsheetApp.toast("✅ پنل و سه ریمیکس نمونه ساخته شد. (فایل‌ها را بعداً جایگزین کن.)", "REX REMIX", 8);
}
// web app probe used by tests/tools
function healthCheck() {
  const out = { version: APP.VERSION, sheets: {}, bot: "", webhook: "" };
  Object.keys(SCHEMA).forEach(function (n) { try { out.sheets[n] = sheet_(n).getLastRow(); } catch (e) { out.sheets[n] = "ERR"; } });
  const me = tg_("getMe", {});
  out.bot = me.ok ? "@" + me.result.username : "no token";
  const wh = tg_("getWebhookInfo", {});
  out.webhook = wh.ok ? (wh.result.url ? "set" : "not set") : "?";
  return out;
}
