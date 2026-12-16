#!/usr/bin/env node
/**
 * Smoke test for REX REMIX.
 *  - loads the single-file bot (code.js at the repository root)
 *  - runs it in a vm with fake Google Apps Script services (Spreadsheet, Properties,
 *    Cache, Lock, Utilities, Drive...) and a fake Telegram Bot API
 *  - drives real user journeys (discover, remixer onboarding, channel connect, wizard,
 *    publish, force-join gate, deep links, control panel) and asserts the outcomes.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.resolve(__dirname, "..");
const BUNDLE = path.join(ROOT, "code.js");
if (!fs.existsSync(BUNDLE)) {
  console.error("code.js is missing at the repository root");
  process.exit(1);
}

// ─────────────────────────── fake Google Apps Script services ───────────────────────────
function makeEnv() {
  "use strict";
  const props = {};
  const cache = {};
  const sheets = {};
  const drives = [];
  class Range {
    constructor(sheet, r, c, nr, nc) { this.sheet = sheet; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
    getValues() {
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const row = [];
        for (let j = 0; j < this.nc; j++) row.push(this.sheet._get(this.r + i, this.c + j));
        out.push(row);
      }
      return out;
    }
    setValues(vals) { vals.forEach((row, i) => row.forEach((v, j) => this.sheet._set(this.r + i, this.c + j, v))); return this; }
    setValue(v) { this.sheet._set(this.r, this.c, v); return this; }
    getValue() { return this.sheet._get(this.r, this.c); }
    clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sheet._set(this.r + i, this.c + j, ""); return this; }
    setFontWeight() { return this; }
    setBackground() { return this; }
    setFontColor() { return this; }
    createTextFinder(v) { return this.sheet._finder(this.c, this.r, this.nr, String(v)); }
  }
  class Sheet {
    constructor(name) { this.name = name; this.rows = []; this.cols = 26; }
    _get(r, c) { const row = this.rows[r - 1]; const v = row ? row[c - 1] : undefined; return v === undefined ? "" : v; }
    _set(r, c, v) {
      while (this.rows.length < r) this.rows.push([]);
      while (this.rows[r - 1].length < c) this.rows[r - 1].push("");
      this.rows[r - 1][c - 1] = v;
    }
    getName() { return this.name; }
    getLastRow() { for (let i = this.rows.length; i > 0; i--) if (this.rows[i - 1].some((x) => x !== "" && x !== undefined)) return i; return 0; }
    getLastColumn() { let max = 0; (this.rows || []).forEach((r) => { for (let i = r.length; i > 0; i--) if (r[i - 1] !== "" && r[i - 1] !== undefined) { max = Math.max(max, i); break; } }); return max; }
    getMaxColumns() { return Math.max(26, this.cols); }
    getMaxRows() { return Math.max(1000, this.rows.length + 1); }
    insertColumnsAfter(at, n) { this.cols = Math.max(this.cols, at + n); }
    insertSheet() { return this; }
    appendRow(vals) { const r = this.getLastRow() + 1; vals.forEach((v, i) => this._set(r, i + 1, v === undefined ? "" : v)); }
    deleteRow(r) { this.rows.splice(r - 1, 1); }
    getRange(r, c, nr, nc) { return new Range(this, r, c, nr === undefined ? 1 : nr, nc === undefined ? 1 : nc); }
    setFrozenRows() { return this; }
    autoResizeColumns() { return this; }
    _finder(col, startRow, count, value) {
      const hits = [];
      for (let i = startRow; i < startRow + count; i++) if (String(this._get(i, col)) === value) hits.push(i);
      let idx = 0;
      const firstHit = hits[0];
      return {
        matchEntireCell() { return this; },
        findNext() {
          if (idx >= hits.length) return null;
          const r = hits[idx++];
          return { getRow() { return r; }, getValue() { return value; } };
        },
        findAll() { return hits.map((r) => ({ getRow() { return r; }, getValue() { return value; } })); }
      };
    }
  }
  class Spreadsheet {
    constructor() { this.sheets = {}; }
    getSheetByName(n) { return this.sheets[n] || null; }
    insertSheet(n) { const s = new Sheet(n); this.sheets[n] = s; return s; }
    getId() { return "SS_FAKE"; }
    getUrl() { return "https://docs.google.com/spreadsheets/d/SS_FAKE"; }
    // Real API: toast lives on Spreadsheet, NOT on SpreadsheetApp — mirroring
    // reality here makes tests catch calls to the non-existent SpreadsheetApp.toast.
    toast() {}
  }
  const ss = new Spreadsheet();
  const fmt = (d, tz, f) => {
    const p = (n) => String(n).padStart(2, "0");
    const y = d.getUTCFullYear(), mo = p(d.getUTCMonth() + 1), dd = p(d.getUTCDate()), h = p(d.getUTCHours()), mi = p(d.getUTCMinutes()), se = p(d.getUTCSeconds());
    if (f.indexOf("yyyy-MM-dd HH:mm:ss") >= 0) return `${y}-${mo}-${dd} ${h}:${mi}:${se}`;
    if (f.indexOf("yyyyMMdd-HHmm") >= 0) return `${y}${mo}${dd}-${h}${mi}`;
    return `${y}-${mo}-${dd}`;
  };
  const Utilities = {
    formatDate(d, tz, f) { return fmt(d, tz, f); },
    getUuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); }); },
    base64EncodeWebSafe(b) { return Buffer.from(b.map ? b.map((x) => (x < 0 ? x + 256 : x)) : b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"); },
    computeHmacSha256Signature(msg) { const c = require("crypto").createHmac("sha256", "k"); c.update(String(msg)); return Array.from(c.digest()); },
    sleep() {},
    newBlob(bytes, mime, name) { return { _bytes: bytes, getBytes: () => bytes, getMimeType: () => mime, getName: () => name }; }
  };
  const SpreadsheetApp = {
    getActiveSpreadsheet() { return ss; },
    openById() { return ss; },
    getActive() { return ss; },
    getUi() {
      // ui.next holds {prompt:"…", alert:[]} so tests can drive the spreadsheet dialogs
      const ui = env.ui;
      return {
        createMenu() { const m = { addItem() { return m; }, addSeparator() { return m; }, addToUi() {} }; return m; },
        alert(msg) { ui.alerts.push(String(msg)); },
        prompt(title, body) {
          ui.prompts.push({ title: String(title), body: String(body) });
          return { getSelectedButton() { return ui.answer == null ? "CANCEL" : "OK"; }, getResponseText() { return ui.answer == null ? "" : String(ui.answer); } };
        },
        ButtonSet: { OK_CANCEL: "OK_CANCEL" }, Button: { OK: "OK" }
      };
    }
    // no toast() here on purpose: real SpreadsheetApp has none
  };
  const DriveApp = {
    getFileById() { return { makeCopy(name) { const f = { name, getUrl: () => "https://drive/" + name, getId: () => "F" + drives.length }; drives.push(f); return f; } }; },
    getFoldersByName() { return { hasNext() { return true; }, next() { return { addFile() {} }; } }; },
    createFolder() { return { addFile() {} }; },
    getRootFolder() { return { removeFile() {} }; }
  };
  const content = (s) => ({ getContentText: () => s, getResponseCode: () => 200, _s: s });
  const UrlFetchApp = {
    fetch(url, opts) {
      (env.fetchUrls = env.fetchUrls || []).push(String(url));
      const m = String(url).match(/\/bot[^/]+\/(\w+)$/);
      const method = m ? m[1] : "fetch";
      let payload = {};
      try { payload = opts && opts.payload ? JSON.parse(opts.payload) : (opts && opts.payload) || {}; } catch (e) { payload = {}; }
      const out = env.onTelegram(method, payload);
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify(out), getBlob: () => ({ getBytes: () => [0, 1, 2] }) };
    }
  };
  const PropertiesService = {
    getScriptProperties() { return { getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }; },
    getDocumentProperties() { return this.getScriptProperties(); }
  };
  const CacheService = { getScriptCache() { return { get: (k) => (cache[k] === undefined ? null : cache[k]), put: (k, v) => { cache[k] = String(v); }, remove: (k) => { delete cache[k]; } }; } };
  const LockService = { getScriptLock() { return { tryLock() { return true; }, releaseLock() {} }; } };
  const ScriptApp = {
    getProjectTriggers() { return []; },
    newTrigger() { const t = { timeBased() { return t; }, everyMinutes() { return t; }, everyHours() { return t; }, everyDays() { return t; }, onWeekDay() { return t; }, atHour() { return t; }, create() { return {}; } }; return t; },
    WeekDay: { MONDAY: 1, SUNDAY: 7 },
    deleteTrigger() {}
  };
  const HtmlService = { createHtmlOutput: (s) => ({ _html: s }), XFrameOptionsMode: { ALLOWALL: 1 } };
  const ContentService = { MimeType: { JSON: "json" }, createTextOutput: (s) => ({ _t: s, setMimeType() { return this; } }) };
  const console2 = { log() {}, error() {}, warn() {} };

  const sandbox = {
    SpreadsheetApp, DriveApp, UrlFetchApp, PropertiesService, CacheService, LockService,
    ScriptApp, Utilities, HtmlService, ContentService, console: console2,
    JSON, Math, Date, String, Number, Array, Object, RegExp, Error, isNaN, isFinite, parseInt, parseFloat, Set, Map, Buffer
  };
  sandbox.globalThis = sandbox;
  const env = {
    sheets, props, cache, drives, sandbox, onTelegram: null, ui: { answer: null, prompts: [], alerts: [] },
    setTelegram(fn) { this.onTelegram = fn; }
  };
  sandbox.__errors = [];
  const origLog = console2.error;
  console2.error = (...a) => { sandbox.__errors.push(a.join(" ")); };
  vm.createContext(sandbox);
  const code = fs.readFileSync(BUNDLE, "utf8");
  vm.runInContext(code, sandbox, { filename: "appsscript.js" });
  // Apps Script runs every file in one global scope, where top-level consts/functions are
  // visible to each other. Contextify the same way so tests see the whole namespace.
  const decls = new Map();
  (code.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/gm) || []).forEach((l) => {
    const n = l.replace(/^(?:const|let|var)\s+/, "").replace(/\s*=$/, "");
    decls.set(n, n);
  });
  (code.match(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm) || []).forEach((l) => {
    const n = l.replace(/^(?:async\s+)?function\s+/, "");
    decls.set(n, n);
  });
  const expose = "Object.assign(this, {" + Array.from(decls).map(([n]) => n + ": (typeof " + n + ' !== "undefined" ? ' + n + " : undefined)").join(", ") + "});";
  vm.runInContext(expose, sandbox);
  sandbox.setTransport_(null);
  // helpers for tests: call internal functions through the script's own global scope
  sandbox.__call = function (name, ...args) { return vm.runInContext(name + "(...__args)", Object.assign(sandbox, { __args: args })); };
  return { sandbox, env, ss };
}

// ─────────────────────────── fake Telegram ───────────────────────────
function makeBot(env) {
  let msgId = 1000, fileId = 0;
  const sent = [];
  const chats = {}; // chatId -> member status for force join
  const bot = {
    sent, chats, knownChats: {}, memberStatus: {}, userStatus: {}, messages: {},
    outbox: [],
    onTelegram(method, p) {
      const ok = (result) => ({ ok: true, result });
      switch (method) {
        case "getMe":
          // the fake API recognises exactly one token, like the real one
          if (bot.tokenOverride === "reject") return { ok: false, error_code: 401, description: "Unauthorized" };
          return ok({ id: 777000, is_bot: true, username: "REXREMIX_TEST_BOT" });
        case "sendMessage": case "editMessageText": case "sendPhoto": case "editMessageCaption": case "editMessageMedia": {
          const mid = method === "sendMessage" || method === "sendPhoto" ? ++msgId : (p.message_id || ++msgId);
          sent.push({ method, chat: String(p.chat_id), text: p.text || p.caption || "", kb: p.reply_markup, mid });
          return ok({ message_id: mid, chat: { id: Number(p.chat_id) } });
        }
        case "sendAudio": case "sendDocument":
          sent.push({ method, chat: String(p.chat_id), text: p.caption || "", mid: ++msgId });
          return ok({ message_id: msgId, audio: { file_id: "AUDIO_" + ++fileId, file_unique_id: "U" + fileId }, document: { file_id: "DOC_" + fileId }, chat: { id: Number(p.chat_id) } });
        case "deleteMessage": return ok(true);
        case "answerCallbackQuery": return ok(true);
        case "editMessageReplyMarkup": return ok(true);
        case "getChat": {
          const id = String(p.chat_id);
          if (!bot.knownChats[id]) {
            const uname = id.replace(/^@/, "");
            const found = Object.keys(bot.knownChats).find((k) => bot.knownChats[k].username === uname);
            if (!found) return { ok: false, error_code: 400, description: "Bad Request: chat not found" };
            return ok({ id: Number(found), type: "channel", title: bot.knownChats[found].title, username: bot.knownChats[found].username });
          }
          return ok({ id: Number(id), type: "channel", title: bot.knownChats[id].title, username: bot.knownChats[id].username });
        }
        case "getChatMember": {
          let id = String(p.chat_id), u = String(p.user_id);
          if (!bot.knownChats[id] && id.startsWith("@")) { const uname = id.slice(1); const found = Object.keys(bot.knownChats).find((k) => bot.knownChats[k].username === uname); if (found) id = found; }
          if (u === "777000" && bot.knownChats[id]) return ok({ status: "administrator", user: { id: 777000 }, can_post_messages: true });
          // Telegram answers "left" for a known user who is not in the chat
          const st = (bot.memberStatus[id] || {})[u] || "left";
          return ok({ status: st, user: { id: Number(u) } });
        }
        case "getChatAdministrators": {
          let id = String(p.chat_id);
          if (!bot.knownChats[id] && id.startsWith("@")) { const uname = id.slice(1); const found = Object.keys(bot.knownChats).find((k) => bot.knownChats[k].username === uname); if (found) id = found; }
          if (!bot.knownChats[id]) return { ok: false, error_code: 400, description: "chat not found" };
          return ok(bot.knownChats[id].admins.map((u) => ({ status: "administrator", user: { id: Number(u) } })));
        }
        case "exportChatInviteLink": return ok("https://t.me/+invite" + p.chat_id);
        case "createChatInviteLink": return ok({ invite_link: "https://t.me/+created" });
        case "getFile": return ok({ file_id: p.file_id, file_path: "files/a.mp3", file_size: 1024 });
        case "pinChatMessage": return ok(true);
        case "copyMessage": return ok({ message_id: ++msgId });
        default: return ok(true);
      }
    },
    last(chatId) { const list = sent.filter((s) => s.chat === String(chatId)); return list[list.length - 1] || null; },
    lastText(chatId) { const l = bot.last(chatId); return l ? l.text : ""; },
    texts(chatId) { return sent.filter((s) => s.chat === String(chatId)).map((s) => s.text).join("\n---\n"); },
    button(chatId, text) {
      const l = bot.last(chatId);
      if (!l || !l.kb) return null;
      const rows = l.kb.inline_keyboard || [];
      for (const row of rows) for (const b of row) if (b.text && b.text.indexOf(text) >= 0) return b;
      return null;
    },
    addChannel(id, opts) {
      bot.knownChats[String(id)] = Object.assign({ title: "Test Channel", username: "testchan", admins: ["111"] }, opts || {});
    },
    makeMember(chatId, userId, status) {
      bot.memberStatus[String(chatId)] = bot.memberStatus[String(chatId)] || {};
      bot.memberStatus[String(chatId)][String(userId)] = status;
    }
  };
  env.setTelegram((m, p) => bot.onTelegram(m, p));
  return bot;
}

// ─────────────────────────── drivers ───────────────────────────
let seq = 1;
function user(id) { return { id: Number(id), is_bot: false, first_name: "User" + id, username: "user" + id }; }
function send(sandbox, botUser, text, extra) {
  const update = {
    update_id: seq++,
    message: Object.assign({ message_id: seq, date: Math.floor(Date.now() / 1000), chat: { id: botUser.id, type: "private" }, from: botUser, text }, extra || {})
  };
  sandbox.handleUpdate_(update);
}
function click(sandbox, botUser, data) {
  const update = {
    update_id: seq++,
    callback_query: {
      id: "cb" + seq, from: botUser, data,
      message: { message_id: seq, date: Math.floor(Date.now() / 1000), chat: { id: botUser.id, type: "private" }, from: { id: 777000, is_bot: true }, text: "prev" }
    }
  };
  sandbox.handleUpdate_(update);
  const err = (sandbox.__errors || []).slice(-1)[0];
  if (err && !/user not found/.test(String(err))) console.log("CLICK-ERR", data, "->", String(err).slice(0, 200));
}
function start(sandbox, botUser, payload) { send(sandbox, botUser, "/start" + (payload ? " " + payload : "")); }
function channelPost(sandbox, chatId, extra) {
  const update = {
    update_id: seq++,
    channel_post: Object.assign({
      message_id: seq, date: Math.floor(Date.now() / 1000), chat: { id: Number(chatId), type: "channel", title: "Test Channel", username: "testchan" },
      from: { id: 777000, is_bot: true }, caption: "🔥 Track from channel\nArtist: Test Artist"
    }, extra || {})
  };
  sandbox.handleUpdate_(update);
}

// ─────────────────────────── the journey ───────────────────────────
const { sandbox, env, ss } = makeEnv();
const bot = makeBot(env);
sandbox.__call("setScriptProp_", "BOT_TOKEN", "123456:TEST-TOKEN-abcdefghijklmnopqrstuvwxyz");
sandbox.__call("ensureSheets_");
// config writes need an existing Settings sheet + cache reset
sandbox.__call("setCfg_", "ADMIN_IDS", "900");
bot.addChannel("-1001", { title: "REX Main", username: "rexmain" });
bot.addChannel("-1002", { title: "Remixer Channel", username: "remixerchan", admins: ["111", "222"] });

const admin = user(900);
const listener = user(111);
const remixer = user(222);

// 1) admin opens /start → public home (discover first)
start(sandbox, admin);
if (!bot.lastText(900)) { console.log("DEBUG errors:", (sandbox.__errors || []).slice(0, 3)); console.log("sent:", bot.sent.slice(0, 3)); }
assert.ok(bot.lastText(900).length > 0, "admin gets a reply");

// 2) listener discovers
start(sandbox, listener);
assert.ok(bot.lastText(111).includes("REX REMIX"), "home shows brand");
click(sandbox, listener, "d:trending");
assert.ok(/پرطرفدار|اثری/.test(bot.texts(111)), "trending screen renders");

// 3) platform staff panel
click(sandbox, admin, "c:home");
assert.ok(bot.lastText(900).includes("REX CONTROL"), "control home");

// 4) remixer onboarding → pending account
send(sandbox, remixer, "mode"); // plain text = search, must not crash
const r1 = ss.getSheetByName("Remixers");
start(sandbox, remixer);


click(sandbox, remixer, "st:new");


assert.ok(bot.lastText(222).includes("نام نمایشی"), "wizard asks display name");
send(sandbox, remixer, "Night Producer");
send(sandbox, remixer, "ریمیکسر ترپ و دریل");
send(sandbox, remixer, "رد شو");
const remRow = sandbox.__call("rows_", "Remixers")[0];
assert.ok(remRow, "remixer created");
assert.strictEqual(String(remRow.status), "pending", "pending approval by default");

// 5) admin approves + verifies
click(sandbox, admin, "c:rem:" + remRow.remixer_id);
const _origSuspend = sandbox.__call("patch_");
click(sandbox, admin, "c:remverify:" + remRow.remixer_id);
click(sandbox, admin, "c:remsuspend:" + remRow.remixer_id);
assert.strictEqual(String(sandbox.__call("remixerById_", remRow.remixer_id).status), "active", "panel activated");

// 6) remixer opens the studio and connects a channel (ownership proof)
send(sandbox, remixer, "/switch");
click(sandbox, remixer, "s.home");
click(sandbox, remixer, "ch.add");
send(sandbox, remixer, "@remixerchan");

const chRow = sandbox.__call("rows_", "Channels")[0];
assert.ok(chRow, "channel connected");
assert.strictEqual(String(chRow.remixer_id), String(remRow.remixer_id));
assert.ok(sandbox.__call("rows_", "MembershipRules").some((r) => r.channel_id === chRow.channel_id && String(r.active) === "true"), "force-join rule created for the channel");

// 7) remixer publishes a track via the wizard (approval is off for unverified? -> set none)
sandbox.__call("setCfg_", "TRACK_APPROVAL_MODE", "none");
click(sandbox, remixer, "s.new");
assert.ok(/فایل اصلی/.test(bot.lastText(222)), "wizard step 1");
send(sandbox, remixer, "", { audio: { file_id: "FULL1", file_unique_id: "U9", duration: 200, title: "Midnight Drive", performer: "ELIO", mime_type: "audio/mpeg", file_size: 9000000 } });
assert.ok(/دمو/.test(bot.lastText(222)), "wizard step 2");
send(sandbox, remixer, "", { audio: { file_id: "DEMO1", file_unique_id: "U10", duration: 30, mime_type: "audio/mpeg", file_size: 1200000 } });
send(sandbox, remixer, "", { photo: [{ file_id: "COVER1", file_unique_id: "C1" }] });
assert.ok(/عنوان/.test(bot.lastText(222)), "wizard asks the title");
send(sandbox, remixer, "Midnight Drive Remix");
send(sandbox, remixer, "ELIO, Bahman");
send(sandbox, remixer, "Night Producer");
send(sandbox, remixer, "نسخهٔ ترپ آهنگ Midnight Drive");
click(sandbox, remixer, "s.wgenre:" + sandbox.__call("rows_", "Tracks")[0].track_id + ":Trap");
click(sandbox, remixer, "s.wnext:" + sandbox.__call("rows_", "Tracks")[0].track_id);
send(sandbox, remixer, "03:25");
const trackId = sandbox.__call("rows_", "Tracks")[0].track_id;
click(sandbox, remixer, "s.wrel:" + trackId + ":now");
assert.ok(/آرشیو عمومی/.test(bot.lastText(222)), "public archive step");
click(sandbox, remixer, "s.wpub:" + trackId + ":yes");
assert.ok(/تأیید نهایی/.test(bot.lastText(222)), "confirm step");
click(sandbox, remixer, "s.wsubmit:" + trackId);
const t1 = sandbox.__call("trackById_", trackId);
assert.strictEqual(String(t1.status), "published", "track published (approval off)");
const channelPosts = bot.sent.filter((s) => s.chat === "-1002");
assert.ok(channelPosts.length >= 1, "track posted to the channel (" + channelPosts.length + ")");

// 8) force-join gate blocks a listener without membership
bot.makeMember("-1002", 111, "left");
click(sandbox, listener, "t:" + trackId);
assert.ok(/عضویت|member|عضو/.test(bot.lastText(111)), "join gate shown");
// and opens after joining
bot.makeMember("-1002", 111, "member");
click(sandbox, listener, "fj:check:t:" + trackId);
send(sandbox, listener, "/start");
click(sandbox, listener, "d:newest");
assert.ok(/Midnight Drive/.test(bot.texts(111)), "new track listed publicly");

// 9) download flow records stats and sends the file
click(sandbox, listener, "t:" + trackId);
click(sandbox, listener, "dl:full:" + trackId);
const afterDownload = sandbox.__call("trackById_", trackId);
assert.ok(Number(afterDownload.downloads) >= 1, "download counted");
assert.ok(bot.sent.some((s) => s.chat === "111" && s.method === "sendAudio"), "file delivered");

// 10) deep link to the track (deep links are gated by the same forced-membership rules)
const other = user(333);
bot.makeMember("-1002", 333, "member");
start(sandbox, other, "track_" + trackId);
assert.ok(/Midnight Drive/.test(bot.lastText(333)), "deep link opens the track");

// 11) remixer page + follow
start(sandbox, other, "remixer_" + remRow.remixer_id);
assert.ok(/Night Producer/.test(bot.lastText(333)), "remixer page opens");
click(sandbox, other, "r:follow:" + remRow.remixer_id);
assert.ok(sandbox.__call("isFollowing_", 333, remRow.remixer_id), "follow recorded");

// 12) auto capture: manual channel post becomes a downloadable track under the post
channelPost(sandbox, "-1002", { audio: { file_id: "CAP1", file_unique_id: "UCAP", duration: 180, title: "Channel Exclusive", performer: "Some Artist", mime_type: "audio/mpeg", file_size: 5000000 } });
const captured = sandbox.__call("rows_", "Tracks").find((t) => t.source === "channel");
assert.ok(captured, "channel post captured");
assert.ok(sandbox.__call("fileOf_", captured.track_id, "full"), "captured file stored");
assert.ok(bot.sent.some((s) => s.chat === "-1002" && /دریافت|REXREMIX/.test(s.text)), "download card posted under the post");

// 13) support ticket
click(sandbox, listener, "sup.new");
click(sandbox, listener, "sup.cat:broken_file");
send(sandbox, listener, "فایل باز نمی‌شود");
const ticket = sandbox.__call("rows_", "SupportTickets")[0];
assert.ok(ticket && ticket.code, "ticket created with tracking code");
const code = String(ticket.code);
click(sandbox, admin, "c:tickets:open");
assert.ok(bot.lastText(900).includes(code) || bot.texts(900).includes(code), "ticket visible to staff");
if (bot.button(900, code)) click(sandbox, admin, bot.button(900, code).callback_data);
click(sandbox, admin, "c:treply:" + ticket.ticket_id);
send(sandbox, admin, "دوباره تلاش کن");
assert.ok(bot.texts(111).includes("دوباره تلاش کن"), "reply delivered to the user");

// 14) payment → subscription → plan limits
sandbox.__call("setCfg_", "PAYMENT_CARD_NUMBER", "6037");
click(sandbox, remixer, "s.sub");
click(sandbox, remixer, "s.buy:PRO");
send(sandbox, remixer, "123456");
const pay = sandbox.__call("rows_", "Payments")[0];
assert.ok(pay, "payment request stored");
click(sandbox, admin, "c:payok:" + pay.payment_id);
assert.strictEqual(String(sandbox.__call("remixerById_", remRow.remixer_id).plan_id), "PRO", "plan activated after approval");
assert.strictEqual(String(sandbox.limitOf_(sandbox.__call("remixerById_", remRow.remixer_id), "max_channels")), "5");

// 15) scheduled publishing (coming soon + release)
sandbox.__call("setCfg_", "TRACK_APPROVAL_MODE", "none");
click(sandbox, remixer, "s.new");
send(sandbox, remixer, "", { audio: { file_id: "FULL2", file_unique_id: "U20", duration: 210, title: "Future Track", performer: "A", mime_type: "audio/mpeg", file_size: 8000000 } });
send(sandbox, remixer, "رد شو");
send(sandbox, remixer, "", { photo: [{ file_id: "COVER2", file_unique_id: "C2" }] });
send(sandbox, remixer, "Future Track Remix");
send(sandbox, remixer, "A");
send(sandbox, remixer, "رد شو");
send(sandbox, remixer, "رد شو");
send(sandbox, remixer, "رد شو");
send(sandbox, remixer, "02:00");
const t2row = sandbox.__call("rows_", "Tracks").find((t) => t.title === "Future Track Remix");
assert.ok(t2row, "second draft created");
click(sandbox, remixer, "s.wrel:" + t2row.track_id + ":schedule");
send(sandbox, remixer, "+2h");
click(sandbox, remixer, "s.wpub:" + t2row.track_id + ":yes");
click(sandbox, remixer, "s.wsubmit:" + t2row.track_id);
const t2 = sandbox.__call("trackById_", t2row.track_id);
assert.ok(["scheduled", "coming_soon"].indexOf(String(t2.status)) >= 0, "future track queued (" + t2.status + ")");
// make it due and run the queue
sandbox.__call("put_", "Tracks", Object.assign({}, t2, { release_at: Date.now() - 1000 }));
sandbox.__call("publishQueueJob");
assert.strictEqual(String(sandbox.__call("trackById_", t2row.track_id).status), "published", "queue published the due track");

// 16) playlists
click(sandbox, listener, "go:t:" + trackId);
click(sandbox, listener, "p:add:" + trackId);
click(sandbox, listener, "p:new:" + trackId);
send(sandbox, listener, "بهترین ترپ‌ها");
const pl = sandbox.__call("rows_", "Playlists")[0];
assert.ok(pl, "playlist created");
assert.strictEqual(sandbox.__call("playlistItems_", pl.playlist_id).length, 1, "track added");

// 17) search by typo still finds the track
send(sandbox, listener, "midnigt drive");
assert.ok(/Midnight/i.test(bot.texts(111)), "fuzzy search finds the track");

// 18) admin archive + picks
click(sandbox, admin, "c.archive");
assert.ok(bot.lastText(900).length > 0);

// 19) notification queue runs and delivers follower notifications
sandbox.__call("notifWorker_", 50);
assert.ok(bot.sent.some((s) => s.chat === "333" && /ریمیکس|منتشر/.test(s.text)), "followers notified");

// 20) health: every table sheet exists and has headers
const report = sandbox.__call("healthCheck");
Object.keys(report.sheets).forEach((n) => assert.notStrictEqual(report.sheets[n], "ERR", "sheet " + n));

// 21) admin subscriptions screen + playlist delete confirmation + popular-search signature
click(sandbox, admin, "c.subs");
assert.ok(/اشتراک‌ها/.test(bot.lastText(900)), "subscriptions screen opens");
click(sandbox, listener, "go:u.pl:0");
click(sandbox, listener, "u.pldelall:" + pl.playlist_id);
assert.ok(/حذف شود/.test(bot.lastText(111)), "playlist delete asks for confirmation");
click(sandbox, listener, "u.pldelok:" + pl.playlist_id);
assert.strictEqual(sandbox.__call("rows_", "Playlists").length, 0, "playlist deleted after confirmation");
const qs = "midnigt drive";
click(sandbox, listener, "q:" + sandbox.__call("sig_", qs, 6) + ":" + encodeURIComponent(qs));
assert.ok(/Midnight/i.test(bot.texts(111)), "signed popular search runs");
click(sandbox, listener, "q:deadbeef:midnigt%20drive");
assert.ok(/منقضی/.test(bot.texts(111)), "forged popular search is rejected");

// 22) audit: no plain esc( / no missing table keys / every emitted callback handled
const bundle = fs.readFileSync(path.join(__dirname, "..", "code.js"), "utf8");
assert.ok(!/[^_\w]esc\(/.test(bundle), "no un-suffixed esc() calls in the bundle");
const tKeys = new Set(Object.keys(sandbox.T).map((k) => k));
const used = new Set((bundle.match(/\bT\.[A-Z][A-Z0-9_]*/g) || []).map((x) => x.slice(2)));
const missingT = [...used].filter((k) => !tKeys.has(k));
assert.deepStrictEqual(missingT, [], "all T.* keys exist");
assert.ok(/^const SCHEMA = {\.{0,3}$/m.test(bundle.replace(/\r/g, "")) || /SCHEMA\s*=\s*\{/.test(bundle), "schema present");

// 23) design audit: every inline keyboard shown in the journey offers a way back or home
const noBack = [];
bot.sent.forEach((m) => {
  const kb = m.kb && m.kb.inline_keyboard;
  if (!kb) return;
  // channel posts, delivered files and one-tap notifications are not "screens" — skip them
  if (String(m.chat).startsWith("-") || m.method !== "sendMessage") return;
  const data = kb.flat().map((b) => b.callback_data || "").filter(Boolean);
  if (!data.length) return; // URL-only rows
  // deep-links straight into content (t:, dl:, sup.mine) are allowed to stand alone
  if (data.some((d) => d.indexOf("t:") === 0 || d.indexOf("dl:") === 0)) return;
  const has = data.some((d) => d === "x:back" || d === "x:home" || d.indexOf("go:") === 0 || d.indexOf("s.home") === 0);
  // keyboards that are only ⬅️+🏠 added by the nav guard are "escapeable" by design
  if (!has) noBack.push(String(m.text || "").slice(0, 50).replace(/\n/g, " ") + "  ::  " + data.join(","));
});
assert.deepStrictEqual(noBack, [], "every screen keeps a way back (" + noBack.slice(0, 5).join(" | ") + ")");

// 23b) legacy dotted control verbs still reach the panel (x.adnew, x.backup, x.usersearch)
click(sandbox, admin, "x.usersearch");

assert.ok(/شناسه، نام یا آیدی/.test(bot.lastText(900)), "legacy x.usersearch opens the user search");
send(sandbox, admin, "111");
assert.ok(/نتیجه|👤/.test(bot.lastText(900)), "user search answers with a result");

// 24) token setup: the dialog validates the token you typed (this used to fail with
//     "BOT_TOKEN missing" because getMe ran before the token was stored)
const goodTok = "123456789:AAHk9xyzQwErTyUiOpAsDfGhJkLzXcVbNm0";
env.ui.alerts.length = 0; env.ui.prompts.length = 0; env.ui.answer = goodTok;
env.fetchUrls = [];
sandbox.__call("saveBotToken");
assert.ok(env.fetchUrls.length > 0 && env.fetchUrls.every((u) => u.indexOf("/bot" + goodTok + "/") > 0),
  "getMe was called with the token just typed");
assert.ok(/توکن ثبت شد/.test(String(env.ui.alerts.slice(-1)[0] || "")), "token dialog accepted a valid token: " + env.ui.alerts.slice(-1)[0]);
assert.strictEqual(sandbox.__call("scriptProp_", "BOT_TOKEN"), goodTok, "token stored in Script Properties");
assert.strictEqual(String(sandbox.__call("cfg_", "BOT_USERNAME")), "REXREMIX_TEST_BOT", "bot username read from getMe");
// a pasted token with stray spaces / a "bot" prefix still works
env.ui.alerts.length = 0; env.ui.answer = "  bot" + goodTok + "\n";
sandbox.__call("saveBotToken");
assert.ok(/توکن ثبت شد/.test(String(env.ui.alerts.slice(-1)[0] || "")), "token is normalised (spaces, bot prefix)");
// a rejected token reports Telegram's own reason, not a storage error
env.ui.alerts.length = 0; env.ui.answer = "123456789:INVALIDtokenvalue000000000000000000";
bot.tokenOverride = "reject";
sandbox.__call("saveBotToken");
bot.tokenOverride = null;
const badMsg = String(env.ui.alerts.slice(-1)[0] || "");
assert.ok(/قبول نکرد|Unauthorized/.test(badMsg), "invalid token explains Telegram's rejection: " + badMsg);
assert.ok(!/BOT_TOKEN missing/.test(badMsg), "no misleading 'BOT_TOKEN missing' for a bad token");
// malformed token is caught before any network call
env.ui.alerts.length = 0; env.ui.answer = "abc";
sandbox.__call("saveBotToken");
assert.ok(/فرمت/.test(String(env.ui.alerts.slice(-1)[0] || "")), "malformed token is rejected locally");
// the real token still works for API calls afterwards
assert.ok(sandbox.__call("resolveBotToken_") === goodTok, "resolver returns the stored token");
assert.ok(sandbox.__call("telegramCallWith_", goodTok, "getMe", {}).ok, "explicit-token getMe works");
// the exact reported bug: nothing stored yet (or a corrupt value) and the user types a good token
sandbox.__call("delScriptProp_", "BOT_TOKEN");
assert.strictEqual(sandbox.__call("resolveBotToken_"), "", "no stored token at start of this case");
assert.ok(/BOT_TOKEN|توکن/.test(sandbox.__call("diagnoseToken_")), "diagnosis explains the missing token");
env.ui.alerts.length = 0; env.ui.answer = goodTok;
sandbox.__call("saveBotToken");
assert.ok(/توکن ثبت شد/.test(String(env.ui.alerts.slice(-1)[0] || "")), "saving works when nothing was stored before");
assert.strictEqual(sandbox.__call("resolveBotToken_"), goodTok, "token resolvable right after saving");
// a corrupt stored value must not break the dialog either
sandbox.__call("setScriptProp_", "BOT_TOKEN", "garbage-token");
env.ui.alerts.length = 0; env.ui.answer = goodTok;
sandbox.__call("saveBotToken");
assert.ok(/توکن ثبت شد/.test(String(env.ui.alerts.slice(-1)[0] || "")), "a corrupt stored token does not block a new one");
const diag = sandbox.__call("diagnoseToken_");
assert.ok(/Script Properties: ✅/.test(diag) && /getMe: ✅/.test(diag), "diagnosis is readable");

// 25) anti-fraud: a download burst marks the track and drops its trend weight
const burst = sandbox.__call("listTracks_", { mode: "newest" })[0];
for (let i = 0; i < 130; i++) sandbox.__call("fraudAuditDownload_", "5" + i, burst);

const lvl = sandbox.__call("fraudFlag_", burst.track_id).level;
assert.ok(lvl >= 2, "burst flagged (" + lvl + ")");
assert.ok(sandbox.__call("fraudWeight_", burst.track_id) < 1, "flagged track is down-weighted in ranking");
assert.ok(bot.sent.some((s) => s.chat === "900" && /ترافیک مصنوعی/.test(s.text)), "admins warned about the burst");

// 26) screen sweep: every public/studio/control screen renders without throwing
const adminCtx = { userId: "900", chatId: "900", isCb: false, messageId: 0, msg: {}, text: "", inlineId: null };
const remCtx = { userId: "222", chatId: "222", isCb: false, messageId: 0, msg: {}, text: "", inlineId: null };
const lisCtx = { userId: "111", chatId: "111", isCb: false, messageId: 0, msg: {}, text: "", inlineId: null };
const tkRow = sandbox.__call("rows_", "Tickets")[0] || {};
const payRow = sandbox.__call("rows_", "Payments")[0] || {};
const adRow = sandbox.__call("rows_", "Ads")[0] || {};
const campRow = sandbox.__call("rows_", "Campaigns")[0] || {};
const st = sandbox.__call("rows_", "Settings").find((r) => r.key && r.key.indexOf("fraud:") === 0) || { key: "ADMIN_IDS" };
const screens = [
  ["showHome_", lisCtx], ["showTrackList_", lisCtx, "trending", 0], ["showTrackList_", lisCtx, "archive", 0],
  ["showArchive_", lisCtx, "newest", 0], ["showSearch_", lisCtx], ["showRemixersList_", lisCtx, 0],
  ["showRemixer_", lisCtx, remRow.remixer_id], ["showRemixerTracks_", lisCtx, remRow.remixer_id, 0, "0"],
  ["showTrack_", lisCtx, trackId], ["showAccount_", lisCtx], ["showDownloadHistory_", lisCtx, 0],
  ["showFavorites_", lisCtx, 0], ["showFollows_", lisCtx, 0], ["showNotifSettings_", lisCtx],
  ["showPlaylists_", lisCtx, 0], ["showStudioHome_", remCtx], ["showStudioTracks_", remCtx, 0],
  ["showStudioTrack_", remCtx, trackId], ["showChannels_", remCtx], ["showChannel_", remCtx, chRow.channel_id],
  ["showChannelUsages_", remCtx, chRow.channel_id], ["showChannelOptions_", remCtx, chRow.channel_id],
  ["showChannelTemplate_", remCtx, chRow.channel_id], ["showChannelStats_", remCtx, chRow.channel_id],
  ["showChannelReleases_", remCtx, chRow.channel_id, 0], ["showStudioFj_", remCtx], ["showStudioStats_", remCtx],
  ["showStudioLinks_", remCtx], ["showStudioProfile_", remCtx], ["showStudioSub_", remCtx],
  ["showTeam_", remCtx], ["showTeamList_", remCtx], ["showTeamLog_", remCtx], ["showCampaigns_", remCtx],
  ["showMyPayments_", remCtx], ["showTopTracks_", remCtx, 0], ["showControlHome_", adminCtx],
  ["showControlUsers_", adminCtx, 0], ["showControlUser_", adminCtx, "111"], ["showControlRemixers_", adminCtx, 0],
  ["showControlRemixer_", adminCtx, remRow.remixer_id], ["showControlTrack_", adminCtx, trackId],
  ["showControlArchive_", adminCtx, 0], ["showControlReleases_", adminCtx, 0], ["showControlTrends_", adminCtx],
  ["showControlPicks_", adminCtx], ["showControlRevenue_", adminCtx], ["showControlSubs_", adminCtx, 0],
  ["showPaymentsList_", adminCtx, "all"], ["showControlPlans_", adminCtx], ["showPlanEditor_", adminCtx, "PRO"],
  ["showReferrals_", adminCtx], ["showControlAds_", adminCtx], ["showControlTickets_", adminCtx, "open"],
  ["showTicket_", adminCtx, tkRow.ticket_id || "x"], ["showControlSuggestions_", adminCtx],
  ["showControlReports_", adminCtx], ["showControlStaff_", adminCtx], ["showControlSettings_", adminCtx],
  ["showControlFj_", adminCtx], ["showControlMaint_", adminCtx], ["showControlArchive_", adminCtx, 1],
  ["showControlSections_", adminCtx], ["showControlCampaigns_", adminCtx], ["showAnalytics_", adminCtx]
];
if (payRow.payment_id) screens.push(["showPayment_", adminCtx, payRow.payment_id]);
if (adRow.ad_id) screens.push(["showAdEditor_", adminCtx, adRow.ad_id]);
if (campRow.campaign_id) screens.push(["showCampaign_", remCtx, campRow.campaign_id]);
const broken = [];
screens.forEach(([fn, ...args]) => {
  try { sandbox.__call(fn, ...args); } catch (e) { broken.push(fn + ": " + String(e.message).slice(0, 120)); }
});
assert.deepStrictEqual(broken, [], "all screens render\n" + broken.join("\n"));

console.log("✅ smoke test passed");
console.log("   sheets: " + Object.keys(report.sheets).length + " · messages: " + bot.sent.length);
