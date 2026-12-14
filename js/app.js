/**
 * app.js
 * Controller utama Aplikasi PWA Manajemen Keuangan Fleksibel (KasKu).
 */

import {
  PRESET_ICONS,
  THEME_PRESETS,
  CURRENCY_PRESETS,
  WORKSPACE_TEMPLATES
} from './templates.js';
import {
  db,
  hashPin,
  normalizeWorkspaceId,
  getLocalWorkspacesRegistry,
  encodeSetupPayload
} from './db.js';
import {
  applyThemeColor,
  renderBrandAvatar,
  syncBrandingEverywhere,
  downloadPwaAssetPack,
  compressImageFile
} from './branding.js';
import {
  renderWhatsAppReportImage,
  buildWhatsAppCaption
} from './report-image.js';

// ---------- APPLICATION STATE ----------

const state = {
  profile: null,
  security: null,
  wallets: [],
  categories: [],
  transactions: [],

  activeRole: 'bendahara', // 'bendahara' (default harian) | 'admin' (setup aplikasi)
  activeAdminTab: 'branding',
  activeView: 'dashboard',
  dashPeriod: 'month',
  dashStart: '',
  dashEnd: '',

  txFormType: 'income',
  txReceiptDataUrl: '',

  // Draft sementara di form pengaturan identitas sebelum disimpan
  draftThemeColor: '#0f766e',
  draftIconType: 'preset',
  draftIconPreset: 'masjid',
  draftCustomIconUrl: '',

  // Cache hasil render gambar WA terakhir
  lastWaBlob: null,
  lastWaDataUrl: '',
  lastWaCaption: '',
  lastWaFilename: 'laporan-keuangan.png',

  // PWA Install Prompt
  deferredInstallPrompt: null,

  // PIN Pad buffer
  pinBuffer: ''
};

// ---------- UTILITIES ----------

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function currentMonthISO() {
  return todayISO().slice(0, 7);
}

function getCurrencyConfig() {
  const code = state.profile?.currency || 'IDR';
  return CURRENCY_PRESETS.find((c) => c.code === code) || CURRENCY_PRESETS[0];
}

export function formatMoney(amount) {
  const cfg = getCurrencyConfig();
  const num = Number(amount) || 0;
  const formatted = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals
  }).format(Math.abs(num));
  const sign = num < 0 ? '- ' : '';
  return `${sign}${cfg.symbol} ${formatted}`;
}

function formatDateID(isoDate, short = false) {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (short) {
    return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  }
  return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatMonthTitle(yyyyMm) {
  if (!yyyyMm) return '-';
  const [y, m] = yyyyMm.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2900);
}

// ---------- BOOTSTRAP & DATA RELOAD ----------

async function reloadState() {
  const [profile, security, wallets, categories, transactions] = await Promise.all([
    db.getProfile(),
    db.getSecurity(),
    db.getWallets(),
    db.getCategories(),
    db.getTransactions()
  ]);

  state.profile = profile;
  state.security = security;
  state.wallets = wallets;
  state.categories = categories;
  state.transactions = transactions;
}

async function initApp() {
  await db.init();
  await reloadState();

  // Sinkronisasi identitas branding, tema & dynamic PWA assets
  await syncBrandingEverywhere(state.profile);

  // Inisialisasi nilai tanggal default pada filter & form
  const today = todayISO();
  const month = currentMonthISO();

  document.getElementById('tx-date').value = today;
  document.getElementById('filter-month').value = '';
  document.getElementById('rep-month').value = month;

  const sevenAgo = new Date();
  sevenAgo.setDate(sevenAgo.getDate() - 7);
  const sevenIso = `${sevenAgo.getFullYear()}-${String(sevenAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenAgo.getDate()).padStart(2, '0')}`;
  state.dashStart = sevenIso;
  state.dashEnd = today;
  document.getElementById('dash-start-date').value = sevenIso;
  document.getElementById('dash-end-date').value = today;
  document.getElementById('rep-start').value = `${month}-01`;
  document.getElementById('rep-end').value = today;

  setupEventListeners();
  setRole('bendahara');
  setupPinLockOnBoot();
  setupPwaAndOfflineHandlers();

  refreshAllViews();
}

// ---------- ROLE MANAGEMENT (BENDAHARA vs ADMIN) ----------

function isAdmin() {
  return state.activeRole === 'admin';
}

function canModifyExistingTransactions() {
  return isAdmin() || Boolean(state.security?.allowTreasurerEditDelete ?? true);
}

function setRole(role) {
  state.activeRole = role === 'admin' ? 'admin' : 'bendahara';
  document.body.dataset.role = state.activeRole;

  const badge = document.getElementById('side-role-badge');
  const btnDesk = document.getElementById('btn-role-switch-desktop');
  const btnMob = document.getElementById('btn-role-switch-mobile');

  if (isAdmin()) {
    if (badge) {
      badge.className = 'role-badge admin';
      badge.textContent = '🛡️ Admin';
    }
    if (btnDesk) btnDesk.textContent = '↩ Kembali ke Bendahara';
    if (btnMob) {
      btnMob.textContent = '🛡️ Keluar Admin';
      btnMob.style.borderColor = '#f59e0b';
      btnMob.style.background = '#fffbeb';
      btnMob.style.color = '#b45309';
    }
  } else {
    if (badge) {
      badge.className = 'role-badge bendahara';
      badge.textContent = '👤 Bendahara';
    }
    if (btnDesk) btnDesk.textContent = '🔑 Masuk Mode Admin';
    if (btnMob) {
      btnMob.textContent = '🔑 Admin';
      btnMob.style.borderColor = '';
      btnMob.style.background = '';
      btnMob.style.color = '';
    }
    if (state.activeView === 'settings') {
      navigateTo('dashboard');
    }
  }

  renderDashboard();
  renderHistory();
}

function openAdminLoginModal() {
  const hint = document.getElementById('admin-default-pin-hint');
  if (hint) {
    hint.style.display = state.security?.adminPinIsDefault ? 'block' : 'none';
  }
  const errEl = document.getElementById('admin-login-error');
  if (errEl) errEl.textContent = '';
  const input = document.getElementById('admin-pin-input');
  if (input) input.value = '';

  document.getElementById('modal-admin-login').classList.add('open');
  setTimeout(() => input?.focus(), 80);
}

function handleRoleToggleRequest() {
  if (isAdmin()) {
    setRole('bendahara');
    showToast('👤 Beralih ke tampilan operasional Bendahara.');
  } else {
    openAdminLoginModal();
  }
}

function switchAdminSubTab(tabName) {
  state.activeAdminTab = tabName;
  document.querySelectorAll('#admin-sub-tabs .admin-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.adminTab === tabName);
  });
  document.querySelectorAll('.admin-panel-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `admin-pane-${tabName}`);
  });
}

// ---------- NAVIGATION ----------

function navigateTo(viewName) {
  if (viewName === 'settings' && !isAdmin()) {
    openAdminLoginModal();
    return;
  }
  state.activeView = viewName;

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    if (btn.classList.contains('side-nav-btn') || btn.classList.contains('bnav-btn')) {
      btn.classList.toggle('active', btn.dataset.nav === viewName);
    }
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (viewName === 'dashboard') renderDashboard();
  if (viewName === 'form') populateTxFormOptions();
  if (viewName === 'history') renderHistory();
  if (viewName === 'reports') renderReport();
  if (viewName === 'settings') renderSettings();
}

function refreshAllViews() {
  updateLockButtonsVisibility();
  populateFilterDropdowns();
  populateTxFormOptions();
  renderDashboard();
  renderHistory();
  renderReport();
  renderSettings();
}

// ---------- CALCULATIONS ----------

function getWalletMap() {
  return new Map(state.wallets.map((w) => [w.id, w]));
}

function getCategoryMap() {
  return new Map(state.categories.map((c) => [c.id, c]));
}

function computeWalletBalances(upToDate = null) {
  const balances = state.wallets.map((w) => ({
    ...w,
    balance: Number(w.initialBalance) || 0
  }));
  const map = new Map(balances.map((w) => [w.id, w]));

  for (const tx of state.transactions) {
    if (upToDate && tx.date > upToDate) continue;
    const w = map.get(tx.walletId);
    if (!w) continue;
    if (tx.type === 'income') w.balance += Number(tx.amount) || 0;
    else w.balance -= Number(tx.amount) || 0;
  }
  return balances;
}

function getPeriodRange(mode, customStart, customEnd, monthVal) {
  const today = todayISO();
  if (mode === 'today') {
    return { start: today, end: today, label: `Hari Ini (${formatDateID(today)})` };
  }
  if (mode === '7days') {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { start, end: today, label: '7 Hari Terakhir' };
  }
  if (mode === 'month') {
    const m = monthVal || currentMonthISO();
    return { start: `${m}-01`, end: `${m}-31`, label: formatMonthTitle(m) };
  }
  if (mode === 'custom') {
    const s = customStart || today;
    const e = customEnd || today;
    return { start: s, end: e, label: `${formatDateID(s)} – ${formatDateID(e)}` };
  }
  return { start: '0000-01-01', end: '9999-12-31', label: 'Semua Waktu' };
}

// ---------- 1. DASHBOARD VIEW ----------

