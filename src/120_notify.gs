// ───────────────────────────── notifications & broadcasts ─────────────────────────────
function notifPrefKey_(type) {
  if (type === "new_track") return "notif_release";
  if (type === "pick") return "notif_pick";
  if (type === "coming_soon") return "notif_coming";
  if (type === "suggestion") return "notif_suggest";
  if (type === "ticket") return "notif_support";
  return "";
}
function queueNotif_(userId, type, text, payload, silent) {
  const u = user_(userId);
  if (!u) return null;
  // per-user preference (defaults to the platform NOTIFY_* switch when the column is blank)
  const pref = notifPrefKey_(type);
  if (pref) {
    const defKey = pref === "notif_release" ? "NOTIFY_RELEASE" : pref === "notif_pick" ? "NOTIFY_PICK" : pref === "notif_suggest" ? "NOTIFY_SUGGEST" : "";
    const raw = String(u[pref] == null ? "" : u[pref]);
    const on = raw === "" ? (defKey ? cfgBool_(defKey) : true) : bool_(raw);
    if (!on) return null;
  }
  if (String(u.status) === "blocked") return null;
  return put_(T.NOTIFICATIONS, {
    notif_id: uid_("N"), user_id: String(userId), type: type, text: text, payload: JSON.stringify(payload || {}),
    status: silent ? "queued_silent" : "queued", created_at: Date.now(), sent_at: "", read_at: "", error: ""
  });
}
function notifyUser_(userId, text, kb) {
  const u = user_(userId);
  if (!u || String(u.status) === "blocked") return false;
  const r = sendMsg_(userId, text, kb, { userId: String(userId) });
  if (r) markBotBlocked_(userId, false);
  return !!r;
}
function notifyRemixer_(remixerId, type, text) {
  const r = remixerById_(remixerId);
  if (!r) return;
  teamList_(remixerId).forEach(function (s) {
    if (!bool_(s.active)) return;
    if (type === "support_reply" && String(s.role) === "analyst") return;
    notifyUser_(s.user_id, text);
  });
}
function notifyAdmins_(type, text) {
  const ck = "admnotif:" + sig_(type + text, 10);
  if (cacheGet_(ck)) return;
  cachePut_(ck, "1", 600);
  allAdminIds_().forEach(function (id) { notifyUser_(id, "🛡 " + text); });
}
function markNotifSent_(n, ok, err) {
  patch_(T.NOTIFICATIONS, n.notif_id, { status: ok ? "sent" : "failed", sent_at: Date.now(), error: trunc_(err || "", 200) });
}

// ── release notifications: who should hear about a track?
function announceNewTrack_(t) {
  if (!t) return;
  const rem = remixerById_(t.remixer_id);
  if (t.featured && t.featured !== "none") {
    rows_(T.USERS).forEach(function (u) {
      if (String(u.status) !== "active") return;
      if (!u.source_remixer && !rows_(T.FOLLOWS).some(function (f) { return f.user_id === u.user_id && f.remixer_id === t.remixer_id; })) {
        // pick notifications only go to: followers of any remixer (broad enough) and users with notif_pick
        if (norm_(u.menu_mode) === "control") return;
      }
      queueNotif_(u.user_id, "pick", "👑 منتخب REX\n«" + trunc_(t.title, 60) + "» — " + esc_(t.artists || ""), { kind: "track", track_id: t.track_id });
    });
  }
  rowsWhere_(T.FOLLOWS, "remixer_id", String(t.remixer_id)).forEach(function (f) {
    queueNotif_(f.user_id, "new_track", "🆕 ریمیکس تازه از " + esc_(rem && rem.display_name || t.remixer_name || "ریمیکسر") + "\n«" + trunc_(t.title, 60) + "» — " + esc_(t.artists || ""), { kind: "track", track_id: t.track_id });
  });
  rowsWhere_(T.REMINDERS, "track_id", String(t.track_id)).forEach(function (r) {
    queueNotif_(r.user_id, "coming_soon", "🎧 ریمیکسی که منتظرش بودی منتشر شد:\n«" + trunc_(t.title, 60) + "» — " + esc_(t.artists || ""), { kind: "track", track_id: t.track_id });
  });
  notifyRemixer_(t.remixer_id, "release_ok", "✅ ریمیکس «" + trunc_(t.title, 60) + "» با موفقیت منتشر شد.");
}

