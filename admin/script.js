// ===== Nipha Winery — Admin Dashboard Logic =====

const API_BASE = '/api/reservations';

document.addEventListener('DOMContentLoaded', () => {

  // ===== DOM REFERENCES =====
  const sidebar = document.getElementById('sidebar');
  const sidebarToggle = document.getElementById('sidebarToggle');
  const pageTitle = document.getElementById('pageTitle');
  const navItems = document.querySelectorAll('.nav-item[data-view]');
  const views = document.querySelectorAll('.view');
  const topbarDate = document.getElementById('topbarDate');
  const refreshBtn = document.getElementById('refreshBtn');
  const toast = document.getElementById('toast');

  // Stats
  const totalCount = document.getElementById('totalCount');
  const todayCount = document.getElementById('todayCount');
  const upcomingCount = document.getElementById('upcomingCount');
  const pendingCount = document.getElementById('pendingCount');

  // Tables
  const recentTableBody = document.getElementById('recentTableBody');
  const fullTableBody = document.getElementById('fullTableBody');
  const todayTableBody = document.getElementById('todayTableBody');
  const resultsCount = document.getElementById('resultsCount');
  const todayResultsCount = document.getElementById('todayResultsCount');

  // Filters
  const searchInput = document.getElementById('searchInput');
  const statusFilter = document.getElementById('statusFilter');
  const dateFilter = document.getElementById('dateFilter');
  const clearFilters = document.getElementById('clearFilters');

  // Modal
  const detailModal = document.getElementById('detailModal');
  const modalClose = document.getElementById('modalClose');
  const modalBody = document.getElementById('modalBody');
  const modalActions = document.getElementById('modalActions');

  // View all button
  const viewAllBtn = document.getElementById('viewAllBtn');

  // ===== SET TODAY'S DATE =====
  const now = new Date();
  topbarDate.textContent = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  const todayStr = now.toISOString().split('T')[0];

  // ===== SIDEBAR TOGGLE (Mobile) =====
  sidebarToggle.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    // Create/toggle overlay
    let overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'sidebar-overlay';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('active');
      });
    }
    overlay.classList.toggle('active');
  });

  // ===== NAVIGATION =====
  const viewTitles = {
    dashboard: 'Dashboard',
    reservations: 'All Reservations',
    today: "Today's Bookings"
  };

  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const viewName = item.dataset.view;
      switchView(viewName);
      // Close mobile sidebar
      sidebar.classList.remove('open');
      const overlay = document.querySelector('.sidebar-overlay');
      if (overlay) overlay.classList.remove('active');
    });
  });

  viewAllBtn.addEventListener('click', () => switchView('reservations'));

  function switchView(viewName) {
    navItems.forEach(n => n.classList.remove('active'));
    document.querySelector(`.nav-item[data-view="${viewName}"]`)?.classList.add('active');

    views.forEach(v => v.classList.remove('active'));
    document.getElementById(`${viewName}View`)?.classList.add('active');

    pageTitle.textContent = viewTitles[viewName] || 'Dashboard';

    // Refresh data for the view
    if (viewName === 'today') loadTodayBookings();
    if (viewName === 'reservations') loadAllReservations();
  }

  // ===== DATA LOADING =====
  async function fetchJSON(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.error('Fetch error:', err);
      showToast('⚠️ Failed to load data. Is the server running?');
      return null;
    }
  }

  // Load dashboard stats
  async function loadStats() {
    const stats = await fetchJSON(`${API_BASE}/stats`);
    if (!stats) return;

    animateNumber(totalCount, stats.total);
    animateNumber(todayCount, stats.today);
    animateNumber(upcomingCount, stats.upcoming);
    animateNumber(pendingCount, stats.pending);
  }

  // Animate number counting up
  function animateNumber(el, target) {
    const duration = 600;
    const start = parseInt(el.textContent) || 0;
    const startTime = performance.now();

    function update(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      el.textContent = Math.round(start + (target - start) * eased);
      if (progress < 1) requestAnimationFrame(update);
    }

    requestAnimationFrame(update);
  }

  // Load recent reservations (dashboard)
  async function loadRecentReservations() {
    const data = await fetchJSON(API_BASE);
    if (!data) return;

    const recent = data.slice(0, 10); // Latest 10
    renderRecentTable(recent);
  }

  // Load all reservations (with filters)
  async function loadAllReservations() {
    const params = new URLSearchParams();
    const status = statusFilter.value;
    const search = searchInput.value.trim();
    const date = dateFilter.value;

    if (status !== 'all') params.set('status', status);
    if (search) params.set('search', search);
    if (date) params.set('date', date);

    const url = `${API_BASE}?${params.toString()}`;
    const data = await fetchJSON(url);
    if (!data) return;

    resultsCount.textContent = `${data.length} result${data.length !== 1 ? 's' : ''}`;
    renderFullTable(data);
  }

  // Load today's bookings
  async function loadTodayBookings() {
    const data = await fetchJSON(`${API_BASE}?date=${todayStr}`);
    if (!data) return;

    todayResultsCount.textContent = `${data.length} booking${data.length !== 1 ? 's' : ''}`;
    renderTodayTable(data);
  }

  // ===== TABLE RENDERING =====

  function formatDate(dateStr) {
    // PostgreSQL may return full ISO datetime — extract just the date part
    const dateOnly = String(dateStr).split('T')[0];
    const d = new Date(dateOnly + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr; // fallback
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function statusBadge(status) {
    const icons = { pending: '⏳', confirmed: '✅', cancelled: '❌', completed: '✔️' };
    return `<span class="status-badge ${status}">${icons[status] || ''} ${status}</span>`;
  }

  function actionButtons(reservation) {
    const { id, status } = reservation;
    let btns = `<button class="action-btn view" onclick="viewDetail(${id})" title="View details">👁 View</button>`;

    if (status === 'pending') {
      btns += `<button class="action-btn confirm" onclick="updateStatus(${id}, 'confirmed')" title="Confirm">✓ Confirm</button>`;
      btns += `<button class="action-btn cancel" onclick="updateStatus(${id}, 'cancelled')" title="Cancel">✗ Cancel</button>`;
    } else if (status === 'confirmed') {
      btns += `<button class="action-btn complete" onclick="updateStatus(${id}, 'completed')" title="Mark complete">✔ Complete</button>`;
      btns += `<button class="action-btn cancel" onclick="updateStatus(${id}, 'cancelled')" title="Cancel">✗ Cancel</button>`;
    }

    btns += `<button class="action-btn delete" onclick="deleteReservation(${id})" title="Delete">🗑</button>`;
    return `<div class="action-btns">${btns}</div>`;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
  }

  function renderRecentTable(data) {
    if (data.length === 0) {
      recentTableBody.innerHTML = '<tr><td colspan="7" class="empty-state">No reservations yet. Bookings from the customer site will appear here.</td></tr>';
      return;
    }

    recentTableBody.innerHTML = data.map(r => `
      <tr>
        <td>#${r.id}</td>
        <td><div class="guest-name-cell"><span class="name">${escapeHtml(r.guest_name)}</span></div></td>
        <td>${formatDate(r.booking_date)}</td>
        <td>${escapeHtml(r.time_slot)}</td>
        <td>${escapeHtml(r.guest_count)}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${actionButtons(r)}</td>
      </tr>
    `).join('');
  }

  function renderFullTable(data) {
    if (data.length === 0) {
      fullTableBody.innerHTML = '<tr><td colspan="11" class="empty-state">No reservations match your filters.</td></tr>';
      return;
    }

    fullTableBody.innerHTML = data.map(r => `
      <tr>
        <td>#${r.id}</td>
        <td><div class="guest-name-cell"><span class="name">${escapeHtml(r.guest_name)}</span></div></td>
        <td>${escapeHtml(r.email)}</td>
        <td>${escapeHtml(r.phone)}</td>
        <td>${formatDate(r.booking_date)}</td>
        <td>${escapeHtml(r.time_slot)}</td>
        <td>${escapeHtml(r.guest_count)}</td>
        <td title="${escapeHtml(r.allergies)}">${escapeHtml(r.allergies) || '—'}</td>
        <td title="${escapeHtml(r.special_requests)}">${escapeHtml(r.special_requests) || '—'}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${actionButtons(r)}</td>
      </tr>
    `).join('');
  }

  function renderTodayTable(data) {
    if (data.length === 0) {
      todayTableBody.innerHTML = '<tr><td colspan="9" class="empty-state">No bookings for today.</td></tr>';
      return;
    }

    todayTableBody.innerHTML = data.map(r => `
      <tr>
        <td>#${r.id}</td>
        <td><div class="guest-name-cell"><span class="name">${escapeHtml(r.guest_name)}</span></div></td>
        <td>${escapeHtml(r.phone)}</td>
        <td>${escapeHtml(r.time_slot)}</td>
        <td>${escapeHtml(r.guest_count)}</td>
        <td title="${escapeHtml(r.allergies)}">${escapeHtml(r.allergies) || '—'}</td>
        <td title="${escapeHtml(r.special_requests)}">${escapeHtml(r.special_requests) || '—'}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${actionButtons(r)}</td>
      </tr>
    `).join('');
  }

  // ===== GLOBAL ACTIONS =====

  // Update reservation status
  window.updateStatus = async function(id, newStatus) {
    try {
      const res = await fetch(`${API_BASE}/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });

      if (!res.ok) throw new Error('Failed');

      showToast(`✅ Reservation #${id} ${newStatus}`);
      refreshAll();
      closeModal();
    } catch (err) {
      showToast('⚠️ Failed to update status');
    }
  };

  // Delete reservation
  window.deleteReservation = async function(id) {
    if (!confirm(`Are you sure you want to delete reservation #${id}? This cannot be undone.`)) return;

    try {
      const res = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed');

      showToast(`🗑 Reservation #${id} deleted`);
      refreshAll();
      closeModal();
    } catch (err) {
      showToast('⚠️ Failed to delete reservation');
    }
  };

  // View reservation detail
  window.viewDetail = async function(id) {
    const data = await fetchJSON(API_BASE);
    if (!data) return;

    const r = data.find(item => item.id === id);
    if (!r) {
      showToast('Reservation not found');
      return;
    }

    modalBody.innerHTML = `
      <div class="detail-row">
        <span class="detail-label">📋 Reservation ID</span>
        <span class="detail-value">#${r.id}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">👤 Guest Name</span>
        <span class="detail-value">${escapeHtml(r.guest_name)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">✉️ Email</span>
        <span class="detail-value">${escapeHtml(r.email)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">📞 Phone</span>
        <span class="detail-value">${escapeHtml(r.phone)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">📅 Date</span>
        <span class="detail-value">${formatDate(r.booking_date)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">🕐 Time Slot</span>
        <span class="detail-value">${escapeHtml(r.time_slot)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">👥 Guests</span>
        <span class="detail-value">${escapeHtml(r.guest_count)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">⚠️ Allergies</span>
        <span class="detail-value">${escapeHtml(r.allergies) || 'None'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">📝 Special Requests</span>
        <span class="detail-value">${escapeHtml(r.special_requests) || 'None'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">🏷 Status</span>
        <span class="detail-value">${statusBadge(r.status)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">🕒 Created</span>
        <span class="detail-value">${new Date(r.created_at).toLocaleString('en-IN')}</span>
      </div>
    `;

    // Build actions based on status
    let actionsHTML = '';
    if (r.status === 'pending') {
      actionsHTML += `<button class="action-btn confirm" onclick="updateStatus(${r.id}, 'confirmed')">✓ Confirm</button>`;
      actionsHTML += `<button class="action-btn cancel" onclick="updateStatus(${r.id}, 'cancelled')">✗ Cancel</button>`;
    } else if (r.status === 'confirmed') {
      actionsHTML += `<button class="action-btn complete" onclick="updateStatus(${r.id}, 'completed')">✔ Mark Complete</button>`;
      actionsHTML += `<button class="action-btn cancel" onclick="updateStatus(${r.id}, 'cancelled')">✗ Cancel</button>`;
    }
    actionsHTML += `<button class="action-btn delete" onclick="deleteReservation(${r.id})">🗑 Delete</button>`;
    modalActions.innerHTML = actionsHTML;

    detailModal.classList.add('active');
  };

  // Close modal
  function closeModal() {
    detailModal.classList.remove('active');
  }

  modalClose.addEventListener('click', closeModal);
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) closeModal();
  });

  // ===== FILTERS =====
  let filterDebounce;

  searchInput.addEventListener('input', () => {
    clearTimeout(filterDebounce);
    filterDebounce = setTimeout(loadAllReservations, 300);
  });

  statusFilter.addEventListener('change', loadAllReservations);
  dateFilter.addEventListener('change', loadAllReservations);

  clearFilters.addEventListener('click', () => {
    searchInput.value = '';
    statusFilter.value = 'all';
    dateFilter.value = '';
    loadAllReservations();
  });

  // ===== REFRESH =====
  function refreshAll() {
    loadStats();
    loadRecentReservations();
    // Refresh active view's data
    const activeView = document.querySelector('.view.active');
    if (activeView?.id === 'reservationsView') loadAllReservations();
    if (activeView?.id === 'todayView') loadTodayBookings();
  }

  refreshBtn.addEventListener('click', () => {
    refreshAll();
    showToast('🔄 Data refreshed');
  });

  // ===== TOAST =====
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
  }

  // ===== INITIAL LOAD =====
  refreshAll();

  // ===== REAL-TIME UPDATES (SSE) =====
  const eventSource = new EventSource('/api/admin/stream');
  
  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === 'update') {
      refreshAll();
      showToast('🔔 New Update Received!');
    }
  };

  eventSource.onerror = () => {
    console.warn('SSE connection lost, reconnecting...');
  };

});
