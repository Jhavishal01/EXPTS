document.addEventListener('DOMContentLoaded', () => {
  window.ETS.refreshIcons();

  document.getElementById('landingThemeBtn')?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    window.ETS.applyTheme(current === 'light' ? 'dark' : 'light');
  });

  // Update CTA button if user already has an active session
  window.ETS.apiFetch('/api/auth/me', { skipAuthRedirect: true })
    .then((res) => {
      if (res?.data?.user) {
        const loginLink = document.getElementById('navLoginLink');
        const registerLink = document.getElementById('navRegisterLink');
        if (loginLink) loginLink.classList.add('hidden');
        if (registerLink) {
          registerLink.textContent = 'Go to Dashboard';
          registerLink.href = '/dashboard.html';
        }
      }
    })
    .catch(() => {
      // Public visitor - keep Login/Register CTAs
    });
});