function renderDashboard() {
  const walletBalances = computeWalletBalances();
  const totalBalance = walletBalances.reduce((acc, w) => acc + w.balance, 0);
  document.getElementById('dash-total-balance').textContent = formatMoney(totalBalance);

  const range = getPeriodRange(state.dashPeriod, state.dashStart, state.dashEnd, currentMonthISO());
  document.querySelectorAll('.dash-period-label').forEach((el) => {
    el.textContent = range.label;
  });

  const periodTxs = state.transactions.filter((tx) => tx.date >= range.start && tx.date <= range.end);
  let periodIn = 0;
  let periodOut = 0;
  for (const tx of periodTxs) {
    if (tx.type === 'income') periodIn += tx.amount;
    else periodOut += tx.amount;
  }

  document.getElementById('dash-period-income').textContent = formatMoney(periodIn);
  document.getElementById('dash-period-expense').textContent = formatMoney(periodOut);

  const net = periodIn - periodOut;
  const netEl = document.getElementById('dash-net-flow');
  netEl.textContent = `Selisih: ${net >= 0 ? '+' : ''}${formatMoney(net)}`;
  netEl.style.color = net >= 0 ? 'var(--income)' : 'var(--expense)';

  renderCashflowChart(periodTxs, range);

  // Saldo per Pos / Dompet Kas
  const wGrid = document.getElementById('dash-wallets-grid');
  if (walletBalances.length === 0) {
    wGrid.innerHTML = `<div class="empty-state">Belum ada pos/dompet kas.</div>`;
  } else {
    wGrid.innerHTML = walletBalances.map((w) => `
      <div class="wallet-card" style="border-left-color:${escapeHtml(w.color || state.profile.themeColor)};">
        <div class="wallet-name">${escapeHtml(w.name)}</div>
        <div class="wallet-amount">${formatMoney(w.balance)}</div>
      </div>
    `).join('');
  }

  // Transaksi Terbaru (maks 6)
  const recentEl = document.getElementById('dash-recent-list');
  const recent = state.transactions.slice(0, 6);
  if (recent.length === 0) {
    recentEl.innerHTML = `<div class="empty-state">Belum ada transaksi. Ketuk <strong>Catat Pemasukan</strong> atau tombol <strong>+</strong> di bawah untuk mulai mencatat.</div>`;
  } else {
    recentEl.innerHTML = recent.map((tx) => renderTxItemHTML(tx)).join('');
  }
}

function renderCashflowChart(periodTxs, range) {
  const container = document.getElementById('dash-chart-container');
  if (periodTxs.length === 0) {
    container.innerHTML = `<div class="empty-state" style="padding:18px;">Belum ada aktivitas kas pada periode <strong>${escapeHtml(range.label)}</strong>.</div>`;
    return;
  }

  // Kelompokkan per tanggal (atau per bulan jika mode 'all' & rentang > 45 hari)
  const uniqueDates = new Set(periodTxs.map((t) => t.date));
  const groupByMonth = state.dashPeriod === 'all' || uniqueDates.size > 16;

  const buckets = new Map();
  for (const tx of periodTxs) {
    const key = groupByMonth ? tx.date.slice(0, 7) : tx.date;
    if (!buckets.has(key)) buckets.set(key, { key, income: 0, expense: 0 });
    const b = buckets.get(key);
    if (tx.type === 'income') b.income += tx.amount;
    else b.expense += tx.amount;
  }

  const sorted = Array.from(buckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12); // Tampilkan maks 12 grup terakhir agar tetap nyaman di layar HP

  const maxVal = Math.max(...sorted.flatMap((b) => [b.income, b.expense]), 1);
  const chartH = 165;
  const barAreaH = 122;
  const groupW = 58;
  const svgW = Math.max(sorted.length * groupW + 24, 300);

  let barsSvg = '';
  // Garis bantu horizontal
  for (let i = 0; i <= 3; i++) {
    const gy = 14 + (barAreaH / 3) * i;
    barsSvg += `<line x1="8" y1="${gy}" x2="${svgW - 8}" y2="${gy}" stroke="#e2e8f0" stroke-dasharray="3,3" />`;
  }

  sorted.forEach((b, idx) => {
    const gx = 16 + idx * groupW;
    const hIn = Math.max(b.income > 0 ? 4 : 0, Math.round((b.income / maxVal) * barAreaH));
    const hOut = Math.max(b.expense > 0 ? 4 : 0, Math.round((b.expense / maxVal) * barAreaH));
    const yIn = 14 + (barAreaH - hIn);
    const yOut = 14 + (barAreaH - hOut);

    const lbl = groupByMonth
      ? b.key.slice(5) + '/' + b.key.slice(2, 4)
      : formatDateID(b.key, true);

    barsSvg += `
      <g>
        <title>${escapeHtml(lbl)} — Masuk: ${formatMoney(b.income)} | Keluar: ${formatMoney(b.expense)}</title>
        <rect x="${gx}" y="${yIn}" width="18" height="${hIn}" rx="4" fill="#15803d" />
        <rect x="${gx + 21}" y="${yOut}" width="18" height="${hOut}" rx="4" fill="#be123c" />
        <text x="${gx + 19}" y="${chartH - 8}" text-anchor="middle" font-size="11" fill="#64748b">${escapeHtml(lbl)}</text>
      </g>
    `;
  });

  container.innerHTML = `
    <svg width="${svgW}" height="${chartH}" viewBox="0 0 ${svgW} ${chartH}" style="display:block;min-width:100%;">
      ${barsSvg}
    </svg>
  `;
}

// ---------- 2. TRANSACTION FORM VIEW ----------

function setTxFormType(type) {
  state.txFormType = type === 'expense' ? 'expense' : 'income';
  document.querySelectorAll('.type-toggle-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.txType === state.txFormType);
  });
  const partyLabel = document.getElementById('lbl-tx-party');
  const partyInput = document.getElementById('tx-party');
  if (state.txFormType === 'income') {
    partyLabel.textContent = 'Keterangan / Donatur / Sumber Dana';
    partyInput.placeholder = 'Misal: Jamaah Jumat / Hamba Allah / Pelanggan';
  } else {
    partyLabel.textContent = 'Keterangan / Penerima / Keperluan';
    partyInput.placeholder = 'Misal: Token PLN / Toko Bangunan / Bisyarah';
  }
  populateTxCategorySelect();
}

function populateTxCategorySelect(selectedId = '') {
  const sel = document.getElementById('tx-category');
  const cats = state.categories.filter((c) => c.type === state.txFormType);
  if (cats.length === 0) {
    sel.innerHTML = `<option value="">-- Tambah kategori di Pengaturan --</option>`;
    return;
  }
  sel.innerHTML = cats.map((c) => `
    <option value="${escapeHtml(c.id)}">${escapeHtml(c.badge || '')} ${escapeHtml(c.name)}</option>
  `).join('');
  if (selectedId && cats.some((c) => c.id === selectedId)) {
    sel.value = selectedId;
  }
}

function populateTxFormOptions() {
  const cfg = getCurrencyConfig();
  document.getElementById('form-currency-label').textContent = cfg.symbol;

  const wSel = document.getElementById('tx-wallet');
  const currentW = wSel.value;
  wSel.innerHTML = state.wallets.map((w) => `
    <option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>
  `).join('');
  if (currentW && state.wallets.some((w) => w.id === currentW)) {
    wSel.value = currentW;
  }

  populateTxCategorySelect(document.getElementById('tx-category').value);
}

function resetTxForm(defaultType = 'income') {
  document.getElementById('tx-id').value = '';
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-date').value = todayISO();
  document.getElementById('tx-party').value = '';
  document.getElementById('tx-note').value = '';
  document.getElementById('tx-receipt').value = '';
  state.txReceiptDataUrl = '';
  document.getElementById('tx-receipt-preview-wrap').style.display = 'none';

  document.getElementById('form-page-title').textContent = 'Catat Transaksi Baru';
  document.getElementById('btn-submit-tx').textContent = '💾 Simpan Transaksi';
  document.getElementById('btn-cancel-edit').style.display = 'none';

  setTxFormType(defaultType);
}

function startEditTransaction(txId) {
  if (!canModifyExistingTransactions()) {
    showToast('Edit transaksi lama hanya diizinkan untuk Admin.');
    return;
  }
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return;

  navigateTo('form');
  setTxFormType(tx.type);

  document.getElementById('tx-id').value = tx.id;
  document.getElementById('tx-amount').value = tx.amount;
  document.getElementById('tx-date').value = tx.date;
  document.getElementById('tx-wallet').value = tx.walletId;
  populateTxCategorySelect(tx.categoryId);
  document.getElementById('tx-party').value = tx.party || '';
  document.getElementById('tx-note').value = tx.note || '';

  state.txReceiptDataUrl = tx.receiptDataUrl || '';
  const prevWrap = document.getElementById('tx-receipt-preview-wrap');
  if (state.txReceiptDataUrl) {
    document.getElementById('tx-receipt-preview').src = state.txReceiptDataUrl;
    prevWrap.style.display = 'flex';
  } else {
    prevWrap.style.display = 'none';
  }

  document.getElementById('form-page-title').textContent = 'Edit Catatan Transaksi';
  document.getElementById('btn-submit-tx').textContent = '💾 Perbarui Transaksi';
  document.getElementById('btn-cancel-edit').style.display = 'inline-flex';
}

// ---------- 3. TRANSACTION HISTORY VIEW ----------

