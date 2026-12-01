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
