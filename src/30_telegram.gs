// ───────────────────────────── Telegram Bot API ─────────────────────────────
let BOT_ID_MEMO_ = null;

function botToken_() { return scriptProp_("BOT_TOKEN"); }
function botUsername_() {
  const u = String(cfg_("BOT_USERNAME") || APP.BOT_USERNAME).replace(/^@/, "").trim();
  return u || APP.BOT_USERNAME;
}
function botLink_(param) { return "https://t.me/" + botUsername_() + (param ? "?start=" + param : ""); }
function botId_() {
  if (BOT_ID_MEMO_ != null) return BOT_ID_MEMO_;
  const me = tg_("getMe", {});
  BOT_ID_MEMO_ = me.ok ? String(me.result.id) : "";
  return BOT_ID_MEMO_;
}

function tgLog_(method, out) {
  const d = String(out && out.description || "");
  if (/query is too old|message is not modified|message to delete not found|message can't be deleted/i.test(d)) return;
  logError_("tg:" + method, d + (out && out.error_code ? " (" + out.error_code + ")" : ""));
}
// Low level call with retry on 429/5xx. Never throws.
function tg_(method, payload) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const out = callTelegram_(method, payload) || { ok: false, description: "no response" };
    last = out;
    const code = Number(out.error_code) || 0;
    if (out.ok) return out;
    if (code === 429 || code >= 500) {
      const wait = Number(out.parameters && out.parameters.retry_after) || (attempt + 1) * 2;
      if (wait > 15) break;
      sleep_(wait * 1000);
      continue;
    }
    break;
  }
  if (last && !last.ok) tgLog_(method, last);
  return last || { ok: false, description: "request failed" };
}
// Multipart upload (payload may contain Blobs).
function tgUpload_(method, payload) {
  const token = botToken_();
  if (!token) return { ok: false, description: "BOT_TOKEN missing" };
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/bot" + token + "/" + method, { method: "post", payload: payload, muteHttpExceptions: true });
    const out = JSON.parse(res.getContentText() || "{}");
    if (!out.ok) tgLog_(method, out);
    return out;
  } catch (e) {
    logError_("tgUpload:" + method, e);
    return { ok: false, description: String(e && e.message || e) };
  }
}

// ───────────────────────────── keyboards ─────────────────────────────
function B_(text, data) { return { text: text, callback_data: String(data) }; }
function G_(text, data) { return { text: text, callback_data: "go:" + String(data) }; }
function U_(text, url) { return { text: text, url: url }; }
function ikb_(rows) { return { inline_keyboard: rows.map(function (r) { return r.filter(Boolean); }) }; }
function rkb_(rows, o) {
  o = o || {};
  const kb = { keyboard: rows.map(function (r) { return r.filter(Boolean).map(function (b) { return { text: b }; }); }), resize_keyboard: true };
  if (o.persistent !== false) kb.is_persistent = true;
  if (o.oneTime) kb.one_time_keyboard = true;
  return kb;
}
function navRow_(home) {
  return home === false ? [B_("⬅️ بازگشت", "x:back")] : [B_("⬅️ بازگشت", "x:back"), B_("🏠 خانه", "x:home")];
}
function cancelKb_() { return rkb_([["❌ لغو"]], { oneTime: false }); }
function pageRow_(baseData, page, total) {
  if (total <= 1) return [];
  const row = [];
  if (page > 0) row.push(G_("◀️ قبلی", baseData + ":" + (page - 1)));
  row.push(B_("صفحه " + fa_(page + 1) + "/" + fa_(total), "x:noop"));
  if (page < total - 1) row.push(G_("بعدی ▶️", baseData + ":" + (page + 1)));
  return row;
}

