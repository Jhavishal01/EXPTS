/* ============================================================================
   Expense Tracker System - API Client, Formatters, Toast & Modal Utilities
   Never stores passwords or auth tokens in localStorage.
   Auth is handled solely via HTTP-only cookies + double-submit CSRF header.
   ============================================================================ */

(function () {
  const CURRENCY_META = {
    INR: { locale: 'en-IN', symbol: '₹', decimals: 2 },
    USD: { locale: 'en-US', symbol: '$', decimals: 2 },
    EUR: { locale: 'de-DE', symbol: '€', decimals: 2 },
    GBP: { locale: 'en-GB', symbol: '£', decimals: 2 }
  };

  function getCookie(name) {
    const parts = `; ${document.cookie}`.split(`; ${name}=`);
    if (parts.length === 2) return decodeURIComponent(parts.pop().split(';').shift());
    return '';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(minorUnits, currency = 'INR') {
    const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
    const major = Number(minorUnits || 0) / Math.pow(10, meta.decimals);
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(major) ? 0 : meta.decimals,
      maximumFractionDigits: meta.decimals
    }).format(major);
  }

  function minorToMajorInput(minorUnits, currency = 'INR') {
    const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
    return (Number(minorUnits || 0) / Math.pow(10, meta.decimals)).toFixed(meta.decimals);
  }

  function formatDate(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    });
  }

  function toDateInputValue(dateVal = new Date()) {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    try {
      localStorage.setItem('ets_theme', resolved);
    } catch {
      // Ignore storage restrictions
    }
  }

  function initThemeFromCache() {
    try {
      const saved = localStorage.getItem('ets_theme');
      if (saved === 'light' || saved === 'dark') {
        document.documentElement.setAttribute('data-theme', saved);
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
      }
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }

  async function ensureCsrfToken() {
    let token = getCookie('ets_csrf');
    if (token && token.length >= 32) return token;
    const res = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
    const json = await res.json().catch(() => ({}));
    return json?.data?.csrfToken || getCookie('ets_csrf');
  }

  async function apiFetch(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    const headers = { ...(options.headers || {}) };

    if (isMutating) {
      const csrf = await ensureCsrfToken();
      if (csrf) headers['X-CSRF-Token'] = csrf;
    }

    let body = options.body;
    const isFormData = body instanceof FormData;
    if (body && typeof body === 'object' && !isFormData) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(url, {
      ...options,
      method,
      headers,
      body,
      credentials: 'same-origin'
    });

    if (res.status === 401 && !options.skipAuthRedirect) {
      const path = window.location.pathname;
      const isPublic = ['/', '/index.html', '/login.html', '/register.html', '/forgot-password.html', '/reset-password.html'].includes(path);
      if (!isPublic) {
        window.location.href = '/login.html?expired=1';
      }
    }

    const contentType = res.headers.get('content-type') || '';
    if (options.rawResponse) {
      if (!res.ok) {
        let message = 'Request failed';
        if (contentType.includes('application/json')) {
          const errJson = await res.json().catch(() => ({}));
          message = errJson.message || message;
        }
        const error = new Error(message);
        error.status = res.status;
        throw error;
      }
      return res;
    }

    const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
    if (!res.ok || data.success === false) {
      const error = new Error(data.message || `Request failed (${res.status})`);
      error.status = res.status;
      error.code = data.code;
      error.details = data.details;
      throw error;
    }
    return data;
  }

  function showToast(message, type = 'info', duration = 3800) {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    const focusable = el.querySelector('input, select, textarea, button:not([data-modal-close])');
    if (focusable) setTimeout(() => focusable.focus(), 40);
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.add('hidden');
    if (!document.querySelector('.modal-overlay:not(.hidden)')) {
      document.body.style.overflow = '';
    }
  }

  function confirmDialog({ title = 'Confirm Action', message = 'Are you sure you want to continue?', confirmText = 'Confirm', danger = false } = {}) {
    return new Promise((resolve) => {
      let overlay = document.getElementById('globalConfirmModal');
      if (overlay) overlay.remove();

      overlay = document.createElement('div');
      overlay.id = 'globalConfirmModal';
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal-dialog" role="alertdialog" aria-modal="true" style="max-width:420px;">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(title)}</h2>
          </div>
          <div class="modal-body">
            <p style="margin:0;color:var(--text-secondary);">${escapeHtml(message)}</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-confirm-cancel>Cancel</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm-ok>${escapeHtml(confirmText)}</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      document.body.style.overflow = 'hidden';

      const cleanup = (result) => {
        overlay.remove();
        if (!document.querySelector('.modal-overlay:not(.hidden)')) {
          document.body.style.overflow = '';
        }
        resolve(result);
      };

      overlay.querySelector('[data-confirm-cancel]').addEventListener('click', () => cleanup(false));
      overlay.querySelector('[data-confirm-ok]').addEventListener('click', () => cleanup(true));
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) cleanup(false);
      });
    });
  }

  function wireModalCloseButtons() {
    document.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal-overlay');
        if (modal) closeModal(modal.id);
      });
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openModals = document.querySelectorAll('.modal-overlay:not(.hidden)');
        if (openModals.length > 0) {
          closeModal(openModals[openModals.length - 1].id);
        }
      }
    });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getChartColors() {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    return {
      text: isLight ? '#475569' : '#94a3b8',
      grid: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.12)',
      tooltipBg: isLight ? '#0f172a' : '#1e293b',
      tooltipText: '#f8fafc'
    };
  }

  initThemeFromCache();

  window.ETS = {
    apiFetch,
    ensureCsrfToken,
    escapeHtml,
    formatMoney,
    minorToMajorInput,
    formatDate,
    toDateInputValue,
    refreshIcons,
    applyTheme,
    showToast,
    openModal,
    closeModal,
    confirmDialog,
    wireModalCloseButtons,
    triggerBlobDownload,
    getChartColors
  };
})();