function populateFilterDropdowns() {
  const wOptions = `<option value="all">Semua Pos / Dompet Kas</option>` +
    state.wallets.map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`).join('');

  document.getElementById('filter-wallet').innerHTML = wOptions;
  document.getElementById('rep-wallet').innerHTML = wOptions;

  const cOptions = `<option value="all">Semua Kategori</option>` +
    state.categories.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.badge || '')} ${escapeHtml(c.name)} (${c.type === 'income' ? 'Masuk' : 'Keluar'})</option>`).join('');
  document.getElementById('filter-category').innerHTML = cOptions;
}

function renderTxItemHTML(tx) {
  const catMap = getCategoryMap();
  const walMap = getWalletMap();
  const cat = catMap.get(tx.categoryId);
  const wal = walMap.get(tx.walletId);

  const catName = cat ? cat.name : 'Kategori';
  const badge = cat?.badge || (tx.type === 'income' ? '📥' : '📤');
  const walName = wal ? wal.name : 'Pos Kas';
  const isInc = tx.type === 'income';

  const metaParts = [formatDateID(tx.date), walName];
  if (tx.party) metaParts.push(tx.party);
  if (tx.note) metaParts.push(tx.note);

  const receiptBtn = tx.receiptDataUrl
    ? `<button type="button" class="mini-btn" data-view-receipt="${escapeHtml(tx.id)}" title="Lihat Foto Nota">🧾 Bukti</button>`
    : '';

  const modifyBtns = canModifyExistingTransactions()
    ? `<button type="button" class="mini-btn" data-edit-tx="${escapeHtml(tx.id)}">Edit</button>
       <button type="button" class="mini-btn danger" data-del-tx="${escapeHtml(tx.id)}">Hapus</button>`
    : '';

  return `
    <div class="tx-item">
      <div class="tx-left">
        <div class="tx-badge ${isInc ? 'income' : 'expense'}">${escapeHtml(badge)}</div>
        <div class="tx-info">
          <div class="tx-cat">
            <span>${escapeHtml(catName)}</span>
            ${tx.party ? `<span style="font-weight:500;color:var(--text-muted);">• ${escapeHtml(tx.party)}</span>` : ''}
          </div>
          <div class="tx-meta">${escapeHtml(metaParts.join(' • '))}</div>
        </div>
      </div>
      <div class="tx-right">
        <div class="tx-amount ${isInc ? 'income' : 'expense'}">
          ${isInc ? '+' : '-'} ${formatMoney(tx.amount)}
        </div>
        <div class="tx-actions">
          ${receiptBtn}
          ${modifyBtns}
        </div>
      </div>
    </div>
  `;
}

