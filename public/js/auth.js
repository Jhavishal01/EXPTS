document.addEventListener('DOMContentLoaded', async () => {
  window.ETS.refreshIcons();

  // Theme toggle on auth pages
  document.getElementById('authThemeBtn')?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    window.ETS.applyTheme(current === 'light' ? 'dark' : 'light');
  });

  // Ensure CSRF cookie exists on load
  window.ETS.ensureCsrfToken().catch(() => {});

  // Show/hide password toggles
  document.querySelectorAll('.password-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      const input = document.getElementById(targetId);
      if (!input) return;
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
      btn.innerHTML = `<i data-lucide="${isPassword ? 'eye-off' : 'eye'}"></i>`;
      window.ETS.refreshIcons();
    });
  });

  // Password strength indicator
  function bindStrengthIndicator(inputId, barsId, labelId) {
    const input = document.getElementById(inputId);
    const barsWrap = document.getElementById(barsId);
    const label = document.getElementById(labelId);
    if (!input || !barsWrap || !label) return;

    const bars = barsWrap.querySelectorAll('.strength-bar');
    input.addEventListener('input', () => {
      const val = input.value;
      if (!val) {
        bars.forEach((b) => { b.className = 'strength-bar'; });
        label.textContent = 'Use 8+ chars with uppercase, lowercase, and numbers.';
        return;
      }

      let score = 0;
      if (val.length >= 8) score++;
      if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
      if (/\d/.test(val)) score++;
      if (/[^A-Za-z0-9]/.test(val)) score++;

      const level = score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong';
      const labels = {
        weak: 'Weak — add uppercase, lowercase, and numbers.',
        fair: 'Fair — add numbers or special characters.',
        good: 'Good — meets required security criteria.',
        strong: 'Strong password.'
      };

      bars.forEach((b, idx) => {
        b.className = idx < score ? `strength-bar active ${level}` : 'strength-bar';
      });
      label.textContent = labels[level];
    });
  }

  bindStrengthIndicator('regPassword', 'regStrengthBars', 'regStrengthLabel');
  bindStrengthIndicator('resetPassword', 'resetStrengthBars', 'resetStrengthLabel');

  const showAlert = (el, message, type = 'danger') => {
    if (!el) return;
    el.className = `alert alert-${type}`;
    el.textContent = message;
    el.classList.remove('hidden');
  };

  // Query string notices
  const params = new URLSearchParams(window.location.search);
  const loginAlert = document.getElementById('loginAlert');
  if (loginAlert && params.get('expired') === '1') {
    showAlert(loginAlert, 'Your session expired. Please sign in again.', 'warning');
  }
  if (loginAlert && params.get('reset') === '1') {
    showAlert(loginAlert, 'Password reset successful. Sign in with your new password.', 'success');
  }

  // Optional Google Sign-In detection
  const googleSection = document.getElementById('googleAuthSection');
  if (googleSection) {
    try {
      const cfg = await window.ETS.apiFetch('/api/auth/config', { skipAuthRedirect: true });
      if (cfg.data?.googleEnabled && cfg.data?.googleClientId) {
        googleSection.classList.remove('hidden');
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = () => {
          if (window.google?.accounts?.id) {
            window.google.accounts.id.initialize({
              client_id: cfg.data.googleClientId,
              callback: async (response) => {
                try {
                  await window.ETS.apiFetch('/api/auth/google', {
                    method: 'POST',
                    body: { credential: response.credential },
                    skipAuthRedirect: true
                  });
                  window.location.href = '/dashboard.html';
                } catch (err) {
                  showAlert(loginAlert || document.getElementById('registerAlert'), err.message);
                }
              }
            });
            window.google.accounts.id.renderButton(
              document.getElementById('googleSignInBtn'),
              { theme: 'outline', size: 'large', width: 374 }
            );
          }
        };
        document.head.appendChild(script);
      }
    } catch {
      // Leave Google section hidden if unavailable
    }
  }

  // Login Form
  const loginForm = document.getElementById('loginForm');
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('loginSubmitBtn');
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    loginAlert.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Signing in...';

    try {
      await window.ETS.apiFetch('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuthRedirect: true
      });
      window.location.href = '/dashboard.html';
    } catch (err) {
      showAlert(loginAlert, err.message);
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  });

  // Register Form
  const registerForm = document.getElementById('registerForm');
  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('registerAlert');
    const btn = document.getElementById('registerSubmitBtn');
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const confirmPassword = document.getElementById('regConfirmPassword').value;
    alertEl.classList.add('hidden');

    if (password !== confirmPassword) {
      showAlert(alertEl, 'Passwords do not match.');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Creating account...';

    try {
      await window.ETS.apiFetch('/api/auth/register', {
        method: 'POST',
        body: { name, email, password, confirmPassword },
        skipAuthRedirect: true
      });
      window.location.href = '/dashboard.html';
    } catch (err) {
      showAlert(alertEl, err.message);
      btn.disabled = false;
      btn.textContent = 'Create Account';
    }
  });

  // Forgot Password Form
  const forgotForm = document.getElementById('forgotForm');
  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('forgotAlert');
    const btn = document.getElementById('forgotSubmitBtn');
    const email = document.getElementById('forgotEmail').value.trim();
    btn.disabled = true;
    btn.textContent = 'Sending...';

    try {
      const res = await window.ETS.apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
        skipAuthRedirect: true
      });
      showAlert(alertEl, res.message, res.data?.emailConfigured === false ? 'warning' : 'success');
    } catch (err) {
      showAlert(alertEl, err.message, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send Reset Link';
    }
  });

  // Reset Password Form
  const resetForm = document.getElementById('resetForm');
  if (resetForm) {
    const token = params.get('token') || '';
    const alertEl = document.getElementById('resetAlert');
    if (!token) {
      showAlert(alertEl, 'Missing or invalid password reset token. Please request a new reset link.');
    }

    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('resetSubmitBtn');
      const password = document.getElementById('resetPassword').value;
      const confirmPassword = document.getElementById('resetConfirmPassword').value;

      if (password !== confirmPassword) {
        showAlert(alertEl, 'Passwords do not match.');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Resetting...';

      try {
        await window.ETS.apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: { token, password, confirmPassword },
          skipAuthRedirect: true
        });
        window.location.href = '/login.html?reset=1';
      } catch (err) {
        showAlert(alertEl, err.message);
        btn.disabled = false;
        btn.textContent = 'Reset Password';
      }
    });
  }
});