// ───────────────────────────── messaging ─────────────────────────────
function markupOf_(kb) { return kb || undefined; }
function sendMsg_(chatId, text, kb, o) {
  o = o || {};
  const p = {
    chat_id: chatId, text: trunc_(text, 4000), parse_mode: o.parse === false ? undefined : "HTML",
    disable_web_page_preview: o.preview ? false : true, disable_notification: !!o.silent
  };
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  let r = tg_("sendMessage", p);
  if (!r.ok && /parse entities|can't parse|Unsupported start tag/i.test(String(r.description || ""))) {
    delete p.parse_mode;
    r = tg_("sendMessage", p);
  }
  if (!r.ok && /blocked by the user|user is deactivated|chat not found/i.test(String(r.description || "")) && o.userId) {
    markBotBlocked_(o.userId, true);
  }
  return r.ok ? r.result : null;
}
function editText_(chatId, messageId, text, kb, o) {
  o = o || {};
  const p = {
    chat_id: chatId, message_id: messageId, text: trunc_(text, 4000), parse_mode: o.parse === false ? undefined : "HTML",
    disable_web_page_preview: o.preview ? false : true
  };
  if (kb) p.reply_markup = markupOf_(kb);
  const r = tg_("editMessageText", p);
  if (r.ok) return r.result;
  if (/not modified/i.test(String(r.description || ""))) return { message_id: messageId };
  if (/parse entities|can't parse/i.test(String(r.description || ""))) {
    delete p.parse_mode;
    const r2 = tg_("editMessageText", p);
    if (r2.ok) return r2.result;
  }
  return null;
}
function editCaption_(chatId, messageId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, message_id: messageId, caption: trunc_(caption, 1000), parse_mode: "HTML" };
  if (kb) p.reply_markup = markupOf_(kb);
  const r = tg_("editMessageCaption", p);
  if (r.ok) return r.result;
  if (/not modified/i.test(String(r.description || ""))) return { message_id: messageId };
  return null;
}
function editMedia_(chatId, messageId, fileId, caption, kb) {
  const p = {
    chat_id: chatId, message_id: messageId,
    media: { type: "photo", media: fileId, caption: trunc_(caption, 1000), parse_mode: "HTML" }
  };
  if (kb) p.reply_markup = markupOf_(kb);
  const r = tg_("editMessageMedia", p);
  if (r.ok) return r.result;
  if (/not modified/i.test(String(r.description || ""))) return { message_id: messageId };
  return null;
}
function editKb_(chatId, messageId, kb) {
  const r = tg_("editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: kb });
  return r.ok;
}
function delMsg_(chatId, messageId) {
  if (!chatId || !messageId) return false;
  return tg_("deleteMessage", { chat_id: chatId, message_id: messageId }).ok;
}
function sendPhoto_(chatId, fileId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, photo: fileId, caption: trunc_(caption || "", 1000), parse_mode: "HTML", disable_notification: !!o.silent };
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  const r = tg_("sendPhoto", p);
  return r.ok ? r.result : null;
}
function sendAudio_(chatId, fileId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, audio: fileId, disable_notification: !!o.silent };
  if (caption) p.caption = trunc_(caption, 1000);
  if (o.title) p.title = trunc_(o.title, 120);
  if (o.performer) p.performer = trunc_(o.performer, 120);
  if (o.duration) p.duration = Math.round(Number(o.duration) || 0);
  if (o.thumb) p.thumbnail = o.thumb;
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  const r = tg_("sendAudio", p);
  return r.ok ? r.result : null;
}
function sendDoc_(chatId, fileId, caption, kb, o) {
  o = o || {};
  const p = { chat_id: chatId, document: fileId, disable_notification: !!o.silent };
  if (caption) p.caption = trunc_(caption, 1000);
  if (kb) p.reply_markup = markupOf_(kb);
  if (o.replyTo) p.reply_to_message_id = o.replyTo;
  if (o.protect) p.protect_content = true;
  const r = tg_("sendDocument", p);
  return r.ok ? r.result : null;
}
function answerCb_(cbId, text, alert) {
  if (!cbId) return;
  const p = { callback_query_id: cbId };
  if (text) p.text = trunc_(text, 190);
  if (alert) p.show_alert = true;
  tg_("answerCallbackQuery", p);
}
function toast_(ctx, text, alert) { if (ctx && ctx.cbId) answerCb_(ctx.cbId, text, alert); }
function copyMsg_(toChatId, fromChatId, messageId) {
  const r = tg_("copyMessage", { chat_id: toChatId, from_chat_id: fromChatId, message_id: messageId });
  return r.ok ? r.result : null;
}
function getChat_(chatId) { const r = tg_("getChat", { chat_id: chatId }); return r.ok ? r.result : null; }
function getMember_(chatId, userId) { return tg_("getChatMember", { chat_id: chatId, user_id: userId }); }
function getAdmins_(chatId) { const r = tg_("getChatAdministrators", { chat_id: chatId }); return r.ok ? r.result : []; }
function exportInvite_(chatId) { const r = tg_("exportChatInviteLink", { chat_id: chatId }); return r.ok ? String(r.result) : ""; }
function makeInvite_(chatId, name) {
  const r = tg_("createChatInviteLink", { chat_id: chatId, name: trunc_(name || "REX REMIX", 30) });
  return r.ok ? String(r.result.invite_link) : "";
}
function getFile_(fileId) { const r = tg_("getFile", { file_id: fileId }); return r.ok ? r.result : null; }
function downloadFileBlob_(filePath) {
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/file/bot" + botToken_() + "/" + filePath, { muteHttpExceptions: true });
    return res.getBlob();
  } catch (e) { logError_("downloadFileBlob_", e); return null; }
}

