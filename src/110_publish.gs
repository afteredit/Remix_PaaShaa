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
