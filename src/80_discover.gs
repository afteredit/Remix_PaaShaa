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
