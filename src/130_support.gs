// ───────────────────────────── tickets, reports, suggestions ─────────────────────────────
const SUPPORT_CATEGORIES = {
  broken_file: { label: "فایل خراب / لینک نامعتبر", target: "track" },
  wrong_info: { label: "اطلاعات اشتباه", target: "track" },
  illegal: { label: "محتوای غیرمجاز", target: "track" },
  rights: { label: "شکایت حقوقی / مالکیت", target: "track" },
  channel_issue: { label: "مشکل اتصال کانال", target: "studio" },
  publish_issue: { label: "مشکل انتشار", target: "studio" },
  fj_issue: { label: "مشکل عضویت اجباری", target: "studio" },
  file_issue: { label: "مشکل دریافت فایل", target: "studio" },
  payment_issue: { label: "مشکل پرداخت", target: "studio" },
  ownership: { label: "درخواست تغییر مالکیت پنل", target: "studio" },
  upgrade: { label: "درخواست ارتقای پلن", target: "studio" },
  suggestion: { label: "پیشنهاد / انتقاد", target: "any" },
  other: { label: "سایر موارد", target: "any" }
};
const REPORT_KINDS = {
  broken: "فایل خراب", wrong: "اطلاعات اشتباه", illegal: "محتوای غیرمجاز",
  rights: "شکایت حقوقی", bad_link: "لینک نامعتبر"
};
function teamCategories_() {
  return Object.keys(SUPPORT_CATEGORIES).filter(function (k) {
    const tg = SUPPORT_CATEGORIES[k].target;
    return tg === "studio" || tg === "any";
  });
}
function createTicket_(userId, category, subject, o) {
  o = o || {};
  const tid = uid_("TK"), now = Date.now();
  const code = uniqueCode_("REX", "code", T.TICKETS);
  put_(T.TICKETS, {
    ticket_id: tid, code: code, user_id: String(userId), remixer_id: String(o.remixerId || ""), category: category,
    subject: trunc_(subject, 200), priority: o.priority || "normal", status: "open", assigned_to: "", resolution: "",
    created_at: now, updated_at: now, closed_at: ""
  });
  addTicketMessage_(tid, "user", userId, o.text || subject);
  notifyAdmins_("ticket", "🎫 تیکت جدید «" + (SUPPORT_CATEGORIES[category] || {}).label + "»\nکد پیگیری: " + code + "\nاز: " + String(userId));
  return { id: tid, code: code };
}
function addTicketMessage_(ticketId, senderType, senderId, text) {
  return put_(T.TICKET_MESSAGES, {
    msg_id: uid_("TM"), ticket_id: String(ticketId), sender_type: senderType, sender_id: String(senderId || ""),
    text: trunc_(text, 3000), file_id: "", created_at: Date.now()
  });
}
function ticketMessages_(ticketId) {
  return rows_(T.TICKET_MESSAGES).filter(function (m) { return String(m.ticket_id) === String(ticketId); })
    .sort(function (a, b) { return ms_(a.created_at) - ms_(b.created_at); });
}
function ticket_(id) { return row_(T.TICKETS, String(id || "")); }
function ticketByCode_(code) { return rowBy_(T.TICKETS, "code", String(code || "").trim().toUpperCase()); }
function openTickets_(userId) { return rowsWhere_(T.TICKETS, "user_id", String(userId)).filter(function (t) { return t.status !== "closed"; }); }
function closeTicket_(ticketId, actorId, resolution) {
  return patch_(T.TICKETS, ticketId, { status: "closed", resolution: trunc_(resolution || "", 500), closed_at: Date.now(), updated_at: Date.now() });
}
// Creates a moderation report for a track; notifies the platform and the remixer.
function createReport_(userId, trackId, kind, text) {
  const t = trackById_(trackId);
  const id = uid_("RP");
  put_(T.REPORTS, {
    report_id: id, user_id: String(userId), target_type: "track", target_id: String(trackId), kind: kind,
    text: trunc_(text || "", 1000), status: "open", resolution: "", resolved_by: "", created_at: Date.now(), resolved_at: ""
  });
  if (t) {
    bump_(T.TRACKS, t.track_id, "reports", 1);
    if (kind === "illegal" || kind === "rights") {
      patch_(T.TRACKS, t.track_id, { status: "stopped" });
      notifyRemixer_(t.remixer_id, "report", "⚠️ اثر «" + trunc_(t.title, 50) + "» به دلیل گزارش «" + (REPORT_KINDS[kind] || kind) + "» موقتاً متوقف شد.");
    }
  }
  notifyAdmins_("report", "🚩 گزارش جدید: " + (REPORT_KINDS[kind] || kind) + (t ? "\nاثر: " + trunc_(t.title, 60) : "\nشناسه: " + trackId));
  return id;
}
