// ───────────────────────────── multi-layer forced membership ─────────────────────────────
// Layer 1: global REX channels. Layer 2: channels of the remixer whose content is being
// accessed. Results are cached briefly; access rules are re-checked right before a file
// is delivered. A channel the bot cannot read is reported (and fails open by default).
function fjRules_(remixerId) {
  const all = rows_(T.MEMBERSHIP_RULES).filter(function (r) { return bool_(r.active); });
  const bySort = function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); };
  const g = cfgBool_("FJ_ENABLED") ? all.filter(function (r) { return r.scope === "global"; }).sort(bySort) : [];
  const l = remixerId ? all.filter(function (r) {
    return r.scope === "remixer" && String(r.remixer_id) === String(remixerId);
  }).sort(bySort) : [];
  return g.concat(l);
}
function fjLink_(rule) {
  if (rule.invite_link) return String(rule.invite_link);
  const ch = rule.channel_id ? channelById_(rule.channel_id) : null;
  if (ch) { const l = channelLink_(ch); if (l) return l; }
  const id = String(rule.chat_id || "");
  if (/^@/.test(id)) return "https://t.me/" + id.slice(1);
  if (/^-100\d+$/.test(id)) {
    const info = getChat_(id);
    if (info && info.username) return "https://t.me/" + info.username;
    const inv = exportInvite_(id) || makeInvite_(id, "REX REMIX");
    if (inv) { patch_(T.MEMBERSHIP_RULES, rule.rule_id, { invite_link: inv }); return inv; }
  }
  return "";
}
function fjRuleError_(rule, err) {
  const now = Date.now();
  try { patch_(T.MEMBERSHIP_RULES, rule.rule_id, { last_check_at: now, last_error: trunc_(err, 200) }); } catch (e) {}
  const ck = "fjerr:" + rule.rule_id + ":" + dayKey_(now);
  if (cacheGet_(ck)) return;
  cachePut_(ck, "1", 86400);
  const txt = "⚠️ ربات به کانال عضویت اجباری «" + (rule.title || rule.chat_id) + "» دسترسی ندارد.\nخطا: " + trunc_(err, 140);
  if (rule.scope === "remixer" && rule.remixer_id) notifyRemixer_(rule.remixer_id, "fj_error", txt);
  notifyAdmins_("fj_error", txt);
}
// -> {ok, missing:[rule], errors:[{rule,error}]}
function fjCheck_(userId, remixerId, force) {
  const res = { ok: true, missing: [], errors: [] };
  const ttl = cfgNum_("FJ_CACHE_SECONDS", 45);
  fjRules_(remixerId).forEach(function (rule) {
    const ck = "fj:" + userId + ":" + rule.chat_id;
    let status = force ? "" : cacheGet_(ck);
    if (!status) {
      const r = getMember_(rule.chat_id, userId);
      if (r.ok) { status = String(r.result.status); cachePut_(ck, status, ttl); }
      else status = "error:" + String(r.description || "unknown");
    }
    if (status === "creator" || status === "administrator" || status === "member" || status === "restricted") return;
    if (status.indexOf("error:") === 0) { res.errors.push({ rule: rule, error: status.slice(6) }); fjRuleError_(rule, status.slice(6)); return; }
    res.missing.push(rule);
  });
  res.ok = res.missing.length === 0 && (res.errors.length === 0 || cfgBool_("FJ_FAIL_OPEN"));
  return res;
}
// Shows the join screen when the user is missing a channel. Returns true when access is granted.
function fjGate_(ctx, remixerId, next) {
  const res = fjCheck_(ctx.userId, remixerId, true);
  if (res.ok) return true;
  const lines = ["🚸 " + esc_(cfg_("FORCE_JOIN_TEXT"))];
  const g = res.missing.filter(function (r) { return r.scope === "global"; });
  const l = res.missing.filter(function (r) { return r.scope !== "global"; });
  if (g.length) { lines.push("\n🌐 <b>کانال‌های سراسری REX</b>"); g.forEach(function (r) { lines.push("• " + esc_(r.title || r.chat_id)); }); }
  if (l.length) {
    lines.push("\n🎛️ <b>" + esc_(cfg_("FJ_REMIXER_TEXT")) + "</b>");
    l.forEach(function (r) { lines.push("• " + esc_(r.title || r.chat_id)); });
  }
  if (res.errors.length) lines.push("\n⚠️ " + esc_(cfg_("FJ_ERROR_TEXT")));
  const kb = [], seen = {};
  res.missing.forEach(function (r) {
    const url = fjLink_(r);
    if (url && !seen[url]) { seen[url] = 1; kb.push([U_("📢 " + trunc_(r.title || "عضویت در کانال", 40), url)]); }
  });
  kb.push([B_("✅ بررسی عضویت", "fj:check:" + (next || ""))]);
  render_(ctx, lines.join("\n"), ikb_(kb));
  return false;
}
// Remixer whose rules apply to a callback target ("" = only global rules).
function remixerOfCb_(data) {
  const p = String(data || "").split(":");
  try {
    if (p[0] === "r") return ["follow", "tracks"].indexOf(p[1]) >= 0 ? (p[2] || "") : (p[1] || "");
    if (p[0] === "ch") { const c = channelById_(p[1]); return c ? c.remixer_id : ""; }
    if (p[0] === "t") { const t = trackById_(p[1]); return t ? t.remixer_id : ""; }
    if (p[0] === "dl" || p[0] === "ls" || p[0] === "lk") { const t = trackById_(p[2]); return t ? t.remixer_id : ""; }
  } catch (e) {}
  return "";
}
function fjCb_(ctx, parts) {
  const next = parts.slice(2).join(":");
  const res = fjCheck_(ctx.userId, remixerOfCb_(next), true);
  if (!res.ok) {
    toast_(ctx, "هنوز در همهٔ کانال‌ها عضو نشدی.", true);
    fjGate_(ctx, remixerOfCb_(next), next);
    return;
  }
  toast_(ctx, "عضویت تأیید شد ✅");
  if (!next) { showHome_(ctx); return; }
  dispatch_(ctx, next, true);
}
// Bot-side check used by admins: can the bot read membership and post in this chat?
function botRightsIn_(chatId) {
  const out = { ok: false, canPost: false, canCheck: false, title: "", username: "", error: "" };
  const info = getChat_(chatId);
  if (!info) { out.error = "کانال پیدا نشد یا ربات به آن دسترسی ندارد."; return out; }
  out.title = String(info.title || "");
  out.username = String(info.username || "");
  const me = getMember_(chatId, botId_() || 0);
  if (!me.ok) { out.error = String(me.description || "عضویت ربات بررسی نشد"); return out; }
  const st = me.result.status, r = me.result || {};
  out.ok = st === "administrator" || st === "creator";
  out.canPost = out.ok && (st === "creator" || r.can_post_messages !== false);
  out.canCheck = out.ok;
  if (!out.ok) out.error = "ربات باید ادمین کانال باشد.";
  else if (!out.canPost) out.error = "ربات اجازهٔ ارسال پیام در کانال را ندارد.";
  return out;
}
