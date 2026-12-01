// ───────────────────────────── setup, webhook, triggers, backup ─────────────────────────────
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu("🎛 REX REMIX")
      .addItem("۱) ساخت دیتابیس", "setupProject")
      .addItem("۲) ثبت توکن ربات", "saveBotToken")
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
  setScriptProp_("SPREADSHEET_ID", ss.getId());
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
function saveBotToken() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt("توکن BotFather", "توکن ربات @" + cfg_("BOT_USERNAME") + " را وارد کن (فقط در Script Properties ذخیره می‌شود):", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const token = String(r.getResponseText() || "").trim();
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) { ui.alert("فرمت توکن درست نیست."); return; }
  const me = tg_("getMe", {});
  if (!me.ok) { ui.alert("توکن معتبر نیست: " + (me.description || "")); return; }
  setScriptProp_("BOT_TOKEN", token);
  const fresh = tg_("getMe", {});
  if (fresh.ok && fresh.result.username) setCfg_("BOT_USERNAME", String(fresh.result.username));
  ui.alert("✅ توکن ثبت شد: @" + ((fresh.result || {}).username || ""));
}
function connectWebhook() {
  const ui = SpreadsheetApp.getUi();
  if (!botToken_()) { ui.alert("اول توکن را ثبت کن."); return; }
  const r = ui.prompt("اتصال وب‌هوک", "URL وب‌اپ Deployشده که به /exec ختم می‌شود:", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const url = String(r.getResponseText() || "").trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url)) { ui.alert("URL باید با /exec تمام شود."); return; }
  setScriptProp_("WEB_APP_URL", url);
  const sec = getWebhookSecret_();
  const finalUrl = url + "?ws=" + encodeURIComponent(sec);
  const out = tg_("setWebhook", {
    url: finalUrl, max_connections: 40, drop_pending_updates: false,
    allowed_updates: ["message", "callback_query", "channel_post", "edited_channel_post", "my_chat_member"],
    secret_token: sec
  });
  if (out.ok) ui.alert("✅ وب‌هوک وصل شد.\nحالا داخل ربات /start را بزن.");
  else ui.alert("خطا: " + JSON.stringify(out));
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
