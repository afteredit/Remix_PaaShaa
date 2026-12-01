/**
 * REX REMIX — One Bot. Every Remixer. One Remix Universe.
 * Central Telegram bot on Google Apps Script + Google Sheets.
 *
 * Layout of this project (all files share one Apps Script global scope):
 *   00_config   constants, sheet schemas, default settings, roles, templates
 *   10_util     text/date/id/crypto helpers
 *   20_db       Google Sheets data layer (key lookups, upserts, counters)
 *   30_telegram Telegram Bot API wrapper + keyboards + rendering
 *   40_session  per-user session / navigation state
 *   50_auth     users, platform staff, remixer team roles, plans
 *   60_forcejoin  multi-layer forced membership (global + per remixer)
 *   70_models   domain helpers (tracks, channels, stats, ranking, search)
 *   80_discover REX DISCOVER — public listener experience
 *   90_studio   REX STUDIO — remixer panel
 *   100_control REX CONTROL — platform admin panel
 *   110_publish publish engine (coming soon, release, queue, channel posts)
 *   120_notify  notifications, reminders, broadcasts
 *   130_support tickets, reports, suggestions
 *   140_webhook doPost/doGet, update routing, deep links
 *   150_setup   setupProject, webhook, triggers, workers, cleanup, backup
 *   160_preview automatic demo (preview) cutting for MP3 files
 *
 * Every function ending with "_" is internal. User-facing text is Persian.
 */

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
