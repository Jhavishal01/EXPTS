(function () {
  const { apiFetch, applyTheme, toDateInputValue, showToast, triggerBlobDownload, confirmDialog } = window.ETS;

  function hydrate(user) {
    document.getElementById('setName').value = user.name || '';
    document.getElementById('setEmail').value = user.email || '';
    document.getElementById('setCurrency').value = user.currency || 'INR';
    document.getElementById('setTheme').value = user.theme || 'dark';
    document.getElementById('setTimezone').value = user.timezone || 'Asia/Kolkata';

    const prefs = user.notificationPreferences || {};
    document.getElementById('prefBudgetAlerts').checked = prefs.budgetAlerts !== false;
    document.getElementById('prefBillReminders').checked = prefs.billReminders !== false;
    document.getElementById('prefGoalMilestones').checked = prefs.goalMilestones !== false;
    document.getElementById('prefSecurityAlerts').checked = prefs.securityAlerts !== false;
    document.getElementById('prefEmailEnabled').checked = prefs.emailEnabled !== false;
    document.getElementById('prefBudgetThreshold').value = prefs.budgetThresholdPercent ?? 80;
    document.getElementById('prefBillDays').value = prefs.billReminderDaysBefore ?? 3;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'settings',
      title: 'Settings',
      subtitle: 'Manage profile, currency, theme, security, and data controls'
    });
    if (!user) return;

    hydrate(user);

    document.getElementById('profileSettingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/settings', {
          method: 'PATCH',
          body: {
            name: document.getElementById('setName').value.trim(),
            currency: document.getElementById('setCurrency').value,
            theme: document.getElementById('setTheme').value,
            timezone: document.getElementById('setTimezone').value
          }
        });
        applyTheme(res.data.user.theme);
        window.ETS.currentUser = res.data.user;
        document.getElementById('topbarUserName').textContent = res.data.user.name;
        document.getElementById('dropdownUserName').textContent = res.data.user.name;
        document.getElementById('topbarAvatar').textContent = res.data.user.name.charAt(0).toUpperCase();
        showToast('Preferences saved', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = document.getElementById('curPassword').value;
      const newPassword = document.getElementById('newPassword').value;
      const confirmPassword = document.getElementById('confirmNewPassword').value;

      if (newPassword !== confirmPassword) {
        showToast('New passwords do not match', 'warning');
        return;
      }

      try {
        await apiFetch('/api/auth/change-password', {
          method: 'POST',
          body: { currentPassword, newPassword, confirmPassword }
        });
        document.getElementById('changePasswordForm').reset();
        showToast('Password changed successfully', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('notifPrefsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/settings', {
          method: 'PATCH',
          body: {
            notificationPreferences: {
              budgetAlerts: document.getElementById('prefBudgetAlerts').checked,
              billReminders: document.getElementById('prefBillReminders').checked,
              goalMilestones: document.getElementById('prefGoalMilestones').checked,
              securityAlerts: document.getElementById('prefSecurityAlerts').checked,
              emailEnabled: document.getElementById('prefEmailEnabled').checked,
              budgetThresholdPercent: Number(document.getElementById('prefBudgetThreshold').value),
              billReminderDaysBefore: Number(document.getElementById('prefBillDays').value)
            }
          }
        });
        showToast('Notification settings saved', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('exportDataBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/settings/export-data', { rawResponse: true });
        const blob = await res.blob();
        triggerBlobDownload(blob, `expense-tracker-data-${toDateInputValue()}.json`);
        showToast('Personal data exported', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('deleteAccountForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const confirmation = document.getElementById('deleteConfirmInput').value.trim();
      if (confirmation !== 'DELETE') {
        showToast('Please type DELETE in capital letters to confirm', 'warning');
        return;
      }

      const ok = await confirmDialog({
        title: 'Permanently Delete Account',
        message: 'All of your accounts, transactions, budgets, goals, bills, and notifications will be erased forever. Are you sure?',
        confirmText: 'Delete Everything',
        danger: true
      });
      if (!ok) return;

      try {
        await apiFetch('/api/settings/account', {
          method: 'DELETE',
          body: { confirmation: 'DELETE' }
        });
        window.location.href = '/index.html';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
})();
