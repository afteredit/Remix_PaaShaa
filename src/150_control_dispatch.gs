// ───────────────────────────── REX CONTROL callbacks ─────────────────────────────
function dispatchControl_(ctx, p, data, isBack, head) {
  // "c" = control panel · "x" = legacy dotted admin verbs (x.adnew, x.backup, …) map onto the same switch
  const legacy = head === "x";
  const act = legacy ? String(data || "").split(".")[1] || "" : (p[1] || "");
  if (legacy && act) p = ["c", act].concat(p.slice(1));
  const push = function () { if (!isBack) navPush_(ctx.userId, screen_(ctx.userId) || "c.home"); };
  if (!hasPerm_(ctx.userId, "dashboard")) { toast_(ctx, "دسترسی پنل مدیریت نداری.", true); return; }
  switch (act) {
    case "home": showControlHome_(ctx); return;
    case "users": push(); showControlUsers_(ctx, Number(p[2]) || 0); return;
    case "usersearch": setSess_(ctx.userId, "C_USER_SEARCH", {}); sendMsg_(ctx.chatId, "🔎 شناسه، نام یا آیدی کاربر را بفرست:", cancelKb_()); return;
    case "user": push(); showControlUser_(ctx, p[2]); return;
    case "ublock": {
      const u = user_(p[2]);
      if (!u) return;
      const blocked = String(u.status) === "blocked";
      patch_(T.USERS, u.user_id, { status: blocked ? "active" : "blocked", blocked_reason: blocked ? "" : "blocked by admin" });
      logAdmin_(ctx.userId, blocked ? "unblock_user" : "block_user", u.user_id);
      toast_(ctx, blocked ? "رفع مسدودی شد" : "مسدود شد");
      if (!blocked) notifyUser_(u.user_id, "⛔️ حساب شما توسط مدیریت مسدود شد.");
      showControlUser_(ctx, u.user_id);
      return;
    }
    case "uspecial": {
      const u = user_(p[2]);
      if (!u) return;
      patch_(T.USERS, u.user_id, { special_access: bool_(u.special_access) ? "false" : "true" });
      toast_(ctx, bool_(u.special_access) ? "دسترسی ویژه داده شد" : "دسترسی ویژه برداشته شد");
      showControlUser_(ctx, u.user_id);
      return;
    }
    case "umessage": setSess_(ctx.userId, "C_MSG_USER", { userId: p[2] }); sendMsg_(ctx.chatId, "💬 پیامی که برای کاربر " + esc_("`" + p[2] + "`") + " فرستاده می‌شود:", cancelKb_()); return;
    case "udls": {
      const list = myDownloads_(p[2], 20);
      render_(ctx, "📥 <b>تاریخچهٔ دریافت</b>\n" + (list.length ? list.map(function (x) { return "• " + esc_(trunc_(x.track.title, 40)) + " · " + relTime_(x.at); }).join("\n") : "—"), ikb_([[B_("⬅️ کاربر", "go:c.user:" + p[2])]]));
      return;
    }
    case "ufollows": {
      const list = followedRemixers_(p[2]);
      render_(ctx, "🎛 <b>دنبال‌شده‌ها</b>\n" + (list.length ? list.map(function (r) { return "• " + esc_(r.display_name); }).join("\n") : "—"), ikb_([[B_("⬅️ کاربر", "go:c.user:" + p[2])]]));
      return;
    }
    case "remixers": push(); showControlRemixers_(ctx, Number(p[2]) || 0); return;
    case "rem": push(); showControlRemixer_(ctx, p[2]); return;
    case "remverify": {
      const r = remixerById_(p[2]);
      if (!r) return;
      patch_(T.REMIXERS, r.remixer_id, { verified: bool_(r.verified) ? "false" : "true", updated_at: Date.now() });
      if (!bool_(r.verified)) { notifyRemixer_(r.remixer_id, "verify", "✅ پنل «" + esc_(r.display_name) + "» تأیید شد. نشان تأیید فعال شد."); logAdmin_(ctx.userId, "remixer_verify", r.remixer_id); }
      toast_(ctx, bool_(r.verified) ? "نشان حذف شد" : "تأیید شد ✅");
      showControlRemixer_(ctx, r.remixer_id);
      return;
    }
    case "remsuspend": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const nxt = r.status === "active" ? "suspended" : "active";
      patch_(T.REMIXERS, r.remixer_id, { status: nxt, updated_at: Date.now() });
      logAdmin_(ctx.userId, "remixer_" + nxt, r.remixer_id);
      notifyRemixer_(r.remixer_id, "status", nxt === "suspended" ? "⛔️ پنل «" + esc_(r.display_name) + "» توسط مدیریت تعلیق شد." : "✅ پنل «" + esc_(r.display_name) + "» فعال شد.");
      toast_(ctx, nxt === "suspended" ? "تعلیق شد" : "فعال شد");
      showControlRemixer_(ctx, r.remixer_id);
      return;
    }
    case "remplan": {
      const plans = rows_(T.PLANS);
      render_(ctx, "💼 پلن جدید برای پنل:", ikb_(plans.map(function (pl) { return [B_(pl.name + " (" + fa_(pl.days || 0) + " روز)", "c.remplanset:" + p[2] + ":" + pl.plan_id)]; }).concat([[B_("⬅️ پنل", "go:c.rem:" + p[2])]])));
      return;
    }
    case "remplanset": {
      const r = remixerById_(p[2]), pl = plan_(p[3]);
      if (!r || !pl) return;
      const exp = pl.plan_id === "FREE" ? "" : Date.now() + (Number(pl.days) || 30) * 86400000;
      patch_(T.REMIXERS, r.remixer_id, { plan_id: pl.plan_id, plan_expires_at: exp, updated_at: Date.now() });
      logAdmin_(ctx.userId, "plan_change", r.remixer_id, { plan: pl.plan_id });
      notifyRemixer_(r.remixer_id, "plan", "💼 پلن پنل «" + esc_(r.display_name) + "» به «" + esc_(pl.name) + "» تغییر کرد" + (exp ? " (تا " + fmtDate_(exp, false) + ")" : "") + ".");
      toast_(ctx, "پلن تغییر کرد");
      showControlRemixer_(ctx, r.remixer_id);
      return;
    }
    case "rembadge": setSess_(ctx.userId, "C_BADGE", { remixerId: p[2] }); sendMsg_(ctx.chatId, "🏅 نشان پنل را بفرست (مثلاً «ریمیکسر برگزیده»):", cancelKb_()); return;
    case "remtracks": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const list = tracksOfRemixer_(r.remixer_id);
      const pg = paginate_(list, Number(p[3]) || 0, 8);
      render_(ctx, "🎵 <b>آثار " + esc_(r.display_name) + "</b> (" + fa_(list.length) + ")", ikb_(pg.items.map(function (t) { return [B_(statusIcon_(t.status) + " " + trunc_(t.title || t.track_id, 32), "c.track:" + t.track_id)]; })
        .concat([pageRow_("c.remtracks:" + p[2], pg.page, pg.total), [B_("⬅️ پنل", "go:c.rem:" + p[2])]])));
      return;
    }
    case "remchs": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const chs = channelsOf_(r.remixer_id);
      render_(ctx, "📡 <b>کانال‌های " + esc_(r.display_name) + "</b>\n" + (chs.length ? chs.map(function (c) {
        return "• " + esc_(c.title || channelLabel_(c)) + " " + (c.status === "active" ? "🟢" : "🔴") + "\n  " + esc_(usageLine_(c).replace(/\n/g, " · "));
      }).join("\n") : "—"), ikb_([[B_("⬅️ پنل", "go:c.rem:" + p[2])]]));
      return;
    }
    case "remteam": {
      const r = remixerById_(p[2]);
      if (!r) return;
      const list = teamList_(r.remixer_id);
      render_(ctx, "👥 <b>مدیران حساب " + esc_(r.display_name) + "</b>\n👑 مالک: <code>" + esc_(r.owner_user_id) + "</code>\n" +
        list.filter(function (s) { return String(s.user_id) !== String(r.owner_user_id); }).map(function (s) { return "• " + esc_(displayName_(user_(s.user_id))) + " · " + esc_(TEAM_LABELS[s.role] || s.role); }).join("\n"), ikb_([[B_("⬅️ پنل", "go:c.rem:" + p[2])]]));
      return;
    }
    case "remmsg": setSess_(ctx.userId, "C_REM_MSG", { remixerId: p[2] }); sendMsg_(ctx.chatId, "💬 پیام به مالک پنل:", cancelKb_()); return;
    case "remnew": setSess_(ctx.userId, "C_REM_NEW", {}); sendMsg_(ctx.chatId, "➕ ایجاد پنل برای یک کاربر\nشناسهٔ عددی مالک را بفرست (کاربر باید یک بار بات را باز کرده باشد):", cancelKb_()); return;
    case "archive": push(); showControlArchive_(ctx, Number(p[2]) || 0); return;
    case "tnew": startAdminUpload_(ctx); return;
    case "track": push(); showControlTrack_(ctx, p[2]); return;
    case "tfeature": {
      const t = trackById_(p[2]);
      if (!t) return;
      const rows = Object.keys(FEATURED_TYPES).map(function (k) { return [B_((t.featured === k ? "✅ " : "") + FEATURED_TYPES[k], "c.feat:" + t.track_id + ":" + k)]; });
      rows.push([B_("⬅️ اثر", "go:c.track:" + t.track_id)]);
      render_(ctx, "👑 <b>منتخب REX</b>\nاثر: " + esc_(trunc_(t.title, 50)) + "\nنوع انتخاب را مشخص کن:", ikb_(rows));
      return;
    }
    case "feat": {
      const t = trackById_(p[2]);
      if (!t) return;
      patch_(T.TRACKS, t.track_id, { featured: p[3], updated_at: Date.now() });
      logAdmin_(ctx.userId, "feature", t.track_id, { type: p[3] });
      if (p[3] !== "none") {
        notifyRemixer_(t.remixer_id, "pick", "👑 اثر «" + trunc_(t.title, 60) + "» به‌عنوان «" + FEATURED_TYPES[p[3]] + "» انتخاب شد.");
      }
      toast_(ctx, p[3] === "none" ? "از منتخب‌ها خارج شد" : "ثبت شد 👑");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tpin": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { pinned: bool_(t.pinned) ? "false" : "true" });
      toast_(ctx, bool_(t.pinned) ? "از پین خارج شد" : "پین شد 📌");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tpublic": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { is_public: bool_(t.is_public) ? "false" : "true" });
      poolFresh_();
      toast_(ctx, bool_(t.is_public) ? "از آرشیو عمومی خارج شد" : "به آرشیو عمومی اضافه شد");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tpremiere": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { premiere: bool_(t.premiere) ? "false" : "true" });
      toast_(ctx, "به‌روز شد");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tedit": {
      const t = trackById_(p[2]);
      if (!t) return;
      setSess_(ctx.userId, "C_TRACK_EDIT", { trackId: t.track_id });
      render_(ctx, "✏️ ویرایش اثر — کدام مورد؟", ikb_([
        [B_("عنوان", "c.te:title:" + t.track_id), B_("آرتیست", "c.te:artists:" + t.track_id)],
        [B_("همه‌کاره (یک خط)", "c.te:all:" + t.track_id), B_("توضیحات", "c.te:desc:" + t.track_id)],
        [B_("⬅️ اثر", "go:c.track:" + t.track_id)]
      ]));
      return;
    }
    case "te": {
      setSess_(ctx.userId, "C_TRACK_EDIT_" + String(p[2]).toUpperCase(), { trackId: p[3] });
      const pr = { title: "عنوان جدید:", artists: "آرتیست‌های جدید:", desc: "توضیحات جدید:", all: "یک خط به این قالب بفرست:\nعنوان | آرتیست | ژانر | توضیحات" };
      sendMsg_(ctx.chatId, pr[p[2]] || "مقدار جدید:", cancelKb_());
      return;
    }
    case "tstats": {
      const t = trackById_(p[2]);
      if (!t) return;
      const s = trackStats_(t), w = trackStats_(t, 7);
      render_(ctx, "📊 <b>آمار " + esc_(trunc_(t.title, 40)) + "</b>\n\nکل:\n▶️ " + fa_(s.plays) + " · ⬇️ " + fa_(s.downloads) + " · 👁 " + fa_(s.views) + " · ❤️ " + fa_(s.likes) + " · 🔗 " + fa_(s.shares) +
        "\n\n۷ روز:\n▶️ " + fa_(w.plays) + " · ⬇️ " + fa_(w.downloads) + " · 👁 " + fa_(w.views) + "\n\n📈 امتیاز ترند: " + fa_(Math.round(trendScore_(t))) +
        "\n👣 ورودی: " + fa_(count_(t, "entries")) + " · 📊 تبدیل: " + conversionLine_(count_(t, "entries"), count_(t, "downloads")), ikb_([[B_("⬅️ اثر", "go:c.track:" + p[2])]]));
      return;
    }
    case "trepublish": {
      const t = trackById_(p[2]);
      if (!t) return;
      patch_(T.TRACKS, t.track_id, { status: "published", release_at: Date.now() });
      const res = publishTrack_(trackById_(t.track_id), { phase: "release" });
      toast_(ctx, res.ok ? "انتشار دوباره انجام شد ✅" : "با خطا مواجه شد", !res.ok);
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tstop": {
      const t = trackById_(p[2]);
      patch_(T.TRACKS, t.track_id, { status: "stopped" });
      logAdmin_(ctx.userId, "track_stop", t.track_id);
      toast_(ctx, "متوقف شد");
      showControlTrack_(ctx, t.track_id);
      return;
    }
    case "tdel": {
      const t = trackById_(p[2]);
      if (!t) return;
      render_(ctx, "🗑 «" + esc_(trunc_(t.title, 40)) + "» بایگانی/حذف شود؟\n(پست‌های کانال دست نمی‌خورند)", ikb_([
        [B_("🗄 بایگانی", "c.tdelok:" + t.track_id + ":arch"), B_("🗑 حذف کامل", "c.tdelok:" + t.track_id + ":del")],
        [B_("❌ انصراف", "go:c.track:" + t.track_id)]
      ]));
      return;
    }
    case "tdelok": {
      const t = trackById_(p[2]), mode = p[3];
      patch_(T.TRACKS, t.track_id, mode === "arch" ? { status: "archived", is_public: "false" } : { status: "deleted", is_public: "false", deleted_at: Date.now() });
      if (mode === "del") unpublishTrack_(trackById_(t.track_id));
      poolFresh_();
      logAdmin_(ctx.userId, "track_" + mode, t.track_id);
      toast_(ctx, "انجام شد");
      showControlArchive_(ctx, 0);
      return;
    }
    case "sections": push(); showControlSections_(ctx); return;
    case "sec": showSectionEditor_(ctx, p[2]); return;
    case "sec-toggle": {
      const sec = sectionRow_(p[2]);
      patch_(T.SECTIONS, sec.section_id, { enabled: bool_(sec.enabled) ? "false" : "true", updated_at: Date.now() });
      showSectionEditor_(ctx, p[2]);
      return;
    }
    case "sec-plus": case "sec-minus": {
      const sec = sectionRow_(p[2]);
      const n = clamp_((Number(sec.limit) || 6) + (act === "sec-plus" ? 2 : -2), 2, 20);
      patch_(T.SECTIONS, sec.section_id, { limit: n, updated_at: Date.now() });
      showSectionEditor_(ctx, p[2]);
      return;
    }
    case "sec-title": setSess_(ctx.userId, "C_SEC_TITLE", { key: p[2] }); sendMsg_(ctx.chatId, "عنوان جدید بخش:", cancelKb_()); return;
    case "releases": push(); showControlReleases_(ctx, Number(p[2]) || 0); return;
    case "retry": retryFailedReleases_(20); toast_(ctx, "تلاش مجدد انجام شد"); showControlReleases_(ctx, 0); return;
    case "runqueue": { const n = publishQueueJob(); toast_(ctx, "صف اجرا شد (" + fa_(n) + " پست)"); showControlReleases_(ctx, 0); return; }
    case "trends": push(); showControlTrends_(ctx); return;
    case "picks": push(); showControlPicks_(ctx); return;
    case "revenue": push(); showControlRevenue_(ctx); return;
    case "subs": push(); showControlSubs_(ctx, Number(p[2]) || 0); return;
    case "pays": showPaymentsList_(ctx, p[2] || "all"); return;
    case "pay": showPayment_(ctx, p[2]); return;
    case "payok": case "payno": reviewPayment_(ctx, p[2], act === "payok"); return;
    case "plans": push(); showControlPlans_(ctx); return;
    case "plan": showPlanEditor_(ctx, p[2]); return;
    case "plan-edit": setSess_(ctx.userId, "C_PLAN_EDIT", { planId: p[2], field: p[3] }); sendMsg_(ctx.chatId, "مقدار جدید را بفرست:", cancelKb_()); return;
    case "refs": showReferrals_(ctx); return;
    case "refnew": {
      const code = rand_(7).toUpperCase();
      put_(T.REFERRALS, { code: code, owner_user_id: String(ctx.userId), kind: "discount", discount_percent: 10, max_uses: 0, used_count: 0, active: "true", expires_at: "", created_at: Date.now() });
      toast_(ctx, "کد ساخته شد: " + code);
      showReferrals_(ctx);
      return;
    }
    case "ads": push(); showControlAds_(ctx); return;
    case "adnew": setSess_(ctx.userId, "C_AD_TEXT", {}); sendMsg_(ctx.chatId, "📢 آگهی جدید:\nیک خط با قالب زیر بفرست:\n<code>عنوان | متن | مبلغ | روزهای نمایش</code>", cancelKb_()); return;
    case "ad": showAdEditor_(ctx, p[2]); return;
    case "ad-toggle": {
      const a = row_(T.ADS, p[2]);
      patch_(T.ADS, a.ad_id, { status: a.status === "active" ? "paused" : "active" });
      showAdEditor_(ctx, p[2]);
      return;
    }
    case "ad-pay": {
      const a = row_(T.ADS, p[2]);
      patch_(T.ADS, a.ad_id, { payment_status: a.payment_status === "paid" ? "unpaid" : "paid" });
      showAdEditor_(ctx, p[2]);
      return;
    }
    case "tickets": push(); showControlTickets_(ctx, p[2] || "open"); return;
    case "ticket": push(); showTicket_(ctx, p[2]); return;
    case "treply": setSess_(ctx.userId, "C_TICKET_REPLY", { ticketId: p[2] }); sendMsg_(ctx.chatId, "💬 پاسخ خود را بنویس:", cancelKb_()); return;
    case "tassign": {
      const staffs = staffList_().filter(function (s) { return bool_(s.active); });
      const rows = staffs.map(function (s) { return [B_(ROLE_LABELS[s.role] || s.role, "c.tassignset:" + p[2] + ":" + s.user_id)]; });
      rows.push([B_("⬅️ تیکت", "go:c.ticket:" + p[2])]);
      render_(ctx, "🔀 ارجاع تیکت به:", ikb_(rows));
      return;
    }
    case "tassignset": {
      patch_(T.TICKETS, p[2], { assigned_to: p[3], updated_at: Date.now() });
      const t = ticket_(p[2]);
      notifyUser_(p[3], "🎫 تیکت <code>" + esc_(t.code) + "</code> به تو ارجاع داده شد.");
      toast_(ctx, "ارجاع شد");
      showTicket_(ctx, p[2]);
      return;
    }
    case "tpriority": {
      const t = ticket_(p[2]);
      patch_(T.TICKETS, t.ticket_id, { priority: t.priority === "high" ? "normal" : "high", updated_at: Date.now() });
      showTicket_(ctx, t.ticket_id);
      return;
    }
    case "tclose": {
      const t = ticket_(p[2]);
      patch_(T.TICKETS, t.ticket_id, { status: "closed", closed_at: Date.now(), updated_at: Date.now(), resolution: "بسته شد توسط " + displayName_(user_(ctx.userId)) });
      notifyUser_(t.user_id, "✅ تیکت <code>" + esc_(t.code) + "</code> بسته شد.\nاگر مشکل ادامه دارد، تیکت جدیدی باز کن.", ikb_([[B_("🎫 تیکت‌ها", "sup.mine")]]));
      toast_(ctx, "تیکت بسته شد");
      showControlTickets_(ctx, "open");
      return;
    }
    case "suggestions": push(); showControlSuggestions_(ctx); return;
    case "suggok": {
      patch_(T.SUGGESTIONS, p[2], { status: "done", reviewed_by: String(ctx.userId) });
      showControlSuggestions_(ctx);
      return;
    }
    case "reports": push(); showControlReports_(ctx); return;
    case "report": {
      const rep = row_(T.REPORTS, p[2]);
      if (!rep) return;
      const t = trackById_(rep.target_id);
      render_(ctx, "🚩 <b>گزارش</b>\nنوع: " + esc_(REPORT_KINDS[rep.kind] || rep.kind) + "\nاثر: " + esc_(t ? t.title : rep.target_id) +
        (rep.text ? "\n📝 " + esc_(rep.text) : "") + "\n👤 " + esc_(displayName_(user_(rep.user_id))) + "\n🕐 " + fmtDate_(rep.created_at), ikb_([
        [B_("✅ رسیدگی شد", "c.repclose:" + rep.report_id + ":ok"), B_("❌ رد گزارش", "c.repclose:" + rep.report_id + ":no")],
        [B_("🎵 اثر", "c.track:" + rep.target_id)],
        [B_("⬅️ گزارش‌ها", "go:c.reports")]
      ]));
      return;
    }
    case "repclose": {
      const rep = row_(T.REPORTS, p[2]);
      if (!rep) return;
      patch_(T.REPORTS, rep.report_id, { status: "resolved", resolution: p[3] === "ok" ? "رسیدگی شد" : "رد شد", resolved_by: String(ctx.userId), resolved_at: Date.now() });
      if (p[3] === "ok") {
        const t = trackById_(rep.target_id);
        if (t) patch_(T.TRACKS, t.track_id, { status: "stopped" });
      }
      notifyUser_(rep.user_id, "🚩 گزارش شما بررسی شد و نتیجه ثبت گردید. ممنون از همکاریت.");
      toast_(ctx, "ثبت شد");
      showControlReports_(ctx);
      return;
    }
    case "staff": showStaffEditor_(ctx, p[2]); return;
    case "staffadd": showStaffAdd_(ctx); return;
    case "staff-new": setSess_(ctx.userId, "C_STAFF_ADD", { role: p[2] || "support_admin" }); sendMsg_(ctx.chatId, "شناسهٔ عددی مدیر جدید را بفرست:", cancelKb_()); return;
    case "staff-perm": {
      const s = staff_(p[2]);
      if (!s) return;
      patch_(T.STAFF, s.staff_key, { active: bool_(s.active) ? "false" : "true", updated_at: Date.now() });
      showStaffEditor_(ctx, p[2]);
      return;
    }
    case "settings": push(); showControlSettings_(ctx); return;
    case "set": setSess_(ctx.userId, "C_SET", { key: p[2] }); sendMsg_(ctx.chatId, "✏️ مقدار جدید برای <code>" + esc_(p[2]) + "</code>:\nمقدار فعلی: " + esc_(trunc_(cfg_(p[2]), 100)), cancelKb_()); return;
    case "maint": showControlMaint_(ctx); return;
    case "cleanup": maintenanceJob_(); toast_(ctx, "نظافت انجام شد 🧽"); showControlMaint_(ctx); return;
    case "backup": { const url = makeBackup_(); toast_(ctx, url ? "بکاپ ساخته شد" : "بکاپ ناموفق", !url); showControlMaint_(ctx); return; }
    case "maint-toggle": setCfg_("MAINTENANCE_MODE", cfgBool_("MAINTENANCE_MODE") ? "false" : "true"); showControlMaint_(ctx); return;
    case "testerror": logError_("manual_test", new Error("تست گزارش خطا توسط مدیر"), { by: ctx.userId }); toast_(ctx, "ثبت شد؛ در ErrorLog ببین."); return;
    case "fj": push(); showControlFj_(ctx); return;
    case "fjadd": setSess_(ctx.userId, "C_FJ_ADD", {}); sendMsg_(ctx.chatId, "آیدی یا لینک کانال سراسری را بفرست (ربات باید ادمین باشد):", cancelKb_()); return;
    case "fjtoggle": setCfg_("FJ_ENABLED", cfgBool_("FJ_ENABLED") ? "false" : "true"); showControlFj_(ctx); return;
    case "fjtext": setSess_(ctx.userId, "C_SET", { key: "FORCE_JOIN_TEXT" }); sendMsg_(ctx.chatId, "متن پیام عضویت اجباری:", cancelKb_()); return;
    case "fjrule": {
      const rule = row_(T.MEMBERSHIP_RULES, p[2]);
      if (!rule) return;
      render_(ctx, "🔐 " + esc_(rule.title || rule.chat_id) + "\n<code>" + esc_(rule.chat_id) + "</code>\nوضعیت: " + (bool_(rule.active) ? "🟢" : "⚪️") + (rule.last_error ? "\n⚠️ " + esc_(rule.last_error) : ""), ikb_([
        [B_(bool_(rule.active) ? "⚪️ غیرفعال" : "🟢 فعال", "c.fjruletoggle:" + rule.rule_id)],
        [B_("🧪 تست دسترسی ربات", "c.fjruletest:" + rule.rule_id)],
        [B_("🗑 حذف کانال", "c.fjruledel:" + rule.rule_id)],
        [B_("⬅️ عضویت سراسری", "go:c.fj")]
      ]));
      return;
    }
    case "fjruletoggle": { const r0 = row_(T.MEMBERSHIP_RULES, p[2]); patch_(T.MEMBERSHIP_RULES, r0.rule_id, { active: bool_(r0.active) ? "false" : "true" }); showControlFj_(ctx); return; }
    case "fjruletest": {
      const r0 = row_(T.MEMBERSHIP_RULES, p[2]);
      const info = getChat_(r0.chat_id), me = getMember_(r0.chat_id, botId_() || 0);
      render_(ctx, "🧪 <b>تست کانال</b>\n" + (info ? "✅ کانال: " + esc_(info.title) : "❌ کانال در دسترس نیست") + "\n" + (me.ok ? "✅ وضعیت ربات: " + esc_(me.result.status) : "❌ ربات ادمین نیست: " + esc_(me.description || "")), ikb_([[B_("⬅️ عضویت سراسری", "go:c.fj")]]));
      return;
    }
    case "fjruledel": { del_(T.MEMBERSHIP_RULES, p[2]); toast_(ctx, "حذف شد"); showControlFj_(ctx); return; }
    case "broadcast": {
      render_(ctx, "📢 <b>پیام همگانی</b>\nمخاطب را انتخاب کن:", ikb_([
        [B_("👥 همه کاربران", "c.bctarget:all"), B_("🎛 ریمیکسرها", "c.bctarget:remixers")],
        [B_("⬅️ تنظیمات", "go:c.settings")]
      ]));
      return;
    }
    case "bctarget": setSess_(ctx.userId, "C_BC_TEXT", { target: p[2] }); sendMsg_(ctx.chatId, "متن پیام همگانی را بفرست:", cancelKb_()); return;
    case "bcsend": {
      const sess = getSess_(ctx.userId);
      if (!sess || !sess.data.text) { toast_(ctx, "متنی برای ارسال نیست.", true); return; }
      const b = createBroadcast_(ctx.userId, sess.data.target, sess.data.text, "");
      clearSess_(ctx.userId);
      broadcastWorker_(10);
      toast_(ctx, "ارسال آغاز شد (" + fa_(b.total) + " مخاطب)");
      showControlHome_(ctx);
      return;
    }
    case "analytics": showAnalytics_(ctx); return;
    case "camps": showControlCampaigns_(ctx); return;
    default: toast_(ctx, "دکمه نامعتبر است.");
  }
}