function getFilteredHistoryTransactions() {
  const q = document.getElementById('filter-search').value.trim().toLowerCase();
  const month = document.getElementById('filter-month').value;
  const type = document.getElementById('filter-type').value;
  const walletId = document.getElementById('filter-wallet').value;
  const catId = document.getElementById('filter-category').value;

  const catMap = getCategoryMap();
  const walMap = getWalletMap();

  return state.transactions.filter((tx) => {
    if (month && !tx.date.startsWith(month)) return false;
    if (type !== 'all' && tx.type !== type) return false;
    if (walletId !== 'all' && tx.walletId !== walletId) return false;
    if (catId !== 'all' && tx.categoryId !== catId) return false;

    if (q) {
      const catName = catMap.get(tx.categoryId)?.name || '';
      const walName = walMap.get(tx.walletId)?.name || '';
      const hay = `${catName} ${walName} ${tx.party} ${tx.note} ${tx.amount}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderHistory() {
  const list = getFilteredHistoryTransactions();
  let sumIn = 0;
  let sumOut = 0;
  for (const t of list) {
    if (t.type === 'income') sumIn += t.amount;
    else sumOut += t.amount;
  }

  document.getElementById('hist-count').textContent = list.length;
  document.getElementById('hist-sum-in').textContent = formatMoney(sumIn);
  document.getElementById('hist-sum-out').textContent = formatMoney(sumOut);

  const container = document.getElementById('history-tx-list');
  if (list.length === 0) {
    container.innerHTML = `<div class="card empty-state">Tidak ada transaksi yang cocok dengan filter pencarian ini.</div>`;
  } else {
    container.innerHTML = list.map((tx) => renderTxItemHTML(tx)).join('');
  }
}

// ---------- 4. REPORTS, PRINT & WHATSAPP IMAGE EXPORT ----------

function buildReportDataset() {
  const mode = document.getElementById('rep-period-mode').value;
  const monthVal = document.getElementById('rep-month').value || currentMonthISO();
  const customStart = document.getElementById('rep-start').value;
  const customEnd = document.getElementById('rep-end').value;
  const walletFilter = document.getElementById('rep-wallet').value;

  const range = getPeriodRange(mode, customStart, customEnd, monthVal);

  const relevantWallets = walletFilter === 'all'
    ? state.wallets
    : state.wallets.filter((w) => w.id === walletFilter);

  const initialSum = relevantWallets.reduce((acc, w) => acc + (Number(w.initialBalance) || 0), 0);

  // Hitung Saldo Awal sebelum range.start & mutasi dalam periode
  let beforeNet = 0;
  let totalIncome = 0;
  let totalExpense = 0;
  const periodTxs = [];

  for (const tx of state.transactions) {
    if (walletFilter !== 'all' && tx.walletId !== walletFilter) continue;

    if (tx.date < range.start) {
      beforeNet += tx.type === 'income' ? tx.amount : -tx.amount;
    } else if (tx.date >= range.start && tx.date <= range.end) {
      if (tx.type === 'income') totalIncome += tx.amount;
      else totalExpense += tx.amount;
      periodTxs.push(tx);
    }
  }

  const openingBalance = initialSum + beforeNet;
  const closingBalance = openingBalance + totalIncome - totalExpense;

  // Saldo per dompet sampai akhir periode
  const allWalletBalancesAtEnd = computeWalletBalances(range.end);
  const walletBalances = walletFilter === 'all'
    ? allWalletBalancesAtEnd
    : allWalletBalancesAtEnd.filter((w) => w.id === walletFilter);

  // Rekap per kategori
  const catMap = getCategoryMap();
  const walMap = getWalletMap();
  const catAgg = new Map();

  for (const tx of periodTxs) {
    const cat = catMap.get(tx.categoryId);
    const key = tx.categoryId || `${tx.type}_lain`;
    if (!catAgg.has(key)) {
      catAgg.set(key, {
        id: key,
        name: cat ? cat.name : 'Lainnya',
        badge: cat?.badge || (tx.type === 'income' ? '📥' : '📤'),
        type: tx.type,
        count: 0,
        total: 0
      });
    }
    const item = catAgg.get(key);
    item.count += 1;
    item.total += tx.amount;
  }

  const categorySummary = Array.from(catAgg.values()).sort((a, b) => {
    if (a.type !== b.type) return a.type === 'income' ? -1 : 1;
    return b.total - a.total;
  });

  // Urutkan transaksi kronologis naik untuk tabel laporan cetak, dan simpan versi terbaru untuk WA
  const chronologicalTxs = [...periodTxs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((tx) => ({
      ...tx,
      categoryName: catMap.get(tx.categoryId)?.name || 'Lainnya',
      walletName: walMap.get(tx.walletId)?.name || 'Pos Kas',
      dateFormatted: formatDateID(tx.date),
      dateShort: formatDateID(tx.date, true)
    }));

  const walletTitleSuffix = walletFilter !== 'all'
    ? ` (${walMap.get(walletFilter)?.name || ''})`
    : '';

  return {
    periodLabel: range.label + walletTitleSuffix,
    openingBalance,
    totalIncome,
    totalExpense,
    closingBalance,
    walletBalances,
    categorySummary,
    chronologicalTxs
  };
}

function renderReport() {
  const data = buildReportDataset();
  const detailMode = document.getElementById('rep-detail-mode').value;

  document.getElementById('rep-period-title').textContent = `Periode Laporan: ${data.periodLabel}`;
  document.getElementById('rep-opening-bal').textContent = formatMoney(data.openingBalance);
  document.getElementById('rep-total-in').textContent = formatMoney(data.totalIncome);
  document.getElementById('rep-total-out').textContent = formatMoney(data.totalExpense);
  document.getElementById('rep-closing-bal').textContent = formatMoney(data.closingBalance);

  // Tabel Saldo Pos Kas
  const wTbody = document.querySelector('#rep-wallets-table tbody');
  wTbody.innerHTML = data.walletBalances.map((w) => `
    <tr>
      <td><strong>${escapeHtml(w.name)}</strong></td>
      <td class="num"><strong>${formatMoney(w.balance)}</strong></td>
    </tr>
  `).join('');

  // Tabel Rekap Kategori
  const cTbody = document.querySelector('#rep-category-table tbody');
  if (data.categorySummary.length === 0) {
    cTbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">Belum ada transaksi pada periode ini.</td></tr>`;
  } else {
    cTbody.innerHTML = data.categorySummary.map((c) => `
      <tr>
        <td>${escapeHtml(c.badge)} ${escapeHtml(c.name)}</td>
        <td>${c.type === 'income' ? '<span style="color:var(--income);font-weight:600;">Pemasukan</span>' : '<span style="color:var(--expense);font-weight:600;">Pengeluaran</span>'}</td>
        <td class="num">${c.count}</td>
        <td class="num" style="font-weight:700;color:${c.type === 'income' ? 'var(--income)' : 'var(--expense)'};">
          ${formatMoney(c.total)}
        </td>
      </tr>
    `).join('');
  }

  // Tabel Rincian Mutasi
  const detailSec = document.getElementById('rep-tx-detail-section');
  detailSec.style.display = detailMode === 'summary' ? 'none' : 'block';

  const txTbody = document.querySelector('#rep-tx-table tbody');
  if (data.chronologicalTxs.length === 0) {
    txTbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Tidak ada mutasi transaksi pada periode ini.</td></tr>`;
  } else {
    txTbody.innerHTML = data.chronologicalTxs.map((tx) => {
      const desc = [tx.categoryName, tx.party, tx.note].filter(Boolean).join(' — ');
      return `
        <tr>
          <td style="white-space:nowrap;">${escapeHtml(tx.dateFormatted)}</td>
          <td>${escapeHtml(desc)}</td>
          <td>${escapeHtml(tx.walletName)}</td>
          <td class="num" style="color:var(--income);font-weight:600;">${tx.type === 'income' ? formatMoney(tx.amount) : '-'}</td>
          <td class="num" style="color:var(--expense);font-weight:600;">${tx.type === 'expense' ? formatMoney(tx.amount) : '-'}</td>
        </tr>
      `;
    }).join('');
  }

  // Blok tanda tangan
  const sec = state.security || {};
  document.getElementById('rep-sig-left-role').textContent = sec.signerLeftRole || 'Ketua / Pengurus';
  document.getElementById('rep-sig-left-name').textContent = sec.signerLeftName ? `( ${sec.signerLeftName} )` : '( ............................ )';
  document.getElementById('rep-sig-right-role').textContent = sec.signerRightRole || 'Bendahara';
  document.getElementById('rep-sig-right-name').textContent = sec.signerRightName ? `( ${sec.signerRightName} )` : '( ............................ )';
}

async function openWhatsAppReportModal() {
  const data = buildReportDataset();
  showToast('Sedang menyiapkan gambar laporan...');

  const { dataUrl, blob } = await renderWhatsAppReportImage({
    profile: state.profile,
    security: state.security,
    periodLabel: data.periodLabel,
    openingBalance: data.openingBalance,
    totalIncome: data.totalIncome,
    totalExpense: data.totalExpense,
    closingBalance: data.closingBalance,
    walletBalances: data.walletBalances,
    categorySummary: data.categorySummary,
    transactions: [...data.chronologicalTxs].reverse(),
    formatMoney
  });

  const slug = (state.profile.shortName || state.profile.appName || 'laporan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

  state.lastWaDataUrl = dataUrl;
  state.lastWaBlob = blob;
  state.lastWaFilename = `laporan-${slug}-${todayISO()}.png`;
  state.lastWaCaption = buildWhatsAppCaption({
    profile: state.profile,
    periodLabel: data.periodLabel,
    openingBalance: data.openingBalance,
    totalIncome: data.totalIncome,
    totalExpense: data.totalExpense,
    closingBalance: data.closingBalance,
    walletBalances: data.walletBalances,
    formatMoney
  });

  document.getElementById('wa-report-img-preview').src = dataUrl;
  document.getElementById('modal-wa-report').classList.add('open');
}

async function shareWhatsAppImageNative() {
  if (!state.lastWaBlob) return;
  const file = new File([state.lastWaBlob], state.lastWaFilename, { type: 'image/png' });

  // 1. Di HP Android / iOS: Web Share API Level 2 langsung melampirkan file PNG ke WhatsApp Group!
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `Laporan Keuangan ${state.profile.appName}`,
        text: state.lastWaCaption
      });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }

  // 2. Fallback Desktop / Browser PC: Salin gambar ke Clipboard (agar bisa Ctrl+V di WA Web) + unduh gambar + buka WA Web
  let copiedImage = false;
  if (navigator.clipboard && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': state.lastWaBlob })
      ]);
      copiedImage = true;
    } catch (_) {}
  }

  // Unduh otomatis file PNG
  const a = document.createElement('a');
  a.href = state.lastWaDataUrl;
  a.download = state.lastWaFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  if (copiedImage) {
    showToast('Gambar disalin ke Clipboard & diunduh! Tekan Ctrl+V di grup WhatsApp Web.');
  } else {
    showToast('Gambar laporan diunduh! Lampirkan gambar tersebut di grup WhatsApp.');
  }

  const waUrl = `https://wa.me/?text=${encodeURIComponent(state.lastWaCaption)}`;
  window.open(waUrl, '_blank', 'noopener');
}

// ---------- CSV / EXCEL EXPORT & IMPORT ----------

function exportTransactionsCSV(txList, filenamePrefix = 'rekap-keuangan') {
  const catMap = getCategoryMap();
  const walMap = getWalletMap();

  const headers = ['Tanggal', 'Jenis', 'Nominal', 'Kategori', 'Pos_Kas', 'Donatur_Penerima', 'Catatan'];
  const escapeCsv = (val) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = txList.map((tx) => [
    tx.date,
    tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
    tx.amount,
    catMap.get(tx.categoryId)?.name || 'Lainnya',
    walMap.get(tx.walletId)?.name || 'Kas Utama',
    tx.party || '',
    tx.note || ''
  ].map(escapeCsv).join(','));

  // Sertakan UTF-8 BOM (\uFEFF) agar Microsoft Excel langsung membaca kolom & karakter dengan benar
  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix}-${todayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showToast('File CSV (Excel) berhasil diunduh.');
}

function parseCSVLine(line, delimiter = ',') {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

async function importTransactionsCSV(file) {
  const text = await file.text();
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    showToast('File CSV kosong atau tidak memiliki baris data.');
    return;
  }

  // Deteksi delimiter koma atau titik-koma (Excel Indonesia sering menyimpan dengan ';')
  const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  let importedCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i], delimiter);
    if (cols.length < 3) continue;

    const [rawDate, rawType, rawAmount, rawCat, rawWal, rawParty, rawNote] = cols;
    const amount = Math.abs(Number(String(rawAmount).replace(/[^0-9.-]/g, '')) || 0);
    if (!amount) continue;

    const isExpense = /keluar|expense|out|debit/i.test(rawType);
    const type = isExpense ? 'expense' : 'income';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();

    // Cari atau buat kategori
    let cat = state.categories.find(
      (c) => c.type === type && c.name.toLowerCase() === (rawCat || '').toLowerCase()
    );
    if (!cat) {
      cat = await db.saveCategory({
        name: rawCat || (type === 'income' ? 'Pemasukan Impor' : 'Pengeluaran Impor'),
        type,
        badge: type === 'income' ? '📥' : '📤'
      });
      state.categories.push(cat);
    }

    // Cari atau pakai dompet pertama
    let wal = state.wallets.find(
      (w) => w.name.toLowerCase() === (rawWal || '').toLowerCase()
    );
    if (!wal) {
      if (rawWal) {
        wal = await db.saveWallet({ name: rawWal, color: state.profile.themeColor, initialBalance: 0 });
        state.wallets.push(wal);
      } else {
        wal = state.wallets[0];
      }
    }

    await db.saveTransaction({
      type,
      amount,
      date,
      categoryId: cat.id,
      walletId: wal.id,
      party: rawParty || '',
      note: rawNote || ''
    });
    importedCount++;
  }

  await reloadState();
  refreshAllViews();
  showToast(`Berhasil mengimpor ${importedCount} transaksi dari CSV!`);
}

// ---------- 5. SETTINGS & CUSTOMIZATION VIEW ----------

