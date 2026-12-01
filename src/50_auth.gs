// ───────────────────────────── users, staff, remixers, channels, plans ─────────────────────────────
function user_(userId) { return row_(T.USERS, String(userId || "")); }
function isBlocked_(userId) { const u = user_(userId); return !u || String(u.status) === "blocked"; }
function markBotBlocked_(userId, flag) {
  const u = user_(userId);
  if (!u) return;
  const meta = json_(u.meta, {});
  if (!!meta.botBlocked === !!flag) return;
  meta.botBlocked = !!flag;
  patch_(T.USERS, u.user_id, { meta: JSON.stringify(meta) });
}
function botBlocked_(userId) { const u = user_(userId); return !!(u && json_(u.meta, {}).botBlocked); }
function uniqueRefCode_() {
  for (let i = 0; i < 10; i++) {
    const c = rand_(6).toUpperCase();
    if (!rowBy_(T.USERS, "ref_code", c)) return c;
  }
  return rand_(8).toUpperCase();
}
// Creates the user on first contact, otherwise refreshes the Telegram profile fields.
function ensureUser_(from, src) {
  const id = String(from.id), now = Date.now();
  let u = row_(T.USERS, id);
  if (!u) {
    u = put_(T.USERS, {
      user_id: id, username: from.username || "", first_name: from.first_name || "", last_name: from.last_name || "",
      menu_mode: "discover", status: "active", joined_at: now, last_seen_at: now,
      source: (src && src.type) || "direct", source_ref: (src && src.ref) || "",
      source_remixer: (src && src.remixerId) || "", source_channel: (src && src.channelId) || "",
      source_campaign: (src && src.campaign) || "",
      ref_code: uniqueRefCode_(), invited_by: (src && src.type === "invite") ? src.ref : "",
      special_access: "false", notif_release: "true", notif_pick: "true", notif_coming: "true",
      notif_suggest: "true", notif_support: "true", downloads_count: 0, plays_count: 0,
      search_history: "[]", blocked_reason: "", meta: "{}"
    });
    u._new = true;
    statBump_("g", "new_users", 1);
    if (src && src.remixerId) statBump_("r:" + src.remixerId, "new_users", 1);
    if (src && src.channelId) statBump_("c:" + src.channelId, "new_users", 1);
    if (src && src.campaign) statBump_("k:" + src.campaign, "new_users", 1);
    if (src && src.type === "invite") {
      // referral bookkeeping + the promised trial bonus for the new account's future panel
      const ref = row_(T.REFERRALS, String(src.ref));
      if (ref) {
        patch_(T.REFERRALS, ref.code, { used_count: (Number(ref.used_count) || 0) + 1 });
        const bonus = cfgNum_("INVITE_BONUS_DAYS", 7);
        if (bonus > 0) {
          patch_(T.USERS, id, { meta: JSON.stringify({ invite: { code: ref.code, bonus_days: bonus, by: ref.owner_user_id } }) });
          notifyUser_(ref.owner_user_id, "🎁 یک نفر با کد دعوت تو وارد REX شد.\n" + fa_(bonus) + " روز اعتبار هدیه برای پنل تو ثبت می‌شود.");
        }
      }
    }
  } else {
    const p = {};
    if (from.username && from.username !== u.username) p.username = from.username;
    if (from.first_name && from.first_name !== u.first_name) p.first_name = from.first_name;
    if (from.last_name && from.last_name !== u.last_name) p.last_name = from.last_name;
    if (now - ms_(u.last_seen_at) > 60000) p.last_seen_at = now;
    if (Object.keys(p).length) u = patch_(T.USERS, id, p);
    u._new = false;
  }
  return u;
}
function displayName_(u) {
  if (!u) return "کاربر";
  const n = ((u.first_name || "") + " " + (u.last_name || "")).trim();
  return n || (u.username ? "@" + u.username : String(u.user_id));
}
function specialAccess_(userId) { const u = user_(userId); return !!(u && bool_(u.special_access)); }

// ── platform staff (REX CONTROL)
function adminIds_() { return String(cfg_("ADMIN_IDS") || "").split(/[\s,،]+/).filter(Boolean); }
function staff_(userId) { return row_(T.STAFF, String(userId) + "|"); }
function isSuperAdmin_(userId) {
  if (adminIds_().indexOf(String(userId)) >= 0) return true;
  const s = staff_(userId);
  return !!(s && bool_(s.active) && s.role === "super_admin");
}
function hasPerm_(userId, perm) {
  if (isSuperAdmin_(userId)) return true;
  const s = staff_(userId);
  if (!s || !bool_(s.active)) return false;
  const perms = ROLE_PERMS[s.role] || [];
  return perms.indexOf("*") >= 0 || perms.indexOf(perm) >= 0;
}
function staffRole_(userId) { const s = staff_(userId); return s && bool_(s.active) ? String(s.role) : ""; }
function staffList_() { return rows_(T.STAFF).filter(function (s) { return !s.remixer_id; }); }
function allAdminIds_() {
  const out = adminIds_().slice();
  staffList_().forEach(function (s) { if (bool_(s.active) && out.indexOf(String(s.user_id)) < 0) out.push(String(s.user_id)); });
  return out;
}