// ───────────────────────────── helpers used by control ─────────────────────────────
function sectionRow_(key) {
  const list = rows_(T.SECTIONS);
  let sec = list.find(function (s) { return s.key === key; });
  if (!sec) {
    const meta = SECTION_TITLES.find(function (s) { return s[0] === key; }) || [key, "", key];
    sec = put_(T.SECTIONS, { section_id: "SEC_" + key, key: key, title: meta[2], enabled: "true", sort: (SECTION_TITLES.findIndex(function (s) { return s[0] === key; }) + 1), limit: 6, mode: "auto", manual_tracks: "", window_days: "", updated_at: Date.now() });
  }
  return sec;
}
function showSectionEditor_(ctx, key) {
  if (!hasPerm_(ctx.userId, "sections")) return;
  const sec = sectionRow_(key);
  const meta = SECTION_TITLES.find(function (s) { return s[0] === key; }) || [key, "", key];
  render_(ctx, "🧩 <b>بخش «" + esc_(sec.title) + "»</b>\n" + esc_(meta[2]) + "\n\nوضعیت: " + (bool_(sec.enabled) ? "🟢 فعال" : "⚪️ غیرفعال") +
    "\nتعداد نمایش: " + fa_(sec.limit) + "\nحالت: " + (sec.mode === "manual" ? "دستی" : "خودکار") + "\nمحدودکردن آثار گزارش‌شده: خودکار", ikb_([
    [B_(bool_(sec.enabled) ? "⚪️ غیرفعال‌کردن" : "🟢 فعال‌کردن", "c.sec-toggle:" + key)],
    [B_("➖ کمتر", "c.sec-minus:" + key), B_("➕ بیشتر", "c.sec-plus:" + key)],
    [B_("✏️ تغییر عنوان", "c.sec-title:" + key)],
    [B_("⬅️ بخش‌ها", "go:c.sections")]
  ]));
}
function showPaymentsList_(ctx, filter) {
  if (!hasPerm_(ctx.userId, "payments") && !hasPerm_(ctx.userId, "revenue")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  let list = rows_(T.PAYMENTS).slice();
  if (filter === "pending") list = list.filter(function (p) { return p.status === "pending"; });
  list = list.sort(function (a, b) { return ms_(b.created_at) - ms_(a.created_at); }).slice(0, 30);
  const stL = { pending: "⏳", approved: "✅", rejected: "❌" };
  render_(ctx, "🧾 <b>پرداخت‌ها</b> (" + fa_(list.length) + ")\n\n" + (list.length ? list.map(function (p) {
    return (stL[p.status] || "•") + " " + esc_(p.plan_id) + " · " + fa_(fmtNum_(p.amount)) + " " + esc_(cfg_("CURRENCY")) + "\n  👤 " + esc_(trunc_(displayName_(user_(p.user_id)), 24)) + " · " + relTime_(p.created_at) + (p.ref_code ? " · کد " + esc_(trunc_(p.ref_code, 20)) : "");
  }).join("\n") : "—"), ikb_(list.slice(0, 10).map(function (p) { return [B_((stL[p.status] || "") + " " + trunc_(p.plan_id + " · " + displayName_(user_(p.user_id)), 32), "c.pay:" + p.payment_id)]; })
    .concat([[B_("⏳ در انتظار", "c.pays:pending"), B_("همه", "c.pays:all")], [B_("⬅️ درآمد", "go:c.revenue")]])));
}
function showControlSubs_(ctx, page) {
  if (!hasPerm_(ctx.userId, "payments") && !hasPerm_(ctx.userId, "revenue")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const now = Date.now();
  const list = rows_(T.SUBSCRIPTIONS).filter(function (s) { return s.status === "active" || s.status === "pending"; })
    .sort(function (a, b) { return ms_(b.started_at) - ms_(a.started_at); });
  const pg = paginate_(list, page || 0, 8);
  const lines = pg.items.map(function (s) {
    const u = user_(s.user_id), r = remixerById_(s.remixer_id);
    return "💳 <b>" + esc_(s.plan_id) + "</b> — " + esc_(trunc_(r ? r.display_name : displayName_(u), 28)) +
      (s.remixer_id ? "" : " (فردی)") +
      "\n  📅 " + fmtDate_(s.started_at, false) + " تا " + (s.expires_at ? fmtDate_(s.expires_at, false) : "—") +
      (ms_(s.expires_at) && ms_(s.expires_at) < now ? " · ⏳ منقضی" : " · 🟢 فعال");
  });
  const rows = [];
  const pr = pageRow_("c.subs", pg.page, pg.total);
  if (pr.length) rows.push(pr);
  rows.push([B_("🧾 پرداخت‌ها", "c.pays:pending"), B_("💼 پلن‌ها", "c.plans")]);
  rows.push([B_("⬅️ داشبورد", "c.home")]);
  render_(ctx, "💳 <b>اشتراک‌ها</b> (" + fa_(list.length) + ")\n\n" + (lines.length ? lines.join("\n\n") : "اشتراک فعالی ثبت نشده است."), ikb_(rows));
}
function showPayment_(ctx, id) {
  const p = row_(T.PAYMENTS, id);
  if (!p) return;
  const r = remixerById_(p.remixer_id);
  render_(ctx, "🧾 <b>پرداخت</b>\n👤 " + esc_(displayName_(user_(p.user_id))) + (r ? "\n🎛 " + esc_(r.display_name) : "") +
    "\n💼 " + esc_(p.plan_id) + " · " + fa_(fmtNum_(p.amount)) + " " + esc_(cfg_("CURRENCY")) +
    "\n🔢 کد پیگیری: " + esc_(p.ref_code || "—") + "\n🚦 " + esc_(p.status) + "\n🕐 " + fmtDate_(p.created_at), ikb_([
    [B_("✅ تأیید", "c.payok:" + p.payment_id), B_("❌ رد", "c.payno:" + p.payment_id)],
    [B_(r ? "🎛 پنل ریمیکسر" : "👤 کاربر", r ? "c.rem:" + r.remixer_id : "c.user:" + p.user_id)],
    [B_("⬅️ پرداخت‌ها", "go:c.pays:all")]
  ]));
}
function reviewPayment_(ctx, id, approve) {
  const p = row_(T.PAYMENTS, id);
  if (!p || p.status !== "pending") { toast_(ctx, "این پرداخت قبلاً بررسی شده.", true); return; }
  patch_(T.PAYMENTS, p.payment_id, { status: approve ? "approved" : "rejected", reviewed_by: String(ctx.userId), reviewed_at: Date.now() });
  const plan = plan_(p.plan_id), r = remixerById_(p.remixer_id);
  if (approve && plan && r) {
    const exp = Date.now() + (Number(plan.days) || 30) * 86400000;
    patch_(T.REMIXERS, r.remixer_id, { plan_id: plan.plan_id, plan_expires_at: exp, updated_at: Date.now() });
    put_(T.SUBSCRIPTIONS, { subscription_id: uid_("SB"), remixer_id: r.remixer_id, user_id: String(p.user_id), plan_id: plan.plan_id, status: "active", starts_at: Date.now(), expires_at: exp, granted_by: String(ctx.userId), payment_id: p.payment_id, note: "", created_at: Date.now(), updated_at: Date.now() });
    notifyRemixer_(r.remixer_id, "payment", "✅ پرداخت تأیید شد.\nپلن «" + plan.name + "» برای «" + r.display_name + "» تا " + fmtDate_(exp, false) + " فعال شد.");
  } else if (!approve) {
    notifyUser_(p.user_id, "❌ پرداخت شما تأیید نشد.\nبرای پیگیری از پشتیبانی استفاده کن.", ikb_([[B_("🛠 پشتیبانی", "sup.new")]]));
  }
  logAdmin_(ctx.userId, approve ? "payment_approve" : "payment_reject", p.payment_id, { plan: p.plan_id, amount: p.amount });
  toast_(ctx, approve ? "تأیید شد ✅" : "رد شد");
  showPaymentsList_(ctx, "all");
}
function showPlanEditor_(ctx, planId) {
  const p = plan_(planId);
  if (!p) return;
  render_(ctx, "💳 <b>" + esc_(p.name) + "</b>\n" + (Number(p.price) ? fa_(fmtNum_(p.price)) + " " + esc_(cfg_("CURRENCY")) : "رایگان") +
    "\n📅 " + fa_(p.days) + " روز · 📡 " + fa_(p.max_channels) + " کانال · ⏱ " + fa_(p.max_scheduled) + " زمان‌بندی · 👥 " + fa_(p.max_team) + " همکار" +
    "\n📊 آمار پیشرفته: " + (bool_(p.advanced_stats) ? "✅" : "—") + " · 🚀 کمپین: " + (bool_(p.campaigns) ? "✅" : "—") + " · 🎧 پشتیبانی اولویت‌دار: " + (bool_(p.priority_support) ? "✅" : "—") +
    "\n🚦 " + (bool_(p.active) ? "فعال" : "غیرفعال"), ikb_([
    [B_("✏️ نام", "c.plan-edit:" + planId + ":name"), B_("💰 قیمت", "c.plan-edit:" + planId + ":price")],
    [B_("📅 روز", "c.plan-edit:" + planId + ":days"), B_("📡 کانال", "c.plan-edit:" + planId + ":max_channels")],
    [B_("⏱ زمان‌بندی", "c.plan-edit:" + planId + ":max_scheduled"), B_("👥 همکار", "c.plan-edit:" + planId + ":max_team")],
    [B_("⬅️ پلن‌ها", "go:c.plans")]
  ]));
}
function showReferrals_(ctx) {
  const list = rows_(T.REFERRALS);
  render_(ctx, "🎟 <b>کدهای تخفیف / دعوت</b>\n\n" + (list.length ? list.map(function (r) {
    return "• <code>" + esc_(r.code) + "</code> · " + fa_(r.discount_percent) + "٪ · " + fa_(r.used_count) + "/" + (Number(r.max_uses) ? fa_(r.max_uses) : "∞") + " · " + (bool_(r.active) ? "🟢" : "⚪️");
  }).join("\n") : "کدی ثبت نشده."), ikb_([[B_("➕ کد تخفیف ۱۰٪", "c.refnew")], [B_("⬅️ درآمد", "go:c.revenue")]]));
}
function showAdEditor_(ctx, adId) {
  const a = row_(T.ADS, adId);
  if (!a) return;
  render_(ctx, "📢 <b>" + esc_(a.title) + "</b>\n" + esc_(trunc_(a.text, 300)) +
    "\n\n💰 " + (Number(a.price) ? fa_(fmtNum_(a.price)) : "—") + " · 💳 " + (a.payment_status === "paid" ? "پرداخت‌شده" : "پرداخت‌نشده") +
    "\n🚦 " + esc_(a.status) + " · 👆 " + fa_(a.clicks) + " کلیک · 👣 " + fa_(a.entries) + " ورودی" +
    "\n🔗 " + botLink_("ad_" + a.ad_id), ikb_([
    [B_(a.status === "active" ? "⏸ توقف" : "▶️ فعال‌سازی", "c.ad-toggle:" + a.ad_id)],
    [B_(a.payment_status === "paid" ? "💳 پرداخت‌نشده" : "💳 پرداخت شد", "c.ad-pay:" + a.ad_id)],
    [B_("⬅️ تبلیغات", "go:c.ads")]
  ]));
}
function showStaffAdd_(ctx) {
  if (!isSuperAdmin_(ctx.userId)) { toast_(ctx, "فقط مدیر کل.", true); return; }
  render_(ctx, "🛡 <b>افزودن مدیر</b>\nنقش را انتخاب کن:", ikb_(Object.keys(ROLE_LABELS).map(function (k) { return [B_(ROLE_LABELS[k], "c.staff-new:" + k)]; }).concat([[B_("⬅️ مدیران", "go:c.staff")]])));
}
function showStaffEditor_(ctx, userId) {
  if (!isSuperAdmin_(ctx.userId)) return;
  const s = staff_(userId);
  if (!s) return;
  render_(ctx, "🛡 <b>مدیر</b> " + esc_(displayName_(user_(userId))) + "\nنقش: " + esc_(ROLE_LABELS[s.role] || s.role) + "\nوضعیت: " + (bool_(s.active) ? "🟢 فعال" : "⚪️ غیرفعال") +
    "\n\nدسترسی‌ها: " + esc_((ROLE_PERMS[s.role] || []).map(function (x) { return x === "*" ? "همه" : (PERM_LABELS[x] || x); }).join(" · ")), ikb_([
    [B_(bool_(s.active) ? "⚪️ غیرفعال‌کردن" : "🟢 فعال‌کردن", "c.staff-perm:" + userId)],
    [B_("⬅️ مدیران", "go:c.staff")]
  ]));
}
function showAnalytics_(ctx) {
  if (!hasPerm_(ctx.userId, "dashboard")) return;
  const g7 = statSum_("g", 7, 0), g30 = statSum_("g", 30, 0), prev7 = statSum_("g", 7, 7);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const k = dayKey_(Date.now() - i * 86400000);
    const row = rows_(T.DAILY_STATS).find(function (r) { return r.scope === "g" && r.date === k; });
    days.push(fa_(fmtDate_(Date.now() - i * 86400000, false).slice(5)) + ": " + fa_(row ? Number(row.downloads) || 0 : 0));
  }
  render_(ctx, "📊 <b>گزارش عملکرد</b>\n\n📅 ۷ روز: 👣 " + fa_(g7.entries) + " · ▶️ " + fa_(g7.plays) + " · ⬇️ " + fa_(g7.downloads) + " · 🆕 " + fa_(g7.new_users) +
    "\n📆 ۳۰ روز: 👣 " + fa_(g30.entries) + " · ▶️ " + fa_(g30.plays) + " · ⬇️ " + fa_(g30.downloads) + " · 🆕 " + fa_(g30.new_users) +
    "\n📈 رشد دانلود نسبت به هفتهٔ قبل: " + fa_(prev7.downloads ? Math.round(((g7.downloads - prev7.downloads) / prev7.downloads) * 100) : 0) + "٪" +
    "\n\n⬇️ <b>دانلود روزانه</b>\n" + days.join("\n"), ikb_([[B_("👑 منتخب‌ها", "c.picks"), B_("📈 ترندها", "c.trends")], [B_("⬅️ کنترل", "c.home")]]));
}
function showControlCampaigns_(ctx) {
  const list = rows_(T.CAMPAIGNS);
  render_(ctx, "🚀 <b>کمپین‌ها</b> (" + fa_(list.length) + ")\n" + (list.slice(-10).reverse().map(function (c) {
    const s = statSum_("k:" + c.code + ":", 30, 0);
    return "• " + esc_(trunc_(c.name, 30)) + " · 👣 " + fa_(s.entries) + " · ⬇️ " + fa_(s.downloads);
  }).join("\n") || "—"), ikb_([[B_("⬅️ کنترل", "c.home")]]));
}
// platform upload: a track added by the platform on behalf of a remixer
function startAdminUpload_(ctx) {
  if (!hasPerm_(ctx.userId, "archive")) { toast_(ctx, "دسترسی ندارید.", true); return; }
  const list = rows_(T.REMIXERS).filter(function (r) { return r.status === "active"; }).slice(0, 10);
  if (!list.length) { toast_(ctx, "اول یک ریمیکسر فعال لازم است.", true); return; }
  render_(ctx, "➕ <b>آپلود ریمیکس</b>\nصاحب اثر را انتخاب کن:", ikb_(list.map(function (r) { return [B_("🎛 " + trunc_(r.display_name, 30), "c.upfor:" + r.remixer_id)]; }).concat([[B_("⬅️ آرشیو", "go:c.archive")]])));
}
function campaignChannels_(remixerId) { return channelsOf_(remixerId).filter(function (c) { return c.status === "active"; }); }
