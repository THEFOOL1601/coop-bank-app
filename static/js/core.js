/* ==========================================================================
   CoopCore — Shared Auth, Role-Aware App Shell, Theme, Silky 60fps Modals,
              In-Place Chart Updates, E-Receipt, Passbook & Confirm Dialog
   ========================================================================== */
(() => {
  "use strict";

  const ICONS = {
    bank: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>',
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    portal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    register: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>',
    tx: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    returns: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
    history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="8.01" y2="10"/><line x1="12" y1="10" x2="12.01" y2="10"/><line x1="16" y1="10" x2="16.01" y2="10"/><line x1="8" y1="14" x2="8.01" y2="14"/><line x1="12" y1="14" x2="12.01" y2="14"/><line x1="16" y1="14" x2="16.01" y2="14"/><line x1="8" y1="18" x2="16" y2="18"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
    moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    logout: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
    close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    print: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    compass: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  };

  const ROLE_LABELS = {
    admin: "ผู้ดูแลระบบ (Admin)",
    staff: "เจ้าหน้าที่ (Staff)",
    member: "สมาชิก (Member)",
  };

  const PAGE_TITLES = {
    dashboard: "ภาพรวมผู้บริหารและสหกรณ์",
    portal: "พอร์ทัลบริการตนเองสมาชิก",
    register: "สมัครสมาชิกใหม่",
    transactions: "เคาน์เตอร์ทำธุรกรรม",
    transfer: "โอนเงินระหว่างบัญชี",
    returns: "คำนวณและจ่ายปันผล / ดอกเบี้ย",
    history: "สมุดรายวันและประวัติธุรกรรม",
    calculator: "เครื่องคำนวณสินเชื่อ ออมทรัพย์ และปันผล",
    announcements: "ข่าวสารและประกาศสหกรณ์",
    "admin-users": "จัดการผู้ใช้งานและสิทธิ์ (RBAC)",
    guide: "คู่มือเริ่มต้นใช้งาน",
  };

  let toastTimer = null;
  let activeModalId = null;
  let lastFocusedEl = null;
  const modalCloseTimers = new Map();
  let globalHandlersBound = false;
  let currentUser = null;
  let currentSettings = {};
  let shellRenderedForPage = null;
  let shellListenersBound = false;
  let prefetchBound = false;
  const prefetchedUrls = new Set();
  const SHELL_CACHE_KEY = "coop_shell_v2";
  const SHELL_CACHE_TTL_MS = 45_000;
  const chartInstances = {};
  const animFrames = new WeakMap();

  function readShellCache() {
    try {
      const raw = sessionStorage.getItem(SHELL_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.user || typeof parsed.ts !== "number") return null;
      if (Date.now() - parsed.ts > SHELL_CACHE_TTL_MS) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function writeShellCache(patch) {
    try {
      const prev = readShellCache() || {};
      const next = {
        user: patch.user !== undefined ? patch.user : prev.user,
        backend: patch.backend !== undefined ? patch.backend : prev.backend,
        settings: patch.settings !== undefined ? patch.settings : prev.settings,
        announcements:
          patch.announcements !== undefined ? patch.announcements : prev.announcements,
        ts: Date.now(),
      };
      if (next.user) {
        sessionStorage.setItem(SHELL_CACHE_KEY, JSON.stringify(next));
      }
    } catch {
      // ignore storage quota / private mode
    }
  }

  function clearShellCache() {
    try {
      sessionStorage.removeItem(SHELL_CACHE_KEY);
    } catch {
      // ignore
    }
  }

  function invalidateNotificationsCache() {
    try {
      const prev = readShellCache();
      if (prev) {
        delete prev.announcements;
        prev.ts = Date.now();
        sessionStorage.setItem(SHELL_CACHE_KEY, JSON.stringify(prev));
      }
    } catch {
      // ignore
    }
  }

  function prefetchRoute(href) {
    if (!href || !href.startsWith("/") || href.startsWith("/api/")) return;
    if (href === window.location.pathname) return;
    if (prefetchedUrls.has(href)) return;
    const conn = navigator.connection;
    if (conn && (conn.saveData || conn.effectiveType === "2g" || conn.effectiveType === "slow-2g")) {
      return;
    }
    prefetchedUrls.add(href);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = href;
    link.as = "document";
    document.head.appendChild(link);
  }

  function setupLinkPrefetch() {
    if (prefetchBound) return;
    prefetchBound = true;
    const onHint = (e) => {
      const anchor = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!anchor) return;
      if (!anchor.closest(".sidebar-nav, .quick-actions, .header-actions")) return;
      const href = anchor.getAttribute("href");
      if (href) prefetchRoute(href);
    };
    document.addEventListener("pointerenter", onHint, true);
    document.addEventListener("focusin", onHint, true);
  }

  const fmt = (n) =>
    Number(n || 0).toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const fmtInt = (n) => Number(n || 0).toLocaleString("th-TH");

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function badgeClassForAction(actionType) {
    switch (actionType) {
      case "ฝากเงิน":
      case "ซื้อหุ้น":
      case "ปันผล/ดอกเบี้ย":
      case "สมัครสมาชิก":
        return "badge-positive";
      case "ถอนเงิน":
      case "โอนเงิน":
        return "badge-accent";
      case "กู้เงิน":
        return "badge-amber";
      case "ปิดบัญชีสมาชิก":
        return "badge-danger";
      default:
        return "badge-neutral";
    }
  }

  function roleBadgeClass(role) {
    if (role === "admin") return "badge-indigo";
    if (role === "staff") return "badge-accent";
    return "badge-positive";
  }

  // ---------- Theme Persistence ----------
  function getTheme() {
    return localStorage.getItem("coop_theme") || "light";
  }

  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("coop_theme", t);
    const btn = document.getElementById("btn-theme-toggle");
    if (btn) {
      btn.innerHTML = t === "dark" ? ICONS.sun : ICONS.moon;
      btn.setAttribute("aria-label", t === "dark" ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด");
      btn.title = t === "dark" ? "โหมดสว่าง" : "โหมดมืด";
    }
    window.dispatchEvent(new CustomEvent("coop:themechange", { detail: { theme: t } }));
  }

  applyTheme(getTheme());

  // ---------- Silky 60fps KPI Count-Up Animation ----------
  function animateNumber(el, target, formatter, duration = 560) {
    if (!el) return;
    const prevRaf = animFrames.get(el);
    if (prevRaf) cancelAnimationFrame(prevRaf);

    const endVal = Number(target || 0);
    const prefersReduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || duration <= 0) {
      el.textContent = formatter(endVal);
      el.dataset.val = String(endVal);
      return;
    }

    const startVal = Number(el.dataset.val || 0);
    if (Math.abs(endVal - startVal) < 0.001) {
      el.textContent = formatter(endVal);
      return;
    }
    const startTime = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      el.textContent = formatter(current);
      if (progress < 1) {
        animFrames.set(el, requestAnimationFrame(step));
      } else {
        el.textContent = formatter(endVal);
        el.dataset.val = String(endVal);
        animFrames.delete(el);
      }
    };
    animFrames.set(el, requestAnimationFrame(step));
  }

  // ---------- Toast & Page Error ----------
  function showToast(message, isSuccess = true) {
    let el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    const icon = isSuccess
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';

    el.innerHTML = `${icon}<span class="toast-msg">${escapeHtml(message)}</span><button type="button" class="toast-close" aria-label="ปิดการแจ้งเตือน">✕</button>`;
    el.className = "toast " + (isSuccess ? "success" : "error");
    requestAnimationFrame(() => el.classList.add("show"));

    el.querySelector(".toast-close")?.addEventListener(
      "click",
      () => el.classList.remove("show"),
      { once: true }
    );
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 4400);
  }

  function showPageError(message) {
    const banner = document.getElementById("page-error");
    const textEl = document.getElementById("page-error-text");
    if (!banner) return;
    if (textEl) textEl.textContent = message;
    banner.classList.add("visible");
  }

  function clearPageError() {
    document.getElementById("page-error")?.classList.remove("visible");
  }

  // ---------- Field Validation & Button States ----------
  function setFieldError(inputId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(`${inputId}-error`);
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
    if (err) {
      err.textContent = message || "";
      err.classList.toggle("visible", Boolean(message));
    }
  }

  function clearFieldError(inputId) {
    setFieldError(inputId, "");
  }

  function setButtonLoading(btn, isLoading, loadingLabel = "กำลังดำเนินการ...") {
    if (!btn) return;
    if (isLoading) {
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = loadingLabel;
    } else {
      btn.disabled = false;
      if (btn.dataset.origLabel) {
        btn.textContent = btn.dataset.origLabel;
        delete btn.dataset.origLabel;
      }
    }
  }

  // ---------- API Layer ----------
  async function apiRequest(url, options = {}) {
    try {
      const res = await fetch(url, { cache: "no-store", ...options });
      const text = await res.text();
      let data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { ok: false, message: "รูปแบบคำตอบจากเซิร์ฟเวอร์ไม่ถูกต้อง" };
      }
      data._status = res.status;
      if (typeof data.ok === "undefined") data.ok = res.ok;
      if (res.status === 401 && !url.startsWith("/api/auth/")) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      }
      return data;
    } catch {
      return {
        ok: false,
        networkError: true,
        message: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบว่าระบบยังทำงานอยู่",
      };
    }
  }

  const apiGet = (url) => apiRequest(url, { method: "GET" });
  const apiSend = (url, method, payload) =>
    apiRequest(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
    });

  // ---------- Smooth Enter + Exit Modals & Drawers ----------
  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;

    const pendingTimer = modalCloseTimers.get(modalId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      modalCloseTimers.delete(modalId);
    }

    if (activeModalId && activeModalId !== modalId) {
      closeModal(activeModalId, true);
    }

    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    el.hidden = false;
    activeModalId = modalId;
    document.body.classList.add("modal-open");

    // Two rAFs guarantee the browser paints the initial opacity:0 state before transitioning to .open
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (activeModalId === modalId) {
          el.classList.add("open");
          const bodyInput = el.querySelector(
            '.modal-body input:not([disabled]):not([type="hidden"]), .modal-body textarea:not([disabled]), .modal-body select:not([disabled])'
          );
          const fallback = el.querySelector('button:not([disabled]):not([data-close-modal])') || el.querySelector('button:not([disabled])');
          (bodyInput || fallback)?.focus();
        }
      });
    });
  }

  function closeModal(modalId, immediate = false) {
    const id = modalId || activeModalId;
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;

    el.classList.remove("open");
    document.body.classList.remove("printing-modal");
    if (activeModalId === id) {
      activeModalId = null;
      document.body.classList.remove("modal-open");
    }

    const prevTimer = modalCloseTimers.get(id);
    if (prevTimer) clearTimeout(prevTimer);

    const finalize = () => {
      if (!el.classList.contains("open")) {
        el.hidden = true;
      }
      modalCloseTimers.delete(id);
      if (!activeModalId && lastFocusedEl && document.contains(lastFocusedEl)) {
        lastFocusedEl.focus();
        lastFocusedEl = null;
      }
    };

    const prefersReduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (immediate || prefersReduced) {
      finalize();
    } else {
      modalCloseTimers.set(id, setTimeout(finalize, 280));
    }
  }

  function closeMobileSidebar() {
    document.getElementById("app-sidebar")?.classList.remove("open");
    document.getElementById("sidebar-scrim")?.classList.remove("open");
    document.getElementById("menu-toggle")?.setAttribute("aria-expanded", "false");
  }

  function bindGlobalModalHandlers() {
    if (globalHandlersBound) return;
    globalHandlersBound = true;

    document.addEventListener("click", (e) => {
      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }
      if (
        e.target instanceof HTMLElement &&
        (e.target.classList.contains("modal-backdrop") || e.target.classList.contains("drawer-backdrop"))
      ) {
        closeModal(e.target.id);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (activeModalId) closeModal(activeModalId);
        else closeMobileSidebar();
      } else if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLElement) {
        const receiptTarget = e.target.closest('[data-receipt-id][role="button"]');
        if (receiptTarget) {
          e.preventDefault();
          openEReceipt(receiptTarget.dataset.receiptId);
        }
      }
    });
  }

  // ---------- Shared E-Receipt, Digital Passbook & Confirm Dialog ----------
  let confirmResolver = null;

  function ensureSharedModals() {
    if (!document.getElementById("ereceipt-modal")) {
      const div = document.createElement("div");
      div.innerHTML = `
        <div class="modal-backdrop" id="ereceipt-modal" role="dialog" aria-modal="true" aria-labelledby="ereceipt-title" hidden>
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title" id="ereceipt-title">ใบเสร็จรับเงินอิเล็กทรอนิกส์ (E-Receipt)</h2>
              <button type="button" class="btn-icon" data-close-modal="ereceipt-modal" aria-label="ปิด">${ICONS.close}</button>
            </div>
            <div class="modal-body" id="ereceipt-body">
              <div class="skeleton-line"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary btn-sm" data-close-modal="ereceipt-modal">ปิด</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-print-receipt">${ICONS.print}<span>พิมพ์ / บันทึก PDF</span></button>
            </div>
          </div>
        </div>
        <div class="modal-backdrop" id="passbook-modal" role="dialog" aria-modal="true" aria-labelledby="passbook-title" hidden>
          <div class="modal-card wide">
            <div class="modal-header">
              <h2 class="modal-title" id="passbook-title">สมุดคู่ฝากดิจิทัล / รายการเดินบัญชี</h2>
              <button type="button" class="btn-icon" data-close-modal="passbook-modal" aria-label="ปิด">${ICONS.close}</button>
            </div>
            <div class="modal-body" id="passbook-body">
              <div class="skeleton-line"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary btn-sm" data-close-modal="passbook-modal">ปิด</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-print-passbook">${ICONS.print}<span>พิมพ์สมุดคู่ฝาก / PDF</span></button>
            </div>
          </div>
        </div>
        <div class="modal-backdrop" id="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title" hidden>
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title" id="confirm-modal-title">ยืนยันการดำเนินการ</h2>
              <button type="button" class="btn-icon" id="btn-confirm-cancel-x" aria-label="ปิด">${ICONS.close}</button>
            </div>
            <div class="modal-body">
              <p id="confirm-modal-msg" style="color:var(--ink-secondary);line-height:1.6;"></p>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-confirm-cancel">ยกเลิก</button>
              <button type="button" class="btn btn-danger btn-sm" id="btn-confirm-ok">ยืนยัน</button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(div);

      document.getElementById("btn-print-receipt")?.addEventListener("click", () => {
        document.body.classList.add("printing-modal");
        window.print();
        setTimeout(() => document.body.classList.remove("printing-modal"), 400);
      });
      document.getElementById("btn-print-passbook")?.addEventListener("click", () => {
        document.body.classList.add("printing-modal");
        window.print();
        setTimeout(() => document.body.classList.remove("printing-modal"), 400);
      });

      const resolveConfirm = (val) => {
        closeModal("confirm-modal");
        if (confirmResolver) {
          const fn = confirmResolver;
          confirmResolver = null;
          fn(val);
        }
      };
      document.getElementById("btn-confirm-ok")?.addEventListener("click", () => resolveConfirm(true));
      document.getElementById("btn-confirm-cancel")?.addEventListener("click", () => resolveConfirm(false));
      document.getElementById("btn-confirm-cancel-x")?.addEventListener("click", () => resolveConfirm(false));
    }
  }

  function confirmDialog(title, message, confirmLabel = "ยืนยันลบ") {
    ensureSharedModals();
    document.getElementById("confirm-modal-title").textContent = title;
    document.getElementById("confirm-modal-msg").textContent = message;
    document.getElementById("btn-confirm-ok").textContent = confirmLabel;
    openModal("confirm-modal");
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  async function openEReceipt(txId) {
    ensureSharedModals();
    const body = document.getElementById("ereceipt-body");
    body.innerHTML = '<div class="skeleton-line" style="height:180px"></div>';
    openModal("ereceipt-modal");

    const res = await apiGet(`/api/transactions/${encodeURIComponent(txId)}`);
    if (!res.ok || !res.transaction) {
      body.innerHTML = `<div class="rule-callout error">${escapeHtml(res.message || "ไม่สามารถโหลดใบเสร็จได้")}</div>`;
      return;
    }
    const tx = res.transaction;
    const coopName = res.settings?.coop_name || currentSettings.coop_name || "CoopBank สหกรณ์ออมทรัพย์";
    body.innerHTML = `
      <div class="receipt-slip">
        <div class="receipt-banner">
          <div class="receipt-check">${ICONS.check}</div>
          <div style="font-size:0.84rem;color:var(--ink-muted);font-weight:600;">${escapeHtml(coopName)}</div>
          <div style="margin-top:6px;"><span class="badge ${badgeClassForAction(tx.action_type)}">${escapeHtml(tx.action_type)}</span></div>
          <div class="receipt-amount">${tx.amount > 0 ? `${fmt(tx.amount)} ฿` : "อัปเดตข้อมูล"}</div>
          <div style="font-size:0.78rem;color:var(--ink-muted);margin-top:4px;">ทำรายการสำเร็จ • ${escapeHtml(tx.created_at)}</div>
        </div>
        <div class="receipt-rows">
          <div class="receipt-row"><span>เลขที่อ้างอิง</span><span>${escapeHtml(tx.reference_no)}</span></div>
          <div class="receipt-row"><span>บัญชีต้นทาง / สมาชิก</span><span>${tx.member_id ? `[${escapeHtml(tx.member_id)}] ${escapeHtml(tx.member_name || "")}` : "ระบบสหกรณ์"}</span></div>
          ${tx.target_member_id ? `<div class="receipt-row"><span>บัญชีปลายทาง</span><span>[${escapeHtml(tx.target_member_id)}] ${escapeHtml(tx.target_member_name || "")}</span></div>` : ""}
          <div class="receipt-row"><span>รายละเอียด</span><span style="max-width:65%;word-break:break-word;">${escapeHtml(tx.detail)}</span></div>
        </div>
      </div>`;
  }

  async function openPassbook(memberId) {
    ensureSharedModals();
    const body = document.getElementById("passbook-body");
    body.innerHTML = '<div class="skeleton-line" style="height:220px"></div>';
    openModal("passbook-modal");

    const res = await apiGet(`/api/members/${encodeURIComponent(memberId)}/transactions`);
    if (!res.ok || !res.member) {
      body.innerHTML = `<div class="rule-callout error">${escapeHtml(res.message || "ไม่สามารถโหลดสมุดคู่ฝากได้")}</div>`;
      return;
    }
    const m = res.member;
    const txs = res.transactions || [];
    const coopName = currentSettings.coop_name || "CoopBank สหกรณ์ออมทรัพย์";
    body.innerHTML = `
      <div class="form-stack">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
          <div>
            <div style="font-size:0.8rem;color:var(--ink-muted);font-weight:600;">${escapeHtml(coopName)}</div>
            <h3 style="font-size:1.15rem;margin-top:2px;">[${escapeHtml(m.id)}] ${escapeHtml(m.name)}</h3>
            <div style="font-size:0.78rem;color:var(--ink-muted);">วันที่เปิดบัญชี: ${escapeHtml(m.created_at)}</div>
          </div>
          <span class="badge badge-indigo">สมุดคู่ฝากดิจิทัล</span>
        </div>
        <div class="summary-kv" style="grid-template-columns:repeat(4,minmax(0,1fr));">
          <div class="kv-box"><div class="kv-label">ทุนเรือนหุ้น</div><div class="kv-value">${fmt(m.share)} ฿</div></div>
          <div class="kv-box"><div class="kv-label">เงินฝากออมทรัพย์</div><div class="kv-value amount-positive">${fmt(m.savings)} ฿</div></div>
          <div class="kv-box"><div class="kv-label">ยอดหนี้คงค้าง</div><div class="kv-value amount-amber">${fmt(m.loan)} ฿</div></div>
          <div class="kv-box"><div class="kv-label">กู้เพิ่มได้สูงสุด</div><div class="kv-value">${fmt(m.max_loan_available)} ฿</div></div>
        </div>
        <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px;">
          <table>
            <thead>
              <tr><th>รหัส</th><th>วัน-เวลา</th><th>ประเภท</th><th class="num">จำนวนเงิน (฿)</th><th>รายละเอียด</th></tr>
            </thead>
            <tbody>
              ${
                txs.length
                  ? txs
                      .map(
                        (tx) => `<tr>
                          <td class="member-id-code">#${tx.id}</td>
                          <td>${escapeHtml(tx.created_at)}</td>
                          <td><span class="badge ${badgeClassForAction(tx.action_type)}">${escapeHtml(tx.action_type)}</span></td>
                          <td class="num">${tx.amount > 0 ? fmt(tx.amount) : "—"}</td>
                          <td class="wrap">${escapeHtml(tx.detail)}</td>
                        </tr>`
                      )
                      .join("")
                  : '<tr><td colspan="5" class="empty-state">ยังไม่มีประวัติธุรกรรมในบัญชีนี้</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // ---------- Role-Aware Sidebar & Topbar Builder ----------
  function buildNavItems(role) {
    if (role === "member") {
      return [
        { section: "บัญชีของฉัน" },
        { page: "portal", href: "/portal", label: "พอร์ทัลสมาชิก", icon: ICONS.portal },
        { section: "เครื่องมือและข่าวสาร" },
        { page: "calculator", href: "/calculator", label: "เครื่องคำนวณการเงิน", icon: ICONS.calc },
        { page: "announcements", href: "/announcements", label: "ประกาศสหกรณ์", icon: ICONS.bell },
        { page: "guide", href: "/guide", label: "คู่มือเริ่มต้นใช้งาน", icon: ICONS.book },
      ];
    }

    const items = [
      { section: "ศูนย์ปฏิบัติการ" },
      { page: "dashboard", href: "/", label: "ภาพรวมสหกรณ์", icon: ICONS.dashboard },
      { page: "register", href: "/register", label: "สมัครสมาชิกใหม่", icon: ICONS.register },
      { page: "transactions", href: "/transactions", label: "ทำธุรกรรมเคาน์เตอร์", icon: ICONS.tx },
      { page: "transfer", href: "/transfer", label: "โอนเงินระหว่างบัญชี", icon: ICONS.transfer },
      { page: "history", href: "/history", label: "ประวัติธุรกรรม", icon: ICONS.history },
    ];
    if (role === "admin") {
      items.push({ section: "ผู้บริหารและสิทธิ์" });
      items.push({ page: "returns", href: "/returns", label: "ปันผลและดอกเบี้ย", icon: ICONS.returns });
      items.push({ page: "admin-users", href: "/admin/users", label: "จัดการผู้ใช้ (RBAC)", icon: ICONS.users });
    }
    items.push({ section: "เครื่องมือและคู่มือ" });
    items.push({ page: "portal", href: "/portal", label: "มุมมองพอร์ทัลสมาชิก", icon: ICONS.portal });
    items.push({ page: "calculator", href: "/calculator", label: "เครื่องคำนวณการเงิน", icon: ICONS.calc });
    items.push({ page: "announcements", href: "/announcements", label: "ประกาศสหกรณ์", icon: ICONS.bell });
    items.push({ page: "guide", href: "/guide", label: "คู่มือเริ่มต้นใช้งาน", icon: ICONS.book });
    return items;
  }

  function renderNotifications(list) {
    const items = Array.isArray(list) ? list : [];
    const badge = document.getElementById("notif-badge");
    const ul = document.getElementById("notif-list");
    if (badge) {
      badge.hidden = items.length === 0;
      badge.textContent = String(Math.min(99, items.length));
    }
    if (ul) {
      if (!items.length) {
        ul.innerHTML = '<li class="notif-item"><span class="notif-item-meta">ยังไม่มีประกาศใหม่</span></li>';
        return;
      }
      ul.innerHTML = items
        .slice(0, 5)
        .map(
          (a) => `<li class="notif-item">
            <a href="/announcements" class="notif-item-title">${a.is_pinned ? "[ปักหมุด] " : ""}${escapeHtml(a.title)}</a>
            <span class="notif-item-meta">${escapeHtml(a.category)} • ${escapeHtml(a.created_at)}</span>
          </li>`
        )
        .join("");
    }
  }

  function renderShellChrome(pageKey, authData) {
    if (!authData || !authData.user) return null;
    currentUser = authData.user;
    if (authData.settings) currentSettings = authData.settings;
    const coopName = currentSettings.coop_name || "CoopBank สหกรณ์ออมทรัพย์";

    const sidebar = document.getElementById("app-sidebar");
    const topbar = document.getElementById("app-topbar");

    if (shellRenderedForPage !== pageKey || !sidebar?.children.length) {
      shellRenderedForPage = pageKey;
      shellListenersBound = false;

      if (sidebar) {
        const homeHref = currentUser.role === "member" ? "/portal" : "/";
        const navHtml = buildNavItems(currentUser.role)
          .map((item) => {
            if (item.section) {
              return `<div class="nav-section-label">${escapeHtml(item.section)}</div>`;
            }
            const active = item.page === pageKey ? " active" : "";
            const aria = item.page === pageKey ? ' aria-current="page"' : "";
            return `<a class="nav-item${active}" href="${item.href}"${aria}>${item.icon}<span>${escapeHtml(item.label)}</span></a>`;
          })
          .join("");

        sidebar.innerHTML = `
          <a class="sidebar-brand" href="${homeHref}">
            <span class="brand-mark">${ICONS.bank}</span>
            <span class="brand-text">
              <span class="brand-name">CoopBank</span>
              <span class="brand-sub" id="brand-coop-name">${escapeHtml(coopName)}</span>
            </span>
          </a>
          <nav class="sidebar-nav" aria-label="เมนูนำทางหลัก">${navHtml}</nav>
          <div class="sidebar-footer">
            <div class="db-status" title="สถานะการเชื่อมต่อฐานข้อมูล">
              <span class="status-dot" id="db-status-dot" aria-hidden="true"></span>
              <span class="db-status-text" id="db-backend-badge">${escapeHtml(authData.backend || "SQLite")}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm btn-full" id="btn-sidebar-logout" style="background:rgba(255,255,255,0.08);color:#f8fafc;border-color:rgba(255,255,255,0.16);">
              ${ICONS.logout}<span>ออกจากระบบ</span>
            </button>
          </div>`;
      }

      if (topbar) {
        const initials = (currentUser.full_name || currentUser.username || "U").slice(0, 2).toUpperCase();
        const roleLabel = ROLE_LABELS[currentUser.role] || currentUser.role;
        const isDark = getTheme() === "dark";
        topbar.innerHTML = `
          <div class="topbar-left">
            <button type="button" class="menu-toggle" id="menu-toggle" aria-label="เปิดเมนูนำทาง" aria-expanded="false" aria-controls="app-sidebar">
              ${ICONS.menu}
            </button>
            <span class="topbar-crumb">${escapeHtml(PAGE_TITLES[pageKey] || "CoopBank")}</span>
          </div>
          <div class="topbar-right">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-start-tour" title="เริ่มทัวร์แนะนำการใช้งานทีละขั้น" style="min-height:40px;padding:0 12px;">
              ${ICONS.compass}<span class="tour-btn-label">เริ่มทัวร์แนะนำ</span>
            </button>
            <button type="button" class="icon-action" id="btn-theme-toggle" aria-label="${isDark ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด"}" title="${isDark ? "โหมดสว่าง" : "โหมดมืด"}">
              ${isDark ? ICONS.sun : ICONS.moon}
            </button>
            <div class="notif-wrapper">
              <button type="button" class="icon-action" id="btn-notif-bell" aria-label="ศูนย์แจ้งเตือนและประกาศ" aria-expanded="false">
                ${ICONS.bell}
                <span class="notif-badge" id="notif-badge" hidden>0</span>
              </button>
              <div class="notif-dropdown" id="notif-dropdown" hidden>
                <div class="notif-head">
                  <span>ประกาศและแจ้งเตือนล่าสุด</span>
                  <a href="/announcements" style="font-size:0.78rem;">ดูทั้งหมด</a>
                </div>
                <ul class="notif-list" id="notif-list">
                  <li class="notif-item"><span class="notif-item-meta">กำลังโหลด...</span></li>
                </ul>
              </div>
            </div>
            <div class="user-chip" title="${escapeHtml(currentUser.username)}">
              <span class="user-avatar" aria-hidden="true">${escapeHtml(initials)}</span>
              <span class="user-meta">
                <span class="user-name">${escapeHtml(currentUser.full_name)}</span>
                <span class="user-role-tag">${escapeHtml(roleLabel)}</span>
              </span>
            </div>
          </div>`;
      }
    } else {
      // Lightweight in-place update when fresh server data arrives after cached instant paint
      const coopEl = document.getElementById("brand-coop-name");
      if (coopEl) coopEl.textContent = coopName;
      const backendEl = document.getElementById("db-backend-badge");
      if (backendEl && authData.backend) backendEl.textContent = authData.backend;
    }

    if (!shellListenersBound) {
      shellListenersBound = true;
      document.getElementById("menu-toggle")?.addEventListener("click", () => {
        const sb = document.getElementById("app-sidebar");
        const scrim = document.getElementById("sidebar-scrim");
        const open = sb?.classList.toggle("open");
        scrim?.classList.toggle("open", open);
        document.getElementById("menu-toggle")?.setAttribute("aria-expanded", open ? "true" : "false");
      });
      document.getElementById("sidebar-scrim")?.addEventListener("click", closeMobileSidebar);

      document.getElementById("btn-theme-toggle")?.addEventListener("click", () => {
        applyTheme(getTheme() === "dark" ? "light" : "dark");
      });

      document.getElementById("btn-start-tour")?.addEventListener("click", () => {
        triggerTourFromCurrentPage(pageKey);
      });

      document.getElementById("btn-sidebar-logout")?.addEventListener("click", async () => {
        clearShellCache();
        await apiSend("/api/auth/logout", "POST", {});
        window.location.href = "/login";
      });

      const bellBtn = document.getElementById("btn-notif-bell");
      const notifDrop = document.getElementById("notif-dropdown");
      if (bellBtn && notifDrop) {
        bellBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const isHidden = notifDrop.hidden;
          notifDrop.hidden = !isHidden;
          bellBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
        });
        document.addEventListener("click", (e) => {
          if (!notifDrop.hidden && !notifDrop.contains(e.target) && e.target !== bellBtn) {
            notifDrop.hidden = true;
            bellBtn.setAttribute("aria-expanded", "false");
          }
        });
      }
      setupLinkPrefetch();
    }

    if (Array.isArray(authData.announcements)) {
      renderNotifications(authData.announcements);
    }

    return currentUser;
  }

  function paintShellFromCache(pageKey) {
    bindGlobalModalHandlers();
    ensureSharedModals();
    const cached = readShellCache();
    if (!cached || !cached.user) return null;
    return renderShellChrome(pageKey, cached);
  }

  function hydrateShellFromResponse(pageKey, data) {
    if (!data || !data.user) return currentUser;
    bindGlobalModalHandlers();
    ensureSharedModals();
    writeShellCache({
      user: data.user,
      backend: data.backend,
      settings: data.settings,
      announcements: Array.isArray(data.announcements) ? data.announcements : undefined,
    });
    return renderShellChrome(pageKey, {
      user: data.user,
      backend: data.backend,
      settings: data.settings,
      announcements: data.announcements,
    });
  }

  async function initShell(pageKey, opts = {}) {
    bindGlobalModalHandlers();
    ensureSharedModals();

    const cached = readShellCache();
    if (cached && cached.user) {
      renderShellChrome(pageKey, cached);
      // Silently revalidate in the background unless the page's own API already returns user+settings+announcements
      if (!opts.deferAuthToPageData) {
        apiGet("/api/auth/me").then((fresh) => {
          if (!fresh || fresh.networkError) return;
          if (!fresh.ok || !fresh.authenticated || !fresh.user) {
            clearShellCache();
            window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
            return;
          }
          hydrateShellFromResponse(pageKey, fresh);
        });
      }
      return cached.user;
    }

    const auth = await apiGet("/api/auth/me");
    if (!auth.ok || !auth.authenticated || !auth.user) {
      clearShellCache();
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return null;
    }

    hydrateShellFromResponse(pageKey, auth);
    if (!opts.skipNotifFetch && !Array.isArray(auth.announcements)) {
      loadNotifications();
    }
    return currentUser;
  }

  async function loadNotifications() {
    const res = await apiGet("/api/announcements");
    if (!res.ok) return;
    const list = res.announcements || [];
    writeShellCache({ announcements: list.slice(0, 5) });
    renderNotifications(list);
  }

  // ---------- Non-Destructive, In-Place 60fps Chart Engine ----------
  function ensureFallbackHost(canvas) {
    const parent = canvas.parentElement;
    let host = parent.querySelector(".chart-fallback");
    if (!host) {
      host = document.createElement("div");
      host.className = "chart-fallback";
      parent.appendChild(host);
    }
    return host;
  }

  function renderDonutChart(canvasId, legendId, items) {
    const canvas = document.getElementById(canvasId);
    const legend = document.getElementById(legendId);
    const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);

    if (legend) {
      legend.innerHTML = items
        .map((it) => {
          const pct = total > 0 ? ((it.value / total) * 100).toFixed(1) : "0.0";
          return `<span class="legend-item"><span class="legend-swatch" style="background:${it.color}"></span>${escapeHtml(it.label)}: <strong>${fmt(it.value)} ฿</strong> (${pct}%)</span>`;
        })
        .join("");
    }

    if (!canvas) return;
    const isDark = getTheme() === "dark";
    const borderColor = isDark ? "#0f172a" : "#ffffff";

    if (typeof window.Chart !== "undefined") {
      const fb = canvas.parentElement.querySelector(".chart-fallback");
      if (fb) fb.hidden = true;
      canvas.hidden = false;

      const existing = chartInstances[canvasId];
      if (existing) {
        existing.data.labels = items.map((i) => i.label);
        existing.data.datasets[0].data = items.map((i) => (total > 0 ? i.value : 1));
        existing.data.datasets[0].backgroundColor = items.map((i) => i.color);
        existing.data.datasets[0].borderColor = borderColor;
        existing.update("none");
        return;
      }

      chartInstances[canvasId] = new window.Chart(canvas.getContext("2d"), {
        type: "doughnut",
        data: {
          labels: items.map((i) => i.label),
          datasets: [
            {
              data: items.map((i) => (total > 0 ? i.value : 1)),
              backgroundColor: items.map((i) => i.color),
              borderColor,
              borderWidth: 3,
              hoverOffset: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          animation: { duration: 480 },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.label}: ${fmt(ctx.parsed)} บาท`,
              },
            },
          },
        },
      });
    } else {
      // Non-destructive offline SVG fallback (preserves <canvas> for later!)
      canvas.hidden = true;
      const host = ensureFallbackHost(canvas);
      host.hidden = false;
      const r = 64;
      const circ = 2 * Math.PI * r;
      let offset = 0;
      const arcs = items
        .map((it) => {
          const frac = total > 0 ? it.value / total : 1 / items.length;
          const dash = frac * circ;
          const seg = `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${it.color}" stroke-width="22" stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"/>`;
          offset += dash;
          return seg;
        })
        .join("");
      host.innerHTML = `<svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="กราฟสัดส่วนสินทรัพย์">${arcs}</svg>`;
    }
  }

  function renderBarChart(canvasId, labels, values, colors, animateUpdate = true) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const isDark = getTheme() === "dark";
    const textColor = isDark ? "#cbd5e1" : "#475569";
    const gridColor = isDark ? "rgba(148,163,184,0.14)" : "rgba(148,163,184,0.22)";

    if (typeof window.Chart !== "undefined") {
      const fb = canvas.parentElement.querySelector(".chart-fallback");
      if (fb) fb.hidden = true;
      canvas.hidden = false;

      const existing = chartInstances[canvasId];
      if (existing) {
        existing.data.labels = labels;
        existing.data.datasets[0].data = values;
        existing.data.datasets[0].backgroundColor = colors;
        existing.options.scales.x.ticks.color = textColor;
        existing.options.scales.y.ticks.color = textColor;
        existing.options.scales.y.grid.color = gridColor;
        existing.update(animateUpdate ? "default" : "none");
        return;
      }

      chartInstances[canvasId] = new window.Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "มูลค่ารวม (บาท)",
              data: values,
              backgroundColor: colors,
              borderRadius: 8,
              maxBarThickness: 38,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 420 },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => `${fmt(ctx.parsed.y)} บาท`,
              },
            },
          },
          scales: {
            x: { ticks: { color: textColor, font: { size: 11 } }, grid: { display: false } },
            y: {
              beginAtZero: true,
              ticks: {
                color: textColor,
                font: { size: 11 },
                callback: (v) => {
                  const n = Number(v);
                  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
                  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000)}k`;
                  return String(n);
                },
              },
              grid: { color: gridColor },
            },
          },
        },
      });
    } else {
      canvas.hidden = true;
      const host = ensureFallbackHost(canvas);
      host.hidden = false;
      const maxVal = Math.max(1, ...values);
      const bars = labels
        .map((lbl, idx) => {
          const pct = Math.round((values[idx] / maxVal) * 100);
          return `<div style="display:flex;align-items:center;gap:8px;font-size:0.78rem;margin-bottom:6px;width:100%;">
            <span style="width:92px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(lbl)}</span>
            <div style="flex:1;height:12px;background:var(--bg-subtle);border-radius:999px;overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:${colors[idx % colors.length]};border-radius:999px;"></div>
            </div>
            <span style="width:76px;text-align:right;font-variant-numeric:tabular-nums;">${fmt(values[idx])}</span>
          </div>`;
        })
        .join("");
      host.innerHTML = `<div style="width:100%;padding:4px 0;">${bars || '<div class="empty-state">ยังไม่มีข้อมูล</div>'}</div>`;
    }
  }

  function renderLoanGauge(containerId, loan, share) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const cap = Math.max(0, share * 0.9);
    const pct = cap > 0 ? Math.min(100, (loan / cap) * 100) : 0;
    const remaining = Math.max(0, cap - loan);
    const arcLen = 251.2;
    const offset = arcLen - (arcLen * pct) / 100;
    const strokeColor = pct >= 85 ? "#ef4444" : pct >= 55 ? "#f59e0b" : "#10b981";
    const statusLabel =
      cap <= 0
        ? "ยังไม่มีสิทธิ์กู้ (ต้องมีหุ้น)"
        : pct >= 85
          ? "ใกล้เต็มเพดานสินเชื่อ"
          : pct >= 55
            ? "ใช้วงเงินระดับปานกลาง"
            : "สถานะสินเชื่อปลอดภัย";

    el.innerHTML = `
      <div class="gauge-wrap">
        <svg class="gauge-svg" viewBox="0 0 200 120" role="img" aria-label="อัตราการใช้วงเงินกู้ ${pct.toFixed(1)} เปอร์เซ็นต์">
          <path class="gauge-track" d="M 20 102 A 80 80 0 0 1 180 102" />
          <path class="gauge-arc" d="M 20 102 A 80 80 0 0 1 180 102"
                stroke="${strokeColor}"
                stroke-dasharray="${arcLen}"
                stroke-dashoffset="${arcLen}" />
          <text x="100" y="84" text-anchor="middle" class="gauge-pct">${pct.toFixed(1)}%</text>
          <text x="100" y="106" text-anchor="middle" class="gauge-sub">${escapeHtml(statusLabel)}</text>
        </svg>
        <div class="gauge-stats">
          <div class="kv-box">
            <div class="kv-label">เพดานกู้ 90% ของหุ้น</div>
            <div class="kv-value">${fmt(cap)} ฿</div>
          </div>
          <div class="kv-box">
            <div class="kv-label">กู้เพิ่มได้คงเหลือ</div>
            <div class="kv-value amount-positive">${fmt(remaining)} ฿</div>
          </div>
        </div>
      </div>`;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const arc = el.querySelector(".gauge-arc");
        if (arc) arc.style.strokeDashoffset = String(offset);
      });
    });
  }

  // ========================================================================
  // Interactive First-Time Onboarding & Spotlight Walkthrough Engine
  // ========================================================================
  let tourActive = false;
  let tourSteps = [];
  let tourIndex = 0;
  let tourRaf = null;
  let tourRepositionBound = false;

  const WELCOME_COPY = {
    admin: {
      badge: "ผู้ดูแลระบบ (Admin)",
      title: "ยินดีต้อนรับสู่ศูนย์บัญชาการ CoopBank",
      desc: "คุณมีสิทธิ์ควบคุมเต็มระบบสำหรับบริหารสหกรณ์ออมทรัพย์ ตั้งแต่ติดตามพอร์ตการเงิน จัดการสมาชิก ไปจนถึงจ่ายปันผลและกำหนดสิทธิ์ผู้ใช้",
      points: [
        "ติดตามทุนเรือนหุ้น เงินฝาก สินเชื่อ 90% และกราฟวิเคราะห์แบบเรียลไทม์",
        "จัดการทะเบียนสมาชิก แก้ไขชื่อ ปิดบัญชีอย่างปลอดภัย และออก E-Receipt",
        "จ่ายปันผล/ดอกเบี้ย เผยแพร่ประกาศ ตั้งค่านโยบาย และควบคุมสิทธิ์ RBAC",
      ],
    },
    staff: {
      badge: "เจ้าหน้าที่เคาน์เตอร์ (Staff)",
      title: "ยินดีต้อนรับสู่เคาน์เตอร์บริการ CoopBank",
      desc: "พร้อมให้บริการสมาชิกรวดเร็วและแม่นยำ ทั้งรับสมัครสมาชิก ทำธุรกรรมฝาก-ถอน-ซื้อหุ้น-กู้เงิน โอนเงิน และพิมพ์สลิป E-Receipt",
      points: [
        "ตรวจสอบภาพรวมสหกรณ์และค้นหาข้อมูลสมาชิกได้ภายในไม่กี่วินาที",
        "ทำรายการเคาน์เตอร์พร้อมตารางจำลองยอดหลังทำรายการก่อนกดยืนยัน",
        "ออกใบเสร็จ E-Receipt สมุดคู่ฝากดิจิทัล และส่งออกรายงาน CSV",
      ],
    },
    member: {
      badge: "พอร์ทัลสมาชิก (Member)",
      title: "ยินดีต้อนรับสู่พอร์ทัลส่วนตัว CoopBank",
      desc: "จัดการบัญชีสหกรณ์ของคุณได้ด้วยตนเองตลอด 24 ชั่วโมง ข้อมูลของคุณถูกแยกเป็นส่วนตัวและปลอดภัยอย่างเข้มงวด",
      points: [
        "เช็กยอดทุนเรือนหุ้น เงินฝาก หนี้คงค้าง และเกจวงเงินกู้ 90% ทันที",
        "ฝาก ถอน ซื้อหุ้น ยื่นกู้ ชำระหนี้ และโอนเงินให้สมาชิกอื่นได้ในหน้าเดียว",
        "เปิดดูและพิมพ์สมุดคู่ฝากดิจิทัล รวมถึงใบเสร็จ E-Receipt ย้อนหลังทุกครั้ง",
      ],
    },
  };

  function getTourStepsForRole(role) {
    if (role === "admin") {
      return [
        {
          selector: ".page-header",
          title: "ยินดีต้อนรับสู่แดชบอร์ดผู้ดูแลระบบ",
          body: "หน้านี้คือศูนย์รวมข้อมูลสหกรณ์แบบเรียลไทม์ จากแถบด้านบนคุณสามารถส่งออก CSV พิมพ์รายงาน สำรอง JSON และรับสมัครสมาชิกใหม่ได้ทันที",
        },
        {
          selector: ".kpi-grid",
          title: "การ์ดสรุปฐานะการเงินสหกรณ์ (KPI)",
          body: "ดูจำนวนสมาชิก ทุนเรือนหุ้นรวม เงินฝากออมทรัพย์รวม และยอดหนี้คงค้าง พร้อมแถบวัดสัดส่วนการใช้วงเงินกู้เทียบเพดาน 90%",
        },
        {
          selector: ".analytics-grid",
          title: "กราฟวิเคราะห์พอร์ตและเกจสินเชื่อ 90%",
          body: "ตรวจสอบสัดส่วนสินทรัพย์ (หุ้น/ฝาก/หนี้) มูลค่าธุรกรรมแยกประเภท และเกจสุขภาพวงเงินกู้เพื่อประกอบการตัดสินใจเชิงนโยบาย",
        },
        {
          selector: "#members-heading",
          panelSelector: true,
          title: "ทะเบียนสมาชิกและเครื่องมือจัดการ",
          body: "ค้นหา กรองสถานะ เรียงลำดับ หรือคลิกไอคอนรูปตาเพื่อเปิดโปรไฟล์และสมุดคู่ฝาก นอกจากนี้คุณยังแก้ไขชื่อและปิดบัญชีที่มียอด 0.00 ได้จากที่นี่",
        },
        {
          selector: ".quick-actions",
          title: "เมนูลัดงานเคาน์เตอร์และการเงิน",
          body: "เข้าถึงหน้าฝาก/ถอน/กู้ โอนเงินระหว่างบัญชี เครื่องคำนวณการเงิน และหน้าจ่ายปันผล/ดอกเบี้ยประจำงวดได้ในคลิกเดียว",
        },
        {
          selector: "#btn-notif-bell",
          title: "ศูนย์แจ้งเตือนและประกาศสหกรณ์",
          body: "กดที่รูปกระดิ่งเพื่อดูประกาศล่าสุด และไปที่หน้าประกาศเพื่อสร้าง ปักหมุด หรือลบข่าวสารแจ้งสมาชิกทั้งระบบ",
        },
        {
          selector: "#btn-open-settings",
          title: "ตั้งค่านโยบาย สำรองข้อมูล และจัดการสิทธิ์ RBAC",
          body: "ปรับชื่อสหกรณ์และอัตราปันผล/ดอกเบี้ยเริ่มต้นได้จากปุ่มตั้งค่านโยบาย และควบคุมบัญชี Admin/Staff/Member ได้ที่เมนูจัดการผู้ใช้ (RBAC) ทางซ้าย",
        },
        {
          selector: "#btn-start-tour",
          title: "โหมดมืด/สว่าง และเล่นทัวร์ซ้ำได้ทุกเวลา",
          body: "สลับโหมดสว่าง/มืดได้ที่ปุ่มข้างๆ และกดปุ่ม 'เริ่มทัวร์แนะนำ' หรือเปิดเมนูคู่มือเริ่มต้นใช้งานได้ตลอดเวลาเมื่อต้องการทบทวน",
        },
      ];
    }

    if (role === "staff") {
      return [
        {
          selector: ".page-header",
          title: "ยินดีต้อนรับสู่แดชบอร์ดเจ้าหน้าที่เคาน์เตอร์",
          body: "พื้นที่ปฏิบัติงานสำหรับดูแลสมาชิกและธุรกรรมประจำวัน พร้อมปุ่มส่งออก CSV และพิมพ์รายงานหน้าเคาน์เตอร์",
        },
        {
          selector: ".kpi-grid",
          title: "สรุปยอดรวมสหกรณ์แบบเรียลไทม์",
          body: "ตรวจสอบจำนวนสมาชิก ทุนเรือนหุ้นรวม เงินฝากรวม และยอดสินเชื่อคงค้างได้ทันทีก่อนเริ่มให้บริการ",
        },
        {
          selector: '.header-actions a[href="/register"]',
          title: "เปิดบัญชีสมัครสมาชิกใหม่",
          body: "คลิกที่นี่เพื่อลงทะเบียนสมาชิกใหม่ กำหนดหุ้นและเงินฝากเริ่มต้น พร้อมดูพรีวิวสิทธิ์วงเงินกู้ 90% อัตโนมัติ",
        },
        {
          selector: ".quick-actions",
          title: "ทำธุรกรรมเคาน์เตอร์และโอนเงิน",
          body: "เลือกทำรายการซื้อหุ้น ฝาก ถอน กู้เงิน คืนหนี้ โอนเงินระหว่างบัญชี หรือใช้เครื่องคำนวณช่วยตอบคำถามสมาชิก",
        },
        {
          selector: "#recent-tx-list",
          title: "ประวัติธุรกรรมและใบเสร็จ E-Receipt",
          body: "คลิกที่รายการใดก็ได้ในฟีดล่าสุดหรือหน้าประวัติทั้งหมด เพื่อเปิดและพิมพ์ใบเสร็จรับเงินอิเล็กทรอนิกส์ (E-Receipt) ให้สมาชิกทันที",
        },
        {
          selector: "#btn-notif-bell",
          title: "ประกาศสหกรณ์และโหมดสีหน้าจอ",
          body: "ติดตามประกาศสำคัญจากผู้บริหารผ่านกระดิ่งแจ้งเตือน และสลับโหมดสว่าง/มืดได้ตามความสบายตาที่ปุ่มด้านข้าง",
        },
        {
          selector: "#btn-start-tour",
          title: "เริ่มทัวร์ซ้ำหรือเปิดคู่มือฉบับเต็ม",
          body: "หากต้องการทบทวนขั้นตอน สามารถกดปุ่ม 'เริ่มทัวร์แนะนำ' ด้านบน หรือเปิดอ่านเมนู 'คู่มือเริ่มต้นใช้งาน' ได้ทุกเมื่อ",
        },
      ];
    }

    return [
      {
        selector: ".page-header",
        title: "ยินดีต้อนรับสู่พอร์ทัลส่วนตัวของคุณ",
        body: "หน้านี้แสดงเฉพาะข้อมูลบัญชีของคุณเท่านั้น คุณสามารถพิมพ์สมุดคู่ฝาก ส่งออกประวัติ CSV หรือเปิดเครื่องคำนวณได้จากปุ่มด้านบน",
      },
      {
        selector: ".kpi-grid",
        title: "การ์ดสรุปยอดบัญชีส่วนตัว",
        body: "ดูยอดทุนเรือนหุ้น เงินฝากออมทรัพย์ ยอดหนี้คงค้าง และมูลค่าสุทธิของบัญชีแบบอัปเดตทันทีหลังทุกธุรกรรม",
      },
      {
        selector: "#portal-loan-gauge",
        title: "เกจตรวจสอบสิทธิ์วงเงินกู้ 90%",
        body: "แสดงสัดส่วนหนี้ปัจจุบันเทียบกับเพดานกู้ 90% ของหุ้น พร้อมยอดเงินที่คุณสามารถยื่นกู้เพิ่มได้สูงสุดในขณะนี้",
      },
      {
        selector: "#portal-actions",
        title: "ทำธุรกรรมด้วยตนเองในคลิกเดียว",
        body: "เลือกฝากเงิน ถอนเงิน ซื้อหุ้นเพิ่ม ยื่นกู้ หรือชำระคืนหนี้ โดยมีปุ่มเลือกจำนวนเงินด่วนและตรวจสอบวงเงินให้อัตโนมัติ",
      },
      {
        selector: "#ptab-transfer",
        title: "โอนเงินให้สมาชิกท่านอื่นทันที",
        body: "สลับมาที่แท็บนี้เพื่อโอนเงินจากบัญชีออมทรัพย์ของคุณไปยังรหัสสมาชิกปลายทางภายในสหกรณ์แบบไม่มีค่าธรรมเนียม",
      },
      {
        selector: "#btn-portal-passbook",
        title: "สมุดคู่ฝากดิจิทัลและสลิป E-Receipt",
        body: "กดปุ่มนี้เพื่อเปิดและพิมพ์สมุดคู่ฝากของคุณ หรือคลิกที่แถวรายการด้านล่างเพื่อออกใบเสร็จ E-Receipt ทีละรายการ",
      },
      {
        selector: "#portal-ann-list",
        title: "ติดตามประกาศและเครื่องคำนวณการเงิน",
        body: "อ่านประกาศข่าวสารล่าสุดจากสหกรณ์ที่นี่ และลองใช้เมนู 'เครื่องคำนวณการเงิน' ทางซ้ายเพื่อวางแผนเงินออมและปันผลล่วงหน้า",
      },
      {
        selector: "#btn-start-tour",
        title: "ทบทวนทัวร์หรืออ่านคู่มือได้ทุกเวลา",
        body: "กดปุ่ม 'เริ่มทัวร์แนะนำ' บนแถบด้านบน หรือเปิดหน้า 'คู่มือเริ่มต้นใช้งาน' ในเมนูด้านซ้ายได้เสมอเมื่อต้องการความช่วยเหลือ",
      },
    ];
  }

  function getTourStorageKey(user = currentUser) {
    if (!user) return "";
    return `coop_tour_done:${user.username}:${user.role}`;
  }

  function resetAllTours() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("coop_tour_done:")) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    return keys.length;
  }

  function ensureTourElements() {
    if (!document.getElementById("tour-welcome-modal")) {
      const host = document.createElement("div");
      host.innerHTML = `
        <div class="modal-backdrop" id="tour-welcome-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title" hidden>
          <div class="modal-card">
            <div class="modal-header">
              <span class="badge badge-indigo" id="welcome-role-badge">ยินดีต้อนรับ</span>
              <button type="button" class="btn-icon" id="btn-welcome-close-x" aria-label="ปิด">${ICONS.close}</button>
            </div>
            <div class="modal-body">
              <div class="welcome-hero-badge" aria-hidden="true">${ICONS.compass}</div>
              <h2 class="modal-title" id="welcome-title" style="font-size:1.25rem;margin-bottom:6px;">ยินดีต้อนรับสู่ CoopBank</h2>
              <p id="welcome-desc" style="font-size:0.9rem;color:var(--ink-secondary);line-height:1.6;"></p>
              <ul class="welcome-points" id="welcome-points"></ul>
            </div>
            <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">
              <button type="button" class="btn btn-ghost btn-sm" id="btn-tour-skip-welcome">ข้ามไปก่อน</button>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <a class="btn btn-secondary btn-sm" id="btn-welcome-guide" href="/guide">ดูคู่มือฉบับเต็ม</a>
                <button type="button" class="btn btn-primary btn-sm" id="btn-tour-begin">เริ่มทัวร์แนะนำทีละขั้น</button>
              </div>
            </div>
          </div>
        </div>

        <div class="tour-layer" id="tour-layer" role="dialog" aria-modal="true" aria-labelledby="tour-title" hidden>
          <div class="tour-backdrop-click" id="tour-backdrop-click"></div>
          <div class="tour-backdrop-dim" id="tour-backdrop-dim" hidden></div>
          <div class="tour-spotlight" id="tour-spotlight"></div>
          <div class="tour-popover" id="tour-popover">
            <div class="tour-pop-head">
              <span class="count-pill" id="tour-step-badge">ขั้นตอน 1 / 1</span>
              <button type="button" class="btn-icon" id="btn-tour-close" aria-label="ปิดทัวร์แนะนำ" style="min-width:32px;min-height:32px;">${ICONS.close}</button>
            </div>
            <div class="tour-progress-track" aria-hidden="true">
              <div class="tour-progress-fill" id="tour-progress-fill"></div>
            </div>
            <h3 class="tour-title" id="tour-title"></h3>
            <p class="tour-body" id="tour-body"></p>
            <div class="tour-opt-row">
              <label class="checkbox-row" style="font-size:0.82rem;color:var(--ink-muted);">
                <input type="checkbox" id="tour-dont-show" checked />
                <span>ไม่ต้องแสดงทัวร์นี้อีกอัตโนมัติ</span>
              </label>
            </div>
            <div class="tour-actions">
              <button type="button" class="btn btn-ghost btn-sm" id="btn-tour-skip">ข้าม</button>
              <div class="tour-actions-right">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-tour-prev">ย้อนกลับ</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-tour-next">ถัดไป</button>
              </div>
            </div>
          </div>
        </div>`;
      document.body.appendChild(host);

      const dismissWelcome = () => {
        const key = getTourStorageKey();
        if (key) localStorage.setItem(key, "skipped");
        closeModal("tour-welcome-modal");
        showToast("คุณสามารถเริ่มทัวร์แนะนำได้ทุกเมื่อจากปุ่ม 'เริ่มทัวร์แนะนำ' ด้านบน", true);
      };

      document.getElementById("btn-tour-skip-welcome")?.addEventListener("click", dismissWelcome);
      document.getElementById("btn-welcome-close-x")?.addEventListener("click", dismissWelcome);
      document.getElementById("btn-welcome-guide")?.addEventListener("click", () => {
        const key = getTourStorageKey();
        if (key) localStorage.setItem(key, "guide");
      });
      document.getElementById("btn-tour-begin")?.addEventListener("click", () => {
        closeModal("tour-welcome-modal", true);
        startTour();
      });

      document.getElementById("btn-tour-close")?.addEventListener("click", () => endTour(true));
      document.getElementById("btn-tour-skip")?.addEventListener("click", () => endTour(true));
      document.getElementById("tour-backdrop-click")?.addEventListener("click", () => endTour(true));
      document.getElementById("btn-tour-prev")?.addEventListener("click", () => {
        if (tourIndex > 0) showTourStep(tourIndex - 1);
      });
      document.getElementById("btn-tour-next")?.addEventListener("click", () => {
        if (tourIndex < tourSteps.length - 1) showTourStep(tourIndex + 1);
        else endTour(false);
      });
    }

    if (!tourRepositionBound) {
      tourRepositionBound = true;
      const schedulePos = () => {
        if (!tourActive) return;
        if (tourRaf) cancelAnimationFrame(tourRaf);
        tourRaf = requestAnimationFrame(() => positionCurrentStep(false));
      };
      window.addEventListener("resize", schedulePos, { passive: true });
      window.addEventListener("scroll", schedulePos, { passive: true });
      document.addEventListener("keydown", (e) => {
        if (!tourActive) return;
        if (e.key === "Escape") {
          e.preventDefault();
          endTour(true);
        } else if (e.key === "ArrowRight" || e.key === "Enter") {
          if (e.target instanceof HTMLElement && e.target.id === "btn-tour-prev") return;
          e.preventDefault();
          if (tourIndex < tourSteps.length - 1) showTourStep(tourIndex + 1);
          else endTour(false);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          if (tourIndex > 0) showTourStep(tourIndex - 1);
        }
      });
    }
  }

  function resolveStepTarget(step) {
    if (!step || !step.selector) return null;
    let el = document.querySelector(step.selector);
    if (el && step.panelSelector) {
      el = el.closest(".panel") || el;
    }
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return el;
  }

  function positionCurrentStep(shouldScroll = false) {
    if (!tourActive || !tourSteps[tourIndex]) return;
    const step = tourSteps[tourIndex];
    const target = resolveStepTarget(step);
    const spot = document.getElementById("tour-spotlight");
    const dim = document.getElementById("tour-backdrop-dim");
    const pop = document.getElementById("tour-popover");
    if (!spot || !pop || !dim) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;

    if (target) {
      if (shouldScroll) {
        const prefersReduced =
          window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const r0 = target.getBoundingClientRect();
        if (r0.top < 76 || r0.bottom > vh - 76) {
          target.scrollIntoView({
            behavior: prefersReduced ? "auto" : "smooth",
            block: "center",
          });
        }
      }

      const r = target.getBoundingClientRect();
      const sx = Math.max(6, r.left - pad);
      const sy = Math.max(6, r.top - pad);
      const sw = Math.min(vw - 12, r.width + pad * 2);
      const sh = Math.min(vh - 12, r.height + pad * 2);

      dim.hidden = true;
      spot.hidden = false;
      spot.style.width = `${Math.max(36, sw)}px`;
      spot.style.height = `${Math.max(36, sh)}px`;
      spot.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`;

      // Measure exact untransformed popover dimensions after text updates
      const pw = pop.offsetWidth || Math.min(380, vw - 24);
      const ph = pop.offsetHeight || 260;
      const gap = 14;
      const edgePad = 16;

      let px = sx + sw / 2 - pw / 2;
      px = Math.max(edgePad, Math.min(vw - pw - edgePad, px));

      let py;
      if (sy + sh + gap + ph <= vh - edgePad) {
        py = sy + sh + gap;
      } else if (sy - gap - ph >= edgePad) {
        py = sy - gap - ph;
      } else {
        py = vh - ph - edgePad;
      }
      py = Math.max(edgePad, Math.min(vh - ph - edgePad, py));
      pop.style.transform = `translate3d(${Math.round(px)}px, ${Math.round(py)}px, 0)`;
    } else {
      spot.hidden = true;
      dim.hidden = false;
      const pw = pop.offsetWidth || Math.min(380, vw - 24);
      const ph = pop.offsetHeight || 260;
      const px = Math.max(16, (vw - pw) / 2);
      const py = Math.max(16, (vh - ph) / 2);
      pop.style.transform = `translate3d(${Math.round(px)}px, ${Math.round(py)}px, 0)`;
    }
  }

  function showTourStep(idx) {
    tourIndex = Math.max(0, Math.min(tourSteps.length - 1, idx));
    const step = tourSteps[tourIndex];
    const total = tourSteps.length;

    document.getElementById("tour-step-badge").textContent = `ขั้นตอน ${tourIndex + 1} / ${total}`;
    document.getElementById("tour-title").textContent = step.title;
    document.getElementById("tour-body").textContent = step.body;

    const fill = document.getElementById("tour-progress-fill");
    if (fill) fill.style.transform = `scaleX(${(tourIndex + 1) / total})`;

    const prevBtn = document.getElementById("btn-tour-prev");
    const nextBtn = document.getElementById("btn-tour-next");
    if (prevBtn) prevBtn.disabled = tourIndex === 0;
    if (nextBtn) nextBtn.textContent = tourIndex === total - 1 ? "เสร็จสิ้น" : "ถัดไป";

    positionCurrentStep(true);
    // Re-settle after smooth scroll completes
    setTimeout(() => positionCurrentStep(false), 340);
    nextBtn?.focus();
  }

  function startTour() {
    if (!currentUser) return;
    ensureTourElements();
    closeMobileSidebar();

    tourSteps = getTourStepsForRole(currentUser.role);
    if (!tourSteps.length) return;

    const layer = document.getElementById("tour-layer");
    const dontShow = document.getElementById("tour-dont-show");
    if (dontShow) dontShow.checked = true;

    tourActive = true;
    layer.hidden = false;
    requestAnimationFrame(() => {
      layer.classList.add("open");
      showTourStep(0);
    });
  }

  function endTour(skipped = false) {
    if (!tourActive) return;
    tourActive = false;

    const dontShow = document.getElementById("tour-dont-show");
    const key = getTourStorageKey();
    if (key && (!dontShow || dontShow.checked || !skipped)) {
      localStorage.setItem(key, skipped ? "skipped" : "completed");
    }

    const layer = document.getElementById("tour-layer");
    if (layer) {
      layer.classList.remove("open");
      setTimeout(() => {
        if (!tourActive) layer.hidden = true;
      }, 230);
    }

    if (!skipped) {
      showToast("เสร็จสิ้นทัวร์แนะนำแล้ว! คุณสามารถเปิดดูซ้ำได้จากปุ่มด้านบนหรือหน้าคู่มือ", true);
    }
  }

  function showWelcomeModal() {
    if (!currentUser) return;
    ensureTourElements();
    const copy = WELCOME_COPY[currentUser.role] || WELCOME_COPY.member;
    document.getElementById("welcome-role-badge").textContent = copy.badge;
    document.getElementById("welcome-title").textContent = copy.title;
    document.getElementById("welcome-desc").textContent = copy.desc;
    document.getElementById("welcome-points").innerHTML = copy.points
      .map((pt) => `<li><span class="welcome-dot" aria-hidden="true"></span><span>${escapeHtml(pt)}</span></li>`)
      .join("");
    openModal("tour-welcome-modal");
  }

  function triggerTourFromCurrentPage(pageKey) {
    if (!currentUser) return;
    const isAdminOrStaffHome = currentUser.role !== "member" && pageKey === "dashboard";
    const isMemberHome = currentUser.role === "member" && pageKey === "portal";
    if (isAdminOrStaffHome || isMemberHome) {
      startTour();
    } else {
      const home = currentUser.role === "member" ? "/portal" : "/";
      window.location.href = `${home}?tour=1`;
    }
  }

  function maybeAutoStartOnboarding(pageKey) {
    if (!currentUser) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("tour") === "1") {
      params.delete("tour");
      const cleanUrl = window.location.pathname + (params.toString() ? `?${params}` : "");
      window.history.replaceState({}, "", cleanUrl);
      setTimeout(() => startTour(), 240);
      return;
    }

    const isLanding =
      (currentUser.role === "member" && pageKey === "portal") ||
      (currentUser.role !== "member" && pageKey === "dashboard");
    if (!isLanding) return;

    const key = getTourStorageKey();
    if (key && !localStorage.getItem(key)) {
      setTimeout(() => {
        if (!activeModalId && !tourActive) showWelcomeModal();
      }, 380);
    }
  }

  window.CoopCore = {
    ICONS,
    ROLE_LABELS,
    fmt,
    fmtInt,
    escapeHtml,
    badgeClassForAction,
    roleBadgeClass,
    getTheme,
    applyTheme,
    animateNumber,
    showToast,
    showPageError,
    clearPageError,
    setFieldError,
    clearFieldError,
    setButtonLoading,
    apiGet,
    apiSend,
    openModal,
    closeModal,
    confirmDialog,
    openEReceipt,
    openPassbook,
    initShell,
    paintShellFromCache,
    hydrateShellFromResponse,
    clearShellCache,
    invalidateNotificationsCache,
    renderNotifications,
    loadNotifications,
    renderDonutChart,
    renderBarChart,
    renderLoanGauge,
    startTour,
    resetAllTours,
    triggerTourFromCurrentPage,
    maybeAutoStartOnboarding,
    getUser: () => currentUser,
    getSettings: () => currentSettings,
    setSettings: (s) => {
      currentSettings = s || {};
      const el = document.getElementById("brand-coop-name");
      if (el && currentSettings.coop_name) el.textContent = currentSettings.coop_name;
    },
  };
})();