// ── remixer accounts & team roles (REX STUDIO)
function remixerById_(id) { return row_(T.REMIXERS, String(id || "")); }
function liveRemixer_(id) { const r = remixerById_(id); return r && r.status !== "deleted" ? r : null; }
function remixerBySlug_(slug) {
  const s = slug_(slug);
  return rows_(T.REMIXERS).find(function (r) { return String(r.slug) === s; }) || null;
}
function remixerByOwner_(userId) {
  return rows_(T.REMIXERS).find(function (r) { return String(r.owner_user_id) === String(userId) && r.status !== "deleted"; }) || null;
}
function publicRemixers_() { return rows_(T.REMIXERS).filter(function (r) { return r.status === "active"; }); }
function teamRole_(userId, remixerId) {
  const r = remixerById_(remixerId);
  if (!r) return "";
  if (String(r.owner_user_id) === String(userId)) return "owner";
  const s = row_(T.STAFF, String(userId) + "|" + String(remixerId));
  return s && bool_(s.active) ? String(s.role) : "";
}
function teamCan_(userId, remixerId, perm) {
  const role = teamRole_(userId, remixerId);
  const p = TEAM_PERMS[role] || [];
  return p.indexOf("*") >= 0 || p.indexOf(perm) >= 0;
}
function teamList_(remixerId) { return rowsWhere_(T.STAFF, "remixer_id", String(remixerId)); }
// [{remixer, role}] for every panel the user can open.
function myRemixers_(userId) {
  const out = [];
  rows_(T.REMIXERS).forEach(function (r) {
    if (r.status === "deleted") return;
    const role = teamRole_(userId, r.remixer_id);
    if (role) out.push({ remixer: r, role: role });
  });
  return out;
}
function studioRemixer_(userId) {
  const list = myRemixers_(userId);
  if (!list.length) return null;
  const pref = cacheGet_("studio:" + userId);
  const hit = pref && list.find(function (x) { return x.remixer.remixer_id === pref; });
  return (hit || list[0]).remixer;
}

// ── channels
function channelById_(id) { return row_(T.CHANNELS, String(id || "")); }
function channelsOf_(remixerId) {
  return rows_(T.CHANNELS).filter(function (c) {
    return String(c.remixer_id) === String(remixerId) && c.status !== "removed";
  }).sort(function (a, b) { return (Number(a.sort) || 0) - (Number(b.sort) || 0); });
}
function channelByChat_(chatId) {
  return rows_(T.CHANNELS).find(function (c) { return String(c.chat_id) === String(chatId) && c.status !== "removed"; }) || null;
}
function channelUsages_(ch) { return String((ch && ch.usages) || "").split(",").filter(function (u) { return !!USAGES[u]; }); }
function channelHasUsage_(ch, u) { return channelUsages_(ch).indexOf(u) >= 0; }
function postSettings_(ch) {
  const d = { demo: true, cover: true, comingSoon: true, silent: false, protect: false, pin: false };
  return Object.assign(d, json_(ch && ch.post_settings, {}));
}
function channelLabel_(ch) {
  if (!ch) return "";
  const u = String(ch.username || "").replace(/^@/, "");
  return u ? "@" + u : String(ch.title || "کانال");
}
function channelLink_(ch) {
  if (!ch) return "";
  const u = String(ch.username || "").replace(/^@/, "");
  if (u) return "https://t.me/" + u;
  return String(ch.invite_link || "");
}

// ── plans
function seedPlans_() {
  if (rows_(T.PLANS).length) return;
  const now = Date.now();
  [
    { plan_id: "FREE", name: "رایگان", price: 0, days: 0, max_channels: 2, max_scheduled: 5, advanced_stats: "false", max_team: 1, campaigns: "false", priority_support: "false", sort: 1 },
    { plan_id: "PRO", name: "حرفه‌ای", price: 300000, days: 30, max_channels: 5, max_scheduled: 30, advanced_stats: "true", max_team: 3, campaigns: "true", priority_support: "false", sort: 2 },
    { plan_id: "BUSINESS", name: "تجاری", price: 700000, days: 30, max_channels: 15, max_scheduled: 999, advanced_stats: "true", max_team: 10, campaigns: "true", priority_support: "true", sort: 3 }
  ].forEach(function (p) { put_(T.PLANS, Object.assign({ active: "true", created_at: now }, p)); });
}
function plan_(id) {
  let p = row_(T.PLANS, String(id || "FREE")) || row_(T.PLANS, "FREE");
  if (p) return p;
  seedPlans_();
  p = row_(T.PLANS, String(id || "FREE")) || row_(T.PLANS, "FREE");
  return p || { plan_id: "FREE", name: "رایگان", price: 0, days: 0, max_channels: 2, max_scheduled: 5, max_team: 1, advanced_stats: "false", campaigns: "false", priority_support: "false", active: "true", sort: 1 };
}
function planOf_(r) {
  if (!r) return plan_("FREE");
  const pid = String(r.plan_id || "FREE");
  if (pid !== "FREE" && r.plan_expires_at && ms_(r.plan_expires_at) < Date.now()) return plan_("FREE");
  return plan_(pid);
}
function limitOf_(r, key) {
  const p = planOf_(r);
  if (["advanced_stats", "campaigns", "priority_support"].indexOf(key) >= 0) return bool_(p[key]);
  return Number(p[key]) || 0;
}
function planLine_(r) {
  const p = planOf_(r);
  return p.name + (r && r.plan_id && r.plan_id !== "FREE" && r.plan_expires_at ? " (تا " + fmtDate_(r.plan_expires_at, false) + ")" : "");
}
