// ───────────────────────────── Google Sheets data layer ─────────────────────────────
// Every table is a sheet whose first column is the primary key. Lookups by key use
// TextFinder (server-side search) so large tables stay fast; full scans are memoised
// per execution and invalidated on write.
const DB_ROWS_ = {};   // table -> [row objects] (full scan memo)
const DB_ROW_ = {};    // "table|key" -> row object (or null)
let CFG_LOADED_ = false;
const CFG_MEMO_ = {};

function props_() { return PropertiesService.getScriptProperties(); }
function scriptProp_(k) { try { return props_().getProperty(k) || ""; } catch (e) { return ""; } }
function setScriptProp_(k, v) { try { props_().setProperty(k, String(v)); } catch (e) {} }
function cache_() { return CacheService.getScriptCache(); }
function cacheGet_(k) { try { return cache_().get(k) || ""; } catch (e) { return ""; } }
function cachePut_(k, v, ttl) { try { cache_().put(k, String(v), ttl || 300); } catch (e) {} }
function cacheDel_(k) { try { cache_().remove(k); } catch (e) {} }
function cacheJson_(k) { const c = cacheGet_(k); if (!c) return null; try { return JSON.parse(c); } catch (e) { return null; } }

function rateAllow_(key, limit, windowSec) {
  if (!limit || limit <= 0) return true;
  try {
    const c = cache_(), k = "rl:" + key;
    const v = Number(c.get(k) || 0);
    if (v >= limit) return false;
    c.put(k, String(v + 1), windowSec);
    return true;
  } catch (e) { return true; }
}

function withLock_(fn, waitMs) {
  const lock = LockService.getScriptLock();
  let got = false;
  try { got = lock.tryLock(waitMs || 3000); } catch (e) {}
  try { return fn(); } finally { if (got) { try { lock.releaseLock(); } catch (e) {} } }
}

