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
