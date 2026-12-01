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