function renderSettings() {
  const p = state.profile;
  state.draftThemeColor = p.themeColor || '#0f766e';
  state.draftIconType = p.iconType || 'preset';
  state.draftIconPreset = p.iconPreset || 'masjid';
  state.draftCustomIconUrl = p.customIconDataUrl || '';

  // 1. Kartu Mode / Template Keperluan
  const tplWrap = document.getElementById('settings-template-cards');
  tplWrap.innerHTML = Object.values(WORKSPACE_TEMPLATES).map((tpl) => {
    const isAct = p.activeTemplate === tpl.id;
    return `
      <div class="tpl-card ${isAct ? 'active' : ''}">
        <div>
          <div style="font-weight:750;font-size:0.98rem;display:flex;align-items:center;justify-content:space-between;">
            <span>${escapeHtml(tpl.name)}</span>
            ${isAct ? '<span style="font-size:0.74rem;padding:3px 8px;border-radius:99px;background:var(--primary);color:#fff;">Aktif</span>' : ''}
          </div>
          <p style="font-size:0.83rem;color:var(--text-muted);margin:6px 0 0;">${escapeHtml(tpl.description)}</p>
        </div>
        <div class="btn-row">
          <button type="button" class="mini-btn" data-apply-tpl="${escapeHtml(tpl.id)}" data-tpl-mode="merge" style="flex:1;padding:8px;">
            + Tambah Kategori Template
          </button>
          <button type="button" class="mini-btn" data-apply-tpl="${escapeHtml(tpl.id)}" data-tpl-mode="reset" style="flex:1;padding:8px;color:var(--primary);border-color:var(--primary);">
            Pakai Penuh Template Ini
          </button>
        </div>
      </div>
    `;
  }).join('');

  // 2. Form Profil & Mata Uang
  document.getElementById('set-app-name').value = p.appName || '';
  document.getElementById('set-short-name').value = p.shortName || '';
  document.getElementById('set-subtitle').value = p.subtitle || '';

  const curSel = document.getElementById('set-currency');
  curSel.innerHTML = CURRENCY_PRESETS.map((c) => `
    <option value="${c.code}" ${c.code === p.currency ? 'selected' : ''}>${escapeHtml(c.label)}</option>
  `).join('');

  renderThemeSwatches();
  renderPresetIconPicker();
  updateSettingsIconPreview();

  // 3. Daftar Pos / Dompet Kas
  const wList = document.getElementById('wallets-manage-list');
  const balances = computeWalletBalances();
  wList.innerHTML = balances.map((w) => `
    <div class="manage-row">
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="width:14px;height:14px;border-radius:50%;background:${escapeHtml(w.color)};display:inline-block;"></span>
        <div>
          <div style="font-weight:700;font-size:0.93rem;">${escapeHtml(w.name)}</div>
          <div style="font-size:0.78rem;color:var(--text-muted);">Saldo Awal: ${formatMoney(w.initialBalance)} • Saldo Kini: ${formatMoney(w.balance)}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="mini-btn" data-edit-wallet="${escapeHtml(w.id)}">Edit</button>
        <button type="button" class="mini-btn danger" data-del-wallet="${escapeHtml(w.id)}">Hapus</button>
      </div>
    </div>
  `).join('');

  // 4. Daftar Kategori Pemasukan & Pengeluaran
  const renderCatRows = (type) => state.categories
    .filter((c) => c.type === type)
    .map((c) => `
      <div class="manage-row">
        <div style="font-weight:650;font-size:0.9rem;">${escapeHtml(c.badge || '')} ${escapeHtml(c.name)}</div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="mini-btn" data-edit-cat="${escapeHtml(c.id)}">Edit</button>
          <button type="button" class="mini-btn danger" data-del-cat="${escapeHtml(c.id)}">Hapus</button>
        </div>
      </div>
    `).join('');

  document.getElementById('cats-income-list').innerHTML = renderCatRows('income') || `<div class="empty-state">Belum ada kategori.</div>`;
  document.getElementById('cats-expense-list').innerHTML = renderCatRows('expense') || `<div class="empty-state">Belum ada kategori.</div>`;

  // 5. Hak Akses Bendahara, PIN Admin & Penandatangan
  const sec = state.security || {};
  document.getElementById('sig-left-role').value = sec.signerLeftRole || '';
  document.getElementById('sig-left-name').value = sec.signerLeftName || '';
  document.getElementById('sig-right-role').value = sec.signerRightRole || '';
  document.getElementById('sig-right-name').value = sec.signerRightName || '';
  document.getElementById('set-treasurer-can-edit').checked = Boolean(sec.allowTreasurerEditDelete ?? true);
  document.getElementById('set-pin-enabled').checked = Boolean(sec.pinEnabled);
  document.getElementById('set-pin-code').value = '';
  document.getElementById('set-admin-pin').value = '';

  const adminPinNote = document.getElementById('admin-pin-status-note');
  if (adminPinNote) {
    adminPinNote.innerHTML = sec.adminPinIsDefault
      ? '⚠️ Saat ini masih memakai <strong>PIN Admin bawaan (1234)</strong>. Disarankan segera mengganti dengan 4 angka baru.'
      : '✓ PIN Admin kustom sudah aktif dan melindungi menu Setup Aplikasi.';
  }

  // 6. Multi-Workspace & Shareable Setup Link
  const wsBadge = document.getElementById('active-ws-badge');
  if (wsBadge) {
    wsBadge.textContent = `Buku Kas Aktif: ?ws=${db.workspaceId}`;
  }
  const slugInput = document.getElementById('share-ws-slug');
  if (slugInput && !slugInput.value) {
    const suggested = db.workspaceId !== 'default'
      ? db.workspaceId
      : normalizeWorkspaceId(p.shortName || p.appName);
    slugInput.value = suggested;
  }

  const wsListEl = document.getElementById('local-workspaces-list');
  if (wsListEl) {
    const list = getLocalWorkspacesRegistry();
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    if (list.length === 0) {
      wsListEl.innerHTML = `<div class="empty-state">Belum ada daftar buku kas tersimpan.</div>`;
    } else {
      wsListEl.innerHTML = list.map((item) => {
        const isCurrent = item.id === db.workspaceId;
        const href = item.id === 'default' ? baseUrl : `${baseUrl}?ws=${encodeURIComponent(item.id)}`;
        return `
          <div class="manage-row">
            <div>
              <div style="font-weight:700;font-size:0.93rem;">
                ${escapeHtml(item.appName)}
                ${isCurrent ? '<span style="font-size:0.73rem;margin-left:6px;padding:2px 8px;border-radius:99px;background:var(--primary);color:#fff;">Sedang Dibuka</span>' : ''}
              </div>
              <div style="font-size:0.78rem;color:var(--text-muted);word-break:break-all;">${escapeHtml(href)}</div>
            </div>
            <div>
              ${isCurrent
                ? ''
                : `<a href="${escapeHtml(href)}" class="mini-btn" style="text-decoration:none;display:inline-block;color:var(--primary);border-color:var(--primary);">Buka Buku Kas →</a>`}
            </div>
          </div>
        `;
      }).join('');
    }
  }
}

function renderThemeSwatches() {
  const wrap = document.getElementById('theme-color-swatches');
  wrap.innerHTML = THEME_PRESETS.map((t) => `
    <button type="button" class="color-swatch ${state.draftThemeColor.toLowerCase() === t.color.toLowerCase() ? 'selected' : ''}"
      style="background:${t.color};" title="${escapeHtml(t.name)}" data-pick-color="${t.color}"></button>
  `).join('');
  document.getElementById('set-custom-color').value = state.draftThemeColor;
}

function renderPresetIconPicker() {
  const wrap = document.getElementById('preset-icon-picker');
  wrap.innerHTML = Object.values(PRESET_ICONS).map((ic) => {
    const selected = state.draftIconType === 'preset' && state.draftIconPreset === ic.id;
    return `
      <button type="button" class="icon-option ${selected ? 'selected' : ''}" data-pick-icon="${ic.id}">
        ${ic.svg}
        <span>${escapeHtml(ic.label)}</span>
      </button>
    `;
  }).join('');
}

function updateSettingsIconPreview() {
  const previewEl = document.getElementById('preview-custom-icon');
  renderBrandAvatar(previewEl, {
    themeColor: state.draftThemeColor,
    iconType: state.draftIconType,
    iconPreset: state.draftIconPreset,
    customIconDataUrl: state.draftCustomIconUrl
  });
}

async function persistDraftVisualBranding() {
  if (!state.profile) return;
  const oldTheme = (state.profile.themeColor || '').toLowerCase();
  const newTheme = (state.draftThemeColor || '#0f766e');

  const updated = {
    ...state.profile,
    themeColor: newTheme,
    iconType: state.draftIconType,
    iconPreset: state.draftIconPreset,
    customIconDataUrl: state.draftIconType === 'custom' ? state.draftCustomIconUrl : ''
  };

  // Selaraskan warna dompet utama bawaan jika masih memakai warna tema sebelumnya
  if (oldTheme && oldTheme !== newTheme.toLowerCase()) {
    for (const w of state.wallets) {
      if ((w.color || '').toLowerCase() === oldTheme && /^(w_tunai|w_kas_utama|w_dompet)$/.test(w.id)) {
        await db.saveWallet({ ...w, color: newTheme });
      }
    }
  }

  await db.saveProfile(updated);
  await reloadState();
  await syncBrandingEverywhere(state.profile);
  renderDashboard();
  renderReport();
}

// ---------- PIN LOCK SCREEN ----------

function updateLockButtonsVisibility() {
  const enabled = Boolean(state.security?.pinEnabled && state.security?.pinHash);
  document.getElementById('btn-lock-mobile').style.display = enabled ? 'inline-flex' : 'none';
  document.getElementById('btn-lock-desktop').style.display = enabled ? 'inline-flex' : 'none';
}

function lockScreenNow() {
  if (!state.security?.pinEnabled || !state.security?.pinHash) return;
  if (isAdmin()) setRole('bendahara');
  state.pinBuffer = '';
  updatePinDotsUI();
  document.getElementById('pin-error').textContent = '';
  const overlay = document.getElementById('pin-overlay');
  overlay.classList.add('locked');
  overlay.setAttribute('aria-hidden', 'false');
}

function setupPinLockOnBoot() {
  if (state.security?.pinEnabled && state.security?.pinHash) {
    lockScreenNow();
  }
}

function updatePinDotsUI() {
  const dots = document.querySelectorAll('#pin-dots .pin-dot');
  dots.forEach((dot, idx) => {
    dot.classList.toggle('filled', idx < state.pinBuffer.length);
  });
}

function handlePinInput(digit) {
  if (state.pinBuffer.length >= 4) return;
  state.pinBuffer += digit;
  updatePinDotsUI();
  document.getElementById('pin-error').textContent = '';

  if (state.pinBuffer.length === 4) {
    const enteredHash = hashPin(state.pinBuffer);
    if (enteredHash === state.security.pinHash || enteredHash === state.security.adminPinHash) {
      const overlay = document.getElementById('pin-overlay');
      overlay.classList.remove('locked');
      overlay.setAttribute('aria-hidden', 'true');
      state.pinBuffer = '';
      updatePinDotsUI();
    } else {
      document.getElementById('pin-error').textContent = 'PIN salah, silakan coba lagi.';
      setTimeout(() => {
        state.pinBuffer = '';
        updatePinDotsUI();
      }, 320);
    }
  }
}