// ── background jobs (time based triggers)
function notifWorkerJob() { notifWorker_(80); }
function notifWorker_(limit) {
  const list = rows_(T.NOTIFICATIONS).filter(function (n) { return n.status === "queued" || n.status === "queued_silent"; }).slice(0, limit || 60);
  list.forEach(function (n) {
    const payload = json_(n.payload, {});
    const kb = payload.track_id ? ikb_([[B_("🎧 مشاهدهٔ ریمیکس", "t:" + payload.track_id)]]) : null;
    const r = sendMsg_(n.user_id, n.text, kb, { silent: n.status === "queued_silent", userId: String(n.user_id) });
    if (r) markNotifSent_(n, true);
    else markNotifSent_(n, false, "send failed");
    sleep_(120);
  });
  return list.length;
}
// Coming-soon reminders: public tracks releasing within the coming-soon window.
function reminderJob_() {
  if (!cfgBool_("REMINDER_ENABLED")) return 0;
  const hours = cfgNum_("COMING_SOON_HOURS", 24) || 24;
  let n = 0;
  rowsWhere_(T.REMINDERS, "reminder_key", "", 0);
  const tracks = poolFresh_().filter(function (t) {
    return (t.status === "scheduled" || t.status === "coming_soon") && bool_(t.is_public) && ms_(t.release_at) > Date.now();
  });
  tracks.forEach(function (t) {
    const rem = remixerById_(t.remixer_id);
    if (!rem) return;
    const rems = rows_(T.REMINDERS).filter(function (r) { return String(r.track_id) === String(t.track_id); });
    const ck = "rem:" + t.track_id + ":" + hours;
    if (cacheGet_(ck)) return;
    if (ms_(t.release_at) - Date.now() <= hours * 3600000) {
      cachePut_(ck, "1", 86400);
      rems.forEach(function (r) {
        queueNotif_(r.user_id, "coming_soon", "⏳ تا " + remain_(t.release_at) + " دیگر «" + trunc_(t.title, 60) + "» منتشر می‌شود.", { kind: "track", track_id: t.track_id });
        n++;
      });
    }
  });
  return n;
}
// Weekly stats digest for every remixer owner.
function weeklyDigestJob_() {
  if (!cfgBool_("NOTIFY_WEEKLY_STATS")) return 0;
  let n = 0;
  rows_(T.REMIXERS).forEach(function (r) {
    if (r.status === "deleted") return;
    const s = statSum_("r:" + r.remixer_id + ":", 7, 0);
    const prev = statSum_("r:" + r.remixer_id + ":", 7, 7);
    const growth = prev.downloads ? Math.round(((s.downloads - prev.downloads) / prev.downloads) * 100) : 0;
    if (!s.downloads && !s.plays && !s.entries) return;
    notifyUser_(r.owner_user_id, "📊 آمار هفتگی پنل «" + esc_(r.display_name) + "»\n\n" +
      "👣 ورودی: " + fa_(s.entries) + "\n▶️ پخش: " + fa_(s.plays) + "\n⬇️ دانلود: " + fa_(s.downloads) +
      "\n📈 رشد دانلود نسبت به هفتهٔ قبل: " + fa_(growth) + "٪",
      ikb_([[B_("📊 آمار پنل", "s.stats"), B_("🏠 خانه", "x:home")]]));
    n++;
  });
  return n;
}
// Retention: soft reminders for users who have not opened the bot in a while; prune old logs.
function maintenanceJob_() {
  const days = cfgNum_("LOG_RETENTION_DAYS", 45);
  const cutoff = Date.now() - days * 86400000;
  [T.ERROR_LOG, T.EVENTS, T.ADMIN_LOGS].forEach(function (name) {
    try {
      const sh = sheet_(name), last = sh.getLastRow();
      if (last < 2) return;
      const col = name === T.ERROR_LOG ? 6 : name === T.EVENTS ? 10 : 8;
      const vals = sh.getRange(2, col, last - 1, 1).getValues();
      let removed = 0;
      for (let i = vals.length - 1; i >= 0; i--) {
        if (ms_(vals[i][0]) && ms_(vals[i][0]) < cutoff) { sh.deleteRow(i + 2); removed++; if (removed > 1500) break; }
      }
      invalidate_(name);
    } catch (e) { logError_("maintenanceJob_:" + name, e); }
  });
  // expired sessions
  try {
    const sh = sheet_(T.SESSIONS), last = sh.getLastRow();
    if (last > 1) {
      const vals = sh.getRange(2, 5, last - 1, 1).getValues();
      for (let i = vals.length - 1; i >= 0; i--) {
        if (ms_(vals[i][0]) && ms_(vals[i][0]) < Date.now()) { sh.deleteRow(i + 2); }
      }
      invalidate_(T.SESSIONS);
    }
  } catch (e) {}
  // expired plan reminders (3 days before, once per day)
  try {
    const soon = Date.now() + 3 * 86400000;
    rows_(T.REMIXERS).forEach(function (r) {
      const exp = ms_(r.plan_expires_at);
      if (!exp || exp > soon || exp < Date.now()) return;
      const ck = "planexp:" + r.remixer_id + ":" + dayKey_(Date.now());
      if (cacheGet_(ck)) return;
      cachePut_(ck, "1", 86400);
      notifyRemixer_(r.remixer_id, "plan_expiry", "⏳ اعتبار پلن «" + ((plan_(r.plan_id) || {}).name || r.plan_id) + "» تا " + fmtDate_(exp, false) + " است.\nبرای تمدید از «💳 اشتراک» اقدام کن.");
    });
  } catch (e) {}
  // demo/full files that were only kept for the staging window can be released by admins
  if (cfgBool_("AUTO_DEMO_CLEANUP")) {
    try {
      const ttl = cfgNum_("DEMO_KEEP_DAYS", 30);
      if (ttl > 0) {
        const limit = Date.now() - ttl * 86400000;
        rows_(T.TRACK_FILES).forEach(function (f) {
          if (f.kind !== "demo" || !f.created_at || ms_(f.created_at) > limit) return;
          if (String(f.keep) === "true") return;
          del_(T.TRACK_FILES, f.file_key);
          const t = trackById_(f.track_id);
          if (t) patch_(T.TRACKS, t.track_id, { demo_file_id: "" });
        });
      }
    } catch (e) { logError_("maintenanceJob_:demoCleanup", e); }
  }
}

