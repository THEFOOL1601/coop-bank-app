/* ==========================================================================
   CoopBank — Page Controllers (powered by window.CoopCore)
   Pages: login, dashboard, portal, admin-users, calculator, announcements,
          register, transactions, transfer, returns, history
   ========================================================================== */
(() => {
  "use strict";

  const C = window.CoopCore;
  if (!C) return;

  let state = { members: [], summary: {}, analytics: {}, transactions: [], settings: {} };
  let selectedAction = "buy-share";
  let pendingDeleteId = "";
  let pendingReturns = null;
  let memberPage = 1;
  const MEMBERS_PER_PAGE = 8;
  let historyDebounce = null;
  let portalData = null;
  let portalAction = "deposit";
  let allAnnouncements = [];
  let annFilterCat = "";
  let allUsers = [];
  let userMembersList = [];

  const ACTION_META = {
    "buy-share": {
      label: "ซื้อหุ้น",
      cta: "ยืนยันซื้อหุ้น",
      rule: "เพิ่มทุนเรือนหุ้นและขยายเพดานวงเงินกู้ (90% ของมูลค่าหุ้น)",
      hasMax: false,
    },
    deposit: {
      label: "ฝากเงิน",
      cta: "ยืนยันฝากเงิน",
      rule: "นำเงินเข้าบัญชีออมทรัพย์ทันที",
      hasMax: false,
    },
    withdraw: {
      label: "ถอนเงิน",
      cta: "ยืนยันถอนเงิน",
      rule: "ถอนได้ไม่เกินยอดเงินฝากออมทรัพย์คงเหลือในบัญชี",
      hasMax: true,
    },
    loan: {
      label: "กู้เงิน",
      cta: "ยืนยันกู้เงิน",
      rule: "กู้ได้สูงสุด (หุ้น × 90%) หักหนี้เดิม — เงินกู้ที่อนุมัติจะโอนเข้าบัญชีออมทรัพย์ทันที",
      hasMax: true,
    },
    "pay-loan": {
      label: "คืนหนี้",
      cta: "ยืนยันชำระหนี้",
      rule: "ชำระคืนเงินกู้ได้ไม่เกินยอดหนี้คงเหลือปัจจุบัน",
      hasMax: true,
    },
  };

  function getMaxForAction(member, action) {
    if (!member) return null;
    if (action === "withdraw") return member.savings;
    if (action === "loan") return member.max_loan_available;
    if (action === "pay-loan") return member.loan;
    return null;
  }

  function validateMemberActionAmount(member, action, rawValue, inputId) {
    const amt = parseFloat(rawValue);
    if (String(rawValue).trim() === "" || Number.isNaN(amt) || amt <= 0) {
      C.setFieldError(inputId, "กรุณากรอกจำนวนเงินที่มากกว่า 0 บาท");
      return null;
    }
    const maxAllowed = getMaxForAction(member, action);
    if (maxAllowed !== null && amt > maxAllowed + 1e-9) {
      if (action === "withdraw") {
        C.setFieldError(inputId, `ยอดเงินฝากไม่เพียงพอ (ถอนได้สูงสุด ${C.fmt(maxAllowed)} บาท)`);
      } else if (action === "loan") {
        C.setFieldError(inputId, `เกินวงเงินกู้ที่อนุมัติได้ (กู้เพิ่มได้สูงสุด ${C.fmt(maxAllowed)} บาท)`);
      } else if (action === "pay-loan") {
        C.setFieldError(inputId, `ยอดชำระเกินหนี้คงเหลือ (ชำระได้สูงสุด ${C.fmt(maxAllowed)} บาท)`);
      }
      return null;
    }
    C.clearFieldError(inputId);
    return amt;
  }

  function bindRadioGroup(selector, onPick) {
    const btns = Array.from(document.querySelectorAll(selector));
    const pick = (action) => {
      btns.forEach((b) => b.setAttribute("aria-checked", b.dataset.action === action ? "true" : "false"));
      onPick(action);
    };
    btns.forEach((b, i) => {
      b.addEventListener("click", () => pick(b.dataset.action));
      b.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          const n = btns[(i + 1) % btns.length];
          pick(n.dataset.action);
          n.focus();
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          const p = btns[(i - 1 + btns.length) % btns.length];
          pick(p.dataset.action);
          p.focus();
        }
      });
    });
  }

  function fillMemberSelect(selectEl, preferredId = "") {
    if (!selectEl) return;
    const prev = preferredId || selectEl.value;
    selectEl.innerHTML = "";
    if (!state.members.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "-- ยังไม่มีสมาชิกในระบบ --";
      selectEl.appendChild(opt);
      return;
    }
    state.members.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = `[${m.id}] ${m.name} — ฝาก ${C.fmt(m.savings)} ฿`;
      selectEl.appendChild(opt);
    });
    if (prev && state.members.some((m) => m.id === prev)) {
      selectEl.value = prev;
    }
  }

  async function loadExecutiveState(pageKey = null) {
    const data = await C.apiGet("/api/state");
    if (data.networkError || !data.ok) {
      C.showPageError(data.message || "ไม่สามารถโหลดข้อมูลจากฐานข้อมูลได้");
      throw new Error("state_load_failed");
    }
    C.clearPageError();
    state = data;
    if (pageKey && data.user) {
      C.hydrateShellFromResponse(pageKey, data);
    } else if (state.settings) {
      C.setSettings(state.settings);
    }
    return state;
  }

  // ========================================================================
  // 1. LOGIN & SELF-REGISTRATION (/login)
  // ========================================================================
  function initLogin() {
    const themeBtn = document.getElementById("btn-theme-toggle");
    if (themeBtn) {
      C.applyTheme(C.getTheme());
      themeBtn.addEventListener("click", () => {
        C.applyTheme(C.getTheme() === "dark" ? "light" : "dark");
      });
    }

    const tabLogin = document.getElementById("tab-login");
    const tabSignup = document.getElementById("tab-signup");
    const formLogin = document.getElementById("form-login");
    const formSignup = document.getElementById("form-signup");

    const switchTab = (mode) => {
      const isLogin = mode === "login";
      tabLogin.classList.toggle("active", isLogin);
      tabLogin.setAttribute("aria-selected", isLogin ? "true" : "false");
      tabSignup.classList.toggle("active", !isLogin);
      tabSignup.setAttribute("aria-selected", !isLogin ? "true" : "false");
      formLogin.hidden = !isLogin;
      formSignup.hidden = isLogin;
    };

    tabLogin?.addEventListener("click", () => switchTab("login"));
    tabSignup?.addEventListener("click", () => switchTab("signup"));

    ["login-username", "login-password", "su-id", "su-username", "su-name", "su-password"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", () => C.clearFieldError(id));
    });

    document.querySelectorAll("[data-demo-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchTab("login");
        document.getElementById("login-username").value = btn.dataset.demoUser;
        document.getElementById("login-password").value = btn.dataset.demoPass;
        C.clearFieldError("login-username");
        C.clearFieldError("login-password");
        C.showToast(`กรอกข้อมูลบัญชี ${btn.dataset.demoUser} แล้ว กดเข้าสู่ระบบได้เลย`, true);
      });
    });

    const params = new URLSearchParams(window.location.search);
    const nextUrl = params.get("next") || "";

    formLogin?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const uname = document.getElementById("login-username").value.trim();
      const pwd = document.getElementById("login-password").value;
      C.clearFieldError("login-username");
      C.clearFieldError("login-password");

      if (!uname) {
        C.setFieldError("login-username", "กรุณากรอกชื่อผู้ใช้");
        document.getElementById("login-username").focus();
        return;
      }
      if (!pwd) {
        C.setFieldError("login-password", "กรุณากรอกรหัสผ่าน");
        document.getElementById("login-password").focus();
        return;
      }

      const btn = document.getElementById("btn-login-submit");
      C.setButtonLoading(btn, true, "กำลังตรวจสอบ...");
      const res = await C.apiSend("/api/auth/login", "POST", { username: uname, password: pwd });
      C.setButtonLoading(btn, false);

      if (!res.ok) {
        C.showToast(res.message || "เข้าสู่ระบบไม่สำเร็จ", false);
        C.setFieldError("login-password", res.message);
        return;
      }

      C.clearShellCache();
      C.showToast(`ยินดีต้อนรับ ${res.user.full_name}`, true);
      const safeNext =
        nextUrl.startsWith("/") && !nextUrl.startsWith("//") && !nextUrl.startsWith("/login")
          ? nextUrl
          : res.redirect || "/";
      const dest =
        res.user.role === "member" &&
        !["/portal", "/calculator", "/announcements", "/guide"].some((p) => safeNext.startsWith(p))
          ? "/portal"
          : safeNext;
      setTimeout(() => {
        window.location.href = dest;
      }, 240);
    });

    formSignup?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("su-id").value.trim();
      const username = document.getElementById("su-username").value.trim();
      const name = document.getElementById("su-name").value.trim();
      const password = document.getElementById("su-password").value;
      const share = parseFloat(document.getElementById("su-share").value) || 0;
      const savings = parseFloat(document.getElementById("su-savings").value) || 0;

      ["su-id", "su-username", "su-name", "su-password"].forEach(C.clearFieldError);
      let ok = true;
      if (!id) { C.setFieldError("su-id", "กรุณากรอกรหัสสมาชิก"); ok = false; }
      if (!username) { C.setFieldError("su-username", "กรุณากรอกชื่อผู้ใช้"); ok = false; }
      if (!name) { C.setFieldError("su-name", "กรุณากรอกชื่อ-นามสกุล"); ok = false; }
      if (password.length < 4) { C.setFieldError("su-password", "รหัสผ่านต้องอย่างน้อย 4 ตัวอักษร"); ok = false; }
      if (!ok) return;

      const btn = document.getElementById("btn-signup-submit");
      C.setButtonLoading(btn, true, "กำลังเปิดบัญชี...");
      const res = await C.apiSend("/api/auth/register-member", "POST", {
        id, username, name, password, share, savings,
      });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) {
        C.clearShellCache();
        setTimeout(() => {
          window.location.href = res.redirect || "/portal";
        }, 280);
      }
    });
  }

  // ========================================================================
  // 2. EXECUTIVE DASHBOARD (/ & /admin)
  // ========================================================================
  function renderDashboardSummaryAndCharts() {
    const s = state.summary || {};
    C.animateNumber(document.getElementById("kpi-count"), s.member_count || 0, (v) => `${C.fmtInt(Math.round(v))} คน`);
    C.animateNumber(document.getElementById("kpi-share"), s.total_share || 0, (v) => `${C.fmt(v)} ฿`);
    C.animateNumber(document.getElementById("kpi-savings"), s.total_savings || 0, (v) => `${C.fmt(v)} ฿`);
    C.animateNumber(document.getElementById("kpi-loan"), s.total_loan || 0, (v) => `${C.fmt(v)} ฿`);

    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set("kpi-assets-meta", `สินทรัพย์รวม ${C.fmt(s.total_assets || 0)} ฿`);
    set("kpi-share-meta", `วงเงินกู้รวมคงเหลือ ${C.fmt(s.credit_capacity || 0)} ฿`);
    const util = Number(s.loan_utilization_pct || 0);
    set("kpi-loan-meta", `การใช้วงเงินกู้ ${util.toFixed(1)}% ของเพดาน 90%`);

    // GPU-composited scaleX progress bar
    const fill = document.getElementById("kpi-util-fill");
    if (fill) {
      const ratio = Math.min(1, Math.max(0, util / 100));
      requestAnimationFrame(() => {
        fill.style.transform = `scaleX(${ratio})`;
      });
    }

    C.renderDonutChart("chart-asset-donut", "chart-asset-legend", [
      { label: "ทุนเรือนหุ้น", value: s.total_share || 0, color: "#6366f1" },
      { label: "เงินฝากออมทรัพย์", value: s.total_savings || 0, color: "#10b981" },
      { label: "ยอดหนี้คงค้าง", value: s.total_loan || 0, color: "#f59e0b" },
    ]);

    const byAction = state.analytics?.by_action || [];
    const palette = ["#4f46e5", "#10b981", "#0ea5e9", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"];
    C.renderBarChart(
      "chart-tx-bar",
      byAction.length ? byAction.map((a) => a.action_type) : ["ยังไม่มีรายการ"],
      byAction.length ? byAction.map((a) => a.total_amount) : [0],
      byAction.map((_, idx) => palette[idx % palette.length]),
      true
    );

    C.renderLoanGauge("dashboard-loan-gauge", s.total_loan || 0, s.total_share || 0);
  }

  function renderDashboardMembersTable() {
    const tbody = document.getElementById("members-tbody");
    const searchEl = document.getElementById("search-input");
    const statusEl = document.getElementById("filter-member-status");
    const sortEl = document.getElementById("sort-members");
    const countEl = document.getElementById("members-shown-count");
    const pageInfo = document.getElementById("members-page-info");
    const prevBtn = document.getElementById("btn-prev-page");
    const nextBtn = document.getElementById("btn-next-page");
    if (!tbody) return;

    const user = C.getUser();
    const isAdmin = user && user.role === "admin";
    const q = (searchEl?.value || "").trim().toLowerCase();
    const statusFilter = statusEl?.value || "all";

    let rows = (state.members || []).filter((m) => {
      if (q && !m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) return false;
      if (statusFilter === "has-loan") return m.loan > 0;
      if (statusFilter === "no-loan") return m.loan <= 0;
      if (statusFilter === "zero") return Math.abs(m.share) < 0.005 && Math.abs(m.savings) < 0.005 && Math.abs(m.loan) < 0.005;
      return true;
    });

    const sortKey = sortEl?.value || "id";
    rows = rows.slice().sort((a, b) => {
      if (sortKey === "savings") return b.savings - a.savings;
      if (sortKey === "share") return b.share - a.share;
      if (sortKey === "loan") return b.loan - a.loan;
      return a.id.localeCompare(b.id, "th", { numeric: true });
    });

    if (countEl) countEl.textContent = `${C.fmtInt(rows.length)} รายการ`;

    const totalPages = Math.max(1, Math.ceil(rows.length / MEMBERS_PER_PAGE));
    if (memberPage > totalPages) memberPage = totalPages;
    const start = (memberPage - 1) * MEMBERS_PER_PAGE;
    const slice = rows.slice(start, start + MEMBERS_PER_PAGE);

    if (pageInfo) {
      pageInfo.textContent = rows.length
        ? `แสดง ${start + 1}–${Math.min(start + slice.length, rows.length)} จาก ${rows.length} รายการ (หน้า ${memberPage}/${totalPages})`
        : "ไม่พบข้อมูลสมาชิก";
    }
    if (prevBtn) prevBtn.disabled = memberPage <= 1;
    if (nextBtn) nextBtn.disabled = memberPage >= totalPages;

    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><div class="empty-state-title">ไม่พบข้อมูลสมาชิกตามเงื่อนไข</div><p class="empty-state-desc">ลองล้างตัวกรองหรือสมัครสมาชิกใหม่</p></div></td></tr>';
      return;
    }

    tbody.innerHTML = slice
      .map(
        (m, idx) => `
      <tr class="stagger-item" style="--stagger:${idx}">
        <td class="member-id-code"><button type="button" class="btn btn-ghost btn-sm" style="padding:0 6px;min-height:30px;" data-inspect-member="${C.escapeHtml(m.id)}">${C.escapeHtml(m.id)}</button></td>
        <td class="member-name-cell">${C.escapeHtml(m.name)}</td>
        <td class="num">${C.fmt(m.share)}</td>
        <td class="num amount-positive">${C.fmt(m.savings)}</td>
        <td class="num ${m.loan > 0 ? "amount-amber" : "amount-muted"}">${C.fmt(m.loan)}</td>
        <td class="num">${C.fmt(m.max_loan_available)}</td>
        <td>
          <div class="row-actions">
            <a class="btn btn-secondary btn-sm" href="/transactions?member=${encodeURIComponent(m.id)}">ทำรายการ</a>
            <button type="button" class="btn-icon" data-inspect-member="${C.escapeHtml(m.id)}" aria-label="ดูโปรไฟล์และสมุดคู่ฝาก ${C.escapeHtml(m.id)}" title="โปรไฟล์ / สมุดคู่ฝาก">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button type="button" class="btn-icon" data-edit-member="${C.escapeHtml(m.id)}" aria-label="แก้ไขชื่อ ${C.escapeHtml(m.id)}" title="แก้ไขชื่อ">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            ${
              isAdmin
                ? `<button type="button" class="btn-icon danger" data-delete-member="${C.escapeHtml(m.id)}" aria-label="ปิดบัญชี ${C.escapeHtml(m.id)}" title="ปิดบัญชี (Admin)">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                  </button>`
                : ""
            }
          </div>
        </td>
      </tr>`
      )
      .join("");
  }

  function renderDashboardRecentActivity() {
    const listEl = document.getElementById("recent-tx-list");
    if (!listEl) return;
    const list = (state.transactions || []).slice(0, 8);
    if (!list.length) {
      listEl.innerHTML = '<li class="empty-state"><div class="empty-state-title">ยังไม่มีประวัติธุรกรรม</div></li>';
      return;
    }
    listEl.innerHTML = list
      .map(
        (tx, idx) => `
      <li class="feed-item stagger-item" style="--stagger:${idx}" data-receipt-id="${tx.id}" tabindex="0" role="button" aria-label="เปิดใบเสร็จรายการ #${tx.id}">
        <div class="feed-top">
          <span class="badge ${C.badgeClassForAction(tx.action_type)}">${C.escapeHtml(tx.action_type)}</span>
          <span class="feed-amount">${tx.amount > 0 ? `${C.fmt(tx.amount)} ฿` : "—"}</span>
        </div>
        <div class="feed-detail">${C.escapeHtml(tx.detail)}</div>
        <div class="feed-time"><span>${C.escapeHtml(tx.created_at)}</span><span style="color:var(--brand-solid);font-weight:600;">ดู E-Receipt</span></div>
      </li>`
      )
      .join("");
  }

  async function openMemberDrawer(mid) {
    const body = document.getElementById("drawer-member-body");
    const footer = document.getElementById("drawer-member-footer");
    body.innerHTML = '<div class="skeleton-line" style="height:160px"></div>';
    footer.innerHTML = "";
    C.openModal("member-drawer");

    const res = await C.apiGet(`/api/members/${encodeURIComponent(mid)}/transactions`);
    if (!res.ok || !res.member) {
      body.innerHTML = `<div class="rule-callout error">${C.escapeHtml(res.message || "ไม่พบข้อมูลสมาชิก")}</div>`;
      return;
    }
    const m = res.member;
    const txs = res.transactions || [];
    document.getElementById("drawer-member-title").textContent = `[${m.id}] ${m.name}`;

    body.innerHTML = `
      <div class="summary-kv">
        <div class="kv-box"><div class="kv-label">ทุนเรือนหุ้น</div><div class="kv-value">${C.fmt(m.share)} ฿</div></div>
        <div class="kv-box"><div class="kv-label">เงินฝากออมทรัพย์</div><div class="kv-value amount-positive">${C.fmt(m.savings)} ฿</div></div>
        <div class="kv-box"><div class="kv-label">ยอดหนี้คงค้าง</div><div class="kv-value amount-amber">${C.fmt(m.loan)} ฿</div></div>
        <div class="kv-box"><div class="kv-label">มูลค่าสุทธิ</div><div class="kv-value">${C.fmt(m.net_equity)} ฿</div></div>
      </div>
      <div id="drawer-loan-gauge"></div>
      <div>
        <div style="font-size:0.88rem;font-weight:700;margin-bottom:8px;">ประวัติล่าสุด (${txs.length} รายการ)</div>
        <ul class="feed-list" style="border:1px solid var(--border);border-radius:12px;">
          ${
            txs.length
              ? txs
                  .slice(0, 8)
                  .map(
                    (tx) => `<li class="feed-item" data-receipt-id="${tx.id}" tabindex="0" role="button">
                      <div class="feed-top">
                        <span class="badge ${C.badgeClassForAction(tx.action_type)}">${C.escapeHtml(tx.action_type)}</span>
                        <span class="feed-amount">${tx.amount > 0 ? `${C.fmt(tx.amount)} ฿` : "—"}</span>
                      </div>
                      <div class="feed-detail">${C.escapeHtml(tx.detail)}</div>
                      <div class="feed-time"><span>${C.escapeHtml(tx.created_at)}</span><span>E-Receipt</span></div>
                    </li>`
                  )
                  .join("")
              : '<li class="empty-state">ยังไม่มีประวัติธุรกรรม</li>'
          }
        </ul>
      </div>`;

    C.renderLoanGauge("drawer-loan-gauge", m.loan, m.share);

    footer.innerHTML = `
      <button type="button" class="btn btn-secondary btn-sm" id="btn-drawer-passbook">สมุดคู่ฝาก / พิมพ์</button>
      <a class="btn btn-primary btn-sm" href="/transactions?member=${encodeURIComponent(m.id)}">ทำธุรกรรมให้สมาชิกนี้</a>`;

    document.getElementById("btn-drawer-passbook")?.addEventListener("click", () => {
      C.closeModal("member-drawer", true);
      C.openPassbook(m.id);
    });
  }

  function openEditMemberModal(mid) {
    const member = state.members.find((m) => m.id === mid);
    if (!member) return;
    document.getElementById("edit-id").value = member.id;
    document.getElementById("edit-name").value = member.name;
    C.clearFieldError("edit-name");
    C.openModal("edit-modal");
  }

  function openDeleteMemberModal(mid) {
    const member = state.members.find((m) => m.id === mid);
    if (!member) return;
    pendingDeleteId = member.id;
    const hasBalances =
      Math.abs(member.share) >= 0.005 ||
      Math.abs(member.savings) >= 0.005 ||
      Math.abs(member.loan) >= 0.005;

    document.getElementById("delete-member-summary").innerHTML =
      `สมาชิก <strong>[${C.escapeHtml(member.id)}] ${C.escapeHtml(member.name)}</strong>`;
    const notice = document.getElementById("delete-balance-notice");
    const settleLink = document.getElementById("delete-settle-link");
    const confirmBtn = document.getElementById("btn-confirm-delete");

    if (hasBalances) {
      notice.className = "rule-callout warn";
      notice.innerHTML = `<div><strong>ยังไม่สามารถปิดบัญชีได้</strong><br/>ยังมียอดคงค้าง: หุ้น ${C.fmt(member.share)} ฿, เงินฝาก ${C.fmt(member.savings)} ฿, หนี้ ${C.fmt(member.loan)} ฿ — กรุณาเคลียร์ให้เป็น 0.00 ฿ ก่อน</div>`;
      settleLink.href = `/transactions?member=${encodeURIComponent(member.id)}`;
      settleLink.hidden = false;
      confirmBtn.hidden = true;
    } else {
      notice.className = "rule-callout error";
      notice.innerHTML = `<div>ยอดหุ้น เงินฝาก และหนี้เป็น 0.00 ฿ แล้ว การปิดบัญชีจะลบข้อมูลสมาชิกนี้ออกจากทะเบียน โดยยังคงเก็บประวัติธุรกรรมเดิมไว้ในระบบ</div>`;
      settleLink.hidden = true;
      confirmBtn.hidden = false;
    }
    C.openModal("delete-modal");
  }

  async function refreshDashboard(pageKey = null) {
    try {
      await loadExecutiveState(pageKey);
      renderDashboardSummaryAndCharts();
      renderDashboardMembersTable();
      renderDashboardRecentActivity();
      return C.getUser();
    } catch {
      return C.getUser();
    }
  }

  async function initDashboard() {
    // Paint sidebar/topbar immediately from sessionStorage if warm, then fetch ONLY /api/state (0 waterfall!)
    C.paintShellFromCache("dashboard");
    const user = (await refreshDashboard("dashboard")) || (await C.initShell("dashboard", { deferAuthToPageData: true }));
    if (!user) return;

    const isAdmin = user.role === "admin";
    const settingsBtn = document.getElementById("btn-open-settings");
    const backupBtn = document.getElementById("btn-backup-json");
    const qaReturns = document.getElementById("qa-returns-link");
    if (settingsBtn) settingsBtn.hidden = !isAdmin;
    if (backupBtn) backupBtn.hidden = !isAdmin;
    if (qaReturns && !isAdmin) {
      qaReturns.href = "/history";
      qaReturns.querySelector(".qa-title").textContent = "ประวัติธุรกรรมทั้งหมด";
      qaReturns.querySelector(".qa-desc").textContent = "ตรวจสอบสลิปและส่งออก CSV";
    }

    C.maybeAutoStartOnboarding("dashboard");

    window.addEventListener("coop:themechange", () => {
      if (state.summary) renderDashboardSummaryAndCharts();
    });
    window.addEventListener("load", () => {
      if (state.summary && typeof window.Chart !== "undefined") renderDashboardSummaryAndCharts();
    });

    document.getElementById("search-input")?.addEventListener("input", () => {
      memberPage = 1;
      renderDashboardMembersTable();
    });
    document.getElementById("filter-member-status")?.addEventListener("change", () => {
      memberPage = 1;
      renderDashboardMembersTable();
    });
    document.getElementById("sort-members")?.addEventListener("change", renderDashboardMembersTable);
    document.getElementById("btn-prev-page")?.addEventListener("click", () => {
      if (memberPage > 1) { memberPage--; renderDashboardMembersTable(); }
    });
    document.getElementById("btn-next-page")?.addEventListener("click", () => {
      memberPage++;
      renderDashboardMembersTable();
    });
    document.getElementById("btn-retry-load")?.addEventListener("click", refreshDashboard);
    document.getElementById("btn-print-dashboard")?.addEventListener("click", () => window.print());

    document.getElementById("members-tbody")?.addEventListener("click", (e) => {
      const inspectBtn = e.target.closest("[data-inspect-member]");
      if (inspectBtn) { openMemberDrawer(inspectBtn.dataset.inspectMember); return; }
      const editBtn = e.target.closest("[data-edit-member]");
      if (editBtn) { openEditMemberModal(editBtn.dataset.editMember); return; }
      const delBtn = e.target.closest("[data-delete-member]");
      if (delBtn) openDeleteMemberModal(delBtn.dataset.deleteMember);
    });

    document.addEventListener("click", (e) => {
      const rx = e.target.closest("[data-receipt-id]");
      if (rx) C.openEReceipt(rx.dataset.receiptId);
    });

    document.getElementById("edit-name")?.addEventListener("input", () => C.clearFieldError("edit-name"));
    document.getElementById("form-edit-member")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const mid = document.getElementById("edit-id").value;
      const name = document.getElementById("edit-name").value.trim();
      if (!name) { C.setFieldError("edit-name", "กรุณาระบุชื่อ-นามสกุล"); return; }
      const btn = document.getElementById("btn-save-member");
      C.setButtonLoading(btn, true);
      const res = await C.apiSend(`/api/members/${encodeURIComponent(mid)}`, "PUT", { name });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) { C.closeModal("edit-modal"); await refreshDashboard(); }
      else C.setFieldError("edit-name", res.message);
    });

    document.getElementById("btn-confirm-delete")?.addEventListener("click", async () => {
      if (!pendingDeleteId) return;
      const btn = document.getElementById("btn-confirm-delete");
      C.setButtonLoading(btn, true, "กำลังปิดบัญชี...");
      const res = await C.apiSend(`/api/members/${encodeURIComponent(pendingDeleteId)}`, "DELETE");
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) { C.closeModal("delete-modal"); pendingDeleteId = ""; await refreshDashboard(); }
    });

    // Admin Policy Settings Modal
    if (isAdmin) {
      ["set-coop-name", "set-div-rate", "set-int-rate"].forEach((id) => {
        document.getElementById(id)?.addEventListener("input", () => C.clearFieldError(id));
      });
      settingsBtn?.addEventListener("click", () => {
        const s = state.settings || C.getSettings();
        document.getElementById("set-coop-name").value = s.coop_name || "CoopBank สหกรณ์ออมทรัพย์";
        document.getElementById("set-div-rate").value = s.default_div_rate ?? 5.0;
        document.getElementById("set-int-rate").value = s.default_int_rate ?? 2.0;
        ["set-coop-name", "set-div-rate", "set-int-rate"].forEach(C.clearFieldError);
        C.openModal("settings-modal");
      });

      document.getElementById("form-settings")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const coop_name = document.getElementById("set-coop-name").value.trim();
        const default_div_rate = parseFloat(document.getElementById("set-div-rate").value);
        const default_int_rate = parseFloat(document.getElementById("set-int-rate").value);
        let ok = true;
        if (!coop_name) { C.setFieldError("set-coop-name", "กรุณาระบุชื่อสหกรณ์"); ok = false; }
        if (Number.isNaN(default_div_rate) || default_div_rate < 0) { C.setFieldError("set-div-rate", "อัตราต้องไม่ติดลบ"); ok = false; }
        if (Number.isNaN(default_int_rate) || default_int_rate < 0) { C.setFieldError("set-int-rate", "อัตราต้องไม่ติดลบ"); ok = false; }
        if (!ok) return;

        const btn = document.getElementById("btn-save-settings");
        C.setButtonLoading(btn, true);
        const res = await C.apiSend("/api/settings", "PUT", { coop_name, default_div_rate, default_int_rate });
        C.setButtonLoading(btn, false);
        C.showToast(res.message, res.ok);
        if (res.ok) { C.clearShellCache(); C.closeModal("settings-modal"); await refreshDashboard("dashboard"); }
      });
    }
  }

  // ========================================================================
  // 3. MEMBER SELF-SERVICE PORTAL (/portal)
  // ========================================================================
  function updatePortalActionUI() {
    const meta = ACTION_META[portalAction] || ACTION_META.deposit;
    const m = portalData?.member;
    document.getElementById("portal-rule-text").textContent = meta.rule;
    const submitBtn = document.getElementById("btn-portal-submit");
    if (submitBtn && !submitBtn.disabled) submitBtn.textContent = meta.cta;

    const maxAllowed = getMaxForAction(m, portalAction);
    const maxBtn = document.getElementById("btn-portal-max");
    const hint = document.getElementById("portal-amt-hint");
    if (meta.hasMax && maxAllowed !== null) {
      maxBtn.hidden = maxAllowed <= 0;
      maxBtn.textContent = `สูงสุด (${C.fmt(maxAllowed)} ฿)`;
      hint.textContent = `ทำรายการได้สูงสุด ${C.fmt(maxAllowed)} บาท`;
    } else {
      maxBtn.hidden = true;
      hint.textContent = "ต้องมากกว่า 0.00 บาท";
    }
  }

  async function refreshPortal(pageKey = null) {
    const params = new URLSearchParams(window.location.search);
    const qMember = params.get("member") ? `?member=${encodeURIComponent(params.get("member"))}` : "";
    const res = await C.apiGet(`/api/portal${qMember}`);
    if (!res.ok) {
      C.showToast(res.message || "ไม่สามารถโหลดข้อมูลพอร์ทัลได้", false);
      return null;
    }
    portalData = res;
    if (pageKey && res.user) {
      C.hydrateShellFromResponse(pageKey, res);
    }
    const m = res.member;

    document.getElementById("portal-unlinked").hidden = Boolean(m);
    document.getElementById("portal-content").hidden = !m;
    if (!m) return;

    document.getElementById("portal-greeting").textContent = `สวัสดีคุณ ${m.name}`;
    document.getElementById("p-member-id").textContent = m.id;

    C.animateNumber(document.getElementById("p-share"), m.share, (v) => `${C.fmt(v)} ฿`);
    C.animateNumber(document.getElementById("p-savings"), m.savings, (v) => `${C.fmt(v)} ฿`);
    C.animateNumber(document.getElementById("p-loan"), m.loan, (v) => `${C.fmt(v)} ฿`);
    C.animateNumber(document.getElementById("p-equity"), m.net_equity, (v) => `${C.fmt(v)} ฿`);
    document.getElementById("p-loan-meta").textContent = `กู้เพิ่มได้สูงสุด ${C.fmt(m.max_loan_available)} ฿`;
    document.getElementById("portal-tr-hint").textContent = `ยอดพร้อมโอน: ${C.fmt(m.savings)} ฿`;

    C.renderLoanGauge("portal-loan-gauge", m.loan, m.share);
    updatePortalActionUI();

    const toSel = document.getElementById("portal-to");
    if (toSel) {
      const prev = toSel.value;
      const recs = res.recipients || [];
      toSel.innerHTML = recs.length
        ? recs.map((r) => `<option value="${C.escapeHtml(r.id)}">[${C.escapeHtml(r.id)}] ${C.escapeHtml(r.name)}</option>`).join("")
        : '<option value="">-- ไม่มีสมาชิกปลายทาง --</option>';
      if (prev && recs.some((r) => r.id === prev)) toSel.value = prev;
    }

    const annUl = document.getElementById("portal-ann-list");
    if (annUl) {
      const anns = (res.announcements || []).slice(0, 3);
      annUl.innerHTML = anns.length
        ? anns
            .map(
              (a) => `<li class="feed-item">
                <a class="feed-link" href="/announcements">
                  <div class="feed-top">
                    <span class="badge ${a.is_pinned ? "badge-indigo" : "badge-neutral"}">${a.is_pinned ? "ปักหมุด" : C.escapeHtml(a.category)}</span>
                    <span class="feed-time">${C.escapeHtml(a.created_at.slice(0, 10))}</span>
                  </div>
                  <div class="feed-detail"><strong>${C.escapeHtml(a.title)}</strong></div>
                </a>
              </li>`
            )
            .join("")
        : '<li class="empty-state">ยังไม่มีประกาศใหม่</li>';
    }

    const txs = res.transactions || [];
    document.getElementById("portal-tx-count").textContent = `${C.fmtInt(txs.length)} รายการ`;
    const tbody = document.getElementById("portal-tx-tbody");
    tbody.innerHTML = txs.length
      ? txs
          .map(
            (tx) => `<tr class="clickable-row" data-receipt-id="${tx.id}">
              <td class="member-id-code">#${tx.id}</td>
              <td>${C.escapeHtml(tx.created_at)}</td>
              <td><span class="badge ${C.badgeClassForAction(tx.action_type)}">${C.escapeHtml(tx.action_type)}</span></td>
              <td class="num">${tx.amount > 0 ? C.fmt(tx.amount) : "—"}</td>
              <td class="wrap">${C.escapeHtml(tx.detail)}</td>
              <td><button type="button" class="btn btn-secondary btn-sm" data-receipt-id="${tx.id}">E-Receipt</button></td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="6" class="empty-state">ยังไม่มีประวัติธุรกรรมในบัญชีนี้</td></tr>';
  }

  async function initPortal() {
    C.paintShellFromCache("portal");
    await refreshPortal("portal");
    const user = C.getUser() || (await C.initShell("portal", { deferAuthToPageData: true }));
    if (!user) return;
    C.maybeAutoStartOnboarding("portal");

    document.getElementById("btn-portal-passbook")?.addEventListener("click", () => {
      if (portalData?.member) C.openPassbook(portalData.member.id);
    });

    const tabOps = document.getElementById("ptab-ops");
    const tabTr = document.getElementById("ptab-transfer");
    const fOps = document.getElementById("form-portal-action");
    const fTr = document.getElementById("form-portal-transfer");

    tabOps?.addEventListener("click", () => {
      tabOps.classList.add("active"); tabOps.setAttribute("aria-selected", "true");
      tabTr.classList.remove("active"); tabTr.setAttribute("aria-selected", "false");
      fOps.hidden = false; fTr.hidden = true;
    });
    tabTr?.addEventListener("click", () => {
      tabTr.classList.add("active"); tabTr.setAttribute("aria-selected", "true");
      tabOps.classList.remove("active"); tabOps.setAttribute("aria-selected", "false");
      fTr.hidden = false; fOps.hidden = true;
    });

    bindRadioGroup("#portal-actions .action-option", (action) => {
      portalAction = action;
      C.clearFieldError("portal-amt");
      updatePortalActionUI();
    });

    const amtInput = document.getElementById("portal-amt");
    amtInput?.addEventListener("input", () => C.clearFieldError("portal-amt"));
    amtInput?.addEventListener("blur", () => {
      if (amtInput.value.trim() !== "") {
        validateMemberActionAmount(portalData?.member, portalAction, amtInput.value, "portal-amt");
      }
    });

    document.querySelectorAll("#portal-amt-chips .chip-btn[data-val]").forEach((chip) => {
      chip.addEventListener("click", () => {
        amtInput.value = chip.dataset.val;
        C.clearFieldError("portal-amt");
      });
    });

    document.getElementById("btn-portal-max")?.addEventListener("click", () => {
      const maxVal = getMaxForAction(portalData?.member, portalAction);
      if (maxVal && maxVal > 0) {
        amtInput.value = maxVal.toFixed(2);
        C.clearFieldError("portal-amt");
      }
    });

    fOps?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const amt = validateMemberActionAmount(portalData?.member, portalAction, amtInput.value, "portal-amt");
      if (amt === null) { amtInput.focus(); return; }

      const btn = document.getElementById("btn-portal-submit");
      C.setButtonLoading(btn, true, "กำลังทำรายการ...");
      const res = await C.apiSend("/api/portal/action", "POST", {
        member_id: portalData?.member?.id,
        action: portalAction,
        amount: amt,
      });
      C.setButtonLoading(btn, false);
      btn.textContent = ACTION_META[portalAction].cta;
      C.showToast(res.message, res.ok);
      if (res.ok) {
        amtInput.value = "";
        await refreshPortal("portal");
      } else {
        C.setFieldError("portal-amt", res.message);
      }
    });

    document.getElementById("portal-tr-amt")?.addEventListener("input", () => C.clearFieldError("portal-tr-amt"));
    fTr?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const toId = document.getElementById("portal-to").value;
      const trAmtInput = document.getElementById("portal-tr-amt");
      const amt = parseFloat(trAmtInput.value);
      C.clearFieldError("portal-to");
      C.clearFieldError("portal-tr-amt");
      if (!toId) { C.setFieldError("portal-to", "กรุณาเลือกผู้รับโอน"); return; }
      if (Number.isNaN(amt) || amt <= 0) { C.setFieldError("portal-tr-amt", "กรุณากรอกจำนวนเงินที่มากกว่า 0 บาท"); return; }
      if (portalData?.member && amt > portalData.member.savings + 1e-9) {
        C.setFieldError("portal-tr-amt", `ยอดเงินฝากไม่พอ (โอนได้สูงสุด ${C.fmt(portalData.member.savings)} บาท)`);
        return;
      }

      const btn = document.getElementById("btn-portal-tr-submit");
      C.setButtonLoading(btn, true, "กำลังโอนเงิน...");
      const res = await C.apiSend("/api/portal/transfer", "POST", {
        from_id: portalData?.member?.id,
        to_id: toId,
        amount: amt,
      });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) {
        trAmtInput.value = "";
        await refreshPortal("portal");
      } else {
        C.setFieldError("portal-tr-amt", res.message);
      }
    });

    document.getElementById("portal-tx-tbody")?.addEventListener("click", (e) => {
      const rx = e.target.closest("[data-receipt-id]");
      if (rx) C.openEReceipt(rx.dataset.receiptId);
    });
  }

  // ========================================================================
  // 4. ADMIN RBAC USER MANAGEMENT (/admin/users)
  // ========================================================================
  function fillUserMemberLinkSelect(selected = "") {
    const sel = document.getElementById("u-member-id");
    if (!sel) return;
    sel.innerHTML =
      '<option value="">-- ไม่เชื่อมโยง --</option>' +
      userMembersList
        .map((m) => `<option value="${C.escapeHtml(m.id)}">[${C.escapeHtml(m.id)}] ${C.escapeHtml(m.name)}</option>`)
        .join("");
    sel.value = selected || "";
  }

  function renderUsersTable() {
    const me = C.getUser();
    const tbody = document.getElementById("users-tbody");
    if (!tbody) return;
    tbody.innerHTML = allUsers
      .map(
        (u) => `
      <tr>
        <td class="member-id-code">${C.escapeHtml(u.username)} ${me && me.id === u.id ? '<span class="badge badge-neutral">คุณ</span>' : ""}</td>
        <td class="member-name-cell">${C.escapeHtml(u.full_name)}</td>
        <td><span class="badge ${C.roleBadgeClass(u.role)}">${C.escapeHtml(u.role.toUpperCase())}</span></td>
        <td>${u.member_id ? `<strong>${C.escapeHtml(u.member_id)}</strong> ${u.member_name ? `(${C.escapeHtml(u.member_name)})` : ""}` : '<span class="amount-muted">—</span>'}</td>
        <td><span class="badge ${u.is_active ? "badge-positive" : "badge-danger"}">${u.is_active ? "ใช้งานอยู่" : "ระงับชั่วคราว"}</span></td>
        <td>${C.escapeHtml(u.created_at)}</td>
        <td>
          <div class="row-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-edit-user="${u.id}">แก้ไข / สิทธิ์</button>
            ${me && me.id !== u.id ? `<button type="button" class="btn-icon danger" data-del-user="${u.id}" aria-label="ลบผู้ใช้ ${C.escapeHtml(u.username)}" title="ลบผู้ใช้">✕</button>` : ""}
          </div>
        </td>
      </tr>`
      )
      .join("");
  }

  async function refreshUsers() {
    const res = await C.apiGet("/api/users");
    if (!res.ok) { C.showToast(res.message || "โหลดรายชื่อผู้ใช้ไม่สำเร็จ", false); return; }
    allUsers = res.users || [];
    userMembersList = res.members || [];
    document.getElementById("users-count-pill").textContent = `${allUsers.length} บัญชี`;
    renderUsersTable();
  }

  async function initAdminUsers() {
    const [user] = await Promise.all([C.initShell("admin-users"), refreshUsers()]);
    if (!user) return;
    if (allUsers.length) renderUsersTable();

    ["u-username", "u-fullname", "u-password"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", () => C.clearFieldError(id));
    });

    document.getElementById("btn-new-user")?.addEventListener("click", () => {
      document.getElementById("user-modal-title").textContent = "เพิ่มผู้ใช้งานใหม่";
      document.getElementById("u-id").value = "";
      const unameEl = document.getElementById("u-username");
      unameEl.value = "";
      unameEl.disabled = false;
      document.getElementById("u-fullname").value = "";
      document.getElementById("u-role").value = "member";
      document.getElementById("u-password").value = "";
      document.getElementById("u-password-label").textContent = "รหัสผ่าน";
      document.getElementById("u-password-hint").textContent = "อย่างน้อย 4 ตัวอักษร";
      document.getElementById("u-active").checked = true;
      document.getElementById("u-active-wrap").hidden = true;
      fillUserMemberLinkSelect("");
      ["u-username", "u-fullname", "u-password"].forEach(C.clearFieldError);
      C.openModal("user-modal");
    });

    document.getElementById("users-tbody")?.addEventListener("click", async (e) => {
      const editBtn = e.target.closest("[data-edit-user]");
      if (editBtn) {
        const u = allUsers.find((x) => String(x.id) === editBtn.dataset.editUser);
        if (!u) return;
        document.getElementById("user-modal-title").textContent = `แก้ไขผู้ใช้: ${u.username}`;
        document.getElementById("u-id").value = String(u.id);
        const unameEl = document.getElementById("u-username");
        unameEl.value = u.username;
        unameEl.disabled = true;
        document.getElementById("u-fullname").value = u.full_name;
        document.getElementById("u-role").value = u.role;
        document.getElementById("u-password").value = "";
        document.getElementById("u-password-label").textContent = "รีเซ็ตรหัสผ่านใหม่ (ไม่บังคับ)";
        document.getElementById("u-password-hint").textContent = "เว้นว่างหากไม่เปลี่ยนรหัสผ่าน";
        document.getElementById("u-active").checked = Boolean(u.is_active);
        document.getElementById("u-active-wrap").hidden = false;
        fillUserMemberLinkSelect(u.member_id || "");
        ["u-username", "u-fullname", "u-password"].forEach(C.clearFieldError);
        C.openModal("user-modal");
        return;
      }

      const delBtn = e.target.closest("[data-del-user]");
      if (delBtn) {
        const u = allUsers.find((x) => String(x.id) === delBtn.dataset.delUser);
        if (!u) return;
        const ok = await C.confirmDialog("ยืนยันลบบัญชีผู้ใช้", `คุณต้องการลบบัญชีผู้ใช้ "${u.username}" (${u.full_name}) ออกจากระบบหรือไม่?`, "ลบบัญชีผู้ใช้");
        if (!ok) return;
        const res = await C.apiSend(`/api/users/${u.id}`, "DELETE");
        C.showToast(res.message, res.ok);
        if (res.ok) { C.clearShellCache(); await refreshUsers(); }
      }
    });

    document.getElementById("form-user")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const uid = document.getElementById("u-id").value;
      const username = document.getElementById("u-username").value.trim();
      const full_name = document.getElementById("u-fullname").value.trim();
      const role = document.getElementById("u-role").value;
      const member_id = document.getElementById("u-member-id").value || null;
      const password = document.getElementById("u-password").value;
      const is_active = document.getElementById("u-active").checked;

      ["u-username", "u-fullname", "u-password"].forEach(C.clearFieldError);
      if (!uid && !username) { C.setFieldError("u-username", "กรุณากรอกชื่อผู้ใช้"); return; }
      if (!full_name) { C.setFieldError("u-fullname", "กรุณากรอกชื่อ-นามสกุล"); return; }
      if (!uid && password.length < 4) { C.setFieldError("u-password", "รหัสผ่านต้องอย่างน้อย 4 ตัวอักษร"); return; }
      if (uid && password && password.length < 4) { C.setFieldError("u-password", "รหัสผ่านใหม่ต้องอย่างน้อย 4 ตัวอักษร"); return; }

      const btn = document.getElementById("btn-save-user");
      C.setButtonLoading(btn, true);
      const res = uid
        ? await C.apiSend(`/api/users/${uid}`, "PUT", { full_name, role, member_id, is_active, password })
        : await C.apiSend("/api/users", "POST", { username, full_name, role, member_id, password });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) { C.clearShellCache(); C.closeModal("user-modal"); await refreshUsers(); }
    });
  }

  // ========================================================================
  // 5. FINANCIAL CALCULATOR (/calculator)
  // ========================================================================
  function updateCalculator(animateChart = false) {
    const share = parseFloat(document.getElementById("calc-share").value) || 0;
    const savings = parseFloat(document.getElementById("calc-savings").value) || 0;
    const monthlyAdd = parseFloat(document.getElementById("calc-monthly-add").value) || 0;
    const loan = parseFloat(document.getElementById("calc-loan").value) || 0;
    const loanRate = Math.max(0, parseFloat(document.getElementById("calc-loan-rate").value) || 0);
    const months = Math.max(1, parseInt(document.getElementById("calc-loan-months").value, 10) || 12);
    const divRate = Math.max(0, parseFloat(document.getElementById("calc-div-rate").value) || 0);
    const intRate = Math.max(0, parseFloat(document.getElementById("calc-int-rate").value) || 0);
    const years = Math.max(1, parseInt(document.getElementById("calc-years").value, 10) || 5);

    document.getElementById("lbl-calc-share").textContent = `${C.fmtInt(share)} ฿`;
    document.getElementById("lbl-calc-savings").textContent = `${C.fmtInt(savings)} ฿`;
    document.getElementById("lbl-calc-monthly-add").textContent = `${C.fmtInt(monthlyAdd)} ฿`;
    document.getElementById("lbl-calc-loan").textContent = `${C.fmtInt(loan)} ฿`;
    document.getElementById("lbl-calc-years").textContent = `${years} ปี`;

    const loanCap = share * 0.9;
    const eligible = loan <= loanCap;

    const r = loanRate / 100 / 12;
    let monthlyPay = 0;
    if (loan > 0) {
      monthlyPay = r > 0 ? (loan * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1) : loan / months;
    }
    const totalInterest = Math.max(0, monthlyPay * months - loan);
    const year1Return = (share * divRate) / 100 + (savings * intRate) / 100;

    let curShare = share;
    let curSav = savings;
    const labels = ["ปัจจุบัน"];
    const totals = [Math.round(curShare + curSav)];
    for (let y = 1; y <= years; y++) {
      curSav += monthlyAdd * 12;
      const ret = (curShare * divRate) / 100 + (curSav * intRate) / 100;
      curSav += ret;
      labels.push(`ปีที่ ${y}`);
      totals.push(Math.round(curShare + curSav));
    }

    document.getElementById("calc-loan-cap").textContent = `${C.fmt(loanCap)} ฿`;
    document.getElementById("calc-loan-status").textContent = eligible
      ? `ผ่านเกณฑ์ (กู้ ${C.fmt(loan)} ฿ อยู่ในเพดาน 90%)`
      : `เกินเพดาน 90% อยู่ ${C.fmt(loan - loanCap)} ฿`;
    document.getElementById("calc-monthly-pay").textContent = `${C.fmt(monthlyPay)} ฿`;
    document.getElementById("calc-total-interest").textContent = `ดอกเบี้ยรวมตลอดสัญญา ${C.fmt(totalInterest)} ฿`;
    document.getElementById("calc-year1-return").textContent = `+${C.fmt(year1Return)} ฿`;
    document.getElementById("calc-future-total").textContent = `${C.fmt(totals[totals.length - 1])} ฿`;
    document.getElementById("calc-horizon-meta").textContent = `คาดการณ์ใน ${years} ปี (รวมเงินฝากเพิ่ม + ทบต้น)`;

    const note = document.getElementById("calc-eligibility-note");
    note.className = eligible ? "rule-callout success" : "rule-callout warn";
    note.innerHTML = eligible
      ? `<div><strong>ผ่านเกณฑ์วงเงินกู้สหกรณ์:</strong> ทุนเรือนหุ้น ${C.fmt(share)} ฿ รองรับวงเงินกู้ได้สูงสุด ${C.fmt(loanCap)} ฿ (วงเงินที่เลือก ${C.fmt(loan)} ฿ ผ่อน ${C.fmt(monthlyPay)} ฿/เดือน นาน ${months} เดือน)</div>`
      : `<div><strong>วงเงินที่จำลองเกินเพดาน 90%:</strong> ต้องซื้อหุ้นเพิ่มอีกอย่างน้อย ${C.fmt((loan - loanCap) / 0.9)} ฿ เพื่อรองรับวงเงินกู้ ${C.fmt(loan)} ฿</div>`;

    C.renderBarChart(
      "chart-calc-growth",
      labels,
      totals,
      labels.map((_, i) => (i === labels.length - 1 ? "#10b981" : "#6366f1")),
      animateChart
    );
  }

  async function initCalculator() {
    // Render default simulator immediately without waiting for network
    updateCalculator(false);
    const user = await C.initShell("calculator");
    if (!user) return;
    const settings = C.getSettings();
    if (settings.default_div_rate !== undefined) document.getElementById("calc-div-rate").value = settings.default_div_rate;
    if (settings.default_int_rate !== undefined) document.getElementById("calc-int-rate").value = settings.default_int_rate;
    updateCalculator(true);

    if (user.member_id) {
      C.apiGet(`/api/members/${encodeURIComponent(user.member_id)}`).then((mRes) => {
        if (mRes.ok && mRes.member) {
          if (mRes.member.share > 0) document.getElementById("calc-share").value = Math.min(500000, Math.round(mRes.member.share));
          if (mRes.member.savings > 0) document.getElementById("calc-savings").value = Math.min(500000, Math.round(mRes.member.savings));
          updateCalculator(true);
        }
      });
    }
    [
      "calc-share",
      "calc-savings",
      "calc-monthly-add",
      "calc-loan",
      "calc-loan-rate",
      "calc-loan-months",
      "calc-div-rate",
      "calc-int-rate",
      "calc-years",
    ].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", () => updateCalculator(false));
    });
    window.addEventListener("coop:themechange", () => updateCalculator(false));
    window.addEventListener("load", () => updateCalculator(true));
  }

  // ========================================================================
  // 6. ANNOUNCEMENTS (/announcements)
  // ========================================================================
  function renderAnnouncements() {
    const grid = document.getElementById("ann-grid");
    const isAdmin = C.getUser()?.role === "admin";
    const list = annFilterCat
      ? allAnnouncements.filter((a) => a.category === annFilterCat)
      : allAnnouncements;

    if (!list.length) {
      grid.innerHTML = '<div class="panel" style="grid-column:1/-1;"><div class="empty-state"><div class="empty-state-title">ยังไม่มีประกาศในหมวดหมู่นี้</div></div></div>';
      return;
    }

    grid.innerHTML = list
      .map(
        (a, idx) => `
      <article class="ann-card stagger-item ${a.is_pinned ? "pinned" : ""}" style="--stagger:${idx}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${a.is_pinned ? '<span class="badge badge-indigo">ปักหมุด</span>' : ""}
            <span class="badge badge-accent">${C.escapeHtml(a.category)}</span>
          </div>
          ${
            isAdmin
              ? `<div class="row-actions">
                  <button type="button" class="btn btn-ghost btn-sm" data-pin-ann="${a.id}">${a.is_pinned ? "เลิกปักหมุด" : "ปักหมุด"}</button>
                  <button type="button" class="btn-icon danger" data-del-ann="${a.id}" aria-label="ลบประกาศ" title="ลบประกาศ">✕</button>
                </div>`
              : ""
          }
        </div>
        <h2 class="ann-title">${C.escapeHtml(a.title)}</h2>
        <p class="ann-content">${C.escapeHtml(a.content)}</p>
        <div class="ann-footer">
          <span>โดย ${C.escapeHtml(a.author_name)}</span>
          <span>${C.escapeHtml(a.created_at)}</span>
        </div>
      </article>`
      )
      .join("");
  }

  async function refreshAnnouncements() {
    const res = await C.apiGet("/api/announcements");
    if (!res.ok) return;
    allAnnouncements = res.announcements || [];
    renderAnnouncements();
    C.renderNotifications(allAnnouncements);
  }

  async function initAnnouncements() {
    const [user] = await Promise.all([
      C.initShell("announcements", { skipNotifFetch: true }),
      refreshAnnouncements(),
    ]);
    if (!user) return;

    const newBtn = document.getElementById("btn-new-announcement");
    const isAdmin = user.role === "admin";
    if (newBtn) {
      newBtn.hidden = !isAdmin;
      if (isAdmin) {
        newBtn.addEventListener("click", () => {
          document.getElementById("form-announcement")?.reset();
          C.clearFieldError("ann-title");
          C.clearFieldError("ann-content");
          C.openModal("ann-modal");
        });
      }
    }

    document.getElementById("ann-title")?.addEventListener("input", () => C.clearFieldError("ann-title"));
    document.getElementById("ann-content")?.addEventListener("input", () => C.clearFieldError("ann-content"));

    // Re-render once user role is guaranteed hydrated so Admin pin/delete buttons appear cleanly
    if (allAnnouncements.length) renderAnnouncements();

    document.querySelectorAll("#ann-category-filter .chip-btn").forEach((chip) => {
      chip.addEventListener("click", () => {
        annFilterCat = chip.dataset.cat;
        document.querySelectorAll("#ann-category-filter .chip-btn").forEach((c) => {
          c.classList.toggle("active", c === chip);
        });
        renderAnnouncements();
      });
    });

    document.getElementById("ann-grid")?.addEventListener("click", async (e) => {
      const pinBtn = e.target.closest("[data-pin-ann]");
      if (pinBtn) {
        const res = await C.apiSend(`/api/announcements/${pinBtn.dataset.pinAnn}/pin`, "POST", {});
        C.showToast(res.message, res.ok);
        if (res.ok) { C.invalidateNotificationsCache(); await refreshAnnouncements(); }
        return;
      }
      const delBtn = e.target.closest("[data-del-ann]");
      if (delBtn) {
        const ok = await C.confirmDialog("ยืนยันลบประกาศ", "คุณต้องการลบประกาศนี้ออกจากกระดานข่าวสหกรณ์ใช่หรือไม่?", "ลบประกาศ");
        if (!ok) return;
        const res = await C.apiSend(`/api/announcements/${delBtn.dataset.delAnn}`, "DELETE");
        C.showToast(res.message, res.ok);
        if (res.ok) { C.invalidateNotificationsCache(); await refreshAnnouncements(); }
      }
    });

    document.getElementById("form-announcement")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("ann-title").value.trim();
      const content = document.getElementById("ann-content").value.trim();
      const category = document.getElementById("ann-category").value;
      const is_pinned = document.getElementById("ann-pinned").checked;
      C.clearFieldError("ann-title");
      C.clearFieldError("ann-content");
      let ok = true;
      if (!title) { C.setFieldError("ann-title", "กรุณากรอกหัวข้อประกาศ"); ok = false; }
      if (!content) { C.setFieldError("ann-content", "กรุณากรอกเนื้อหาประกาศ"); ok = false; }
      if (!ok) return;

      const btn = document.getElementById("btn-save-ann");
      C.setButtonLoading(btn, true, "กำลังเผยแพร่...");
      const res = await C.apiSend("/api/announcements", "POST", { title, content, category, is_pinned });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) {
        C.invalidateNotificationsCache();
        C.closeModal("ann-modal");
        await refreshAnnouncements();
      }
    });
  }

  // ========================================================================
  // 7. REGISTER MEMBER (/register)
  // ========================================================================
  function updateRegisterPreview() {
    const idVal = (document.getElementById("reg-id")?.value || "").trim();
    const nameVal = (document.getElementById("reg-name")?.value || "").trim();
    const share = Math.max(0, parseFloat(document.getElementById("reg-share")?.value) || 0);
    const savings = Math.max(0, parseFloat(document.getElementById("reg-savings")?.value) || 0);
    document.getElementById("reg-prev-id").textContent = idVal || "—";
    document.getElementById("reg-prev-name").textContent = nameVal || "—";
    document.getElementById("reg-prev-total").textContent = `${C.fmt(share + savings)} ฿`;
    document.getElementById("reg-prev-loan-cap").textContent = `${C.fmt(share * 0.9)} ฿`;
  }

  async function initRegister() {
    const user = await C.initShell("register");
    if (!user) return;
    const form = document.getElementById("form-register");
    if (!form) return;

    ["reg-id", "reg-name", "reg-share", "reg-savings"].forEach((fid) => {
      document.getElementById(fid)?.addEventListener("input", () => {
        C.clearFieldError(fid);
        updateRegisterPreview();
      });
    });

    document.querySelectorAll(".chip-row[data-target]").forEach((row) => {
      row.querySelectorAll(".chip-btn").forEach((chip) => {
        chip.addEventListener("click", () => {
          const inp = document.getElementById(row.dataset.target);
          if (inp) { inp.value = chip.dataset.val; C.clearFieldError(row.dataset.target); updateRegisterPreview(); }
        });
      });
    });

    updateRegisterPreview();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("reg-id").value.trim();
      const name = document.getElementById("reg-name").value.trim();
      const share = parseFloat(document.getElementById("reg-share").value);
      const savings = parseFloat(document.getElementById("reg-savings").value);

      ["reg-id", "reg-name", "reg-share", "reg-savings"].forEach(C.clearFieldError);
      let ok = true;
      if (!id) { C.setFieldError("reg-id", "กรุณากรอกรหัสสมาชิก"); ok = false; }
      if (!name) { C.setFieldError("reg-name", "กรุณากรอกชื่อ-นามสกุล"); ok = false; }
      if (Number.isNaN(share) || share < 0) { C.setFieldError("reg-share", "หุ้นเริ่มต้นต้องไม่ติดลบ"); ok = false; }
      if (Number.isNaN(savings) || savings < 0) { C.setFieldError("reg-savings", "เงินฝากเริ่มต้นต้องไม่ติดลบ"); ok = false; }
      if (!ok) return;

      const btn = document.getElementById("btn-register-submit");
      C.setButtonLoading(btn, true);
      const res = await C.apiSend("/api/members", "POST", { id, name, share, savings });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      const box = document.getElementById("register-success-box");
      if (res.ok) {
        if (box) {
          box.innerHTML = `<strong>${C.escapeHtml(res.message)}</strong><div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;"><a class="btn btn-primary btn-sm" href="/transactions?member=${encodeURIComponent(id)}">ทำธุรกรรมให้สมาชิกนี้</a><a class="btn btn-secondary btn-sm" href="/">กลับหน้าภาพรวม</a></div>`;
          box.classList.add("visible");
        }
        form.reset();
        document.getElementById("reg-share").value = "0";
        document.getElementById("reg-savings").value = "0";
        updateRegisterPreview();
      } else {
        if (res.error_code === "CONFLICT") C.setFieldError("reg-id", res.message);
        if (box) box.classList.remove("visible");
      }
    });
  }

  // ========================================================================
  // 8. COUNTER TRANSACTIONS (/transactions)
  // ========================================================================
  function updateTxSimulation() {
    const sel = document.getElementById("tx-member");
    const m = state.members.find((x) => x.id === sel?.value) || null;
    const meta = ACTION_META[selectedAction] || ACTION_META["buy-share"];
    document.getElementById("tx-rule-text").textContent = meta.rule;
    const submitBtn = document.getElementById("btn-tx-submit");
    if (submitBtn && !submitBtn.disabled) submitBtn.textContent = meta.cta;

    document.getElementById("tx-empty-member").hidden = Boolean(m);
    document.getElementById("tx-preview").hidden = !m;
    const maxBtn = document.getElementById("btn-tx-max");
    if (!m) {
      document.getElementById("prev-id-badge").textContent = "—";
      if (maxBtn) maxBtn.hidden = true;
      return;
    }

    document.getElementById("prev-id-badge").textContent = m.id;
    document.getElementById("prev-name").textContent = m.name;
    document.getElementById("prev-share").textContent = `${C.fmt(m.share)} ฿`;
    document.getElementById("prev-savings").textContent = `${C.fmt(m.savings)} ฿`;
    document.getElementById("prev-loan").textContent = `${C.fmt(m.loan)} ฿`;
    document.getElementById("prev-limit").textContent = `${C.fmt(m.max_loan_available)} ฿`;

    const maxAllowed = getMaxForAction(m, selectedAction);
    const limitHint = document.getElementById("tx-limit-hint");
    if (meta.hasMax && maxAllowed !== null) {
      maxBtn.hidden = maxAllowed <= 0;
      maxBtn.textContent = `สูงสุด (${C.fmt(maxAllowed)} ฿)`;
      limitHint.textContent = `ทำรายการได้สูงสุด ${C.fmt(maxAllowed)} บาท`;
    } else {
      maxBtn.hidden = true;
      limitHint.textContent = "ต้องมากกว่า 0.00 บาท";
    }

    const amt = parseFloat(document.getElementById("tx-amount")?.value);
    const validAmt = !Number.isNaN(amt) && amt > 0 ? amt : 0;
    let ns = m.share, nv = m.savings, nl = m.loan;
    if (validAmt > 0) {
      if (selectedAction === "buy-share") ns += validAmt;
      else if (selectedAction === "deposit") nv += validAmt;
      else if (selectedAction === "withdraw") nv -= validAmt;
      else if (selectedAction === "loan") { nl += validAmt; nv += validAmt; }
      else if (selectedAction === "pay-loan") nl -= validAmt;
    }
    const nlim = Math.max(0, ns * 0.9 - nl);
    const fmtSim = (b, a) => {
      const d = a - b;
      if (Math.abs(d) < 0.005) return `${C.fmt(a)} ฿`;
      return `${C.fmt(a)} ฿ <span class="sim-delta ${d > 0 ? "up" : "down"}">(${d > 0 ? "+" : ""}${C.fmt(d)})</span>`;
    };
    document.getElementById("sim-share").innerHTML = fmtSim(m.share, ns);
    document.getElementById("sim-savings").innerHTML = fmtSim(m.savings, nv);
    document.getElementById("sim-loan").innerHTML = fmtSim(m.loan, nl);
    document.getElementById("sim-limit").innerHTML = fmtSim(m.max_loan_available, nlim);
  }

  async function initTransactions() {
    C.paintShellFromCache("transactions");
    const sel = document.getElementById("tx-member");
    const params = new URLSearchParams(window.location.search);
    const initMid = params.get("member") || "";

    const load = async (pref = initMid) => {
      try {
        await loadExecutiveState("transactions");
        fillMemberSelect(sel, pref);
        updateTxSimulation();
      } catch {
        // banner displayed
      }
    };
    await load();
    const user = C.getUser() || (await C.initShell("transactions", { deferAuthToPageData: true }));
    if (!user) return;
    document.getElementById("btn-retry-load")?.addEventListener("click", () => load(sel?.value || initMid));
    sel?.addEventListener("change", () => { C.clearFieldError("tx-amount"); updateTxSimulation(); });

    bindRadioGroup("#tx-actions .action-option", (action) => {
      selectedAction = action;
      C.clearFieldError("tx-amount");
      updateTxSimulation();
    });

    const amtInp = document.getElementById("tx-amount");
    amtInp?.addEventListener("input", () => { C.clearFieldError("tx-amount"); updateTxSimulation(); });
    amtInp?.addEventListener("blur", () => {
      const m = state.members.find((x) => x.id === sel.value);
      if (amtInp.value.trim() !== "") validateMemberActionAmount(m, selectedAction, amtInp.value, "tx-amount");
    });
    document.querySelectorAll("#tx-amount-chips .chip-btn[data-val]").forEach((ch) => {
      ch.addEventListener("click", () => { amtInp.value = ch.dataset.val; C.clearFieldError("tx-amount"); updateTxSimulation(); });
    });
    document.getElementById("btn-tx-max")?.addEventListener("click", () => {
      const m = state.members.find((x) => x.id === sel.value);
      const maxVal = getMaxForAction(m, selectedAction);
      if (maxVal && maxVal > 0) { amtInp.value = maxVal.toFixed(2); C.clearFieldError("tx-amount"); updateTxSimulation(); }
    });

    document.getElementById("form-tx")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const mid = sel.value;
      const m = state.members.find((x) => x.id === mid);
      if (!mid || !m) { C.setFieldError("tx-member", "กรุณาเลือกสมาชิก"); return; }
      const amt = validateMemberActionAmount(m, selectedAction, amtInp.value, "tx-amount");
      if (amt === null) { amtInp.focus(); return; }

      const btn = document.getElementById("btn-tx-submit");
      C.setButtonLoading(btn, true, "กำลังทำรายการ...");
      const res = await C.apiSend(`/api/members/${encodeURIComponent(mid)}/${selectedAction}`, "POST", { amount: amt });
      C.setButtonLoading(btn, false);
      btn.textContent = ACTION_META[selectedAction].cta;
      C.showToast(res.message, res.ok);
      if (res.ok) { amtInp.value = ""; await load(mid); }
      else C.setFieldError("tx-amount", res.message);
    });
  }

  // ========================================================================
  // 9. TRANSFER (/transfer)
  // ========================================================================
  function updateTransferPreview() {
    const fromSel = document.getElementById("tr-from");
    const toSel = document.getElementById("tr-to");
    const amt = parseFloat(document.getElementById("tr-amount")?.value);
    const validAmt = !Number.isNaN(amt) && amt > 0 ? amt : 0;
    const fM = state.members.find((m) => m.id === fromSel?.value);
    const tM = state.members.find((m) => m.id === toSel?.value);

    document.getElementById("tr-avail-hint").textContent = fM ? `ยอดเงินฝากที่ใช้โอนได้: ${C.fmt(fM.savings)} บาท` : "ยอดเงินฝากที่ใช้โอนได้: —";
    document.getElementById("tr-prev-from-name").textContent = fM ? `[${fM.id}] ${fM.name}` : "—";
    document.getElementById("tr-prev-from-now").textContent = `${C.fmt(fM?.savings || 0)} ฿`;
    document.getElementById("tr-prev-from-after").textContent = `${C.fmt((fM?.savings || 0) - validAmt)} ฿`;
    document.getElementById("tr-prev-to-name").textContent = tM ? `[${tM.id}] ${tM.name}` : "—";
    document.getElementById("tr-prev-to-now").textContent = `${C.fmt(tM?.savings || 0)} ฿`;
    document.getElementById("tr-prev-to-after").textContent = `${C.fmt((tM?.savings || 0) + validAmt)} ฿`;

    const warn = document.getElementById("tr-preview-warning");
    let msg = "";
    if (fM && tM && fM.id === tM.id) msg = "บัญชีผู้โอนและผู้รับโอนเป็นบัญชีเดียวกัน";
    else if (fM && validAmt > fM.savings + 1e-9) msg = `ยอดโอนเกินเงินฝากคงเหลือของผู้โอน (${C.fmt(fM.savings)} ฿)`;
    warn.hidden = !msg;
    document.getElementById("tr-preview-warning-text").textContent = msg;
  }

  async function initTransfer() {
    C.paintShellFromCache("transfer");
    const fromSel = document.getElementById("tr-from");
    const toSel = document.getElementById("tr-to");
    const amtInp = document.getElementById("tr-amount");

    const load = async (pf = "", pt = "") => {
      try {
        await loadExecutiveState("transfer");
        fillMemberSelect(fromSel, pf);
        fillMemberSelect(toSel, pt);
        if (!pt && state.members.length >= 2 && toSel.value === fromSel.value) toSel.value = state.members[1].id;
        updateTransferPreview();
      } catch {
        // banner
      }
    };
    await load();
    const user = C.getUser() || (await C.initShell("transfer", { deferAuthToPageData: true }));
    if (!user) return;
    document.getElementById("btn-retry-load")?.addEventListener("click", () => load(fromSel.value, toSel.value));
    [fromSel, toSel].forEach((s) => s?.addEventListener("change", () => { C.clearFieldError("tr-to"); C.clearFieldError("tr-amount"); updateTransferPreview(); }));
    document.getElementById("btn-swap-accounts")?.addEventListener("click", () => {
      const t = fromSel.value; fromSel.value = toSel.value; toSel.value = t; C.clearFieldError("tr-to"); updateTransferPreview();
    });
    amtInp?.addEventListener("input", () => { C.clearFieldError("tr-amount"); updateTransferPreview(); });
    document.querySelectorAll("#tr-amount-chips .chip-btn[data-val]").forEach((ch) => {
      ch.addEventListener("click", () => { amtInp.value = ch.dataset.val; C.clearFieldError("tr-amount"); updateTransferPreview(); });
    });
    document.getElementById("btn-tr-max")?.addEventListener("click", () => {
      const fM = state.members.find((m) => m.id === fromSel.value);
      if (fM && fM.savings > 0) { amtInp.value = fM.savings.toFixed(2); C.clearFieldError("tr-amount"); updateTransferPreview(); }
    });

    document.getElementById("form-transfer")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const from_id = fromSel.value, to_id = toSel.value, amount = parseFloat(amtInp.value);
      ["tr-from", "tr-to", "tr-amount"].forEach(C.clearFieldError);
      if (from_id === to_id) { C.setFieldError("tr-to", "ไม่สามารถโอนเงินให้บัญชีเดียวกันได้"); return; }
      if (Number.isNaN(amount) || amount <= 0) { C.setFieldError("tr-amount", "กรุณากรอกจำนวนเงินที่มากกว่า 0 บาท"); return; }

      const btn = document.getElementById("btn-tr-submit");
      C.setButtonLoading(btn, true, "กำลังโอนเงิน...");
      const res = await C.apiSend("/api/transfer", "POST", { from_id, to_id, amount });
      C.setButtonLoading(btn, false);
      C.showToast(res.message, res.ok);
      if (res.ok) { amtInp.value = ""; await load(from_id, to_id); }
      else C.setFieldError("tr-amount", res.message);
    });
  }

  // ========================================================================
  // 10. DIVIDENDS & INTEREST (/returns — Admin ONLY)
  // ========================================================================
  function renderReturnsEstimator() {
    const divR = Math.max(0, parseFloat(document.getElementById("ret-div")?.value) || 0);
    const intR = Math.max(0, parseFloat(document.getElementById("ret-int")?.value) || 0);
    document.getElementById("ret-rate-pill").textContent = `ปันผล ${divR}% / ดอกเบี้ย ${intR}%`;
    const members = state.members || [];
    document.getElementById("ret-est-members").textContent = `${C.fmtInt(members.length)} คน`;
    let grand = 0;
    const tbody = document.getElementById("ret-preview-tbody");
    tbody.innerHTML = members.length
      ? members
          .map((m) => {
            const d = (m.share * divR) / 100;
            const i = (m.savings * intR) / 100;
            grand += d + i;
            return `<tr><td class="member-id-code">${C.escapeHtml(m.id)}</td><td class="member-name-cell">${C.escapeHtml(m.name)}</td><td class="num">${C.fmt(d)}</td><td class="num">${C.fmt(i)}</td><td class="num amount-positive">+${C.fmt(d + i)}</td></tr>`;
          })
          .join("")
      : '<tr><td colspan="5" class="empty-state">ยังไม่มีสมาชิกในระบบ</td></tr>';
    document.getElementById("ret-est-total").textContent = `${C.fmt(grand)} ฿`;
    return grand;
  }

  async function initReturns() {
    C.paintShellFromCache("returns");
    const load = async () => {
      try {
        await loadExecutiveState("returns");
        document.getElementById("ret-member-count").textContent = `${C.fmtInt(state.summary.member_count || 0)} คน`;
        if (state.settings) {
          document.getElementById("ret-div").value = state.settings.default_div_rate ?? 5;
          document.getElementById("ret-int").value = state.settings.default_int_rate ?? 2;
        }
        renderReturnsEstimator();
      } catch {
        // banner
      }
    };
    await load();
    const user = C.getUser() || (await C.initShell("returns", { deferAuthToPageData: true }));
    if (!user) return;
    document.getElementById("btn-retry-load")?.addEventListener("click", load);
    ["ret-div", "ret-int"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", () => { C.clearFieldError(id); renderReturnsEstimator(); });
    });

    document.getElementById("form-returns")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const divR = parseFloat(document.getElementById("ret-div").value);
      const intR = parseFloat(document.getElementById("ret-int").value);
      if (Number.isNaN(divR) || divR < 0) { C.setFieldError("ret-div", "อัตราปันผลต้องไม่ติดลบ"); return; }
      if (Number.isNaN(intR) || intR < 0) { C.setFieldError("ret-int", "อัตราดอกเบี้ยต้องไม่ติดลบ"); return; }
      const total = renderReturnsEstimator();
      pendingReturns = { div_rate: divR, int_rate: intR };
      document.getElementById("returns-confirm-text").innerHTML =
        `ยืนยันจ่ายปันผล <strong>${divR}%</strong> และดอกเบี้ย <strong>${intR}%</strong> ให้สมาชิก <strong>${C.fmtInt(state.members.length)} คน</strong> รวมประมาณการ <strong>${C.fmt(total)} บาท</strong>?`;
      C.openModal("returns-modal");
    });

    document.getElementById("btn-confirm-returns")?.addEventListener("click", async () => {
      if (!pendingReturns) return;
      const btn = document.getElementById("btn-confirm-returns");
      C.setButtonLoading(btn, true, "กำลังโอนปันผล...");
      const res = await C.apiSend("/api/returns", "POST", pendingReturns);
      C.setButtonLoading(btn, false);
      C.closeModal("returns-modal");
      C.showToast(res.message, res.ok);
      const box = document.getElementById("returns-result");
      if (res.ok && box) {
        box.innerHTML = `<strong>${C.escapeHtml(res.message)}</strong><ul>${(res.details || []).map((d) => `<li>${C.escapeHtml(d)}</li>`).join("")}</ul>`;
        box.classList.add("visible");
        await load();
      }
    });
  }

  // ========================================================================
  // 11. FULL TRANSACTION LEDGER (/history)
  // ========================================================================
  async function fetchAndRenderHistory() {
    const tbody = document.getElementById("history-tbody");
    const actionSel = document.getElementById("filter-action");
    const searchEl = document.getElementById("filter-search");
    const limitSel = document.getElementById("filter-limit");
    if (!tbody) return;

    const params = new URLSearchParams();
    if (actionSel?.value) params.set("action", actionSel.value);
    if (searchEl?.value.trim()) params.set("q", searchEl.value.trim());
    if (limitSel?.value) params.set("limit", limitSel.value);

    const exportLink = document.getElementById("btn-export-history");
    if (exportLink) {
      const expP = new URLSearchParams();
      if (actionSel?.value) expP.set("action", actionSel.value);
      if (searchEl?.value.trim()) expP.set("q", searchEl.value.trim());
      exportLink.href = expP.toString() ? `/api/export/transactions.csv?${expP}` : "/api/export/transactions.csv";
    }

    const res = await C.apiGet(`/api/transactions?${params.toString()}`);
    if (!res.ok) { C.showPageError(res.message || "โหลดประวัติไม่สำเร็จ"); return; }
    C.clearPageError();

    const list = res.transactions || [];
    const totalVol = list.reduce((a, tx) => a + Number(tx.amount || 0), 0);
    document.getElementById("history-count-pill").textContent = `${C.fmtInt(list.length)} รายการ`;
    document.getElementById("history-shown-num").textContent = C.fmtInt(list.length);
    document.getElementById("history-total-vol").textContent = `${C.fmt(totalVol)} ฿`;

    tbody.innerHTML = list.length
      ? list
          .map(
            (tx) => `<tr class="clickable-row" data-receipt-id="${tx.id}">
              <td class="member-id-code">#${tx.id}</td>
              <td>${C.escapeHtml(tx.created_at)}</td>
              <td><span class="badge ${C.badgeClassForAction(tx.action_type)}">${C.escapeHtml(tx.action_type)}</span></td>
              <td class="num">${tx.amount > 0 ? C.fmt(tx.amount) : "—"}</td>
              <td class="wrap">${C.escapeHtml(tx.detail)}</td>
              <td><button type="button" class="btn btn-secondary btn-sm" data-receipt-id="${tx.id}">E-Receipt</button></td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="6" class="empty-state">ไม่พบประวัติธุรกรรมตามเงื่อนไขที่เลือก</td></tr>';
  }

  async function initHistory() {
    const [user] = await Promise.all([C.initShell("history"), fetchAndRenderHistory()]);
    if (!user) return;

    document.getElementById("filter-action")?.addEventListener("change", fetchAndRenderHistory);
    document.getElementById("filter-limit")?.addEventListener("change", fetchAndRenderHistory);
    document.getElementById("filter-search")?.addEventListener("input", () => {
      clearTimeout(historyDebounce);
      historyDebounce = setTimeout(fetchAndRenderHistory, 180);
    });
    document.getElementById("btn-reset-filters")?.addEventListener("click", () => {
      document.getElementById("filter-action").value = "";
      document.getElementById("filter-search").value = "";
      document.getElementById("filter-limit").value = "100";
      fetchAndRenderHistory();
    });
    document.getElementById("btn-print-history")?.addEventListener("click", () => window.print());
    document.getElementById("btn-retry-load")?.addEventListener("click", fetchAndRenderHistory);
    document.getElementById("history-tbody")?.addEventListener("click", (e) => {
      const rx = e.target.closest("[data-receipt-id]");
      if (rx) C.openEReceipt(rx.dataset.receiptId);
    });
  }

  // ========================================================================
  // 12. USER GUIDE (/guide)
  // ========================================================================
  async function initGuide() {
    const user = await C.initShell("guide");
    if (!user) return;

    const tabs = Array.from(document.querySelectorAll("#guide-tabs [data-guide-tab]"));
    const panels = Array.from(document.querySelectorAll(".guide-tab-panel"));
    const switchGuideTab = (tabKey) => {
      tabs.forEach((btn) => {
        const active = btn.dataset.guideTab === tabKey;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });
      panels.forEach((p) => {
        p.hidden = p.id !== `gtab-${tabKey}`;
      });
    };

    tabs.forEach((btn) => {
      btn.addEventListener("click", () => switchGuideTab(btn.dataset.guideTab));
    });

    // FAQ Accordion smooth expand/collapse
    document.querySelectorAll("#faq-accordion .faq-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".faq-item");
        const content = item?.querySelector(".faq-content");
        if (!item || !content) return;
        const willOpen = trigger.getAttribute("aria-expanded") !== "true";
        trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
        item.classList.toggle("open", willOpen);
        content.hidden = !willOpen;
      });
    });

    document.getElementById("btn-guide-replay-tour")?.addEventListener("click", () => {
      C.triggerTourFromCurrentPage("guide");
    });

    document.getElementById("btn-reset-all-tours")?.addEventListener("click", () => {
      C.resetAllTours();
      C.showToast("รีเซ็ตสถานะทัวร์แนะนำทั้งหมดแล้ว — เมื่อกลับหน้าหลักจะแสดงคำต้อนรับอีกครั้ง", true);
    });
  }

  // ---------- Bootstrap ----------
  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    if (page === "login") initLogin();
    else if (page === "dashboard") initDashboard();
    else if (page === "portal") initPortal();
    else if (page === "admin-users") initAdminUsers();
    else if (page === "calculator") initCalculator();
    else if (page === "announcements") initAnnouncements();
    else if (page === "register") initRegister();
    else if (page === "transactions") initTransactions();
    else if (page === "transfer") initTransfer();
    else if (page === "returns") initReturns();
    else if (page === "history") initHistory();
    else if (page === "guide") initGuide();
  });
})();