// ---------- PWA SERVICE WORKER & INSTALL HANDLERS ----------

function setupPwaAndOfflineHandlers() {
  // Register Service Worker & auto-refresh sekali saat versi baru aktif
  if ('serviceWorker' in navigator) {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.update().catch(() => {});
    }).catch((err) => {
      console.warn('Registrasi Service Worker gagal:', err);
    });
  }

  // Tangkap event beforeinstallprompt di Android / Chrome / Edge
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    showToast('Aplikasi berhasil terpasang di perangkat Anda!');
  });

  // Sembunyikan tombol install jika sudah berjalan dalam mode standalone PWA
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  if (isStandalone) {
    document.getElementById('btn-install-mobile').style.display = 'none';
    document.getElementById('btn-install-desktop').style.display = 'none';
  }

  const handleInstallClick = async () => {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
    } else {
      document.getElementById('modal-install-guide').classList.add('open');
    }
  };

  document.getElementById('btn-install-mobile').addEventListener('click', handleInstallClick);
  document.getElementById('btn-install-desktop').addEventListener('click', handleInstallClick);

  // Status Jaringan Online / Offline
  const syncNetStatus = () => {
    const offline = !navigator.onLine;
    document.getElementById('offline-indicator').style.display = offline ? 'inline-block' : 'none';
    document.getElementById('net-status-desktop').textContent = offline
      ? '⚡ Mode Offline Aktif — Data Tersimpan Lokal'
      : '✓ Tersimpan Otomatis (Offline-First)';
  };
  window.addEventListener('online', syncNetStatus);
  window.addEventListener('offline', syncNetStatus);
  syncNetStatus();
}

// ---------- EVENT LISTENERS ----------