// ── broadcasts (targeted or all; chunked with a cursor so no execution times out)
function broadcastTargets_(target) {
  if (target === "all") return rows_(T.USERS).filter(function (u) { return String(u.status) === "active"; }).map(function (u) { return u.user_id; });
  if (target === "remixers") {
    const out = [];
    rows_(T.REMIXERS).forEach(function (r) { if (r.status !== "deleted") out.push(r.owner_user_id); });
    return out;
  }
  if (target && target.indexOf("followers:") === 0) return rowsWhere_(T.FOLLOWS, "remixer_id", target.slice(10)).map(function (f) { return f.user_id; });
  return [];
}
function createBroadcast_(actorId, target, text, mediaFileId) {
  const ids = broadcastTargets_(target);
  return put_(T.BROADCASTS, {
    broadcast_id: uid_("B"), target: target, text: text, media_file_id: mediaFileId || "", status: "running",
    total: ids.length, sent: 0, failed: 0, cursor: 0, created_by: String(actorId), scheduled_at: "", created_at: Date.now(), last_error: ""
  });
}
function broadcastWorker_(limit) {
  const list = rows_(T.BROADCASTS).filter(function (b) { return b.status === "running"; });
  let total = 0;
  list.forEach(function (b) {
    const ids = broadcastTargets_(b.target);
    let cursor = Number(b.cursor) || 0, sent = Number(b.sent) || 0, failed = Number(b.failed) || 0, n = 0;
    while (cursor < ids.length && n < (limit || 25)) {
      const uid = ids[cursor++];
      const r = b.media_file_id
        ? sendAudio_(uid, b.media_file_id, b.text, null, { userId: String(uid) })
        : sendMsg_(uid, b.text, null, { userId: String(uid) });
      if (r) sent++; else failed++;
      n++; total++;
      sleep_(60);
    }
    const status = cursor >= ids.length ? "done" : "running";
    patch_(T.BROADCASTS, b.broadcast_id, { cursor: cursor, sent: sent, failed: failed, total: ids.length, status: status });
  });
  return total;
}
function broadcastJob() { broadcastWorker_(40); }
