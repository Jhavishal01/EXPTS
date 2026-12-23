/* ============================================================================
   Expense Tracker System - Shared Protected Layout Shell Controller
   Injects sidebar/topbar, guards auth, wires theme switch, drawer & logout
   ============================================================================ */

(function () {
  window.ETS.initAppShell = async function ({
    activeNav = 'dashboard',
    title = 'Overview',
    subtitle = '',
    showDateRange = false,
    onRangeChange = null
  } = {}) {
    const sidebarMount = document.getElementById('sidebarMount');
    const topbarMount = document.getElementById('topbarMount');

    const [sidebarHtml, topbarHtml] = await Promise.all([
      fetch('/components/sidebar.html').then((r) => r.text()),
      fetch('/components/topbar.html').then((r) => r.text())
    ]);

    if (sidebarMount) sidebarMount.innerHTML = sidebarHtml;
    if (topbarMount) topbarMount.innerHTML = topbarHtml;

    const titleEl = document.getElementById('topbarTitle');
    const subtitleEl = document.getElementById('topbarSubtitle');
    if (titleEl) titleEl.textContent = title;
    if (subtitleEl) {
      subtitleEl.textContent = subtitle;
      subtitleEl.classList.toggle('hidden', !subtitle);
    }

    const activeLink = document.querySelector(`.nav-item[data-nav="${activeNav}"]`);
    if (activeLink) activeLink.classList.add('active');

    const rangeWrap = document.getElementById('topbarRangeWrap');
    const rangeSelect = document.getElementById('globalRangeSelect');
    if (rangeWrap && !showDateRange) {
      rangeWrap.classList.add('hidden');
    } else if (rangeSelect && typeof onRangeChange === 'function') {
      rangeSelect.addEventListener('change', () => onRangeChange(rangeSelect.value));
    }

    // Wire mobile drawer
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const openBtn = document.getElementById('mobileMenuBtn');
    const closeBtn = document.getElementById('sidebarCloseBtn');

    const toggleDrawer = (open) => {
      if (sidebar) sidebar.classList.toggle('open', open);
      if (backdrop) backdrop.classList.toggle('open', open);
    };

    openBtn?.addEventListener('click', () => toggleDrawer(true));
    closeBtn?.addEventListener('click', () => toggleDrawer(false));
    backdrop?.addEventListener('click', () => toggleDrawer(false));

    // Wire global search (redirects to transactions page with query)
    const searchForm = document.getElementById('globalSearchForm');
    const searchInput = document.getElementById('globalSearchInput');
    searchForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = (searchInput?.value || '').trim();
      if (activeNav === 'transactions' && typeof window.ETS.onGlobalSearch === 'function') {
        window.ETS.onGlobalSearch(q);
      } else if (q) {
        window.location.href = `/transactions.html?search=${encodeURIComponent(q)}`;
      }
    });

    // Wire profile dropdown
    const profileBtn = document.getElementById('profileMenuBtn');
    const profileDropdown = document.getElementById('profileDropdown');
    profileBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = profileDropdown.classList.toggle('hidden');
      profileBtn.setAttribute('aria-expanded', String(!isHidden));
    });
    document.addEventListener('click', () => {
      profileDropdown?.classList.add('hidden');
      profileBtn?.setAttribute('aria-expanded', 'false');
    });

    // Fetch current authenticated user
    let user;
    try {
      const meRes = await window.ETS.apiFetch('/api/auth/me');
      user = meRes.data.user;
    } catch {
      window.location.href = '/login.html?expired=1';
      return null;
    }

    window.ETS.currentUser = user;
    window.ETS.applyTheme(user.theme || 'dark');

    // Update topbar user info
    const avatar = document.getElementById('topbarAvatar');
    const userName = document.getElementById('topbarUserName');
    const dropName = document.getElementById('dropdownUserName');
    const dropEmail = document.getElementById('dropdownUserEmail');
    if (avatar) avatar.textContent = (user.name || 'U').charAt(0).toUpperCase();
    if (userName) userName.textContent = user.name || 'Account';
    if (dropName) dropName.textContent = user.name || 'Account';
    if (dropEmail) dropEmail.textContent = user.email || '';

    // Wire theme toggle and persist to backend
    document.getElementById('themeToggleBtn')?.addEventListener('click', async () => {
      const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      const next = current === 'light' ? 'dark' : 'light';
      window.ETS.applyTheme(next);
      window.dispatchEvent(new CustomEvent('ets:theme-changed', { detail: { theme: next } }));
      try {
        await window.ETS.apiFetch('/api/settings', {
          method: 'PATCH',
          body: { theme: next }
        });
        window.ETS.currentUser.theme = next;
      } catch {
        // Non-fatal UI theme sync
      }
    });

    // Wire logout buttons
    const doLogout = async () => {
      try {
        await window.ETS.apiFetch('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
      } finally {
        window.location.href = '/login.html';
      }
    };
    document.getElementById('sidebarLogoutBtn')?.addEventListener('click', doLogout);
    document.getElementById('dropdownLogoutBtn')?.addEventListener('click', doLogout);

    // Wire modals & icons
    window.ETS.wireModalCloseButtons();
    window.ETS.refreshIcons();

    // Load unread notifications badge
    window.ETS.updateUnreadBadge = async () => {
      try {
        const res = await window.ETS.apiFetch('/api/notifications?unreadOnly=true', { skipAuthRedirect: true });
        const count = res.data?.unreadCount || 0;
        const sideBadge = document.getElementById('sidebarUnreadBadge');
        const topDot = document.getElementById('topbarUnreadDot');
        if (sideBadge) {
          sideBadge.textContent = count > 99 ? '99+' : String(count);
          sideBadge.classList.toggle('hidden', count === 0);
        }
        if (topDot) {
          topDot.classList.toggle('hidden', count === 0);
        }
      } catch {
        // Ignore badge errors silently
      }
    };
    window.ETS.updateUnreadBadge();

    return user;
  };
})();