// Transport is swappable so the same code runs in production (Bot API) and in tests
// (an in-memory fake). Both return the raw Telegram response: {ok, result, description}.
let TRANSPORT_HTTP_ = null;
function setTransport_(fn) { TRANSPORT_HTTP_ = fn || null; }
function callTelegram_(method, payload) {
  if (TRANSPORT_HTTP_) { try { return TRANSPORT_HTTP_(method, payload) || { ok: false, description: "no response" }; } catch (e) { return { ok: false, description: String(e && e.message || e) }; } }
  const token = botToken_();
  if (!token) return { ok: false, description: "BOT_TOKEN missing" };
  try {
    const res = UrlFetchApp.fetch("https://api.telegram.org/bot" + token + "/" + method, {
      method: "post", contentType: "application/json", payload: JSON.stringify(payload || {}), muteHttpExceptions: true
    });
    return JSON.parse(res.getContentText() || "{}");
  } catch (e) { return { ok: false, description: String(e && e.message || e) }; }
}

// ───────────────────────────── update context + rendering ─────────────────────────────
function ctxFromMsg_(m) {
  return {
    chatId: String(m.chat.id), userId: String(m.from.id), msg: m, messageId: m.message_id, cbId: "", data: "",
    text: String(m.text || m.caption || "").trim(), from: m.from, isCb: false, inlineId: ""
  };
}
function ctxFromCb_(cb) {
  const m = cb.message || null;
  return {
    chatId: m ? String(m.chat.id) : String(cb.from.id), userId: String(cb.from.id), msg: m, messageId: m ? m.message_id : 0,
    cbId: cb.id, data: String(cb.data || ""), text: "", from: cb.from, isCb: true, inlineId: cb.inline_message_id || ""
  };
}
function hasMedia_(m) { return !!(m && (m.photo || m.audio || m.document || m.video || m.animation || m.voice)); }

