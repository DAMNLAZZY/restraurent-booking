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
    today: "Today's Bookings",
    order: 'Manage Order',
    newRes: 'New Reservation',
    settings: 'Settings & Schedule'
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
    if (viewName === 'order') loadOrderReservationsSelect();
    if (viewName === 'settings') fetchBlockedDates();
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
  function actionButtons(r) {
    return `
      <div class="actions">
        <select onchange="updateStatus(${r.id}, this.value)" class="status-select ${r.status}">
          <option value="pending" ${r.status === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="confirmed" ${r.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
          <option value="completed" ${r.status === 'completed' ? 'selected' : ''}>Completed</option>
          <option value="cancelled" ${r.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
        <button class="action-btn view" onclick="openOrderModal(${r.id}, '${escapeHtml(r.guest_name)}', '${encodeURIComponent(JSON.stringify(r.order_items || []))}')">Order/Bill</button>
        <button class="action-btn delete" onclick="deleteReservation(${r.id})">Delete</button>
      </div>`;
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
    if (activeView?.id === 'orderView') loadOrderReservationsSelect();
  }

  refreshBtn.addEventListener('click', () => {
    refreshAll();
    showToast('🔄 Data refreshed');
  });

  // ===== TOAST =====
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  // ===== ORDER MANAGEMENT LOGIC =====
  const menuGrid = document.getElementById('menuGrid');
  const orderItemList = document.getElementById('orderItemList');
  const orderTotalEl = document.getElementById('orderTotal');
  const clearOrderBtn = document.getElementById('clearOrderBtn');
  const saveOrderBtn = document.getElementById('saveOrderBtn');
  const sendBillBtn = document.getElementById('sendBillBtn');

  let currentOrderId = null;
  let currentOrderItems = [];

  const PRESET_MENU = [
    { id: 'm1', name: "Red Wine Tasting", price: 25 },
    { id: 'm2', name: "White Wine Tasting", price: 20 },
    { id: 'm3', name: "Cheese Platter", price: 35 },
    { id: 'm4', name: "Charcuterie Board", price: 45 },
    { id: 'm5', name: "Bottle: Cabernet", price: 55 },
    { id: 'm6', name: "Bottle: Pinot Noir", price: 65 }
  ];

  function initMenu() {
    menuGrid.innerHTML = PRESET_MENU.map(item => `
      <button class="menu-item-btn" data-id="${item.id}" data-name="${item.name}" data-price="${item.price}">
        <div class="item-name">${item.name}</div>
        <div class="item-price">$${item.price}</div>
      </button>
    `).join('');

    menuGrid.querySelectorAll('.menu-item-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-name');
        const price = parseFloat(btn.getAttribute('data-price'));
        const existing = currentOrderItems.find(i => i.item === name);
        if (existing) {
          existing.qty += 1;
        } else {
          currentOrderItems.push({ item: name, price, qty: 1 });
        }
        renderOrderItems();
      });
    });
  }

  function renderOrderItems() {
    let total = 0;
    orderItemList.innerHTML = currentOrderItems.map((item, index) => {
      const itemTotal = item.price * item.qty;
      total += itemTotal;
      return `
        <li class="order-row">
          <div style="flex: 1; color: var(--text);">
            <strong>${item.item}</strong><br>
            <small style="color: var(--gold);">$${item.price.toFixed(2)} each</small>
          </div>
          <div class="order-qty-controls">
            <button class="qty-btn" onclick="updateOrderQty(${index}, -1)">-</button>
            <span style="width: 20px; text-align: center;">${item.qty}</span>
            <button class="qty-btn" onclick="updateOrderQty(${index}, 1)">+</button>
          </div>
          <div style="width: 80px; text-align: right; font-weight: bold; color: var(--text);">
            $${itemTotal.toFixed(2)}
          </div>
        </li>
      `;
    }).join('');

    if (currentOrderItems.length === 0) {
      orderItemList.innerHTML = '<li style="text-align:center; color:#888; padding: 20px 0;">No items added yet</li>';
    }

    orderTotalEl.textContent = `$${total.toFixed(2)}`;
  }

  window.updateOrderQty = (index, delta) => {
    currentOrderItems[index].qty += delta;
    if (currentOrderItems[index].qty <= 0) {
      currentOrderItems.splice(index, 1);
    }
    renderOrderItems();
  };

  const orderContentArea = document.getElementById('orderContentArea');
  const orderEmptyState = document.getElementById('orderEmptyState');
  const activeReservationSelect = document.getElementById('activeReservationSelect');

  window.openOrderModal = (id, guestName, orderDataStr) => {
    switchView('order'); // Use the new tab instead of a modal
    activeReservationSelect.value = id;
    
    currentOrderId = id;
    document.getElementById('orderModalTitle').textContent = `Order: ${guestName}`;
    try {
      currentOrderItems = orderDataStr ? JSON.parse(decodeURIComponent(orderDataStr)) : [];
    } catch(e) {
      currentOrderItems = [];
    }
    renderOrderItems();
    orderContentArea.style.display = 'block';
    orderEmptyState.style.display = 'none';
  };

  async function loadOrderReservationsSelect() {
    const todayStr = new Date().toISOString().split('T')[0];
    const data = await fetchJSON(API_BASE);
    if (!data) return;

    // Show only active reservations (pending or confirmed)
    const activeRes = data.filter(r => r.status === 'confirmed' || r.status === 'pending');
    
    // Sort by today first, then other days
    activeRes.sort((a, b) => {
      const aToday = a.booking_date.startsWith(todayStr) ? -1 : 1;
      const bToday = b.booking_date.startsWith(todayStr) ? -1 : 1;
      return aToday - bToday;
    });

    const currentVal = activeReservationSelect.value;
    
    activeReservationSelect.innerHTML = '<option value="">Select a reservation...</option>' + 
      activeRes.map(r => {
        const isToday = r.booking_date.startsWith(todayStr) ? ' (Today)' : '';
        return `<option value="${r.id}" data-guest="${escapeHtml(r.guest_name)}" data-order="${encodeURIComponent(JSON.stringify(r.order_items || []))}">#${r.id} - ${escapeHtml(r.guest_name)} - ${r.time_slot}${isToday}</option>`;
      }).join('');

    if (currentVal && activeRes.find(r => r.id == currentVal)) {
      activeReservationSelect.value = currentVal;
    }
  }

  activeReservationSelect.addEventListener('change', (e) => {
    const selectedOption = e.target.options[e.target.selectedIndex];
    if (!selectedOption.value) {
      orderContentArea.style.display = 'none';
      orderEmptyState.style.display = 'block';
      return;
    }

    currentOrderId = selectedOption.value;
    const guestName = selectedOption.getAttribute('data-guest');
    const orderDataStr = selectedOption.getAttribute('data-order');

    document.getElementById('orderModalTitle').textContent = `Order: ${guestName}`;
    try {
      currentOrderItems = orderDataStr ? JSON.parse(decodeURIComponent(orderDataStr)) : [];
    } catch(err) {
      currentOrderItems = [];
    }
    renderOrderItems();
    orderContentArea.style.display = 'block';
    orderEmptyState.style.display = 'none';
  });

  clearOrderBtn.addEventListener('click', () => {
    if (confirm('Clear all items from this order?')) {
      currentOrderItems = [];
      renderOrderItems();
    }
  });

  saveOrderBtn.addEventListener('click', async () => {
    saveOrderBtn.textContent = 'Saving...';
    try {
      const res = await fetch(`/api/reservations/${currentOrderId}/order`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_items: currentOrderItems })
      });
      if (res.ok) {
        showToast('Order saved successfully');
        refreshAll(); // To update the list data
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save order');
      }
    } catch(e) {
      alert('Network error');
    } finally {
      saveOrderBtn.textContent = 'Save Draft';
    }
  });

  sendBillBtn.addEventListener('click', async () => {
    if (currentOrderItems.length === 0) {
      return alert('Cannot send an empty bill!');
    }
    if (!confirm('This will email the receipt to the customer and complete the reservation. Proceed?')) {
      return;
    }

    sendBillBtn.textContent = 'Sending...';
    try {
      // 1. Save it first
      await fetch(`/api/reservations/${currentOrderId}/order`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_items: currentOrderItems })
      });

      // 2. Send bill
      const res = await fetch(`/api/reservations/${currentOrderId}/send-bill`, { method: 'POST' });
      if (res.ok) {
        showToast('Digital Bill Sent 📧');
        refreshAll();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to send bill');
      }
    } catch(e) {
      alert('Network error');
    } finally {
      sendBillBtn.textContent = 'Send Digital Bill 📧';
    }
  });

  initMenu();

  // ===== NEW RESERVATION (MANUAL ENTRY) =====
  const newResForm = document.getElementById('newResForm');

  // Set default date to today when loading page
  document.getElementById('nrDate').value = new Date().toISOString().split('T')[0];

  newResForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('nrSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const payload = {
      guest_name: document.getElementById('nrName').value,
      email: document.getElementById('nrEmail').value,
      phone: document.getElementById('nrPhone').value,
      guest_count: document.getElementById('nrGuests').value,
      booking_date: document.getElementById('nrDate').value,
      time_slot: document.getElementById('nrTime').value,
      status: document.getElementById('nrStatus').value,
      special_requests: document.getElementById('nrRequests').value
    };

    try {
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        showToast('Reservation created!');
        newResForm.reset();
        document.getElementById('nrDate').value = new Date().toISOString().split('T')[0];
        switchView('dashboard');
        refreshAll();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to create reservation');
      }
    } catch(err) {
      alert('Network error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Reservation';
    }
  });

  // ===== DAILY TIMELINE =====
  function renderDailyTimeline() {
    const timelineEl = document.getElementById('dailyTimeline');
    if (!timelineEl) return;
    
    // Time slots definition
    const slots = [
      '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
      '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'
    ];

    const todayStr = new Date().toISOString().split('T')[0];
    
    // Group today's active reservations by time slot
    const todayRes = allReservations.filter(r => 
      r.booking_date.startsWith(todayStr) && 
      (r.status === 'confirmed' || r.status === 'pending')
    );

    const slotCounts = {};
    slots.forEach(s => slotCounts[s] = 0);

    todayRes.forEach(r => {
      if (slotCounts[r.time_slot] !== undefined) {
        const tablesNeeded = Math.ceil(parseInt(r.guest_count) / 4.0);
        slotCounts[r.time_slot] += tablesNeeded;
      }
    });

    timelineEl.innerHTML = slots.map(time => {
      const count = slotCounts[time];
      const maxTables = 10;
      const percentage = Math.min((count / maxTables) * 100, 100);
      let barColor = '#c8a456'; // gold
      if (percentage >= 80) barColor = '#d9534f'; // red if near full
      else if (percentage === 0) barColor = '#e0dbce'; // grey if empty

      return `
        <div style="display: flex; flex-direction: column; align-items: center; width: 60px; flex-shrink: 0;">
          <div style="font-size: 0.8rem; margin-bottom: 5px; color: var(--text);">${count}/10</div>
          <div style="width: 100%; height: 60px; background: rgba(200, 164, 86, 0.05); border: 1px solid var(--border); border-radius: 4px; display: flex; align-items: flex-end; overflow: hidden;">
            <div style="width: 100%; height: ${percentage}%; background: ${barColor}; transition: height 0.5s ease;"></div>
          </div>
          <div style="font-size: 0.75rem; margin-top: 5px; font-weight: bold; color: var(--text);">${time}</div>
        </div>
      `;
    }).join('');
  }

  // Override updateDashboard to also render timeline
  const originalUpdateDashboard = updateDashboard;
  updateDashboard = function() {
    originalUpdateDashboard();
    renderDailyTimeline();
  };

  // ===== BLOCKED DATES LOGIC =====
  const blockDateForm = document.getElementById('blockDateForm');
  const blockedDatesList = document.getElementById('blockedDatesList');
  let blockedDates = [];

  async function fetchBlockedDates() {
    try {
      const res = await fetch('/api/blocked-dates');
      blockedDates = await res.json();
      renderBlockedDates();
    } catch (e) {
      console.error('Failed to load blocked dates', e);
    }
  }

  function renderBlockedDates() {
    if (blockedDates.length === 0) {
      blockedDatesList.innerHTML = '<tr><td colspan="3" class="empty-state">No blocked dates</td></tr>';
      return;
    }
    
    blockedDatesList.innerHTML = blockedDates.map(bd => {
      const formattedDate = new Date(bd.blocked_date).toLocaleDateString('en-IN');
      return `
        <tr>
          <td style="font-weight: bold;">${formattedDate}</td>
          <td>${escapeHtml(bd.reason)}</td>
          <td>
            <button class="action-btn delete" onclick="deleteBlockedDate('${bd.blocked_date.split('T')[0]}')">Unblock</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  blockDateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dateInput = document.getElementById('blockDateInput').value;
    const reasonInput = document.getElementById('blockReasonInput').value;
    
    try {
      const res = await fetch('/api/blocked-dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocked_date: dateInput, reason: reasonInput })
      });
      if (res.ok) {
        showToast('Date blocked successfully');
        document.getElementById('blockDateForm').reset();
        fetchBlockedDates();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to block date');
      }
    } catch(err) {
      alert('Network error');
    }
  });

  window.deleteBlockedDate = async (dateStr) => {
    if (!confirm('Unblock this date?')) return;
    try {
      const res = await fetch(`/api/blocked-dates/${dateStr}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Date unblocked');
        fetchBlockedDates();
      }
    } catch(err) {
      alert('Network error');
    }
  };

  // Settings are handled gracefully by view switching now, removing redundant override


  // ===== INITIAL LOAD =====
  refreshAll();

  // ===== REAL-TIME UPDATES (SSE) =====
  const eventSource = new EventSource('/api/admin/stream');
  
  // Reminder Bubble Elements
  const reminderBubble = document.getElementById('reminderBubble');
  const reminderBubbleBody = document.getElementById('reminderBubbleBody');
  const closeReminderBubble = document.getElementById('closeReminderBubble');
  const reminderAcknowledge = document.getElementById('reminderAcknowledge');

  const closeReminder = () => reminderBubble.style.display = 'none';
  if (closeReminderBubble) closeReminderBubble.addEventListener('click', closeReminder);
  if (reminderAcknowledge) reminderAcknowledge.addEventListener('click', closeReminder);

  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === 'update') {
      refreshAll();
      showToast('🔔 New Update Received!');
    } else if (data.type === 'reminder') {
      const r = data.reservation;
      reminderBubbleBody.innerHTML = `
        <div style="line-height: 1.5;">
          Reservation for <strong style="color: #c8a456;">${escapeHtml(r.guest_name)}</strong> 
          (<strong>${r.guest_count} guests</strong>) <br>
          is arriving at <strong style="font-size: 1.1rem;">${r.time_slot}</strong>!
        </div>
      `;
      reminderBubble.style.display = 'block';
      
      // Play a small notification sound
      try {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.volume = 0.5;
        audio.play().catch(e => console.log('Audio autoplay prevented'));
      } catch (e) {}
    }
  };

  eventSource.onerror = () => {
    console.warn('SSE connection lost, reconnecting...');
  };

});
