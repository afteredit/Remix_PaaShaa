// ───────────────────────────── sessions & navigation ─────────────────────────────
// A session holds the input state of a multi-step flow. It is mirrored in CacheService
// for speed and persisted in the Sessions sheet so flows survive cache eviction.
function sessKey_(userId) { return "u:" + userId; }
function getSess_(userId) {
  const ck = "sess:" + userId;
  const c = cacheGet_(ck);
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  const r = row_(T.SESSIONS, sessKey_(userId));
  if (!r) return null;
  if (r.expires_at && ms_(r.expires_at) < Date.now()) { del_(T.SESSIONS, r.session_key); return null; }
  const s = { state: String(r.state || ""), data: json_(r.data, {}) };
  cachePut_(ck, JSON.stringify(s), 21600);
  return s;
}
function setSess_(userId, state, data, ttlSec) {
  const s = { state: state || "", data: data || {} };
  const now = Date.now();
  put_(T.SESSIONS, {
    session_key: sessKey_(userId), state: s.state, data: JSON.stringify(s.data), updated_at: now,
    expires_at: now + (ttlSec || 86400) * 1000
  });
  cachePut_("sess:" + userId, JSON.stringify(s), 21600);
  return s;
}
function clearSess_(userId) {
  cacheDel_("sess:" + userId);
  const r = row_(T.SESSIONS, sessKey_(userId));
  if (r) del_(T.SESSIONS, r.session_key);
}

// Navigation stack (callback data of previous screens) + the current screen id.
function nav_(userId) { return cacheJson_("nav:" + userId) || []; }
function navSave_(userId, arr) { cachePut_("nav:" + userId, JSON.stringify(arr), 3600); }
function navPush_(userId, data) {
  if (!data) return;
  const a = nav_(userId);
  if (a[a.length - 1] === data) return;
  a.push(data);
  if (a.length > 14) a.shift();
  navSave_(userId, a);
}
function navPop_(userId) { const a = nav_(userId); const d = a.pop(); navSave_(userId, a); return d || ""; }
function navClear_(userId) { cacheDel_("nav:" + userId); cacheDel_("scr:" + userId); }
function screen_(userId) { return cacheGet_("scr:" + userId); }
function setScreen_(userId, data) { cachePut_("scr:" + userId, data || "", 3600); }