// Sends a new message, or edits the callback's message in place when possible.
// o: {photo, audio, doc, preview, silent, replyTo, forceNew, protect}
// Design rule: every submenu keeps a way back — an inline keyboard that has no
// "back"/"home"/"go:" button gets a ⬅️ back + 🏠 home row automatically.
function hasNavRow_(kb) {
  if (!kb || !kb.inline_keyboard) return true; // reply keyboards carry their own menu
  const data = [];
  kb.inline_keyboard.forEach(function (row) { (row || []).forEach(function (b) { if (b && b.callback_data) data.push(String(b.callback_data)); }); });
  if (!data.length) return true; // URL-only keyboards
  if (data.indexOf("x:noop") >= 0 && data.length === 1) return true;
  return data.some(function (d) { return d === "x:back" || d === "x:home" || d.indexOf("go:") === 0; });
}
function ensureNav_(kb, ctx) {
  if (hasNavRow_(kb)) return kb;
  const home = String(ctx && ctx.chatId ? "" : "") + B_("🏠 خانه", "x:home");
  const rows = (kb.inline_keyboard || []).slice();
  rows.push([B_("⬅️ بازگشت", "x:back"), home]);
  return { inline_keyboard: rows };
}
function render_(ctx, text, kb, o) {
  o = o || {};
  text = String(text == null ? "" : text);
  kb = ensureNav_(kb, ctx);
  if (ctx.isCb && ctx.messageId && !o.forceNew && !ctx.inlineId) {
    const media = hasMedia_(ctx.msg);
    if (o.photo) {
      if (media && ctx.msg.photo) {
        const r = editMedia_(ctx.chatId, ctx.messageId, o.photo, text, kb);
        if (r) return r;
      }
      const r = sendPhoto_(ctx.chatId, o.photo, text, kb, o);
      if (r) delMsg_(ctx.chatId, ctx.messageId);
      return r;
    }
    if (media) {
      if (text.length <= 1000) {
        const r = editCaption_(ctx.chatId, ctx.messageId, text, kb, o);
        if (r) return r;
      }
      const r = sendMsg_(ctx.chatId, text, kb, o);
      if (r) delMsg_(ctx.chatId, ctx.messageId);
      return r;
    }
    const r = editText_(ctx.chatId, ctx.messageId, text, kb, o);
    if (r) return r;
  }
  if (o.photo) return sendPhoto_(ctx.chatId, o.photo, text, kb, o);
  if (o.audio) return sendAudio_(ctx.chatId, o.audio, text, kb, o);
  if (o.doc) return sendDoc_(ctx.chatId, o.doc, text, kb, o);
  return sendMsg_(ctx.chatId, text, kb, o);
}
function reply_(ctx, text, kb, o) { return render_(ctx, text, kb, Object.assign({ forceNew: true }, o || {})); }

// ───────────────────────────── file helpers ─────────────────────────────
// Returns {file_id, file_unique_id, kind, title, performer, duration, file_name, mime_type, file_size, thumb} or null.
function audioFromMessage_(m) {
  let f = null, kind = "";
  if (m.audio) { f = m.audio; kind = "audio"; }
  else if (m.document && /^audio\//i.test(String(m.document.mime_type || ""))) { f = m.document; kind = "document"; }
  if (!f || !f.file_id) return null;
  return {
    file_id: String(f.file_id), file_unique_id: String(f.file_unique_id || ""), kind: kind,
    title: String(f.title || ""), performer: String(f.performer || ""), duration: Number(f.duration) || 0,
    file_name: String(f.file_name || ""), mime_type: String(f.mime_type || "audio/mpeg"), file_size: Number(f.file_size) || 0,
    thumb: f.thumbnail && f.thumbnail.file_id ? String(f.thumbnail.file_id) : ""
  };
}
function photoFromMessage_(m) {
  let f = null;
  if (m.photo && m.photo.length) f = m.photo[m.photo.length - 1];
  else if (m.document && /^image\//i.test(String(m.document.mime_type || ""))) f = m.document;
  if (!f || !f.file_id) return null;
  return { file_id: String(f.file_id), file_unique_id: String(f.file_unique_id || ""), kind: "photo", file_size: Number(f.file_size) || 0 };
}
// Sends a stored track file (audio or document) to a chat.
function sendTrackFile_(chatId, f, caption, kb, o) {
  if (!f || !f.file_id) return null;
  if (f.tg_kind === "document") return sendDoc_(chatId, f.file_id, caption, kb, o);
  return sendAudio_(chatId, f.file_id, caption, kb, o);
}