function db_() {
  const id = scriptProp_("SPREADSHEET_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  return SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_(name) {
  const ss = db_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    const hdr = SCHEMA[name] || ["key", "value"];
    try { sh = ss.insertSheet(name); } catch (e) { sh = ss.getSheetByName(name); }
    if (!sh) throw new Error("sheet not available: " + name);
    if (sh.getMaxColumns() < hdr.length) sh.insertColumnsAfter(sh.getMaxColumns(), hdr.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, hdr.length).setValues([hdr]);
    sh.setFrozenRows(1);
  }
  return sh;
}
// Creates/updates every sheet and header (idempotent).
function ensureSheets_() {
  const ss = db_();
  Object.keys(SCHEMA).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    const hdr = SCHEMA[name];
    if (!sh) { try { sh = ss.insertSheet(name); } catch (e) { sh = ss.getSheetByName(name); } }
    if (!sh) return;
    if (sh.getMaxColumns() < hdr.length) sh.insertColumnsAfter(sh.getMaxColumns(), hdr.length - sh.getMaxColumns());
    if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, hdr.length).setValues([hdr]);
    else {
      const cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), hdr.length)).getValues()[0];
      hdr.forEach(function (h, i) { if (!cur[i]) sh.getRange(1, i + 1).setValue(h); });
    }
    sh.setFrozenRows(1);
  });
}
function toObj_(name, vals, rowNum) {
  const h = SCHEMA[name], o = { _row: rowNum };
  for (let i = 0; i < h.length; i++) o[h[i]] = vals[i];
  return o;
}
function invalidate_(name, key) {
  delete DB_ROWS_[name];
  if (key != null) delete DB_ROW_[name + "|" + key];
}
function rows_(name) {
  if (DB_ROWS_[name]) return DB_ROWS_[name];
  const sh = sheet_(name), last = sh.getLastRow(), h = SCHEMA[name];
  let out = [];
  if (last > 1) {
    const vals = sh.getRange(2, 1, last - 1, h.length).getValues();
    out = vals.map(function (v, i) { return toObj_(name, v, i + 2); });
  }
  DB_ROWS_[name] = out;
  return out;
}
// Fresh (uncached) lookup by primary key.
function freshRow_(name, key) {
  delete DB_ROW_[name + "|" + key];
  return row_(name, key);
}
function row_(name, key) {
  if (key == null || key === "") return null;
  const ck = name + "|" + key;
  if (DB_ROW_[ck] !== undefined) return DB_ROW_[ck];
  const found = rowBy_(name, SCHEMA[name][0], key);
  DB_ROW_[ck] = found;
  return found;
}
function rowBy_(name, col, value) {
  const h = SCHEMA[name], ci = h.indexOf(col);
  if (ci < 0 || value == null || value === "") return null;
  const sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return null;
  const cell = sh.getRange(2, ci + 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext();
  if (!cell) return null;
  const rn = cell.getRow();
  return toObj_(name, sh.getRange(rn, 1, 1, h.length).getValues()[0], rn);
}
function rowsWhere_(name, col, value, limit) {
  const h = SCHEMA[name], ci = h.indexOf(col);
  if (ci < 0 || value == null || value === "") return [];
  const sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return [];
  const cells = sh.getRange(2, ci + 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findAll();
  const out = [], max = limit || 400;
  for (let i = 0; i < cells.length && out.length < max; i++) {
    const rn = cells[i].getRow();
    out.push(toObj_(name, sh.getRange(rn, 1, 1, h.length).getValues()[0], rn));
  }
  return out;
}
function countWhere_(name, col, value) {
  const h = SCHEMA[name], ci = h.indexOf(col);
  if (ci < 0 || value == null || value === "") return 0;
  const sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return 0;
  return sh.getRange(2, ci + 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findAll().length;
}
// Upsert by primary key. Returns the stored row object.
function put_(name, obj) {
  const h = SCHEMA[name], key = obj[h[0]];
  if (key == null || key === "") throw new Error("put_ without key: " + name);
  const sh = sheet_(name);
  const existing = row_(name, key);
  const vals = h.map(function (k) { const v = obj[k]; return v == null ? "" : v; });
  let rn;
  if (existing) { rn = existing._row; sh.getRange(rn, 1, 1, h.length).setValues([vals]); }
  else { sh.appendRow(vals); rn = sh.getLastRow(); }
  const out = toObj_(name, vals, rn);
  invalidate_(name, key);
  DB_ROW_[name + "|" + key] = out;
  return out;
}
function patch_(name, key, fields) {
  const cur = row_(name, key);
  if (!cur) return null;
  const merged = Object.assign({}, cur, fields);
  return put_(name, merged);
}
function del_(name, key) {
  const cur = row_(name, key);
  if (!cur) return false;
  sheet_(name).deleteRow(cur._row);
  invalidate_(name, key);
  return true;
}
// Atomic-ish counter update (re-reads under the script lock).
function bump_(name, key, field, delta) {
  return withLock_(function () {
    const cur = freshRow_(name, key);
    if (!cur) return null;
    const next = (Number(cur[field]) || 0) + (Number(delta) || 0);
    return patch_(name, key, { [field]: next });
  }, 2500);
}
function uniqueCode_(prefix, col, table) {
  for (let i = 0; i < 12; i++) {
    const code = prefix + "-" + Math.floor(1000 + Math.random() * 9000);
    if (!rowBy_(table, col, code)) return code;
  }
  return prefix + "-" + rand_(6);
}

// ───────────────────────────── settings ─────────────────────────────
function loadCfg_() {
  if (CFG_LOADED_) return;
  CFG_LOADED_ = true;
  rows_(T.SETTINGS).forEach(function (r) { CFG_MEMO_[String(r.key)] = r.value; });
}
function cfg_(key) {
  loadCfg_();
  if (CFG_MEMO_[key] !== undefined) return CFG_MEMO_[key];
  return DEFAULTS[key] !== undefined ? DEFAULTS[key] : "";
}
function cfgBool_(key) { return bool_(cfg_(key)); }
function cfgNum_(key, d) { return num_(cfg_(key), d || 0); }
function setCfg_(key, value) {
  loadCfg_();
  const v = value == null ? "" : String(value);
  put_(T.SETTINGS, { key: key, value: v, updated_at: Date.now() });
  CFG_MEMO_[key] = v;
  return v;
}

// ───────────────────────────── daily stats ─────────────────────────────
// scope examples: "g" (global), "t:<trackId>", "r:<remixerId>", "c:<channelId>", "k:<campaign>", "a:<adId>"
const STAT_FIELDS_ = ["plays", "downloads", "views", "shares", "likes", "entries", "new_users"];
function statBump_(scope, field, delta, dayKey) {
  const date = dayKey || dayKey_(Date.now());
  const key = scope + "|" + date;
  return withLock_(function () {
    let r = freshRow_(T.DAILY_STATS, key);
    if (!r) {
      r = { stat_key: key, scope: scope, date: date, plays: 0, downloads: 0, views: 0, shares: 0, likes: 0, entries: 0, new_users: 0 };
    }
    r[field] = (Number(r[field]) || 0) + (Number(delta) || 0);
    return put_(T.DAILY_STATS, r);
  }, 2500);
}
// Sums a scope (exact, or prefix when it ends with ":") over the last `days`, shifted back by `offsetDays`.
function statSum_(scope, days, offsetDays) {
  const off = (offsetDays || 0) * 86400000, win = (days || 0) * 86400000;
  const start = dayKey_(Date.now() - off - win), end = dayKey_(Date.now() - off + 86400000);
  const out = { plays: 0, downloads: 0, views: 0, shares: 0, likes: 0, entries: 0, new_users: 0 };
  const prefix = String(scope || "");
  rows_(T.DAILY_STATS).forEach(function (r) {
    const s = String(r.scope);
    if (prefix && s !== prefix && s.indexOf(prefix) !== 0) return;
    const d = String(r.date);
    if (d < start || d > end) return;
    STAT_FIELDS_.forEach(function (k) { out[k] += Number(r[k]) || 0; });
  });
  return out;
}
// All scopes starting with a prefix over a window, grouped: { "<scope>": {fields...} }
function statGroup_(prefix, days, offsetDays) {
  const off = (offsetDays || 0) * 86400000, win = (days || 0) * 86400000;
  const start = dayKey_(Date.now() - off - win), end = dayKey_(Date.now() - off + 86400000);
  const out = {};
  rows_(T.DAILY_STATS).forEach(function (r) {
    const s = String(r.scope);
    if (s.indexOf(prefix) !== 0) return;
    const d = String(r.date);
    if (d < start || d > end) return;
    if (!out[s]) out[s] = { plays: 0, downloads: 0, views: 0, shares: 0, likes: 0, entries: 0, new_users: 0 };
    STAT_FIELDS_.forEach(function (k) { out[s][k] += Number(r[k]) || 0; });
  });
  return out;
}

// ───────────────────────────── logging ─────────────────────────────
function redact_(s) {
  let out = String(s == null ? "" : s);
  const tok = scriptProp_("BOT_TOKEN");
  if (tok && tok.length > 8) out = out.split(tok).join("[BOT_TOKEN]");
  try { const sec = props_().getProperty("APP_SECRET"); if (sec) out = out.split(sec).join("[SECRET]"); } catch (e) {}
  return out.replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot[TOKEN]");
}
function logError_(where, err, extra, userId) {
  const msg = redact_(String(err && err.stack ? err.stack : err && err.message ? err.message : err));
  try { console.error("[" + where + "] " + msg); } catch (e) {}
  try {
    const sh = sheet_(T.ERROR_LOG);
    sh.appendRow([uid_("E"), where, trunc_(msg, 1500), trunc_(JSON.stringify(extra || {}), 500), String(userId || ""), Date.now()]);
  } catch (e) {}
}
function logAdmin_(actorId, action, target, details, remixerId, role) {
  try {
    const sh = sheet_(T.ADMIN_LOGS);
    sh.appendRow([uid_("L"), String(actorId || ""), String(role || ""), String(remixerId || ""), String(action || ""),
      String(target || ""), trunc_(typeof details === "string" ? details : JSON.stringify(details || {}), 800), Date.now()]);
  } catch (e) {}
}
function putEvent_(type, o) {
  try {
    const sh = sheet_(T.EVENTS);
    sh.appendRow([uid_("V"), type, String(o.user_id || ""), String(o.track_id || ""), String(o.remixer_id || ""),
      String(o.channel_id || ""), String(o.campaign || ""), String(o.source || ""),
      trunc_(JSON.stringify(o.meta || {}), 400), Date.now()]);
  } catch (e) {}
}