function setupEventListeners() {
  // Navigasi global
  document.body.addEventListener('click', async (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      if (navBtn.dataset.nav === 'form' && state.activeView !== 'form') {
        resetTxForm('income');
      }
      navigateTo(navBtn.dataset.nav);
      return;
    }

    // Tutup modal
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      document.getElementById(closeBtn.dataset.closeModal)?.classList.remove('open');
      return;
    }

    // Lihat foto bukti transaksi
    const recBtn = e.target.closest('[data-view-receipt]');
    if (recBtn) {
      const tx = state.transactions.find((t) => t.id === recBtn.dataset.viewReceipt);
      if (tx?.receiptDataUrl) {
        document.getElementById('modal-receipt-img').src = tx.receiptDataUrl;
        document.getElementById('modal-receipt-view').classList.add('open');
      }
      return;
    }

    // Edit transaksi
    const editTxBtn = e.target.closest('[data-edit-tx]');
    if (editTxBtn) {
      startEditTransaction(editTxBtn.dataset.editTx);
      return;
    }

    // Hapus transaksi
    const delTxBtn = e.target.closest('[data-del-tx]');
    if (delTxBtn) {
      if (!canModifyExistingTransactions()) {
        showToast('Hapus transaksi lama hanya diizinkan untuk Admin.');
        return;
      }
      if (confirm('Hapus catatan transaksi ini?')) {
        await db.deleteTransaction(delTxBtn.dataset.delTx);
        await reloadState();
        refreshAllViews();
        showToast('Transaksi berhasil dihapus.');
      }
      return;
    }

    // Sub-tab Panel Admin
    const adminTabBtn = e.target.closest('[data-admin-tab]');
    if (adminTabBtn) {
      switchAdminSubTab(adminTabBtn.dataset.adminTab);
      return;
    }

    // Terapkan Template Keperluan
    const tplBtn = e.target.closest('[data-apply-tpl]');
    if (tplBtn) {
      const tplId = tplBtn.dataset.applyTpl;
      const mode = tplBtn.dataset.tplMode;
      const tpl = WORKSPACE_TEMPLATES[tplId];
      if (!tpl) return;

      if (mode === 'merge') {
        await db.applyTemplate(tplId, {
          replaceTransactions: false,
          includeSampleData: false,
          overwriteProfile: false,
          mergeMode: true
        });
        await reloadState();
        refreshAllViews();
        showToast(`Kategori & Pos Kas "${tpl.name}" berhasil ditambahkan!`);
      } else {
        const withSample = confirm(
          `Terapkan identitas & kategori template "${tpl.name}"?\n\nKlik OK untuk memuat beserta contoh transaksi awal, atau Cancel bila hanya ingin mengganti profil & kategori tanpa menghapus transaksi Anda.`
        );
        if (withSample) {
          await db.applyTemplate(tplId, {
            replaceTransactions: true,
            includeSampleData: true,
            overwriteProfile: true,
            mergeMode: false
          });
        } else {
          await db.applyTemplate(tplId, {
            replaceTransactions: false,
            includeSampleData: false,
            overwriteProfile: true,
            mergeMode: true
          });
        }
        await reloadState();
        await syncBrandingEverywhere(state.profile);
        refreshAllViews();
        showToast(`Template "${tpl.name}" telah diaktifkan!`);
      }
      return;
    }

    // Edit Dompet / Pos Kas
    const editWalBtn = e.target.closest('[data-edit-wallet]');
    if (editWalBtn) {
      const w = state.wallets.find((x) => x.id === editWalBtn.dataset.editWallet);
      if (w) {
        document.getElementById('edit-wallet-id').value = w.id;
        document.getElementById('wallet-name-input').value = w.name;
        document.getElementById('wallet-init-input').value = w.initialBalance || 0;
        document.getElementById('wallet-color-input').value = w.color || '#0f766e';
        document.getElementById('btn-save-wallet').textContent = '💾 Perbarui Pos Kas';
        document.getElementById('btn-cancel-wallet').style.display = 'inline-flex';
        document.getElementById('wallet-name-input').focus();
      }
      return;
    }

    // Hapus Dompet
    const delWalBtn = e.target.closest('[data-del-wallet]');
    if (delWalBtn) {
      if (state.wallets.length <= 1) {
        showToast('Minimal harus ada 1 Pos / Dompet Kas.');
        return;
      }
      const usedCount = state.transactions.filter((t) => t.walletId === delWalBtn.dataset.delWallet).length;
      const msg = usedCount > 0
        ? `Pos kas ini dipakai oleh ${usedCount} transaksi. Yakin ingin menghapusnya?`
        : 'Hapus Pos / Dompet Kas ini?';
      if (confirm(msg)) {
        await db.deleteWallet(delWalBtn.dataset.delWallet);
        await reloadState();
        refreshAllViews();
        showToast('Pos kas dihapus.');
      }
      return;
    }

    // Edit Kategori
    const editCatBtn = e.target.closest('[data-edit-cat]');
    if (editCatBtn) {
      const c = state.categories.find((x) => x.id === editCatBtn.dataset.editCat);
      if (c) {
        document.getElementById('edit-cat-id').value = c.id;
        document.getElementById('cat-name-input').value = c.name;
        document.getElementById('cat-type-input').value = c.type;
        document.getElementById('cat-badge-input').value = c.badge || '📥';
        document.getElementById('btn-save-cat').textContent = '💾 Perbarui Kategori';
        document.getElementById('btn-cancel-cat').style.display = 'inline-flex';
        document.getElementById('cat-name-input').focus();
      }
      return;
    }

    // Hapus Kategori
    const delCatBtn = e.target.closest('[data-del-cat]');
    if (delCatBtn) {
      if (confirm('Hapus kategori ini?')) {
        await db.deleteCategory(delCatBtn.dataset.delCat);
        await reloadState();
        refreshAllViews();
        showToast('Kategori dihapus.');
      }
      return;
    }

    // Pilih Swatch Warna Tema (langsung tersimpan & tersinkronisasi)
    const swatch = e.target.closest('[data-pick-color]');
    if (swatch) {
      state.draftThemeColor = swatch.dataset.pickColor;
      applyThemeColor(state.draftThemeColor);
      renderThemeSwatches();
      updateSettingsIconPreview();
      await persistDraftVisualBranding();
      showToast('Warna tema aplikasi & laporan diperbarui!');
      return;
    }

    // Pilih Preset Ikon (langsung tersimpan & tersinkronisasi)
    const iconOpt = e.target.closest('[data-pick-icon]');
    if (iconOpt) {
      state.draftIconType = 'preset';
      state.draftIconPreset = iconOpt.dataset.pickIcon;
      renderPresetIconPicker();
      updateSettingsIconPreview();
      await persistDraftVisualBranding();
      showToast('Ikon aplikasi diperbarui!');
    }
  });

  // Klik area gelap modal untuk menutup
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.remove('open');
    });
  });

  // Tombol Cepat Dashboard
  document.getElementById('btn-quick-income').addEventListener('click', () => {
    resetTxForm('income');
    navigateTo('form');
  });
  document.getElementById('btn-quick-expense').addEventListener('click', () => {
    resetTxForm('expense');
    navigateTo('form');
  });
  document.getElementById('btn-manage-wallets-shortcut').addEventListener('click', () => {
    navigateTo('settings');
    switchAdminSubTab('master');
    setTimeout(() => {
      document.getElementById('card-manage-wallets')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  });

  // Pergantian Peran Bendahara <-> Admin
  document.getElementById('btn-role-switch-desktop').addEventListener('click', handleRoleToggleRequest);
  document.getElementById('btn-role-switch-mobile').addEventListener('click', handleRoleToggleRequest);
  document.getElementById('btn-open-admin-from-bar').addEventListener('click', openAdminLoginModal);
  document.getElementById('btn-exit-admin-banner').addEventListener('click', () => {
    setRole('bendahara');
    showToast('👤 Kembali ke antarmuka Bendahara.');
  });

  document.getElementById('admin-login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const rawPin = document.getElementById('admin-pin-input').value.trim();
    if (hashPin(rawPin) === state.security?.adminPinHash) {
      document.getElementById('modal-admin-login').classList.remove('open');
      setRole('admin');
      navigateTo('settings');
      showToast('🛡️ Mode Admin aktif! Anda kini dapat melakukan setup aplikasi.');
    } else {
      document.getElementById('admin-login-error').textContent = 'PIN Admin salah. Silakan coba lagi.';
      document.getElementById('admin-pin-input').select();
    }
  });
  document.getElementById('btn-dash-to-wa').addEventListener('click', () => {
    navigateTo('reports');
    openWhatsAppReportModal();
  });

  // Chip Periode Dashboard
  document.getElementById('dash-period-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-period]');
    if (!chip) return;
    state.dashPeriod = chip.dataset.period;
    document.querySelectorAll('#dash-period-chips .chip-btn').forEach((c) => {
      c.classList.toggle('active', c === chip);
    });
    document.getElementById('dash-custom-range').style.display =
      state.dashPeriod === 'custom' ? 'flex' : 'none';
    renderDashboard();
  });

  document.getElementById('dash-start-date').addEventListener('change', (e) => {
    state.dashStart = e.target.value;
    renderDashboard();
  });
  document.getElementById('dash-end-date').addEventListener('change', (e) => {
    state.dashEnd = e.target.value;
    renderDashboard();
  });

  // Form Transaksi: Toggle Jenis
  document.querySelectorAll('.type-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTxFormType(btn.dataset.txType));
  });

  // Chip Nominal Cepat
  document.getElementById('quick-nominal-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.nominal-chip');
    if (!chip) return;
    const input = document.getElementById('tx-amount');
    if (chip.dataset.clear) {
      input.value = '';
    } else if (chip.dataset.add) {
      input.value = (Number(input.value) || 0) + Number(chip.dataset.add);
    }
    input.focus();
  });

  // Unggah Foto Bukti / Nota
  document.getElementById('tx-receipt').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.txReceiptDataUrl = await compressImageFile(file, 900, 0.78);
      document.getElementById('tx-receipt-preview').src = state.txReceiptDataUrl;
      document.getElementById('tx-receipt-preview-wrap').style.display = 'flex';
    } catch (_) {
      showToast('Gagal memuat foto bukti.');
    }
  });

  document.getElementById('btn-remove-receipt').addEventListener('click', () => {
    state.txReceiptDataUrl = '';
    document.getElementById('tx-receipt').value = '';
    document.getElementById('tx-receipt-preview-wrap').style.display = 'none';
  });

  document.getElementById('btn-cancel-edit').addEventListener('click', () => {
    resetTxForm('income');
    navigateTo('history');
  });

  // Submit Form Transaksi
  document.getElementById('tx-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('tx-id').value;
    const amount = Number(document.getElementById('tx-amount').value);
    const date = document.getElementById('tx-date').value;
    const walletId = document.getElementById('tx-wallet').value;
    const categoryId = document.getElementById('tx-category').value;
    const party = document.getElementById('tx-party').value;
    const note = document.getElementById('tx-note').value;

    if (!amount || amount <= 0 || !date || !walletId || !categoryId) {
      showToast('Mohon lengkapi nominal, tanggal, dompet, dan kategori.');
      return;
    }

    const existing = id ? state.transactions.find((t) => t.id === id) : null;
    await db.saveTransaction({
      id: id || undefined,
      type: state.txFormType,
      amount,
      date,
      walletId,
      categoryId,
      party,
      note,
      receiptDataUrl: state.txReceiptDataUrl,
      createdAt: existing?.createdAt
    });

    await reloadState();
    resetTxForm(state.txFormType);
    refreshAllViews();
    navigateTo('dashboard');
    showToast(id ? 'Transaksi berhasil diperbarui!' : 'Transaksi berhasil disimpan!');
  });

  // Filter Riwayat Transaksi
  ['filter-search', 'filter-month', 'filter-type', 'filter-wallet', 'filter-category'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderHistory);
    document.getElementById(id).addEventListener('change', renderHistory);
  });

  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    document.getElementById('filter-search').value = '';
    document.getElementById('filter-month').value = '';
    document.getElementById('filter-type').value = 'all';
    document.getElementById('filter-wallet').value = 'all';
    document.getElementById('filter-category').value = 'all';
    renderHistory();
  });

  // Kontrol Laporan
  document.getElementById('rep-period-mode').addEventListener('change', (e) => {
    const mode = e.target.value;
    document.getElementById('rep-month-wrap').style.display = mode === 'month' ? 'flex' : 'none';
    document.getElementById('rep-custom-start-wrap').style.display = mode === 'custom' ? 'flex' : 'none';
    document.getElementById('rep-custom-end-wrap').style.display = mode === 'custom' ? 'flex' : 'none';
    renderReport();
  });
  ['rep-month', 'rep-start', 'rep-end', 'rep-wallet', 'rep-detail-mode'].forEach((id) => {
    document.getElementById(id).addEventListener('change', renderReport);
  });

  document.getElementById('btn-print-report').addEventListener('click', () => {
    renderReport();
    window.print();
  });

  document.getElementById('btn-export-csv').addEventListener('click', () => {
    const data = buildReportDataset();
    exportTransactionsCSV(data.chronologicalTxs, 'laporan-periode');
  });

  // WhatsApp Image Report Actions
  document.getElementById('btn-generate-wa-image').addEventListener('click', openWhatsAppReportModal);
  document.getElementById('btn-share-wa-native').addEventListener('click', shareWhatsAppImageNative);
  document.getElementById('btn-download-wa-img').addEventListener('click', () => {
    if (!state.lastWaDataUrl) return;
    const a = document.createElement('a');
    a.href = state.lastWaDataUrl;
    a.download = state.lastWaFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Gambar laporan berhasil diunduh (.PNG)!');
  });
  document.getElementById('btn-copy-wa-text').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(state.lastWaCaption);
      showToast('Teks ringkasan laporan disalin! Membuka WhatsApp...');
    } catch (_) {}
    window.open(`https://wa.me/?text=${encodeURIComponent(state.lastWaCaption)}`, '_blank', 'noopener');
  });

  // Pengaturan: Warna Kustom & Upload Logo Kustom (langsung tersimpan otomatis)
  document.getElementById('set-custom-color').addEventListener('input', (e) => {
    state.draftThemeColor = e.target.value;
    applyThemeColor(state.draftThemeColor);
    renderThemeSwatches();
    updateSettingsIconPreview();
  });

  document.getElementById('set-custom-color').addEventListener('change', async (e) => {
    state.draftThemeColor = e.target.value;
    await persistDraftVisualBranding();
    showToast('Warna tema kustom berhasil diterapkan ke aplikasi & laporan!');
  });

  document.getElementById('set-logo-upload').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.draftCustomIconUrl = await compressImageFile(file, 512, 0.9);
      state.draftIconType = 'custom';
      renderPresetIconPicker();
      updateSettingsIconPreview();
      await persistDraftVisualBranding();
      showToast('Logo kustom berhasil diterapkan!');
    } catch (_) {
      showToast('Gagal membaca file gambar logo.');
    }
  });

  // Simpan Profil & Identitas Aplikasi
  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const updated = {
      ...state.profile,
      appName: document.getElementById('set-app-name').value.trim() || 'KasKu',
      shortName: document.getElementById('set-short-name').value.trim() || 'KasKu',
      subtitle: document.getElementById('set-subtitle').value.trim(),
      currency: document.getElementById('set-currency').value,
      themeColor: state.draftThemeColor,
      iconType: state.draftIconType,
      iconPreset: state.draftIconPreset,
      customIconDataUrl: state.draftIconType === 'custom' ? state.draftCustomIconUrl : ''
    };
    await db.saveProfile(updated);
    await reloadState();
    await syncBrandingEverywhere(state.profile);
    refreshAllViews();
    showToast('Identitas aplikasi, tema & ikon PWA berhasil diperbarui!');
  });

  // Generator Aset PWA (Unduh manifest.json + icon-192.png + icon-512.png)
  document.getElementById('btn-download-pwa-pack').addEventListener('click', async () => {
    const previewProfile = {
      ...state.profile,
      appName: document.getElementById('set-app-name').value.trim() || state.profile.appName,
      shortName: document.getElementById('set-short-name').value.trim() || state.profile.shortName,
      subtitle: document.getElementById('set-subtitle').value.trim(),
      themeColor: state.draftThemeColor,
      iconType: state.draftIconType,
      iconPreset: state.draftIconPreset,
      customIconDataUrl: state.draftIconType === 'custom' ? state.draftCustomIconUrl : ''
    };
    await downloadPwaAssetPack(previewProfile);
    showToast('Mengunduh icon-192.png, icon-512.png, dan manifest.json...');
  });

  // Simpan Dompet / Pos Kas
  document.getElementById('wallet-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-wallet-id').value;
    const name = document.getElementById('wallet-name-input').value.trim();
    const initialBalance = Number(document.getElementById('wallet-init-input').value) || 0;
    const color = document.getElementById('wallet-color-input').value;
    if (!name) return;

    const existing = id ? state.wallets.find((w) => w.id === id) : null;
    await db.saveWallet({ id: id || undefined, name, initialBalance, color, order: existing?.order });

    document.getElementById('edit-wallet-id').value = '';
    document.getElementById('wallet-name-input').value = '';
    document.getElementById('wallet-init-input').value = '0';
    document.getElementById('btn-save-wallet').textContent = '➕ Simpan Pos Kas';
    document.getElementById('btn-cancel-wallet').style.display = 'none';

    await reloadState();
    refreshAllViews();
    showToast('Pos / Dompet Kas berhasil disimpan.');
  });

  document.getElementById('btn-cancel-wallet').addEventListener('click', () => {
    document.getElementById('edit-wallet-id').value = '';
    document.getElementById('wallet-name-input').value = '';
    document.getElementById('wallet-init-input').value = '0';
    document.getElementById('btn-save-wallet').textContent = '➕ Simpan Pos Kas';
    document.getElementById('btn-cancel-wallet').style.display = 'none';
  });

  // Simpan Kategori
  document.getElementById('category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-cat-id').value;
    const name = document.getElementById('cat-name-input').value.trim();
    const type = document.getElementById('cat-type-input').value;
    const badge = document.getElementById('cat-badge-input').value.trim() || (type === 'income' ? '📥' : '📤');
    if (!name) return;

    const existing = id ? state.categories.find((c) => c.id === id) : null;
    await db.saveCategory({ id: id || undefined, name, type, badge, order: existing?.order });

    document.getElementById('edit-cat-id').value = '';
    document.getElementById('cat-name-input').value = '';
    document.getElementById('btn-save-cat').textContent = '➕ Simpan Kategori';
    document.getElementById('btn-cancel-cat').style.display = 'none';

    await reloadState();
    refreshAllViews();
    showToast('Kategori berhasil disimpan.');
  });

  document.getElementById('btn-cancel-cat').addEventListener('click', () => {
    document.getElementById('edit-cat-id').value = '';
    document.getElementById('cat-name-input').value = '';
    document.getElementById('btn-save-cat').textContent = '➕ Simpan Kategori';
    document.getElementById('btn-cancel-cat').style.display = 'none';
  });

  // Simpan Hak Akses, PIN Admin, PIN Bendahara & Penandatangan
  document.getElementById('security-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isAdmin()) return;

    const rawAdminPin = document.getElementById('set-admin-pin').value.trim();
    let adminPinHash = state.security?.adminPinHash;
    let adminPinIsDefault = Boolean(state.security?.adminPinIsDefault);

    if (rawAdminPin) {
      if (!/^\d{4}$/.test(rawAdminPin)) {
        showToast('PIN Admin baru harus terdiri dari tepat 4 angka (0-9).');
        return;
      }
      adminPinHash = hashPin(rawAdminPin);
      adminPinIsDefault = false;
    }

    const allowTreasurerEditDelete = document.getElementById('set-treasurer-can-edit').checked;
    const pinEnabled = document.getElementById('set-pin-enabled').checked;
    const rawPin = document.getElementById('set-pin-code').value.trim();

    let pinHash = state.security?.pinHash || '';
    if (pinEnabled) {
      if (rawPin) {
        if (!/^\d{4}$/.test(rawPin)) {
          showToast('PIN Kunci Layar Bendahara harus terdiri dari tepat 4 angka (0-9).');
          return;
        }
        pinHash = hashPin(rawPin);
      } else if (!pinHash) {
        showToast('Masukkan 4 angka PIN Kunci Layar Bendahara untuk mengaktifkannya.');
        return;
      }
    }

    await db.saveSecurity({
      adminPinHash,
      adminPinIsDefault,
      allowTreasurerEditDelete,
      pinEnabled,
      pinHash: pinEnabled ? pinHash : '',
      signerLeftRole: document.getElementById('sig-left-role').value.trim() || 'Ketua / Pengurus',
      signerLeftName: document.getElementById('sig-left-name').value.trim(),
      signerRightRole: document.getElementById('sig-right-role').value.trim() || 'Bendahara',
      signerRightName: document.getElementById('sig-right-name').value.trim()
    });

    await reloadState();
    refreshAllViews();
    showToast('Hak akses Bendahara, PIN Admin & nama pengurus berhasil disimpan!');
  });

  // Tombol Kunci Layar Manual + Keypad PIN
  document.getElementById('btn-lock-mobile').addEventListener('click', lockScreenNow);
  document.getElementById('btn-lock-desktop').addEventListener('click', lockScreenNow);

  document.getElementById('pin-pad').addEventListener('click', (e) => {
    const key = e.target.closest('.pin-key');
    if (!key) return;
    if (key.dataset.digit !== undefined) {
      handlePinInput(key.dataset.digit);
    } else if (key.dataset.action === 'back') {
      state.pinBuffer = state.pinBuffer.slice(0, -1);
      updatePinDotsUI();
    } else if (key.dataset.action === 'clear') {
      state.pinBuffer = '';
      updatePinDotsUI();
    }
  });

  // Backup JSON, Restore JSON, Ekspor CSV & Impor CSV
  document.getElementById('btn-backup-json').addEventListener('click', async () => {
    const backup = await db.exportBackupJSON();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const slug = (state.profile.shortName || 'kasku').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-${slug}-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast('File Backup JSON penuh berhasil diunduh.');
  });

  document.getElementById('input-restore-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!confirm(`Pulihkan data dari backup "${parsed.profile?.appName || file.name}"?\nSeluruh data saat ini akan digantikan oleh isi backup.`)) {
        e.target.value = '';
        return;
      }
      await db.importBackupJSON(parsed);
      await reloadState();
      await syncBrandingEverywhere(state.profile);
      refreshAllViews();
      showToast('Data backup JSON berhasil dipulihkan!');
    } catch (err) {
      showToast('Gagal memulihkan file JSON: ' + err.message);
    }
    e.target.value = '';
  });

  document.getElementById('btn-settings-export-csv').addEventListener('click', () => {
    exportTransactionsCSV(state.transactions, 'semua-transaksi');
  });

  document.getElementById('input-import-csv').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importTransactionsCSV(file);
    } catch (err) {
      showToast('Gagal mengimpor CSV: ' + err.message);
    }
    e.target.value = '';
  });

  document.getElementById('btn-clear-tx').addEventListener('click', async () => {
    if (confirm('Yakin ingin menghapus SEMUA catatan transaksi? (Identitas lembaga, dompet, dan kategori tetap dipertahankan)')) {
      await db.clearAllTransactions();
      await reloadState();
      refreshAllViews();
      showToast('Seluruh transaksi telah dikosongkan.');
    }
  });

  // Generator Link Setup untuk Bendahara & Multi-Workspace
  document.getElementById('btn-build-setup-link').addEventListener('click', async () => {
    const rawSlug = document.getElementById('share-ws-slug').value;
    const slug = normalizeWorkspaceId(rawSlug || state.profile.shortName || 'kas');
    document.getElementById('share-ws-slug').value = slug;

    const payload = await db.buildShareableSetupPayload();
    const encoded = encodeSetupPayload(payload);
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const fullLink = `${baseUrl}?ws=${encodeURIComponent(slug)}#setup=${encoded}`;

    document.getElementById('generated-link-output').value = fullLink;
    document.getElementById('generated-link-box').style.display = 'block';
    showToast('Link Setup Bendahara siap disalin & dikirim!');
  });

  document.getElementById('btn-copy-setup-link').addEventListener('click', async () => {
    const link = document.getElementById('generated-link-output').value;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      showToast('Link berhasil disalin ke Clipboard!');
    } catch (_) {
      document.getElementById('generated-link-output').select();
      document.execCommand('copy');
      showToast('Link disalin!');
    }
  });

  document.getElementById('btn-wa-setup-link').addEventListener('click', () => {
    const link = document.getElementById('generated-link-output').value;
    if (!link) return;
    const msg = [
      `Assalamu'alaikum / Salam, berikut link Aplikasi *${state.profile.appName}* yang sudah disetup:`,
      '',
      link,
      '',
      `Silakan buka link di atas menggunakan browser HP (Chrome/Safari), lalu tekan tombol *Install* agar terpasang di layar utama HP.`
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  document.getElementById('new-workspace-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const wsId = normalizeWorkspaceId(document.getElementById('new-ws-id').value);
    const wsName = document.getElementById('new-ws-name').value.trim();
    const tpl = document.getElementById('new-ws-tpl').value;
    const clean = document.getElementById('new-ws-clean').checked ? '1' : '0';

    if (!wsId || !wsName) {
      showToast('Mohon isi kode URL unik dan nama buku kas.');
      return;
    }

    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const targetUrl = `${baseUrl}?ws=${encodeURIComponent(wsId)}&tpl=${encodeURIComponent(tpl)}&name=${encodeURIComponent(wsName)}&clean=${clean}`;
    window.location.href = targetUrl;
  });
}

// Jalankan aplikasi saat DOM siap
document.addEventListener('DOMContentLoaded', initApp);
