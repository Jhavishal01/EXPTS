(function () {
  const { apiFetch, escapeHtml, formatDate, showToast } = window.ETS;
  let unreadOnly = false;

  async function loadNotifications() {
    const container = document.getElementById('notificationsList');
    try {
      const res = await apiFetch(`/api/notifications?unreadOnly=${unreadOnly}`);
      const list = res.data.notifications || [];
      window.ETS.updateUnreadBadge?.();

      if (list.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <i data-lucide="bell-off"></i>
            <h3>${unreadOnly ? 'No unread notifications' : 'No notifications yet'}</h3>
            <p>Budget alerts, bill reminders, goal completions, and security events appear here.</p>
          </div>
        `;
        window.ETS.refreshIcons();
        return;
      }

      container.innerHTML = `<div class="list-stack">${list.map((n) => {
        const iconMap = {
          budget_warning: 'alert-triangle',
          budget_exceeded: 'alert-octagon',
          bill_upcoming: 'calendar-clock',
          bill_overdue: 'clock-alert',
          goal_completed: 'trophy',
          security: 'shield-check',
          system: 'info'
        };
        const icon = iconMap[n.type] || 'bell';
        const badgeCls = n.severity === 'danger' ? 'badge-expense' : n.severity === 'warning' ? 'badge-warning' : n.severity === 'success' ? 'badge-income' : 'badge-info';
        return `
          <div class="list-item" style="align-items:flex-start;border-left:3px solid ${n.isRead ? 'transparent' : 'var(--primary)'};">
            <div class="list-item-left" style="align-items:flex-start;">
              <span class="badge ${badgeCls}" style="padding:7px;"><i data-lucide="${icon}" style="width:15px;height:15px;"></i></span>
              <div>
                <div class="fw-600">${escapeHtml(n.title)} ${n.isRead ? '' : '<span class="badge badge-info" style="margin-left:6px;">New</span>'}</div>
                <p class="text-secondary mb-0" style="font-size:13px;margin-top:2px;">${escapeHtml(n.message)}</p>
                <div class="text-muted" style="font-size:11.5px;margin-top:5px;">
                  ${formatDate(n.createdAt)}
                  ${n.linkUrl ? ` &bull; <a href="${escapeHtml(n.linkUrl)}" class="auth-link">Open section</a>` : ''}
                </div>
              </div>
            </div>
            <div class="table-actions">
              ${n.isRead ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-n-read="${n._id}">Mark read</button>`}
              <button type="button" class="row-icon-btn danger" data-n-del="${n._id}" title="Delete"><i data-lucide="trash-2"></i></button>
            </div>
          </div>
        `;
      }).join('')}</div>`;

      container.querySelectorAll('[data-n-read]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await apiFetch(`/api/notifications/${btn.dataset.nRead}/read`, { method: 'PATCH' });
          loadNotifications();
        });
      });

      container.querySelectorAll('[data-n-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await apiFetch(`/api/notifications/${btn.dataset.nDel}`, { method: 'DELETE' });
          loadNotifications();
        });
      });

      window.ETS.refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'notifications',
      title: 'Notifications',
      subtitle: 'Budget alerts, bill reminders, goals, and account security events'
    });
    if (!user) return;

    document.querySelectorAll('#notifTabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#notifTabs .tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        unreadOnly = btn.dataset.filter === 'unread';
        loadNotifications();
      });
    });

    document.getElementById('markAllReadBtn').addEventListener('click', async () => {
      try {
        await apiFetch('/api/notifications/mark-all-read', { method: 'POST' });
        showToast('All notifications marked as read', 'success');
        loadNotifications();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('refreshRemindersBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/notifications/refresh-reminders', { method: 'POST' });
        showToast(`Scanned ${res.data.billsChecked} active bill(s)`, 'success');
        loadNotifications();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    loadNotifications();
  });
})();
