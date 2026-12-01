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
