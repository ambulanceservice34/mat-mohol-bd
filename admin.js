// Mat Mohol BD — WordPress / WooCommerce-Style Admin Console Logic

const AdminApp = (() => {
  const state = {
    token: localStorage.getItem('mm_admin_token') || '',
    user: null,
    view: 'dashboard',
    products: [],
    categories: [],
    orders: [],
    gateways: [],
    coupons: [],
    customers: [],
    media: [],
    settings: {},
    salesChart: null,
    categoryChart: null,
    mediaPickerTargetInput: null
  };

  function toast(msg, isError = false) {
    const box = document.getElementById('admin-toast');
    const el = document.createElement('div');
    el.className = `${isError ? 'bg-red-700' : 'bg-burgundy'} text-white text-[13px] px-4 py-2.5 rounded-full shadow-xl border border-gold/40`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function bdt(v) {
    return `৳${Math.round(Number(v || 0)).toLocaleString('en-US')}`;
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      logout(true);
      throw new Error(data.error || 'Session expired');
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  /* ---------------- Auth ---------------- */
  async function checkAuth() {
    if (!state.token) {
      showLogin();
      return;
    }
    try {
      const res = await api('/api/admin/me');
      state.user = res.user;
      showShell();
    } catch {
      showLogin();
    }
  }

  function showLogin() {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('admin-shell').classList.add('hidden');
  }

  async function showShell() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('admin-shell').classList.remove('hidden');
    document.getElementById('admin-user-pill').innerHTML = `Howdy, <strong>${state.user?.displayName || 'Admin'}</strong>`;
    if (window.lucide) lucide.createIcons();
    await loadView('dashboard');
  }

  async function logout(silent = false) {
    if (state.token && !silent) {
      try { await api('/api/admin/logout', { method: 'POST' }); } catch {}
    }
    state.token = '';
    state.user = null;
    localStorage.removeItem('mm_admin_token');
    showLogin();
  }

  /* ---------------- Navigation ---------------- */
  function toggleSidebar(force) {
    const sb = document.getElementById('admin-sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    const open = typeof force === 'boolean' ? force : sb.classList.contains('-translate-x-full');
    sb.classList.toggle('-translate-x-full', !open);
    bd.classList.toggle('hidden', !open);
  }

  async function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.admin-view').forEach((v) => v.classList.add('hidden'));
    document.getElementById(`view-${viewName}`)?.classList.remove('hidden');
    document.querySelectorAll('.wp-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    toggleSidebar(false);
    await loadView(viewName);
  }

  async function loadView(viewName) {
    try {
      if (viewName === 'dashboard') await loadDashboard();
      if (viewName === 'orders') await loadOrders();
      if (viewName === 'couriers') await loadCouriers();
      if (viewName === 'invoices') await loadInvoices();
      if (viewName === 'products') await loadProducts();
      if (viewName === 'categories') await loadCategories();
      if (viewName === 'payments') await loadPayments();
      if (viewName === 'coupons') await loadCoupons();
      if (viewName === 'customers') await loadCustomers();
      if (viewName === 'media') await loadMedia();
      if (viewName === 'settings') await loadSettings();
      if (window.lucide) lucide.createIcons();
    } catch (e) {
      toast(e.message, true);
    }
  }

  /* ---------------- 1. Dashboard ---------------- */
  async function loadDashboard() {
    const data = await api('/api/admin/dashboard');
    const k = data.kpis;
    const badge = document.getElementById('sidebar-pending-badge');
    if (k.pendingOrders > 0) {
      badge.textContent = k.pendingOrders;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    document.getElementById('dashboard-kpis').innerHTML = `
      <div class="bg-white rounded-2xl p-5 border border-[#ebe4e6] shadow-sm">
        <p class="text-[12px] text-rose font-medium">Total Sales Revenue</p>
        <p class="font-serif text-[28px] text-burgundy mt-1">${bdt(k.totalRevenue)}</p>
        <p class="text-[11.5px] text-forest mt-1">Paid online: ${bdt(k.paidRevenue)}</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-[#ebe4e6] shadow-sm">
        <p class="text-[12px] text-rose font-medium">Total Orders</p>
        <p class="font-serif text-[28px] text-[#111111] mt-1">${k.totalOrders}</p>
        <p class="text-[11.5px] text-amber-700 mt-1">${k.pendingOrders} pending / processing</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-[#ebe4e6] shadow-sm">
        <p class="text-[12px] text-rose font-medium">Active Products</p>
        <p class="font-serif text-[28px] text-[#111111] mt-1">${k.totalProducts}</p>
        <p class="text-[11.5px] text-rose mt-1">${k.lowStockCount} low stock alerts</p>
      </div>
      <div class="bg-white rounded-2xl p-5 border border-[#ebe4e6] shadow-sm">
        <p class="text-[12px] text-rose font-medium">Unique Customers</p>
        <p class="font-serif text-[28px] text-forest mt-1">${k.totalCustomers}</p>
        <p class="text-[11.5px] text-rose mt-1">Dhaka &amp; Nationwide BD</p>
      </div>
    `;

    // Charts
    if (window.Chart) {
      if (state.salesChart) state.salesChart.destroy();
      state.salesChart = new Chart(document.getElementById('sales-chart'), {
        type: 'bar',
        data: {
          labels: data.dailySales.map((d) => d.date.slice(5)),
          datasets: [{
            label: 'Revenue (৳)',
            data: data.dailySales.map((d) => d.revenue),
            backgroundColor: '#450e22',
            borderRadius: 6
          }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
      });

      if (state.categoryChart) state.categoryChart.destroy();
      const catLabels = Object.keys(data.categoryCounts);
      state.categoryChart = new Chart(document.getElementById('category-chart'), {
        type: 'doughnut',
        data: {
          labels: catLabels,
          datasets: [{
            data: Object.values(data.categoryCounts),
            backgroundColor: ['#450e22', '#24412f', '#c9a96e', '#8c5b6a', '#143e4f', '#b96b4d', '#526f87', '#7c5d46']
          }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } } } }
      });
    }

    document.getElementById('dashboard-recent-orders').innerHTML = data.recentOrders.map((o) => `
      <tr class="hover:bg-blush/40 cursor-pointer" onclick="AdminApp.openOrderDetail('${o.orderRef}')">
        <td class="px-5 py-3 font-mono font-semibold text-burgundy">${o.orderRef}</td>
        <td class="px-5 py-3"><strong>${o.customerName}</strong><br/><span class="text-[12px] text-rose">${o.phone}</span></td>
        <td class="px-5 py-3 uppercase text-[11.5px] font-semibold">${o.paymentMethod} · ${statusBadge(o.paymentStatus)}</td>
        <td class="px-5 py-3">${statusBadge(o.orderStatus)}</td>
        <td class="px-5 py-3 text-right font-semibold">${bdt(o.total)}</td>
      </tr>
    `).join('');
  }

  function statusBadge(s) {
    const map = {
      paid: 'bg-emerald-100 text-emerald-800',
      unpaid: 'bg-amber-100 text-amber-800',
      Delivered: 'bg-emerald-100 text-emerald-800',
      Confirmed: 'bg-blue-100 text-blue-800',
      Processing: 'bg-indigo-100 text-indigo-800',
      Shipped: 'bg-purple-100 text-purple-800',
      Pending: 'bg-amber-100 text-amber-800',
      Cancelled: 'bg-red-100 text-red-700',
      published: 'bg-emerald-100 text-emerald-800',
      draft: 'bg-gray-200 text-gray-700'
    };
    return `<span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${map[s] || 'bg-gray-100 text-gray-700'}">${s}</span>`;
  }

  /* ---------------- 2. Orders ---------------- */
  async function loadOrders() {
    const res = await api('/api/admin/orders');
    state.orders = res.orders;
    renderOrdersTable();
  }

  function renderOrdersTable() {
    const q = (document.getElementById('order-search-input')?.value || '').toLowerCase();
    const st = document.getElementById('order-status-filter')?.value || '';
    const filtered = state.orders.filter((o) => {
      if (st && o.orderStatus !== st) return false;
      if (q && !(`${o.orderRef} ${o.customerName} ${o.phone} ${o.transactionId}`).toLowerCase().includes(q)) return false;
      return true;
    });
    document.getElementById('orders-table-body').innerHTML = filtered.map((o) => `
      <tr class="hover:bg-blush/40">
        <td class="px-4 py-3 whitespace-nowrap">
          <strong class="font-mono text-burgundy">${o.orderRef}</strong>
          <div class="text-[11px] text-rose">${o.createdAt}</div>
          ${o.courierName || o.trackingCode ? `<div class="text-[10.5px] font-medium text-forest mt-0.5">🚚 ${o.courierName || 'Courier'}${o.trackingCode ? ` · <span class="font-mono">${o.trackingCode}</span>` : ''}</div>` : ''}
        </td>
        <td class="px-4 py-3">
          <strong>${o.customerName}</strong> · <a href="tel:${o.phone}" class="text-burgundy underline">${o.phone}</a>
          <div class="text-[11.5px] text-rose truncate max-w-[240px]">${o.address}, ${o.district}</div>
        </td>
        <td class="px-4 py-3 text-[12px]">
          ${o.items.map((i) => `<div>${i.qty}× ${i.name} <span class="text-rose">(${i.size})</span></div>`).join('')}
        </td>
        <td class="px-4 py-3 whitespace-nowrap">
          <div class="uppercase font-mono text-[11px] font-semibold">${o.paymentMethod} ${statusBadge(o.paymentStatus)}</div>
          ${o.transactionId ? `<div class="text-[11px] text-forest font-mono mt-0.5">Trx: ${o.transactionId}</div>` : ''}
        </td>
        <td class="px-4 py-3">
          <select onchange="AdminApp.quickUpdateOrder('${o.orderRef}', this.value)" class="h-8 px-2 rounded-lg border border-[#ddd3d6] text-[12px] bg-white">
            ${['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((s) => `<option ${o.orderStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td class="px-4 py-3 text-right font-semibold whitespace-nowrap">${bdt(o.total)}</td>
        <td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
          <button onclick="AdminApp.openOrderDetail('${o.orderRef}')" class="px-3 py-1 rounded-full bg-blush hover:bg-burgundy hover:text-white text-[11.5px] font-medium transition">Manage / Invoice</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="7" class="p-8 text-center text-rose">No orders match your filter.</td></tr>';
  }

  async function quickUpdateOrder(orderRef, newStatus) {
    try {
      await api(`/api/admin/orders/${orderRef}`, { method: 'PUT', body: JSON.stringify({ orderStatus: newStatus }) });
      toast(`Order ${orderRef} marked as ${newStatus}`);
      await loadOrders();
    } catch (e) { toast(e.message, true); }
  }

  async function openOrderDetail(orderRef) {
    if (!state.orders.length) await loadOrders();
    const o = state.orders.find((x) => x.orderRef === orderRef);
    if (!o) return;
    document.getElementById('order-detail-body').innerHTML = `
      <div class="flex items-start justify-between border-b border-[#efe7e9] pb-4 mb-4">
        <div class="flex items-center gap-3">
          <img src="assets/logo-circle.png" class="w-12 h-12 rounded-full" />
          <div>
            <h3 class="font-serif text-[24px] text-burgundy">Invoice ${o.orderRef}</h3>
            <p class="text-[12px] text-rose">Mat Mohol BD · RH Home Center, Farmgate, Dhaka · 01406-188995</p>
          </div>
        </div>
        <button onclick="AdminApp.closeModal('order-detail-modal')" class="no-print p-1.5 rounded-full hover:bg-blush"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px] mb-4 bg-blush/60 p-4 rounded-xl">
        <div>
          <p class="text-[11px] uppercase text-rose font-mono">Customer</p>
          <p class="font-semibold">${o.customerName}</p>
          <p>${o.phone}</p>
          <p>${o.address}, ${o.district}</p>
        </div>
        <div>
          <p class="text-[11px] uppercase text-rose font-mono">Payment &amp; Date</p>
          <p>Date: ${o.createdAt}</p>
          <p class="uppercase">Gateway: <strong>${o.paymentMethod}</strong> (${o.paymentStatus})</p>
          <p>TrxID: <strong class="font-mono">${o.transactionId || 'N/A'}</strong></p>
        </div>
      </div>
      <table class="w-full text-left text-[13px] mb-4 border-y border-[#efe7e9]">
        <thead class="text-[11.5px] uppercase text-rose">
          <tr><th class="py-2">Product</th><th class="py-2">Qty</th><th class="py-2 text-right">Amount</th></tr>
        </thead>
        <tbody class="divide-y divide-[#f3eeef]">
          ${o.items.map((i) => `<tr><td class="py-2"><strong>${i.name}</strong><div class="text-[11.5px] text-rose">${i.size}</div></td><td class="py-2">${i.qty}</td><td class="py-2 text-right">${bdt(i.priceBdt * i.qty)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="text-[13.5px] space-y-1 text-right mb-5">
        <div>Subtotal: <strong>${bdt(o.subtotal)}</strong></div>
        ${o.discount ? `<div class="text-forest">Discount (${o.promoCode}): -${bdt(o.discount)}</div>` : ''}
        <div>Delivery: <strong>${o.deliveryFee === 0 ? 'FREE' : bdt(o.deliveryFee)}</strong></div>
        <div class="text-[17px] text-burgundy pt-1">Total: <strong>${bdt(o.total)}</strong></div>
      </div>
      <form onsubmit="AdminApp.saveOrderDetails(event, '${o.orderRef}')" class="no-print border-t border-[#efe7e9] pt-4 space-y-3 text-[13px]">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[11px] font-semibold mb-1">Order Status</label>
            <select id="od-status" class="w-full h-9 px-2.5 rounded-lg border border-[#ddd3d6]">
              ${['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((s) => `<option ${o.orderStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1">Payment Status</label>
            <select id="od-paystatus" class="w-full h-9 px-2.5 rounded-lg border border-[#ddd3d6]">
              ${['unpaid', 'pending', 'paid', 'refunded', 'failed'].map((s) => `<option ${o.paymentStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1">Transaction ID (TrxID)</label>
            <input id="od-trx" type="text" value="${o.transactionId || ''}" class="w-full h-9 px-3 rounded-lg border border-[#ddd3d6] font-mono" />
          </div>
        </div>
        <div class="p-3.5 rounded-xl bg-blush/70 border border-[#ebe0e3] space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[12px] font-semibold text-burgundy">🚚 Courier Tracking Dispatch (Bangladesh)</span>
            <div class="flex flex-wrap gap-1.5">
              <button type="button" onclick="AdminApp.dispatchOrderCourier('${o.orderRef}', null, true)" class="px-3 py-1 rounded-full bg-burgundy hover:bg-burgundy-hover text-peach text-[11px] font-semibold transition">🚀 Auto-Send to Courier API</button>
              ${o.trackingCode ? `<button type="button" onclick="AdminApp.syncCourierStatus('${o.orderRef}', true)" class="px-3 py-1 rounded-full bg-white border border-burgundy/30 hover:bg-blush text-burgundy text-[11px] font-semibold transition">🔄 Sync Status</button>` : ''}
              <button type="button" onclick="AdminApp.sendTrackingWhatsApp('${o.orderRef}')" class="px-3 py-1 rounded-full bg-[#25D366] hover:bg-[#1fb857] text-white text-[11px] font-semibold transition">📲 WhatsApp</button>
            </div>
          </div>
          ${o.dispatchState ? `<div class="text-[11px] flex flex-wrap items-center gap-2 text-rose"><span>Booking: <strong class="text-burgundy uppercase">${o.dispatchState.replace('_', ' ')}</strong></span>${o.courierStatus ? `<span>· Live Status: <strong class="text-forest uppercase">${o.courierStatus}</strong></span>` : ''}${o.dispatchError ? `<span class="text-red-700">· Error: ${o.dispatchError}</span>` : ''}</div>` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-semibold mb-1">Courier Partner</label>
              <select id="od-courier" class="w-full h-9 px-2.5 rounded-lg bg-white border border-[#ddd3d6]">
                <option value="">— Select Courier —</option>
                ${['Steadfast Courier', 'Pathao Courier', 'RedX', 'Paperfly', 'eCourier', 'Sundarban Courier', 'SA Paribahan', 'Mat Mohol BD Own Rider (Dhaka)'].map((c) => `<option ${o.courierName === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-semibold mb-1">Consignment / Tracking ID</label>
              <input id="od-tracking-code" type="text" value="${o.trackingCode || ''}" placeholder="e.g. SF-8492013 or PT-99201" class="w-full h-9 px-3 rounded-lg bg-white border border-[#ddd3d6] font-mono" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input id="od-courier-note" type="text" value="${o.courierNote || ''}" placeholder="Live parcel update (e.g. Handed to Steadfast Farmgate Hub)" class="w-full h-9 px-3 rounded-lg bg-white border border-[#ddd3d6]" />
            <input id="od-tracking-url" type="url" value="${o.trackingUrl || ''}" placeholder="Custom tracking link (auto-filled for Steadfast/Pathao/RedX)" class="w-full h-9 px-3 rounded-lg bg-white border border-[#ddd3d6]" />
          </div>
        </div>
        <input id="od-notes" type="text" value="${o.notes || ''}" placeholder="Internal Admin Notes..." class="w-full h-9 px-3 rounded-lg border border-[#ddd3d6]" />
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="AdminApp.openOrderInvoice('${o.orderRef}', 'pdf')" class="px-4 py-2 rounded-full bg-gold/25 hover:bg-gold text-wpdark font-semibold transition">⬇ Download PDF</button>
            <button type="button" onclick="AdminApp.openOrderInvoice('${o.orderRef}', 'print')" class="px-4 py-2 rounded-full bg-blush hover:bg-burgundy hover:text-white text-burgundy font-medium transition">🖨 Print A4 Invoice</button>
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="AdminApp.deleteOrder('${o.orderRef}')" class="px-4 py-2 rounded-full text-red-700 hover:bg-red-50">Delete</button>
            <button type="submit" class="px-6 py-2 rounded-full bg-burgundy text-peach font-medium">Save Order &amp; Tracking</button>
          </div>
        </div>
      </form>
    `;
    openModal('order-detail-modal');
    if (window.lucide) lucide.createIcons();
  }

  function sendTrackingWhatsApp(orderRef) {
    const o = state.orders.find((x) => x.orderRef === orderRef);
    if (!o) return;
    const courier = document.getElementById('od-courier')?.value || o.courierName || 'Mat Mohol BD Delivery';
    const code = document.getElementById('od-tracking-code')?.value.trim() || o.trackingCode || '';
    const note = document.getElementById('od-courier-note')?.value.trim() || o.courierNote || '';
    const phoneDigits = String(o.phone || '').replace(/\D/g, '').replace(/^88/, '');
    const trackLink = `${window.location.origin}/?track=${encodeURIComponent(orderRef)}`;
    const msg = `Assalamu Alaikum ${o.customerName}!\nYour Mat Mohol BD order *${orderRef}* update:\n🚚 Courier: ${courier}${code ? `\n🔎 Tracking ID: ${code}` : ''}${note ? `\n📍 Status: ${note}` : ''}\n\nTrack live here: ${trackLink}`;
    window.open(`https://wa.me/88${phoneDigits}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  }

  async function saveOrderDetails(e, orderRef) {
    e.preventDefault();
    try {
      await api(`/api/admin/orders/${orderRef}`, {
        method: 'PUT',
        body: JSON.stringify({
          orderStatus: document.getElementById('od-status').value,
          paymentStatus: document.getElementById('od-paystatus').value,
          transactionId: document.getElementById('od-trx').value.trim(),
          courierName: document.getElementById('od-courier')?.value || '',
          trackingCode: document.getElementById('od-tracking-code')?.value.trim() || '',
          courierNote: document.getElementById('od-courier-note')?.value.trim() || '',
          trackingUrl: document.getElementById('od-tracking-url')?.value.trim() || '',
          notes: document.getElementById('od-notes').value.trim()
        })
      });
      toast(`Order ${orderRef} & courier tracking saved!`);
      closeModal('order-detail-modal');
      await loadOrders();
      if (state.view === 'dashboard') await loadDashboard();
    } catch (err) { toast(err.message, true); }
  }

  async function deleteOrder(orderRef) {
    if (!confirm(`Delete order ${orderRef} permanently?`)) return;
    await api(`/api/admin/orders/${orderRef}`, { method: 'DELETE' });
    toast(`Order ${orderRef} deleted`);
    closeModal('order-detail-modal');
    await loadOrders();
  }

  /* ---------------- 2B. Live Courier & Auto-Booking Console ---------------- */
  async function loadCouriers() {
    const data = await api('/api/admin/couriers');
    state.courierConfig = data.config;
    state.orders = data.orders || [];
    const cfg = data.config;
    const st = data.stats || { totalOrders: 0, bookedCount: 0, autoCount: 0, pendingDispatch: 0 };

    const pill = document.getElementById('courier-auto-pill');
    const sbBadge = document.getElementById('sidebar-courier-badge');
    if (pill) {
      if (cfg.autoSendEnabled) {
        pill.className = 'inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-semibold';
        pill.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span><span>Auto-Send to Courier: ON (${(cfg.providers[cfg.defaultProvider]?.name || cfg.defaultProvider)})</span>`;
      } else {
        pill.className = 'inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-semibold';
        pill.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>Auto-Send to Courier: OFF (Manual Only)</span>`;
      }
    }
    if (sbBadge) {
      sbBadge.textContent = cfg.autoSendEnabled ? 'AUTO' : 'OFF';
      sbBadge.className = cfg.autoSendEnabled
        ? 'text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-1.5 py-0.5 rounded-full'
        : 'text-[10px] font-semibold bg-white/10 text-white/60 px-1.5 py-0.5 rounded-full';
    }

    const chk = document.getElementById('cr-auto-enabled');
    const selProv = document.getElementById('cr-default-provider');
    const selTrig = document.getElementById('cr-auto-trigger');
    if (chk) chk.checked = Boolean(cfg.autoSendEnabled);
    if (selProv) selProv.value = cfg.defaultProvider || 'steadfast';
    if (selTrig) selTrig.value = cfg.autoTrigger || 'on_checkout';

    const strip = document.getElementById('courier-stats-strip');
    if (strip) {
      strip.innerHTML = `
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Total Booked Parcels</p>
          <p class="font-serif text-[26px] text-burgundy mt-0.5">${st.bookedCount} / ${st.totalOrders}</p>
          <p class="text-[11px] text-forest">Tracking ID generated</p>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Auto-Dispatched Orders</p>
          <p class="font-serif text-[26px] text-emerald-700 mt-0.5">${st.autoCount}</p>
          <p class="text-[11px] text-rose">Sent automatically on order</p>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Pending Dispatch</p>
          <p class="font-serif text-[26px] text-amber-700 mt-0.5">${st.pendingDispatch}</p>
          <p class="text-[11px] text-rose">Awaiting courier booking</p>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Active Default Courier</p>
          <p class="font-serif text-[20px] text-[#111111] mt-1 leading-tight">${cfg.providers[cfg.defaultProvider]?.name || 'Steadfast'}</p>
          <p class="text-[11px] text-burgundy mt-0.5 uppercase font-mono">${cfg.providers[cfg.defaultProvider]?.mode || 'sandbox'} mode</p>
        </div>
      `;
    }

    renderCourierQueue(state.orders);
    renderCourierProviders(cfg);
    if (window.lucide) lucide.createIcons();
  }

  function dispatchBadge(o) {
    if (o.dispatchState === 'live_booked') return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-100 text-emerald-800">${o.autoDispatched ? '⚡ Auto Live' : '🟢 Live API'}</span>`;
    if (o.dispatchState === 'sandbox_booked') return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-blue-100 text-blue-800">${o.autoDispatched ? '⚡ Auto Sandbox' : '🧪 Sandbox'}</span>`;
    if (o.dispatchState === 'manual_booked') return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-purple-100 text-purple-800">✍️ Manual</span>`;
    if (o.dispatchState === 'failed') return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-red-100 text-red-700">⚠ Failed</span>`;
    return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-100 text-amber-800">⏳ Not Sent</span>`;
  }

  function renderCourierQueue(orders) {
    const tbody = document.getElementById('courier-queue-tbody');
    if (!tbody) return;
    tbody.innerHTML = (orders || []).map((o) => {
      const cod = o.paymentStatus === 'paid' ? 0 : o.total;
      return `
        <tr class="hover:bg-blush/35">
          <td class="px-4 py-3 whitespace-nowrap">
            <button onclick="AdminApp.openOrderDetail('${o.orderRef}')" class="font-mono font-semibold text-burgundy hover:underline">${o.orderRef}</button>
            <div class="text-[11px] text-rose">${o.createdAt}</div>
          </td>
          <td class="px-4 py-3">
            <div class="font-medium text-[#111111]">${o.customerName}</div>
            <div class="text-[11.5px] text-rose">${o.phone} · ${o.district}</div>
          </td>
          <td class="px-4 py-3 whitespace-nowrap">
            <div class="font-semibold text-[#111111]">${cod > 0 ? `COD ${bdt(cod)}` : 'PREPAID'}</div>
            <div class="text-[11px] text-rose">Total ${bdt(o.total)}</div>
          </td>
          <td class="px-4 py-3">
            ${o.trackingCode ? `
              <div class="font-semibold text-burgundy text-[12.5px]">${o.courierName || 'Courier'}</div>
              <div class="font-mono text-[11.5px] text-[#333333] flex items-center gap-1.5">
                <span>${o.trackingCode}</span>
                ${o.trackingUrl ? `<a href="${o.trackingUrl}" target="_blank" rel="noopener" class="text-forest hover:underline">↗</a>` : ''}
              </div>
            ` : '<span class="text-[12px] text-rose italic">Not dispatched yet</span>'}
          </td>
          <td class="px-4 py-3">
            <div class="flex flex-wrap items-center gap-1.5">
              ${dispatchBadge(o)}
              ${statusBadge(o.orderStatus)}
            </div>
            ${o.courierStatus ? `<div class="text-[11px] text-forest font-mono mt-1">Status: ${o.courierStatus}</div>` : ''}
            ${o.dispatchError ? `<div class="text-[11px] text-red-700 mt-1 max-w-[270px] leading-snug">${o.dispatchError}</div>` : ''}
          </td>
          <td class="px-4 py-3 text-right whitespace-nowrap">
            <div class="inline-flex flex-wrap justify-end gap-1.5">
              <button onclick="AdminApp.dispatchOrderCourier('${o.orderRef}')" class="px-2.5 py-1 rounded-full bg-burgundy hover:bg-burgundy-hover text-peach text-[11px] font-semibold transition">${o.trackingCode ? '↻ Re-Send' : '🚀 Send Courier'}</button>
              ${o.trackingCode ? `<button onclick="AdminApp.syncCourierStatus('${o.orderRef}')" class="px-2.5 py-1 rounded-full bg-blush hover:bg-burgundy hover:text-white text-burgundy text-[11px] font-medium transition">🔄 Sync</button>` : ''}
              <button onclick="AdminApp.sendTrackingWhatsApp('${o.orderRef}')" class="px-2.5 py-1 rounded-full bg-[#25D366]/15 hover:bg-[#25D366] text-[#128C7E] hover:text-white text-[11px] font-semibold transition">📲 WA</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="6" class="p-8 text-center text-rose">No orders found yet.</td></tr>';
  }

  function renderCourierProviders(cfg) {
    const grid = document.getElementById('courier-providers-grid');
    if (!grid) return;
    const p = cfg.providers;
    const cards = [
      {
        id: 'steadfast',
        title: 'Steadfast Courier (Packzy API)',
        badge: 'BD #1 Popular',
        color: '#00b795',
        desc: 'Official Steadfast Packzy REST API v1 — Auto create_order, live tracking status & instant balance check.',
        fields: [
          { k: 'apiKey', label: 'Api-Key (from portal.packzy.com)', type: 'text', placeholder: 'Paste Steadfast Api-Key' },
          { k: 'secretKey', label: 'Secret-Key', type: 'password', placeholder: 'Paste Steadfast Secret-Key' },
          { k: 'baseUrl', label: 'API Base URL', type: 'text', placeholder: 'https://portal.packzy.com/api/v1' }
        ]
      },
      {
        id: 'pathao',
        title: 'Pathao Courier (Merchant API)',
        badge: 'Nationwide BD',
        color: '#e83338',
        desc: 'Official Pathao Aladdin v1 OAuth API — Auto parcel booking & live consignment status sync.',
        fields: [
          { k: 'clientId', label: 'Client ID', type: 'text', placeholder: 'Pathao Client ID' },
          { k: 'clientSecret', label: 'Client Secret', type: 'password', placeholder: 'Pathao Client Secret' },
          { k: 'username', label: 'Merchant Email / Username', type: 'text', placeholder: 'merchant@email.com' },
          { k: 'password', label: 'Merchant Password', type: 'password', placeholder: 'Pathao Password' },
          { k: 'storeId', label: 'Pickup Store ID (number)', type: 'text', placeholder: 'e.g. 123456' }
        ]
      },
      {
        id: 'redx',
        title: 'RedX Logistics (Open API)',
        badge: 'Fast Dhaka & BD',
        color: '#eb2027',
        desc: 'Official RedX Open API — Auto parcel creation with JWT API-ACCESS-TOKEN & live tracking events.',
        fields: [
          { k: 'accessToken', label: 'API Access Token (JWT)', type: 'password', placeholder: 'Paste RedX JWT Token' },
          { k: 'pickupStoreId', label: 'Pickup Store ID (optional)', type: 'text', placeholder: 'e.g. 45123' },
          { k: 'defaultAreaId', label: 'Default Delivery Area ID', type: 'text', placeholder: '1' }
        ]
      },
      {
        id: 'webhook',
        title: 'Custom Courier / Webhook URL',
        badge: 'Any Courier / n8n',
        color: '#450e22',
        desc: 'Send automatic JSON order payload on every new order to Paperfly, eCourier, Sundarban, Zapier, or Make.com.',
        fields: [
          { k: 'webhookUrl', label: 'POST Webhook Endpoint URL', type: 'url', placeholder: 'https://your-courier-or-webhook.com/order' },
          { k: 'authHeader', label: 'Authorization Header (optional)', type: 'password', placeholder: 'Bearer your-token' }
        ]
      }
    ];

    grid.innerHTML = cards.map((card) => {
      const data = p[card.id] || {};
      const isDefault = cfg.defaultProvider === card.id;
      return `
        <div class="bg-white rounded-2xl border ${isDefault ? 'border-burgundy ring-1 ring-burgundy/20' : 'border-[#ebe4e6]'} shadow-sm overflow-hidden flex flex-col">
          <div class="px-5 py-4 border-b border-[#f0e9eb] flex items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${card.color}"></span>
                <h4 class="font-semibold text-[15px] text-[#111111]">${card.title}</h4>
                <span class="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-blush text-burgundy">${card.badge}</span>
                ${isDefault ? '<span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-burgundy text-peach">Default Auto</span>' : ''}
              </div>
              <p class="text-[12px] text-rose mt-1">${card.desc}</p>
            </div>
            <label class="inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 cursor-pointer">
              <input id="cp-en-${card.id}" type="checkbox" ${data.enabled ? 'checked' : ''} class="w-4 h-4 accent-burgundy" />
              <span>Enable</span>
            </label>
          </div>
          <div class="p-5 space-y-3 text-[12.5px] flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11.5px] font-semibold text-burgundy">Environment Mode</span>
              <select id="cp-mode-${card.id}" class="h-8 px-3 rounded-lg border border-[#ddd3d6] bg-blush/50 text-[12px] font-semibold">
                <option value="sandbox" ${data.mode === 'sandbox' ? 'selected' : ''}>🧪 Sandbox / Test Auto-Booking</option>
                <option value="live" ${data.mode === 'live' ? 'selected' : ''}>🟢 Live Production API</option>
              </select>
            </div>
            ${card.fields.map((f) => `
              <div>
                <label class="block text-[11px] font-semibold text-[#444] mb-1">${f.label}</label>
                <input id="cp-${card.id}-${f.k}" type="${f.type}" value="${String(data[f.k] || '').replace(/"/g, '&quot;')}" placeholder="${f.placeholder}" class="w-full h-9 px-3 rounded-lg border border-[#ddd3d6] font-mono text-[12px]" />
              </div>
            `).join('')}
          </div>
          <div class="px-5 py-3.5 bg-blush/40 border-t border-[#f0e9eb] flex items-center justify-between gap-2">
            <button type="button" onclick="AdminApp.testCourierProvider('${card.id}')" class="px-3.5 py-1.5 rounded-full bg-white border border-[#ddd3d6] hover:border-burgundy text-[12px] font-medium transition">⚡ Test Connection</button>
            <button type="button" onclick="AdminApp.saveCourierProvider('${card.id}')" class="px-5 py-1.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-peach text-[12px] font-semibold transition">Save ${card.id.toUpperCase()} API</button>
          </div>
        </div>
      `;
    }).join('');
  }

  async function saveCourierRules(e) {
    e.preventDefault();
    try {
      await api('/api/admin/couriers/config', {
        method: 'PUT',
        body: JSON.stringify({
          autoSendEnabled: document.getElementById('cr-auto-enabled').checked,
          defaultProvider: document.getElementById('cr-default-provider').value,
          autoTrigger: document.getElementById('cr-auto-trigger').value
        })
      });
      toast('Courier Auto-Dispatch rules saved!');
      await loadCouriers();
    } catch (err) { toast(err.message, true); }
  }

  async function saveCourierProvider(providerId) {
    const fieldMap = {
      steadfast: ['apiKey', 'secretKey', 'baseUrl'],
      pathao: ['clientId', 'clientSecret', 'username', 'password', 'storeId'],
      redx: ['accessToken', 'pickupStoreId', 'defaultAreaId'],
      webhook: ['webhookUrl', 'authHeader']
    };
    const payload = {
      enabled: document.getElementById(`cp-en-${providerId}`)?.checked || false,
      mode: document.getElementById(`cp-mode-${providerId}`)?.value || 'sandbox'
    };
    for (const k of fieldMap[providerId] || []) {
      payload[k] = (document.getElementById(`cp-${providerId}-${k}`)?.value || '').trim();
    }
    try {
      await api('/api/admin/couriers/config', {
        method: 'PUT',
        body: JSON.stringify({ providers: { [providerId]: payload } })
      });
      toast(`${providerId.toUpperCase()} Courier API configuration saved!`);
      await loadCouriers();
    } catch (err) { toast(err.message, true); }
  }

  async function testCourierProvider(providerId) {
    try {
      await saveCourierProvider(providerId);
      const res = await api('/api/admin/couriers/test', { method: 'POST', body: JSON.stringify({ providerId }) });
      toast(res.message || 'Courier API verified!');
    } catch (err) { toast(err.message, true); }
  }

  async function dispatchOrderCourier(orderRef, providerId = null, reopenDetail = false) {
    try {
      const res = await api('/api/admin/couriers/dispatch', {
        method: 'POST',
        body: JSON.stringify({ orderRef, providerId })
      });
      const d = res.dispatch || {};
      if (res.ok) {
        toast(`Order ${orderRef} booked with ${d.courierName}! Tracking: ${d.trackingCode}`);
      } else {
        toast(`Dispatch failed: ${d.dispatchError || 'Check API keys'}`, true);
      }
      if (state.view === 'couriers') await loadCouriers();
      else await loadOrders();
      if (reopenDetail) await openOrderDetail(orderRef);
    } catch (err) { toast(err.message, true); }
  }

  async function syncCourierStatus(orderRef, reopenDetail = false) {
    try {
      const res = await api('/api/admin/couriers/sync', { method: 'POST', body: JSON.stringify({ orderRef }) });
      toast(`${orderRef} Live Status: ${String(res.liveStatus || '').toUpperCase()} (${res.liveSource})`);
      if (state.view === 'couriers') await loadCouriers();
      else await loadOrders();
      if (reopenDetail) await openOrderDetail(orderRef);
    } catch (err) { toast(err.message, true); }
  }

  async function adminTrackCourier(e) {
    if (e) e.preventDefault();
    const q = (document.getElementById('admin-track-query')?.value || '').trim();
    const out = document.getElementById('admin-track-results');
    if (!q || !out) return;
    out.innerHTML = '<p class="text-[13px] text-rose">Searching live orders &amp; courier tracking...</p>';
    try {
      const data = await api(`/api/admin/couriers/track?q=${encodeURIComponent(q)}`);
      const list = data.orders || [];
      if (!list.length) {
        out.innerHTML = `<div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">No order or tracking code found for "<strong>${q}</strong>".</div>`;
        return;
      }
      const steps = ['Placed', 'Confirmed', 'Packed', 'In Courier', 'Delivered'];
      out.innerHTML = list.map((o) => {
        const sMap = { Pending: 0, Confirmed: 1, Processing: 2, Shipped: 3, Delivered: 4 };
        const idx = sMap[o.orderStatus] ?? 0;
        const bar = steps.map((lbl, i) => `
          <div class="flex-1 flex flex-col items-center text-center">
            <div class="w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-bold ${i <= idx ? 'bg-forest text-white' : 'bg-[#e8dfe2] text-rose'}">${i <= idx ? '✓' : i + 1}</div>
            <span class="text-[10px] mt-1 font-medium ${i <= idx ? 'text-burgundy' : 'text-rose'}">${lbl}</span>
          </div>
        `).join('');
        return `
          <div class="p-4 rounded-xl border border-[#e7dce0] bg-blush/40 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="font-mono font-bold text-burgundy text-[15px]">${o.orderRef}</span>
                <span class="ml-2 text-[13px] font-medium text-[#111111]">${o.customerName} (${o.phone})</span>
                <span class="ml-2">${dispatchBadge(o)}</span>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button onclick="AdminApp.dispatchOrderCourier('${o.orderRef}')" class="px-3 py-1 rounded-full bg-burgundy text-peach text-[11.5px] font-semibold">🚀 Send Courier</button>
                ${o.trackingCode ? `<button onclick="AdminApp.syncCourierStatus('${o.orderRef}')" class="px-3 py-1 rounded-full bg-white border border-burgundy/30 text-burgundy text-[11.5px] font-semibold">🔄 Sync Live Status</button>` : ''}
                <button onclick="AdminApp.sendTrackingWhatsApp('${o.orderRef}')" class="px-3 py-1 rounded-full bg-[#25D366] text-white text-[11.5px] font-semibold">📲 WhatsApp</button>
              </div>
            </div>
            <div class="grid grid-cols-5 gap-1 pt-1">${bar}</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px] bg-white p-3 rounded-lg border border-[#efe7e9]">
              <div><span class="text-rose block text-[10.5px] uppercase font-mono">Courier &amp; Tracking</span><strong class="text-burgundy">${o.courierName || 'Not Assigned'}</strong><div class="font-mono">${o.trackingCode || '—'}</div></div>
              <div><span class="text-rose block text-[10.5px] uppercase font-mono">Live Courier Status</span><strong class="text-forest uppercase">${o.courierStatus || o.orderStatus}</strong><div class="text-[11px] text-rose">${o.courierNote || '—'}</div></div>
              <div><span class="text-rose block text-[10.5px] uppercase font-mono">Delivery Address &amp; COD</span><strong>${o.district}</strong> · ${bdt(o.total)}<div class="text-[11px] text-rose truncate">${o.address}</div></div>
            </div>
            ${o.trackingUrl ? `<a href="${o.trackingUrl}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-[12px] font-semibold text-burgundy hover:underline">Open Live Tracking on ${o.courierName} Portal ↗</a>` : ''}
          </div>
        `;
      }).join('');
    } catch (err) {
      out.innerHTML = `<div class="p-3 rounded-xl bg-red-50 text-red-700 text-[12.5px]">${err.message}</div>`;
    }
  }

  /* ---------------- 2C. Invoice System (Auto + Manual + PDF & Print) ---------------- */
  async function loadInvoices() {
    const data = await api('/api/admin/invoices');
    state.invoices = data.invoices || [];
    state.nextManualInvoiceNo = data.nextManualInvoiceNo || 'INV-M-0001';
    const st = data.stats || { totalCount: 0, autoCount: 0, manualCount: 0, totalBilled: 0, totalPaid: 0, totalDue: 0 };

    const strip = document.getElementById('invoice-stats-strip');
    if (strip) {
      strip.innerHTML = `
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Total Invoices</p>
          <p class="font-serif text-[26px] text-burgundy mt-0.5">${st.totalCount}</p>
          <p class="text-[11px] text-rose">${st.autoCount} Auto Orders · ${st.manualCount} Manual</p>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Total Billed Amount</p>
          <p class="font-serif text-[26px] text-[#111111] mt-0.5">${bdt(st.totalBilled)}</p>
          <p class="text-[11px] text-rose">Excluding cancelled</p>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Collected / Paid</p>
          <p class="font-serif text-[26px] text-emerald-700 mt-0.5">${bdt(st.totalPaid)}</p>
          <p class="text-[11px] text-forest">Verified payments</p>
        </div>
        <div class="bg-white rounded-2xl p-4 border border-[#ebe4e6] shadow-sm">
          <p class="text-[11.5px] text-rose font-medium">Balance Due / COD</p>
          <p class="font-serif text-[26px] text-amber-700 mt-0.5">${bdt(st.totalDue)}</p>
          <p class="text-[11px] text-rose">To collect on delivery</p>
        </div>
      `;
    }
    renderInvoicesTable();
    if (window.lucide) lucide.createIcons();
  }

  function invoicePayBadge(status) {
    if (status === 'paid') return '<span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase bg-emerald-100 text-emerald-800">PAID</span>';
    if (status === 'partial') return '<span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase bg-blue-100 text-blue-800">PARTIAL</span>';
    return '<span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase bg-amber-100 text-amber-800">UNPAID / COD</span>';
  }

  function renderInvoicesTable() {
    const tbody = document.getElementById('invoices-tbody');
    if (!tbody) return;
    const q = (document.getElementById('invoice-search')?.value || '').trim().toLowerCase();
    const typeF = document.getElementById('invoice-type-filter')?.value || '';
    const payF = document.getElementById('invoice-pay-filter')?.value || '';

    const filtered = (state.invoices || []).filter((inv) => {
      if (typeF && inv.type !== typeF) return false;
      if (payF && inv.paymentStatus !== payF) return false;
      if (q) {
        const hay = `${inv.invoiceNo} ${inv.orderRef || ''} ${inv.customerName} ${inv.phone} ${inv.trackingCode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    tbody.innerHTML = filtered.map((inv) => `
      <tr class="hover:bg-blush/35">
        <td class="px-4 py-3 whitespace-nowrap">
          <button onclick="AdminApp.openInvoicePreview('${inv.id}')" class="font-mono font-bold text-burgundy hover:underline">${inv.invoiceNo}</button>
          <div class="text-[11px] text-rose">${inv.issueDate || (inv.createdAt || '').slice(0, 10)}${inv.orderRef ? ` · Ref ${inv.orderRef}` : ''}</div>
        </td>
        <td class="px-4 py-3 whitespace-nowrap">
          ${inv.type === 'auto'
            ? '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">⚡ Auto Order</span>'
            : '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">✍️ Manual</span>'}
        </td>
        <td class="px-4 py-3">
          <div class="font-medium text-[#111111]">${inv.customerName}</div>
          <div class="text-[11.5px] text-rose">${inv.phone || '—'} · ${(inv.items || []).length} item(s)</div>
        </td>
        <td class="px-4 py-3 whitespace-nowrap">
          <div class="flex items-center gap-1.5">${invoicePayBadge(inv.paymentStatus)} <span class="text-[11.5px] text-rose uppercase font-mono">${inv.paymentMethod || 'COD'}</span></div>
          ${inv.trackingCode ? `<div class="text-[11px] text-burgundy font-mono mt-0.5">🚚 ${inv.trackingCode}</div>` : ''}
        </td>
        <td class="px-4 py-3 text-right whitespace-nowrap">
          <div class="font-semibold text-[#111111]">${bdt(inv.total)}</div>
          ${inv.balanceDue > 0 ? `<div class="text-[11px] text-amber-700 font-medium">Due: ${bdt(inv.balanceDue)}</div>` : '<div class="text-[11px] text-emerald-700">Settled</div>'}
        </td>
        <td class="px-4 py-3 text-right whitespace-nowrap">
          <div class="inline-flex flex-wrap justify-end gap-1.5">
            <button onclick="AdminApp.openInvoicePreview('${inv.id}')" class="px-2.5 py-1 rounded-full bg-blush hover:bg-burgundy hover:text-white text-[11px] font-medium text-burgundy transition">👁 View</button>
            <button onclick="AdminApp.openInvoicePreview('${inv.id}', 'pdf')" class="px-2.5 py-1 rounded-full bg-gold/25 hover:bg-gold text-[11px] font-bold text-wpdark transition">⬇ PDF</button>
            <button onclick="AdminApp.openInvoicePreview('${inv.id}', 'print')" class="px-2.5 py-1 rounded-full bg-[#111111] hover:bg-burgundy text-white text-[11px] font-medium transition">🖨 Print</button>
            ${inv.type === 'manual' ? `
              <button onclick="AdminApp.openInvoiceBuilder('${inv.id}')" class="px-2 py-1 rounded-full border border-[#ddd3d6] hover:border-burgundy text-[11px] font-medium">Edit</button>
              <button onclick="AdminApp.deleteManualInvoice('${inv.id}', '${inv.invoiceNo}')" class="px-2 py-1 rounded-full text-red-700 hover:bg-red-50 text-[11px]">Del</button>
            ` : ''}
          </div>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="p-8 text-center text-rose">No invoices match your filter.</td></tr>';
  }

  async function openInvoiceBuilder(editId = null) {
    // Load store products for quick-pick dropdown if not cached yet
    if (!state.products || !state.products.length) {
      try {
        const pr = await api('/api/admin/products');
        state.products = pr.products || [];
      } catch {}
    }
    const picker = document.getElementById('inv-product-picker');
    if (picker) {
      picker.innerHTML = '<option value="">+ Quick-pick store product...</option>' +
        (state.products || []).map((p) => `<option value="${p.id}">${p.shortName || p.name} (${bdt(p.minPrice)})</option>`).join('');
    }

    const today = new Date().toISOString().slice(0, 10);
    const existing = editId ? (state.invoices || []).find((x) => x.id === editId && x.type === 'manual') : null;
    document.getElementById('inv-edit-id').value = existing ? existing.id : '';
    document.getElementById('inv-builder-title').textContent = existing ? `Edit Invoice ${existing.invoiceNo}` : 'Create Manual Invoice';
    document.getElementById('inv-no').value = existing ? existing.invoiceNo : (state.nextManualInvoiceNo || 'INV-M-0001');
    document.getElementById('inv-issue-date').value = existing ? (existing.issueDate || today) : today;
    document.getElementById('inv-due-date').value = existing ? (existing.dueDate || today) : today;
    document.getElementById('inv-cust-name').value = existing ? existing.customerName : '';
    document.getElementById('inv-cust-phone').value = existing ? existing.phone : '';
    document.getElementById('inv-cust-email').value = existing ? existing.email : '';
    document.getElementById('inv-cust-district').value = existing ? existing.district : 'Dhaka Metro';
    document.getElementById('inv-cust-address').value = existing ? existing.address : '';
    document.getElementById('inv-discount').value = existing ? Number(existing.discount || 0) : 0;
    document.getElementById('inv-delivery').value = existing ? Number(existing.deliveryFee || 0) : 70;
    document.getElementById('inv-advance').value = existing ? Number(existing.advancePaid || 0) : 0;
    document.getElementById('inv-pay-method').value = existing ? (existing.paymentMethod || 'Cash on Delivery') : 'Cash on Delivery';
    document.getElementById('inv-pay-status').value = existing ? (existing.paymentStatus || 'unpaid') : 'unpaid';
    document.getElementById('inv-trx').value = existing ? (existing.transactionId || '') : '';
    document.getElementById('inv-courier').value = existing ? (existing.courierName || '') : '';
    document.getElementById('inv-tracking').value = existing ? (existing.trackingCode || '') : '';
    document.getElementById('inv-notes').value = existing ? (existing.notes || '') : 'Thank you for shopping with Mat Mohol BD! Check product upon delivery.';

    const tbody = document.getElementById('inv-items-tbody');
    tbody.innerHTML = '';
    if (existing && existing.items && existing.items.length) {
      existing.items.forEach((it) => addInvoiceItemRow(it.name, it.size, it.qty, it.unitPrice));
    } else {
      addInvoiceItemRow('', '', 1, 0);
    }
    recalcInvoiceBuilder();
    openModal('invoice-builder-modal');
    if (window.lucide) lucide.createIcons();
  }

  function addInvoiceItemRow(name = '', size = '', qty = 1, unitPrice = 0) {
    const tbody = document.getElementById('inv-items-tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.className = 'inv-item-row';
    tr.innerHTML = `
      <td class="px-2 py-2"><input type="text" class="inv-it-name w-full h-8 px-2.5 rounded border border-[#ddd3d6]" value="${String(name).replace(/"/g, '&quot;')}" placeholder="Product or item name" /></td>
      <td class="px-2 py-2"><input type="text" class="inv-it-size w-full h-8 px-2 rounded border border-[#ddd3d6]" value="${String(size).replace(/"/g, '&quot;')}" placeholder="e.g. 80×140cm" /></td>
      <td class="px-2 py-2"><input type="number" min="1" class="inv-it-qty w-full h-8 px-2 rounded border border-[#ddd3d6] text-center" value="${Number(qty || 1)}" oninput="AdminApp.recalcInvoiceBuilder()" /></td>
      <td class="px-2 py-2"><input type="number" min="0" class="inv-it-price w-full h-8 px-2 rounded border border-[#ddd3d6] text-right font-mono" value="${Number(unitPrice || 0)}" oninput="AdminApp.recalcInvoiceBuilder()" /></td>
      <td class="px-3 py-2 text-right font-semibold font-mono inv-it-line">৳0</td>
      <td class="px-1 py-2 text-center"><button type="button" onclick="this.closest('tr').remove(); AdminApp.recalcInvoiceBuilder();" class="text-red-600 hover:bg-red-50 w-7 h-7 rounded-full">✕</button></td>
    `;
    tbody.appendChild(tr);
    recalcInvoiceBuilder();
  }

  function addProductToInvoice() {
    const sel = document.getElementById('inv-product-picker');
    const pid = sel?.value;
    if (!pid) return;
    const p = (state.products || []).find((x) => x.id === pid);
    if (!p) return;
    const firstSize = (p.sizes && p.sizes[0]) || {};
    // Remove empty placeholder first row if untouched
    const rows = document.querySelectorAll('#inv-items-tbody .inv-item-row');
    if (rows.length === 1 && !rows[0].querySelector('.inv-it-name').value.trim()) {
      rows[0].remove();
    }
    addInvoiceItemRow(p.shortName || p.name, firstSize.label || '', 1, Number(firstSize.price || p.minPrice || 0));
    sel.value = '';
  }

  function recalcInvoiceBuilder() {
    let subtotal = 0;
    document.querySelectorAll('#inv-items-tbody .inv-item-row').forEach((tr) => {
      const qty = Math.max(1, Number(tr.querySelector('.inv-it-qty')?.value || 1));
      const price = Math.max(0, Number(tr.querySelector('.inv-it-price')?.value || 0));
      const line = qty * price;
      subtotal += line;
      const cell = tr.querySelector('.inv-it-line');
      if (cell) cell.textContent = bdt(line);
    });
    const discount = Math.max(0, Number(document.getElementById('inv-discount')?.value || 0));
    const delivery = Math.max(0, Number(document.getElementById('inv-delivery')?.value || 0));
    const total = Math.max(0, subtotal - discount + delivery);
    const payStatus = document.getElementById('inv-pay-status')?.value || 'unpaid';
    const advEl = document.getElementById('inv-advance');
    let advance = Math.max(0, Number(advEl?.value || 0));
    if (payStatus === 'paid') {
      advance = total;
      if (advEl) advEl.value = total;
    } else if (payStatus === 'unpaid') {
      advance = 0;
      if (advEl) advEl.value = 0;
    }
    const due = Math.max(0, total - advance);
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = bdt(v); };
    set('inv-calc-subtotal', subtotal);
    set('inv-calc-total', total);
    set('inv-calc-due', due);
  }

  async function saveManualInvoice(openAfter = false) {
    const editId = document.getElementById('inv-edit-id').value.trim();
    const customerName = document.getElementById('inv-cust-name').value.trim();
    if (!customerName) { toast('Customer name is required.', true); return; }
    const items = [];
    document.querySelectorAll('#inv-items-tbody .inv-item-row').forEach((tr) => {
      const name = tr.querySelector('.inv-it-name')?.value.trim() || '';
      if (!name) return;
      items.push({
        name,
        size: tr.querySelector('.inv-it-size')?.value.trim() || '',
        qty: Math.max(1, Number(tr.querySelector('.inv-it-qty')?.value || 1)),
        unitPrice: Math.max(0, Number(tr.querySelector('.inv-it-price')?.value || 0))
      });
    });
    if (!items.length) { toast('Add at least one invoice item.', true); return; }

    const payload = {
      invoiceNo: document.getElementById('inv-no').value.trim(),
      issueDate: document.getElementById('inv-issue-date').value,
      dueDate: document.getElementById('inv-due-date').value,
      customerName,
      phone: document.getElementById('inv-cust-phone').value.trim(),
      email: document.getElementById('inv-cust-email').value.trim(),
      district: document.getElementById('inv-cust-district').value.trim(),
      address: document.getElementById('inv-cust-address').value.trim(),
      items,
      discount: Number(document.getElementById('inv-discount').value || 0),
      deliveryFee: Number(document.getElementById('inv-delivery').value || 0),
      advancePaid: Number(document.getElementById('inv-advance').value || 0),
      paymentMethod: document.getElementById('inv-pay-method').value,
      paymentStatus: document.getElementById('inv-pay-status').value,
      transactionId: document.getElementById('inv-trx').value.trim(),
      courierName: document.getElementById('inv-courier').value.trim(),
      trackingCode: document.getElementById('inv-tracking').value.trim(),
      notes: document.getElementById('inv-notes').value.trim()
    };

    try {
      const res = editId
        ? await api(`/api/admin/invoices/${encodeURIComponent(editId)}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api('/api/admin/invoices', { method: 'POST', body: JSON.stringify(payload) });
      toast(editId ? `Invoice ${res.invoice.invoiceNo} updated!` : `Manual Invoice ${res.invoice.invoiceNo} created!`);
      closeModal('invoice-builder-modal');
      await loadInvoices();
      if (openAfter && res.invoice) {
        openInvoicePreview(res.invoice.id);
      }
    } catch (err) {
      toast(err.message, true);
    }
  }

  async function deleteManualInvoice(id, invNo) {
    if (!confirm(`Delete manual invoice ${invNo} permanently?`)) return;
    try {
      await api(`/api/admin/invoices/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast(`Invoice ${invNo} deleted`);
      await loadInvoices();
    } catch (err) { toast(err.message, true); }
  }

  async function openOrderInvoice(orderRef, autoAction = null) {
    if (!state.invoices || !state.invoices.length) {
      try { const d = await api('/api/admin/invoices'); state.invoices = d.invoices || []; } catch {}
    }
    let inv = (state.invoices || []).find((x) => x.id === `auto-${orderRef}` || x.orderRef === orderRef);
    if (!inv) {
      const o = (state.orders || []).find((x) => x.orderRef === orderRef);
      if (!o) { toast('Order invoice not found.', true); return; }
      const paid = o.paymentStatus === 'paid';
      inv = {
        id: `auto-${o.orderRef}`,
        invoiceNo: String(o.orderRef || '').replace(/^MM-/, 'INV-'),
        type: 'auto',
        orderRef: o.orderRef,
        issueDate: String(o.createdAt || '').slice(0, 10),
        customerName: o.customerName,
        phone: o.phone,
        email: o.email,
        address: o.address,
        district: o.district,
        items: (o.items || []).map((i) => ({ name: i.name, size: i.size || '', qty: Number(i.qty || 1), unitPrice: Number(i.priceBdt || i.unitPrice || 0) })),
        subtotal: Number(o.subtotal || 0),
        discount: Number(o.discount || 0),
        promoCode: o.promoCode || '',
        deliveryFee: Number(o.deliveryFee || 0),
        total: Number(o.total || 0),
        advancePaid: paid ? Number(o.total || 0) : 0,
        balanceDue: paid ? 0 : Number(o.total || 0),
        paymentMethod: String(o.paymentMethod || 'COD').toUpperCase(),
        paymentStatus: paid ? 'paid' : 'unpaid',
        transactionId: o.transactionId || '',
        courierName: o.courierName || '',
        trackingCode: o.trackingCode || '',
        notes: o.notes || 'Thank you for shopping with Mat Mohol BD!'
      };
    }
    closeModal('order-detail-modal');
    openInvoicePreview(inv, autoAction);
  }

  function numberToWordsBDT(num) {
    const n = Math.round(Number(num || 0));
    if (!n) return 'Zero Taka Only';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = (v) => v < 20 ? ones[v] : (tens[Math.floor(v / 10)] + (v % 10 ? ' ' + ones[v % 10] : ''));
    const three = (v) => (v >= 100 ? ones[Math.floor(v / 100)] + ' Hundred' + (v % 100 ? ' ' : '') : '') + (v % 100 ? two(v % 100) : '');
    let out = '';
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    if (crore) out += two(crore) + ' Crore ';
    if (lakh) out += two(lakh) + ' Lakh ';
    if (thousand) out += two(thousand) + ' Thousand ';
    if (rest) out += three(rest);
    return 'Taka ' + out.trim() + ' Only';
  }

  function escHtml(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildInvoiceSheetMarkup(inv) {
    const isPaid = inv.paymentStatus === 'paid';
    const isPartial = inv.paymentStatus === 'partial';
    const stampText = isPaid ? 'PAID IN FULL' : isPartial ? 'PARTIAL PAID' : 'CASH ON DELIVERY';
    const stampBorder = isPaid ? '#059669' : isPartial ? '#2563eb' : '#450e22';
    const stampBg = isPaid ? '#ecfdf5' : isPartial ? '#eff6ff' : '#fdf2f5';
    const stampColor = isPaid ? '#047857' : isPartial ? '#1d4ed8' : '#450e22';
    const logoUrl = `${window.location.origin}/assets/logo-circle.png`;
    const issueDate = inv.issueDate || String(inv.createdAt || '').slice(0, 10);
    const dueDate = inv.dueDate || issueDate;
    const addr = [inv.address, inv.district].filter(Boolean).join(', ') || 'Dhaka, Bangladesh';
    const itemsRows = (inv.items || []).map((it, idx) => {
      const qty = Math.max(1, Number(it.qty || 1));
      const price = Number(it.unitPrice || 0);
      const amt = qty * price;
      const bg = idx % 2 === 1 ? '#faf7f8' : '#ffffff';
      return `
        <tr style="background:${bg}; border-bottom:1px solid #eee6e8;">
          <td style="padding:10px 12px; color:#8c5b6a; font-family:'Spline Sans Mono',monospace; font-size:12px;">${String(idx + 1).padStart(2, '0')}</td>
          <td style="padding:10px 12px;">
            <div style="font-weight:600; color:#181415; font-size:13px;">${escHtml(it.name)}</div>
            ${it.size ? `<div style="font-size:11px; color:#77686d; margin-top:2px;">Size / Spec: ${escHtml(it.size)}</div>` : ''}
          </td>
          <td style="padding:10px 12px; text-align:center; font-weight:600; font-size:12.5px;">${qty}</td>
          <td style="padding:10px 12px; text-align:right; font-family:'Spline Sans Mono',monospace; font-size:12.5px; color:#333;">${bdt(price)}</td>
          <td style="padding:10px 12px; text-align:right; font-family:'Spline Sans Mono',monospace; font-weight:700; font-size:12.5px; color:#181415;">${bdt(amt)}</td>
        </tr>
      `;
    }).join('');

    return `
      <div style="font-family:'Work Sans',Arial,sans-serif; color:#1c191a; background:#ffffff; line-height:1.45;">
        <!-- Top Burgundy & Gold Executive Accent -->
        <div style="height:7px; background:linear-gradient(90deg,#450e22 0%,#7a2845 65%,#c9a96e 100%); border-radius:4px; margin-bottom:22px;"></div>

        <!-- Brand & Invoice Title Header -->
        <table style="width:100%; border-collapse:collapse; margin-bottom:20px; border-bottom:1.5px solid #ece3e6;">
          <tr>
            <td style="vertical-align:top; padding-bottom:18px;">
              <table style="border-collapse:collapse;">
                <tr>
                  <td style="vertical-align:top; padding-right:14px;">
                    <img src="${logoUrl}" alt="Mat Mohol BD" style="width:62px; height:62px; border-radius:50%; object-fit:contain; border:1.5px solid #e7dce0; background:#fdf8ef;" />
                  </td>
                  <td style="vertical-align:top;">
                    <div style="font-family:'DM Serif Text',Georgia,serif; font-size:28px; color:#450e22; line-height:1.05; letter-spacing:-0.01em;">Mat Mohol BD</div>
                    <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.18em; color:#8c5b6a; margin-top:4px;">Your Home, Our Care &middot; Premium Rugs &amp; Mats</div>
                    <div style="font-size:11.5px; color:#4b4346; margin-top:8px; line-height:1.5;">
                      RH Home Center, Farmgate, Green Road, Dhaka-1205, Bangladesh<br />
                      Hotline / WhatsApp: <strong style="color:#1c191a;">01406-188995</strong> &nbsp;|&nbsp; Web: <strong style="color:#1c191a;">matmoholbd.com</strong>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
            <td style="vertical-align:top; text-align:right; padding-bottom:18px; width:230px;">
              <div style="font-family:'Spline Sans Mono',monospace; font-size:10px; text-transform:uppercase; letter-spacing:0.2em; color:#8c5b6a;">Sales Invoice</div>
              <div style="font-family:'Spline Sans Mono',monospace; font-size:23px; font-weight:700; color:#450e22; margin-top:2px;">${escHtml(inv.invoiceNo)}</div>
              <div style="font-size:11.5px; color:#4b4346; margin-top:6px; line-height:1.55;">
                Invoice Date: <strong style="color:#181415;">${escHtml(issueDate)}</strong><br />
                ${dueDate && dueDate !== issueDate ? `Delivery Date: <strong style="color:#181415;">${escHtml(dueDate)}</strong><br />` : ''}
                ${inv.orderRef ? `Order Ref: <strong style="font-family:'Spline Sans Mono',monospace; color:#181415;">${escHtml(inv.orderRef)}</strong>` : ''}
              </div>
              <div style="margin-top:9px;">
                <span style="display:inline-block; padding:4px 11px; border:1.5px solid ${stampBorder}; background:${stampBg}; color:${stampColor}; border-radius:4px; font-family:'Spline Sans Mono',monospace; font-size:10.5px; font-weight:700; letter-spacing:0.08em;">${stampText}</span>
              </div>
            </td>
          </tr>
        </table>

        <!-- Billing & Dispatch Boxes -->
        <table style="width:100%; border-collapse:separate; border-spacing:0; margin-bottom:22px;">
          <tr>
            <td style="width:49%; vertical-align:top; background:#faf7f8; border:1px solid #eee5e8; border-radius:10px; padding:13px 15px;">
              <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.16em; color:#8c5b6a; font-weight:700; margin-bottom:6px;">Billed &amp; Shipped To</div>
              <div style="font-size:15px; font-weight:700; color:#181415;">${escHtml(inv.customerName)}</div>
              ${inv.phone ? `<div style="font-size:12px; color:#333; margin-top:3px;">Phone: <strong>${escHtml(inv.phone)}</strong></div>` : ''}
              ${inv.email ? `<div style="font-size:11.5px; color:#555; margin-top:2px;">Email: ${escHtml(inv.email)}</div>` : ''}
              <div style="font-size:12px; color:#4b4346; margin-top:5px;">${escHtml(addr)}</div>
            </td>
            <td style="width:2%;"></td>
            <td style="width:49%; vertical-align:top; background:#faf7f8; border:1px solid #eee5e8; border-radius:10px; padding:13px 15px; font-size:12px; color:#333;">
              <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.16em; color:#8c5b6a; font-weight:700; margin-bottom:6px;">Payment &amp; Dispatch Details</div>
              <div style="margin-bottom:3px;">Payment Method: <strong style="text-transform:uppercase; color:#181415;">${escHtml(inv.paymentMethod || 'Cash on Delivery')}</strong></div>
              <div style="margin-bottom:3px;">Payment Status: <strong style="text-transform:uppercase; color:${stampColor};">${escHtml(inv.paymentStatus || 'unpaid')}</strong></div>
              ${inv.transactionId ? `<div style="margin-bottom:3px;">Transaction ID: <strong style="font-family:'Spline Sans Mono',monospace;">${escHtml(inv.transactionId)}</strong></div>` : ''}
              ${inv.courierName ? `<div style="margin-bottom:3px;">Courier Partner: <strong>${escHtml(inv.courierName)}</strong></div>` : ''}
              ${inv.trackingCode ? `<div>Tracking ID: <strong style="font-family:'Spline Sans Mono',monospace; color:#450e22;">${escHtml(inv.trackingCode)}</strong></div>` : ''}
            </td>
          </tr>
        </table>

        <!-- Itemized Products Table -->
        <table style="width:100%; border-collapse:collapse; margin-bottom:22px; border:1px solid #eee6e8;">
          <thead>
            <tr style="background:#450e22; color:#fbe9e4;">
              <th style="padding:10px 12px; text-align:left; font-family:'Spline Sans Mono',monospace; font-size:10.5px; text-transform:uppercase; letter-spacing:0.08em; width:42px;">#</th>
              <th style="padding:10px 12px; text-align:left; font-family:'Spline Sans Mono',monospace; font-size:10.5px; text-transform:uppercase; letter-spacing:0.08em;">Product Description</th>
              <th style="padding:10px 12px; text-align:center; font-family:'Spline Sans Mono',monospace; font-size:10.5px; text-transform:uppercase; letter-spacing:0.08em; width:58px;">Qty</th>
              <th style="padding:10px 12px; text-align:right; font-family:'Spline Sans Mono',monospace; font-size:10.5px; text-transform:uppercase; letter-spacing:0.08em; width:115px;">Unit Price</th>
              <th style="padding:10px 12px; text-align:right; font-family:'Spline Sans Mono',monospace; font-size:10.5px; text-transform:uppercase; letter-spacing:0.08em; width:125px;">Amount (BDT)</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>

        <!-- Summary & Amount in Words -->
        <table style="width:100%; border-collapse:collapse; margin-bottom:28px;">
          <tr>
            <td style="width:52%; vertical-align:top; padding-right:20px;">
              <div style="background:#faf7f8; border:1px solid #eee5e8; border-radius:9px; padding:11px 14px; margin-bottom:10px;">
                <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.14em; color:#8c5b6a; font-weight:700; margin-bottom:4px;">Amount in Words</div>
                <div style="font-size:12px; font-weight:600; color:#450e22;">${escHtml(numberToWordsBDT(inv.total))}</div>
              </div>
              <div style="background:#faf7f8; border:1px solid #eee5e8; border-radius:9px; padding:11px 14px;">
                <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.14em; color:#8c5b6a; font-weight:700; margin-bottom:4px;">Terms &amp; Notes</div>
                <div style="font-size:11.5px; color:#555;">${escHtml(inv.notes || 'Thank you for shopping with Mat Mohol BD! Please inspect your product upon delivery.')}</div>
              </div>
            </td>
            <td style="width:48%; vertical-align:top;">
              <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
                <tr>
                  <td style="padding:5px 0; color:#555;">Subtotal</td>
                  <td style="padding:5px 0; text-align:right; font-family:'Spline Sans Mono',monospace; font-weight:600;">${bdt(inv.subtotal)}</td>
                </tr>
                ${Number(inv.discount || 0) > 0 ? `
                <tr>
                  <td style="padding:5px 0; color:#047857;">Discount${inv.promoCode ? ` (${escHtml(inv.promoCode)})` : ''}</td>
                  <td style="padding:5px 0; text-align:right; font-family:'Spline Sans Mono',monospace; font-weight:600; color:#047857;">-${bdt(inv.discount)}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding:5px 0; color:#555;">Delivery Charge</td>
                  <td style="padding:5px 0; text-align:right; font-family:'Spline Sans Mono',monospace; font-weight:600;">${bdt(inv.deliveryFee || 0)}</td>
                </tr>
                <tr style="border-top:2px solid #450e22;">
                  <td style="padding:10px 0 6px; font-size:15.5px; font-weight:700; color:#450e22;">Grand Total</td>
                  <td style="padding:10px 0 6px; text-align:right; font-family:'Spline Sans Mono',monospace; font-size:16px; font-weight:700; color:#450e22;">${bdt(inv.total)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 0; color:#047857; font-size:12px;">Paid / Advance</td>
                  <td style="padding:4px 0; text-align:right; font-family:'Spline Sans Mono',monospace; font-weight:600; color:#047857; font-size:12px;">${bdt(inv.advancePaid || 0)}</td>
                </tr>
              </table>
              <div style="margin-top:8px; padding:10px 13px; background:#f7f2f2; border:1.5px solid #e4d4d9; border-radius:8px; display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:700; font-size:13px; color:#181415;">Balance Due (COD)</span>
                <span style="font-family:'Spline Sans Mono',monospace; font-weight:700; font-size:15px; color:#450e22;">${bdt(inv.balanceDue || 0)}</span>
              </div>
            </td>
          </tr>
        </table>

        <!-- Signatures & Executive Footer -->
        <table style="width:100%; border-collapse:collapse; margin-top:26px; padding-top:16px; border-top:1px solid #eee6e8;">
          <tr>
            <td style="width:33%; vertical-align:bottom; padding-top:22px;">
              <div style="border-bottom:1px solid #bbaab0; width:155px; margin-bottom:6px;"></div>
              <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.14em; color:#8c5b6a;">Customer Signature</div>
            </td>
            <td style="width:34%; text-align:center; vertical-align:bottom; padding-top:18px; font-size:10.5px; color:#77686d;">
              <strong style="color:#450e22;">Mat Mohol BD</strong><br />
              RH Home Center, Farmgate, Dhaka<br />
              01406-188995 &middot; matmoholbd.com
            </td>
            <td style="width:33%; text-align:right; vertical-align:bottom; padding-top:22px;">
              <div style="border-bottom:1px solid #bbaab0; width:165px; margin-left:auto; margin-bottom:6px;"></div>
              <div style="font-family:'Spline Sans Mono',monospace; font-size:9.5px; text-transform:uppercase; letter-spacing:0.14em; color:#8c5b6a;">Authorized Signature</div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  function buildStandalonePrintDoc(inv) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${escHtml(inv.invoiceNo)} — Mat Mohol BD</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Text&family=Spline+Sans+Mono:wght@400;600;700&family=Work+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; }
    .a4-page { width: 210mm; min-height: 297mm; padding: 13mm 15mm; margin: 0 auto; background: #ffffff; }
  </style>
</head>
<body>
  <div class="a4-page">${buildInvoiceSheetMarkup(inv)}</div>
</body>
</html>`;
  }

  function openInvoicePreview(invOrId, autoAction = null) {
    const inv = typeof invOrId === 'string'
      ? (state.invoices || []).find((x) => x.id === invOrId)
      : invOrId;
    if (!inv) { toast('Invoice not found.', true); return; }
    state.activeInvoice = inv;

    const barTitle = document.getElementById('inv-preview-bar-title');
    if (barTitle) barTitle.textContent = `${inv.invoiceNo} · ${inv.customerName}`;

    const sheet = document.getElementById('invoice-print-sheet');
    sheet.innerHTML = buildInvoiceSheetMarkup(inv);

    openModal('invoice-preview-modal');
    if (window.lucide) lucide.createIcons();

    if (autoAction === 'pdf') {
      setTimeout(() => downloadInvoicePdf(), 250);
    } else if (autoAction === 'print') {
      setTimeout(() => printInvoiceSheet(), 250);
    }
  }

  async function downloadInvoicePdf() {
    const inv = state.activeInvoice;
    const sheet = document.getElementById('invoice-print-sheet');
    if (!inv || !sheet) return;
    const btn = document.getElementById('inv-pdf-btn');
    const safeName = `Mat-Mohol-BD-${String(inv.invoiceNo || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
    if (typeof window.html2pdf === 'undefined') {
      toast('PDF library loading... opening clean print dialog instead.');
      printInvoiceSheet();
      return;
    }
    try {
      if (btn) { btn.disabled = true; btn.textContent = 'Generating PDF...'; }
      await window.html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: safeName,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff' },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        })
        .from(sheet)
        .save();
      toast(`Downloaded ${safeName}`);
    } catch (err) {
      toast('PDF export fallback: opening clean print dialog.', true);
      printInvoiceSheet();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="download" class="w-3.5 h-3.5"></i> Download PDF';
        if (window.lucide) lucide.createIcons();
      }
    }
  }

  function printInvoiceSheet() {
    const inv = state.activeInvoice;
    if (!inv) return;
    // Isolated hidden iframe print — guarantees ONLY the branded A4 invoice prints (zero admin dashboard UI ever leaks)
    const oldFrame = document.getElementById('mm-isolated-print-frame');
    if (oldFrame) oldFrame.remove();
    const iframe = document.createElement('iframe');
    iframe.id = 'mm-isolated-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(buildStandalonePrintDoc(inv));
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        window.print();
      }
      setTimeout(() => iframe.remove(), 3000);
    };

    const img = doc.querySelector('img');
    if (img && !img.complete) {
      img.onload = () => setTimeout(triggerPrint, 180);
      img.onerror = () => setTimeout(triggerPrint, 180);
      setTimeout(triggerPrint, 1200);
    } else {
      setTimeout(triggerPrint, 250);
    }
  }

  /* ---------------- 3. Products CRUD ---------------- */
  async function loadProducts() {
    const [pRes, cRes] = await Promise.all([api('/api/admin/products'), api('/api/admin/categories')]);
    state.products = pRes.products;
    state.categories = cRes.categories;

    const catFilter = document.getElementById('product-cat-filter');
    const curVal = catFilter.value;
    catFilter.innerHTML = `<option value="">All Categories (${state.categories.length})</option>` +
      state.categories.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');
    catFilter.value = curVal;

    renderProductsTable();
  }

  function renderProductsTable() {
    const q = (document.getElementById('product-search-input')?.value || '').toLowerCase();
    const cat = document.getElementById('product-cat-filter')?.value || '';
    const list = state.products.filter((p) => {
      if (cat && p.category !== cat) return false;
      if (q && !(`${p.name} ${p.category} ${p.id}`).toLowerCase().includes(q)) return false;
      return true;
    });

    document.getElementById('products-table-body').innerHTML = list.map((p) => `
      <tr class="hover:bg-blush/40">
        <td class="px-4 py-3">
          <div class="flex items-center gap-3">
            <img src="${p.imageUrl}" class="w-12 h-12 rounded-lg object-cover bg-blush shrink-0" />
            <div class="min-w-0">
              <p class="font-medium text-[#111111] truncate max-w-[280px]">${p.name}</p>
              <p class="text-[11px] text-rose font-mono">${p.id} ${p.badge ? `· ${p.badge}` : ''}</p>
            </div>
          </div>
        </td>
        <td class="px-4 py-3 whitespace-nowrap">${p.category}</td>
        <td class="px-4 py-3 font-semibold text-burgundy whitespace-nowrap">${bdt(p.minPrice)} – ${bdt(p.maxPrice)}</td>
        <td class="px-4 py-3 whitespace-nowrap">
          <span class="font-semibold ${p.stock <= 15 ? 'text-red-600' : 'text-forest'}">${p.stock} in stock</span>
        </td>
        <td class="px-4 py-3">${statusBadge(p.status)}</td>
        <td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
          <button onclick="AdminApp.openProductEditor('${p.id}')" class="px-3 py-1 rounded-full bg-blush hover:bg-burgundy hover:text-white text-[12px] font-medium transition">Edit</button>
          <button onclick="AdminApp.deleteProduct('${p.id}')" class="px-3 py-1 rounded-full text-red-700 hover:bg-red-50 text-[12px]">Delete</button>
        </td>
      </tr>
    `).join('');
  }

  async function openProductEditor(productId = null) {
    try {
      const cRes = await api('/api/admin/categories');
      if (cRes && Array.isArray(cRes.categories) && cRes.categories.length) {
        state.categories = cRes.categories;
      }
    } catch {}
    const catSelect = document.getElementById('pe-category');
    catSelect.innerHTML = state.categories.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');

    const p = productId ? state.products.find((x) => x.id === productId) : null;
    document.getElementById('prod-modal-title').textContent = p ? `Edit Product (${p.id})` : 'Add New Product';
    document.getElementById('pe-id').value = p ? p.id : '';
    document.getElementById('pe-name').value = p ? p.name : '';
    document.getElementById('pe-short').value = p ? p.shortName : '';
    const targetCat = p ? p.category : (state.categories[0]?.name || 'Door Mat');
    if (p && targetCat && !state.categories.some((c) => c.name === targetCat)) {
      catSelect.innerHTML += `<option value="${targetCat}">${targetCat}</option>`;
    }
    catSelect.value = targetCat;
    if (!catSelect.value && state.categories[0]) catSelect.value = state.categories[0].name;
    document.getElementById('pe-badge').value = p?.badge || '';
    document.getElementById('pe-stock').value = p ? p.stock : 50;
    document.getElementById('pe-status').value = p ? p.status : 'published';
    const gallery = Array.isArray(p?.gallery) ? p.gallery : [];
    const img1Url = (gallery[0]?.src) || (p ? p.imageUrl : 'assets/products/carpet-maroon-room.jpg');
    const img2Url = (gallery[1]?.src) || (p && p.roomImageUrl && p.roomImageUrl !== img1Url ? p.roomImageUrl : '');
    const img3Url = (gallery[2]?.src) || '';
    const vidUrl = p?.videoUrl || '';

    document.getElementById('pe-image').value = img1Url;
    document.getElementById('pe-img1-label').value = gallery[0]?.label || 'Living Room View';
    updateImagePreview('pe-image-preview', img1Url);

    document.getElementById('pe-image2').value = img2Url;
    document.getElementById('pe-img2-label').value = gallery[1]?.label || 'Full Top / Size View';
    updateImagePreview('pe-image2-preview', img2Url);

    document.getElementById('pe-image3').value = img3Url;
    document.getElementById('pe-img3-label').value = gallery[2]?.label || 'Anti-Slip Dot Backing';
    updateImagePreview('pe-image3-preview', img3Url);

    document.getElementById('pe-video').value = vidUrl;
    updateVideoPreview(vidUrl);
    document.getElementById('pe-compare').value = p?.compareAt || '';
    document.getElementById('pe-style').value = p ? p.style : 'Traditional';
    document.getElementById('pe-room').value = p ? p.room : 'Living Room';
    document.getElementById('pe-color').value = p ? p.color : 'Multi';
    document.getElementById('pe-material').value = p ? p.material : 'Premium Velvet + Anti-Slip Backing';
    document.getElementById('pe-washable').checked = p ? p.washable : true;
    document.getElementById('pe-tab-new').checked = p ? p.tabs.includes('new') : true;
    document.getElementById('pe-tab-best').checked = p ? p.tabs.includes('bestsellers') : false;

    const sizesList = document.getElementById('pe-sizes-list');
    sizesList.innerHTML = '';
    const sizes = p?.sizes?.length ? p.sizes : [{ label: '80 × 140cm', price: 1250 }];
    sizes.forEach((s) => addSizeRow(s.label, s.price));

    openModal('product-editor-modal');
    if (window.lucide) lucide.createIcons();
  }

  function addSizeRow(label = '', price = '') {
    const list = document.getElementById('pe-sizes-list');
    const row = document.createElement('div');
    row.className = 'flex items-center gap-2 pe-size-row';
    row.innerHTML = `
      <input type="text" required placeholder="Size label (e.g. 160 × 230cm)" value="${label}" class="pe-sz-label flex-1 h-9 px-3 rounded-lg bg-white border border-[#ddd3d6] text-[13px]" />
      <input type="number" required min="1" placeholder="Price ৳" value="${price}" class="pe-sz-price w-28 h-9 px-3 rounded-lg bg-white border border-[#ddd3d6] text-[13px]" />
      <button type="button" onclick="this.parentElement.remove()" class="w-8 h-9 text-rose hover:text-red-600">✕</button>
    `;
    list.appendChild(row);
  }

  async function saveProductForm(e) {
    e.preventDefault();
    const id = document.getElementById('pe-id').value.trim();
    const sizes = Array.from(document.querySelectorAll('.pe-size-row')).map((r) => ({
      label: r.querySelector('.pe-sz-label').value.trim(),
      price: Number(r.querySelector('.pe-sz-price').value)
    })).filter((s) => s.label && s.price > 0);

    const tabs = [];
    if (document.getElementById('pe-tab-new').checked) tabs.push('new');
    if (document.getElementById('pe-tab-best').checked) tabs.push('bestsellers');
    if (document.getElementById('pe-washable').checked) tabs.push('washable');

    const img1 = document.getElementById('pe-image').value.trim();
    const img2 = document.getElementById('pe-image2')?.value.trim() || '';
    const img3 = document.getElementById('pe-image3')?.value.trim() || '';
    const videoUrl = document.getElementById('pe-video')?.value.trim() || '';
    const gallery = [];
    if (img1) gallery.push({ label: document.getElementById('pe-img1-label')?.value.trim() || 'Living Room View', src: img1 });
    if (img2) gallery.push({ label: document.getElementById('pe-img2-label')?.value.trim() || 'Full Top / Size View', src: img2 });
    if (img3) gallery.push({ label: document.getElementById('pe-img3-label')?.value.trim() || 'Anti-Slip Dot Backing', src: img3 });

    const payload = {
      name: document.getElementById('pe-name').value.trim(),
      shortName: document.getElementById('pe-short').value.trim(),
      category: document.getElementById('pe-category').value,
      badge: document.getElementById('pe-badge').value.trim() || null,
      stock: Number(document.getElementById('pe-stock').value),
      status: document.getElementById('pe-status').value,
      imageUrl: img1,
      roomImageUrl: img2 || img1,
      gallery,
      videoUrl,
      compareAt: Number(document.getElementById('pe-compare').value) || null,
      style: document.getElementById('pe-style').value.trim() || 'Traditional',
      room: document.getElementById('pe-room').value.trim() || 'Living Room',
      color: document.getElementById('pe-color').value.trim() || 'Multi',
      material: document.getElementById('pe-material').value.trim(),
      washable: document.getElementById('pe-washable').checked,
      tabs,
      sizes
    };

    try {
      if (id) {
        await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast('Product updated & published to live storefront!');
      } else {
        await api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
        toast('New product added to live storefront!');
      }
      closeModal('product-editor-modal');
      await loadProducts();
    } catch (err) { toast(err.message, true); }
  }

  async function deleteProduct(id) {
    if (!confirm('Delete this product permanently?')) return;
    await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast('Product deleted');
    await loadProducts();
  }

  /* ---------------- 4. Categories (Create + Edit + Delete) ---------------- */
  async function loadCategories() {
    const res = await api('/api/admin/categories');
    state.categories = res.categories;
    document.getElementById('categories-table-body').innerHTML = state.categories.map((c) => `
      <tr class="hover:bg-blush/40">
        <td class="px-4 py-3">
          <div class="flex items-center gap-3">
            <img src="${c.imageUrl}" class="w-10 h-10 rounded-lg object-cover bg-blush shrink-0" />
            <div>
              <strong>${c.name}</strong>
              <div class="text-[11px] text-rose font-mono">Order: ${c.sortOrder ?? '—'}</div>
            </div>
          </div>
        </td>
        <td class="px-4 py-3 text-rose">${c.subtitle || '—'}</td>
        <td class="px-4 py-3 font-semibold">${c.productCount}</td>
        <td class="px-4 py-3 text-right whitespace-nowrap space-x-2">
          <button onclick="AdminApp.editCategory(${c.id})" class="px-3 py-1 rounded-full bg-blush hover:bg-burgundy hover:text-white text-[12px] font-medium transition">Edit</button>
          <button onclick="AdminApp.deleteCategory(${c.id}, '${c.name.replace(/'/g, "\\'")}')" class="text-red-700 hover:underline text-[12px]">Delete</button>
        </td>
      </tr>
    `).join('');
  }

  function editCategory(id) {
    const c = state.categories.find((x) => Number(x.id) === Number(id));
    if (!c) return;
    document.getElementById('cat-edit-id').value = String(c.id);
    document.getElementById('cat-name-input').value = c.name || '';
    document.getElementById('cat-sub-input').value = c.subtitle || '';
    document.getElementById('cat-order-input').value = c.sortOrder ?? 1;
    document.getElementById('cat-img-input').value = c.imageUrl || '';
    updateImagePreview('cat-img-preview', c.imageUrl || '');
    document.getElementById('cat-form-title').textContent = `Edit Category: ${c.name}`;
    document.getElementById('cat-submit-btn').textContent = 'Update Category';
    document.getElementById('cat-cancel-edit-btn')?.classList.remove('hidden');
    document.getElementById('category-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function resetCategoryForm() {
    document.getElementById('cat-edit-id').value = '';
    document.getElementById('category-form')?.reset();
    const defImg = 'assets/products/carpet-navy-room.jpg';
    document.getElementById('cat-img-input').value = defImg;
    updateImagePreview('cat-img-preview', defImg);
    document.getElementById('cat-order-input').value = String((state.categories.length || 8) + 1);
    document.getElementById('cat-form-title').textContent = 'Add New Category';
    document.getElementById('cat-submit-btn').textContent = 'Save Category';
    document.getElementById('cat-cancel-edit-btn')?.classList.add('hidden');
  }

  async function deleteCategory(id, name) {
    if (!confirm(`Delete category "${name}"?`)) return;
    await api(`/api/admin/categories/${id}`, { method: 'DELETE' });
    toast(`Category "${name}" deleted`);
    await loadCategories();
  }

  /* ---------------- 5. Payment Gateways API Setup ---------------- */
  async function loadPayments() {
    const res = await api('/api/admin/payments');
    state.gateways = res.gateways;
    const container = document.getElementById('gateways-container');
    container.innerHTML = state.gateways.map((g) => {
      const cfg = g.config || {};
      const fieldHtml = Object.entries(cfg).map(([k, v]) => {
        const isSecret = /secret|password|passwd|private_key/i.test(k);
        const label = k.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
        return `
          <div>
            <label class="block text-[11.5px] font-semibold text-[#444] mb-1">${label}</label>
            <input
              data-gw-key="${k}"
              type="${isSecret ? 'password' : 'text'}"
              value="${String(v ?? '').replace(/"/g, '&quot;')}"
              placeholder="Enter ${label}..."
              class="w-full h-10 px-3 rounded-lg border border-[#ddd3d6] bg-[#faf8f8] focus:bg-white focus:border-burgundy focus:outline-none text-[13px] font-mono"
            />
          </div>
        `;
      }).join('');

      return `
        <form onsubmit="AdminApp.saveGateway(event, '${g.id}')" class="bg-white rounded-2xl border border-[#ebe4e6] shadow-sm overflow-hidden">
          <div class="px-5 py-4 bg-blush/50 border-b border-[#efe7e9] flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="px-3 py-1 rounded-lg text-white text-[12px] font-bold tracking-wide" style="background:${g.color}">${g.badge}</span>
              <div>
                <h3 class="font-semibold text-[15px] text-[#111111]">${g.name}</h3>
                <p class="text-[12px] text-rose">${g.description}</p>
              </div>
            </div>
            <div class="flex items-center gap-3">
              <select name="mode" class="h-9 px-3 rounded-full bg-white border border-[#ddd3d6] text-[12px] font-semibold">
                <option value="sandbox" ${g.mode === 'sandbox' ? 'selected' : ''}>Mode: Sandbox (Test)</option>
                <option value="live" ${g.mode === 'live' ? 'selected' : ''}>Mode: Live Production</option>
              </select>
              <label class="inline-flex items-center gap-2 px-3.5 h-9 rounded-full bg-white border border-[#ddd3d6] text-[12.5px] font-semibold cursor-pointer">
                <input name="enabled" type="checkbox" ${g.enabled ? 'checked' : ''} class="accent-burgundy w-4 h-4" />
                <span>${g.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
          </div>
          <div class="p-5 space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">${fieldHtml}</div>
            <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#f2ecee]">
              <span class="text-[11.5px] text-rose">Last saved: ${g.updatedAt}</span>
              <div class="flex items-center gap-2">
                <button type="button" onclick="AdminApp.testGateway('${g.id}')" class="px-4 py-2 rounded-full border border-burgundy/40 text-burgundy hover:bg-blush text-[12.5px] font-medium">
                  Test API Connection
                </button>
                <button type="submit" class="px-6 py-2 rounded-full bg-burgundy hover:bg-burgundy-hover text-peach text-[12.5px] font-medium">
                  Save ${g.badge} Settings
                </button>
              </div>
            </div>
          </div>
        </form>
      `;
    }).join('');
  }

  async function saveGateway(e, gid) {
    e.preventDefault();
    const form = e.target;
    const config = {};
    form.querySelectorAll('[data-gw-key]').forEach((inp) => {
      config[inp.dataset.gwKey] = inp.value.trim();
    });
    const payload = {
      enabled: form.querySelector('[name="enabled"]').checked,
      mode: form.querySelector('[name="mode"]').value,
      config
    };
    try {
      await api(`/api/admin/payments/${gid}`, { method: 'PUT', body: JSON.stringify(payload) });
      toast(`${gid.toUpperCase()} API configuration saved!`);
      await loadPayments();
    } catch (err) { toast(err.message, true); }
  }

  async function testGateway(gid) {
    try {
      const res = await api('/api/admin/payments/test', { method: 'POST', body: JSON.stringify({ id: gid }) });
      toast(res.message);
    } catch (err) { toast(err.message, true); }
  }

  /* ---------------- 6. Coupons ---------------- */
  async function loadCoupons() {
    const res = await api('/api/admin/coupons');
    state.coupons = res.coupons;
    document.getElementById('coupons-table-body').innerHTML = state.coupons.map((c) => `
      <tr class="hover:bg-blush/40">
        <td class="px-4 py-3 font-mono font-bold text-burgundy">${c.code}<div class="text-[11px] font-sans font-normal text-rose">${c.description}</div></td>
        <td class="px-4 py-3 font-semibold">${c.discountType === 'percent' ? c.amount + '%' : bdt(c.amount)}</td>
        <td class="px-4 py-3">${bdt(c.minOrder)}</td>
        <td class="px-4 py-3">${c.usageCount}</td>
        <td class="px-4 py-3">${statusBadge(c.active ? 'published' : 'draft')}</td>
        <td class="px-4 py-3 text-right"><button onclick="AdminApp.deleteCoupon('${c.code}')" class="text-red-700 hover:underline text-[12px]">Delete</button></td>
      </tr>
    `).join('');
  }

  async function deleteCoupon(code) {
    if (!confirm(`Delete coupon ${code}?`)) return;
    await api(`/api/admin/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' });
    toast(`Coupon ${code} deleted`);
    await loadCoupons();
  }

  /* ---------------- 7. Customers ---------------- */
  async function loadCustomers() {
    const res = await api('/api/admin/customers');
    state.customers = res.customers;
    document.getElementById('customers-table-body').innerHTML = state.customers.map((c) => `
      <tr class="hover:bg-blush/40">
        <td class="px-4 py-3"><strong>${c.name}</strong><div class="text-[11.5px] text-rose">${c.email || 'No email'}</div></td>
        <td class="px-4 py-3">
          <a href="https://api.whatsapp.com/send?phone=88${c.phone.replace(/\D/g, '').replace(/^88/, '')}" target="_blank" class="text-forest font-medium hover:underline">${c.phone} (WhatsApp)</a>
        </td>
        <td class="px-4 py-3 text-[12.5px]">${c.address}, ${c.district}</td>
        <td class="px-4 py-3 font-semibold">${c.orderCount}</td>
        <td class="px-4 py-3 text-right font-semibold text-burgundy">${bdt(c.totalSpent)}</td>
      </tr>
    `).join('');
  }

  /* ---------------- 8. Media Library ---------------- */
  async function loadMedia() {
    const res = await api('/api/admin/media');
    state.media = res.media;
    document.getElementById('media-grid').innerHTML = state.media.map((m) => `
      <div class="bg-white rounded-xl border border-[#ebe4e6] overflow-hidden shadow-sm group">
        <div class="aspect-square bg-blush overflow-hidden">
          <img src="${m.url}" alt="${m.name}" class="w-full h-full object-cover" loading="lazy" />
        </div>
        <div class="p-2.5 space-y-1.5">
          <p class="text-[11.5px] font-medium truncate" title="${m.name}">${m.name}</p>
          <div class="flex items-center justify-between text-[11px]">
            <button onclick="navigator.clipboard?.writeText('${m.url}'); AdminApp.toast('Image path copied!')" class="text-burgundy underline">Copy URL</button>
            ${m.source === 'uploads' ? `<button onclick="AdminApp.deleteMedia('${m.name}')" class="text-red-600">Delete</button>` : '<span class="text-rose">Catalog</span>'}
          </div>
        </div>
      </div>
    `).join('');
  }

  async function openMediaPicker(targetInputId) {
    state.mediaPickerTargetInput = targetInputId;
    if (!state.media.length) await loadMedia();
    document.getElementById('media-picker-grid').innerHTML = state.media.map((m) => `
      <button type="button" onclick="AdminApp.pickMedia('${m.url}')" class="group text-left border border-[#ebe4e6] hover:border-burgundy rounded-xl overflow-hidden transition">
        <img src="${m.url}" class="w-full aspect-square object-cover" />
        <p class="p-1.5 text-[11px] truncate">${m.name}</p>
      </button>
    `).join('');
    openModal('media-picker-modal');
  }

  function updateImagePreview(previewId, url) {
    const img = document.getElementById(previewId);
    if (!img) return;
    if (!url) {
      img.src = 'assets/logo-circle.png';
      img.classList.add('opacity-40');
      return;
    }
    img.classList.remove('opacity-40');
    img.src = url.startsWith('http') || url.startsWith('/') || url.startsWith('data:') ? url : `/${url}`;
  }

  function clearProductMediaSlot(inputId, previewId) {
    const inp = document.getElementById(inputId);
    if (inp) inp.value = '';
    updateImagePreview(previewId, '');
  }

  function updateVideoPreview(url) {
    const vid = document.getElementById('pe-video-preview');
    const ph = document.getElementById('pe-video-placeholder');
    if (!vid || !ph) return;
    if (!url) {
      vid.pause();
      vid.removeAttribute('src');
      vid.classList.add('hidden');
      ph.classList.remove('hidden');
      return;
    }
    vid.src = url.startsWith('http') || url.startsWith('/') ? url : `/${url}`;
    vid.classList.remove('hidden');
    ph.classList.add('hidden');
  }

  function clearProductVideo() {
    const inp = document.getElementById('pe-video');
    if (inp) inp.value = '';
    updateVideoPreview('');
  }

  async function uploadPcVideoToField(file) {
    if (!file) return;
    const labelEl = document.getElementById('pe-video-upload-label');
    const orig = labelEl ? labelEl.textContent : 'Upload Video from PC';
    if (labelEl) labelEl.textContent = 'Preparing upload…';
    try {
      // Request direct signed upload URL from Supabase Storage (supports large 50MB+ HD MP4s!)
      const signRes = await api('/api/admin/media/sign-upload', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, contentType: file.type || 'video/mp4' })
      });
      if (labelEl) labelEl.textContent = 'Uploading video…';
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', signRes.signedUrl, true);
        xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && labelEl) {
            labelEl.textContent = `Uploading ${Math.round((ev.loaded / ev.total) * 100)}%…`;
          }
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Video upload failed (${xhr.status})`)));
        xhr.onerror = () => reject(new Error('Network error during video upload'));
        xhr.send(file);
      });
      document.getElementById('pe-video').value = signRes.publicUrl;
      updateVideoPreview(signRes.publicUrl);
      toast(`✓ Uploaded video ${file.name} from PC!`);
    } catch (err) {
      toast(err.message || 'Video upload failed', true);
    } finally {
      if (labelEl) labelEl.textContent = orig;
    }
  }

  function prepareImageForUpload(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file from PC'));
      reader.onload = () => {
        const dataUrl = reader.result;
        // Compress large images (>1.8MB) cleanly to fit Vercel serverless limits fast
        if (file.size <= 1.8 * 1024 * 1024) {
          return resolve({ filename: file.name, dataUrl });
        }
        const img = new Image();
        img.onerror = () => resolve({ filename: file.name, dataUrl });
        img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const jpgName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          resolve({ filename: jpgName, dataUrl: canvas.toDataURL('image/jpeg', 0.86) });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadPcImageToField(file, targetInputId, previewId, labelId) {
    if (!file) return;
    const labelEl = labelId ? document.getElementById(labelId) : null;
    const origText = labelEl ? labelEl.textContent : '';
    if (labelEl) labelEl.textContent = 'Uploading…';
    try {
      const prepared = await prepareImageForUpload(file);
      const res = await api('/api/admin/media/upload', {
        method: 'POST',
        body: JSON.stringify(prepared)
      });
      const url = res.url;
      if (targetInputId) {
        const inp = document.getElementById(targetInputId);
        if (inp) inp.value = url;
      }
      if (previewId) updateImagePreview(previewId, url);
      toast(`✓ Uploaded ${file.name} from PC!`);
      state.media = []; // refresh cache next time Media opens
      return url;
    } catch (err) {
      toast(err.message || 'Image upload failed', true);
      return null;
    } finally {
      if (labelEl) labelEl.textContent = origText;
    }
  }

  function pickMedia(url) {
    if (state.mediaPickerTargetInput) {
      document.getElementById(state.mediaPickerTargetInput).value = url;
      const prevMap = { 'pe-image': 'pe-image-preview', 'pe-image2': 'pe-image2-preview', 'pe-image3': 'pe-image3-preview', 'cat-img-input': 'cat-img-preview' };
      if (prevMap[state.mediaPickerTargetInput]) updateImagePreview(prevMap[state.mediaPickerTargetInput], url);
    }
    closeModal('media-picker-modal');
    toast('Image selected!');
  }

  async function deleteMedia(name) {
    if (!confirm(`Delete uploaded image ${name}?`)) return;
    await api(`/api/admin/media/${encodeURIComponent(name)}`, { method: 'DELETE' });
    toast('Image deleted');
    await loadMedia();
  }

  /* ---------------- 9. Settings ---------------- */
  async function loadSettings() {
    const res = await api('/api/admin/settings');
    state.settings = res.settings;
    const form = document.getElementById('settings-form');
    Object.entries(state.settings).forEach(([k, v]) => {
      const inp = form.querySelector(`[name="${k}"]`);
      if (inp) inp.value = v;
    });
  }

  /* ---------------- Modals ---------------- */
  function openModal(id) { document.getElementById(id)?.classList.remove('hidden'); }
  function closeModal(id) { document.getElementById(id)?.classList.add('hidden'); }

  /* ---------------- Init Listeners ---------------- */
  function init() {
    document.getElementById('toggle-login-pw')?.addEventListener('click', () => {
      const inp = document.getElementById('login-password');
      if (!inp) return;
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('login-error');
      errBox.classList.add('hidden');
      try {
        const res = await api('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({
            username: document.getElementById('login-username').value.trim(),
            password: document.getElementById('login-password').value.trim()
          })
        });
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem('mm_admin_token', res.token);
        await showShell();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });

    document.getElementById('sidebar-toggle-btn').addEventListener('click', () => toggleSidebar());
    document.querySelectorAll('.wp-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('order-search-input').addEventListener('input', renderOrdersTable);
    document.getElementById('order-status-filter').addEventListener('change', renderOrdersTable);
    document.getElementById('product-search-input').addEventListener('input', renderProductsTable);
    document.getElementById('product-cat-filter').addEventListener('change', renderProductsTable);

    document.getElementById('product-editor-form').addEventListener('submit', saveProductForm);

    document.getElementById('category-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('cat-edit-id')?.value.trim();
      const body = {
        name: document.getElementById('cat-name-input').value.trim(),
        subtitle: document.getElementById('cat-sub-input').value.trim(),
        sortOrder: Number(document.getElementById('cat-order-input')?.value || 99),
        imageUrl: document.getElementById('cat-img-input').value.trim()
      };
      try {
        if (editId) {
          await api(`/api/admin/categories/${encodeURIComponent(editId)}`, { method: 'PUT', body: JSON.stringify(body) });
          toast(`Category "${body.name}" updated & synced live!`);
        } else {
          await api('/api/admin/categories', { method: 'POST', body: JSON.stringify(body) });
          toast(`Category "${body.name}" created & synced live!`);
        }
        resetCategoryForm();
        await loadCategories();
      } catch (err) { toast(err.message, true); }
    });

    document.getElementById('coupon-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify({
            code: document.getElementById('cp-code').value.trim().toUpperCase(),
            discountType: document.getElementById('cp-type').value,
            amount: Number(document.getElementById('cp-amount').value),
            minOrder: Number(document.getElementById('cp-min').value || 0),
            description: document.getElementById('cp-desc').value.trim(),
            active: document.getElementById('cp-active').checked
          })
        });
        e.target.reset();
        toast('Coupon saved!');
        await loadCoupons();
      } catch (err) { toast(err.message, true); }
    });

    document.getElementById('media-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await uploadPcImageToField(file, null, null, null);
      await loadMedia();
      e.target.value = '';
    });

    // Direct PC 3-image + 1-video uploads inside Edit/Add Product modal
    [
      ['pe-image-file', 'pe-image', 'pe-image-preview', 'pe-image-upload-label'],
      ['pe-image2-file', 'pe-image2', 'pe-image2-preview', 'pe-image2-upload-label'],
      ['pe-image3-file', 'pe-image3', 'pe-image3-preview', 'pe-image3-upload-label']
    ].forEach(([fileId, inputId, prevId, lblId]) => {
      document.getElementById(fileId)?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        await uploadPcImageToField(file, inputId, prevId, lblId);
        e.target.value = '';
      });
      document.getElementById(inputId)?.addEventListener('input', (e) => {
        updateImagePreview(prevId, e.target.value.trim());
      });
    });

    document.getElementById('pe-video-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await uploadPcVideoToField(file);
      e.target.value = '';
    });
    document.getElementById('pe-video')?.addEventListener('input', (e) => {
      updateVideoPreview(e.target.value.trim());
    });

    // Direct PC image upload inside Add Category form
    document.getElementById('cat-img-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await uploadPcImageToField(file, 'cat-img-input', 'cat-img-preview', 'cat-img-upload-label');
      e.target.value = '';
    });
    document.getElementById('cat-img-input')?.addEventListener('input', (e) => {
      updateImagePreview('cat-img-preview', e.target.value.trim());
    });

    // Direct PC image upload inside Media Picker modal
    document.getElementById('picker-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const targetId = state.mediaPickerTargetInput;
      const prevMap = { 'pe-image': 'pe-image-preview', 'pe-image2': 'pe-image2-preview', 'pe-image3': 'pe-image3-preview', 'cat-img-input': 'cat-img-preview' };
      const previewId = prevMap[targetId] || null;
      const url = await uploadPcImageToField(file, targetId, previewId, 'picker-upload-label');
      if (url) closeModal('media-picker-modal');
      e.target.value = '';
    });

    document.getElementById('courier-rules-form')?.addEventListener('submit', saveCourierRules);
    document.getElementById('admin-track-form')?.addEventListener('submit', adminTrackCourier);
    document.getElementById('invoice-search')?.addEventListener('input', renderInvoicesTable);
    document.getElementById('invoice-type-filter')?.addEventListener('change', renderInvoicesTable);
    document.getElementById('invoice-pay-filter')?.addEventListener('change', renderInvoicesTable);

    document.getElementById('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      try {
        await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
        toast('Store settings saved & live on website!');
      } catch (err) { toast(err.message, true); }
    });

    document.getElementById('password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/admin/password', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: document.getElementById('pw-current').value,
            newPassword: document.getElementById('pw-new').value
          })
        });
        e.target.reset();
        toast(res.message);
      } catch (err) { toast(err.message, true); }
    });

    if (window.lucide) lucide.createIcons();
    checkAuth();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    toast,
    logout,
    toggleSidebar,
    switchView,
    openProductEditor,
    addSizeRow,
    deleteProduct,
    quickUpdateOrder,
    openOrderDetail,
    sendTrackingWhatsApp,
    saveOrderDetails,
    deleteOrder,
    loadCouriers,
    saveCourierProvider,
    testCourierProvider,
    dispatchOrderCourier,
    syncCourierStatus,
    adminTrackCourier,
    loadInvoices,
    openInvoiceBuilder,
    addInvoiceItemRow,
    addProductToInvoice,
    recalcInvoiceBuilder,
    saveManualInvoice,
    deleteManualInvoice,
    openOrderInvoice,
    openInvoicePreview,
    downloadInvoicePdf,
    printInvoiceSheet,
    editCategory,
    resetCategoryForm,
    deleteCategory,
    clearProductMediaSlot,
    clearProductVideo,
    saveGateway,
    testGateway,
    deleteCoupon,
    openMediaPicker,
    pickMedia,
    deleteMedia,
    openModal,
    closeModal
  };
})();
