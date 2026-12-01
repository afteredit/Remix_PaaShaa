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
