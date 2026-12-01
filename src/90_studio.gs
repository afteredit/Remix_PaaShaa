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
