/**
 * db.js
 * Offline-First Data Repository berbasis IndexedDB (dengan fallback & fast-cache localStorage).
 * Dirancang modular dengan CloudAdapter Hook agar mudah dihubungkan ke Supabase / Firebase.
 */

import { WORKSPACE_TEMPLATES, generateSampleTransactions } from './templates.js';

export const BASE_DB_NAME = 'KasKuPWA_DB';
export const DB_VERSION = 1;
const LS_REGISTRY_KEY = 'kasku_workspaces_registry_v1';

/**
 * Normalisasi kode workspace dari URL (?ws=...)
 */
export function normalizeWorkspaceId(raw) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return clean || 'default';
}

export function getActiveWorkspaceIdFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return normalizeWorkspaceId(params.get('ws'));
  } catch (_) {
    return 'default';
  }
}

export function getDbNameForWorkspace(wsId) {
  const id = normalizeWorkspaceId(wsId);
  return id === 'default' ? BASE_DB_NAME : `${BASE_DB_NAME}__${id}`;
}

/**
 * Daftar Buku Kas (Workspace) yang pernah dibuka/dibuat di perangkat ini
 */
export function getLocalWorkspacesRegistry() {
  try {
    const raw = localStorage.getItem(LS_REGISTRY_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return [];
}

export function registerWorkspaceInLocalRegistry(wsId, appName, templateId = '') {
  try {
    const id = normalizeWorkspaceId(wsId);
    const list = getLocalWorkspacesRegistry();
    const idx = list.findIndex((w) => w.id === id);
    const entry = {
      id,
      appName: appName || id,
      templateId,
      updatedAt: Date.now()
    };
    if (idx >= 0) list[idx] = { ...list[idx], ...entry };
    else list.push(entry);
    localStorage.setItem(LS_REGISTRY_KEY, JSON.stringify(list));
  } catch (_) {}
}

/**
 * Encode & Decode paket konfigurasi setup Admin ke Base64URL (untuk fitur Share Setup Link #setup=...)
 */
export function encodeSetupPayload(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSetupPayload(b64url) {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Hash ringan deterministik untuk kunci PIN lokal (Bendahara & Admin)
 */
export function hashPin(pin) {
  let h = 2166136261;
  const str = `kasku_pin_${pin}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export const DEFAULT_ADMIN_PIN = '1234';

export function getDefaultSecurity() {
  return {
    adminPinHash: hashPin(DEFAULT_ADMIN_PIN),
    adminPinIsDefault: true,
    allowTreasurerEditDelete: true,
    pinEnabled: false,
    pinHash: '',
    signerLeftRole: 'Ketua / Pengurus',
    signerLeftName: '',
    signerRightRole: 'Bendahara',
    signerRightName: ''
  };
}

class FinanceRepository {
  constructor() {
    this.workspaceId = getActiveWorkspaceIdFromUrl();
    this.dbName = getDbNameForWorkspace(this.workspaceId);
    this.lsFallbackKey = `kasku_pwa_fallback_v1__${this.workspaceId}`;
    this.lsQuickBootKey = `kasku_quick_boot_v1__${this.workspaceId}`;
    this.db = null;
    this.useFallback = false;
    this.cloudAdapter = null; // Opsional: pasang adapter Supabase / Firebase di masa depan
  }

  /**
   * Pasang adapter cloud (mis. Supabase / Firebase) tanpa mengubah kode UI.
   * Adapter cukup mengimplementasikan: onUpsert(collection, record) & onDelete(collection, id)
   */
  registerCloudAdapter(adapter) {
    this.cloudAdapter = adapter;
  }

  async init() {
    if (this.db || this.useFallback) return;

    if (!('indexedDB' in window)) {
      this.useFallback = true;
      await this._ensureSeeded();
      return;
    }

    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(this.dbName, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('wallets')) {
            db.createObjectStore('wallets', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('categories')) {
            db.createObjectStore('categories', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('transactions')) {
            const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
            txStore.createIndex('by_date', 'date', { unique: false });
            txStore.createIndex('by_type', 'type', { unique: false });
          }
          if (!db.objectStoreNames.contains('pwa_assets')) {
            db.createObjectStore('pwa_assets', { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('IndexedDB tidak tersedia, beralih ke localStorage:', err);
      this.useFallback = true;
    }

    await this._ensureSeeded();
  }

  // ---------- LOW-LEVEL HELPERS ----------

  _readFallbackState() {
    try {
      const raw = localStorage.getItem(this.lsFallbackKey);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { settings: {}, wallets: [], categories: [], transactions: [], pwa_assets: {} };
  }

  _writeFallbackState(state) {
    localStorage.setItem(this.lsFallbackKey, JSON.stringify(state));
  }

  async _getAll(storeName) {
    if (this.useFallback) {
      const st = this._readFallbackState();
      return st[storeName] || [];
    }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async _get(storeName, key) {
    if (this.useFallback) {
      const st = this._readFallbackState();
      if (storeName === 'settings' || storeName === 'pwa_assets') {
        return st[storeName]?.[key] ?? null;
      }
      return (st[storeName] || []).find((x) => x.id === key) || null;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async _put(storeName, value) {
    if (this.useFallback) {
      const st = this._readFallbackState();
      if (storeName === 'settings' || storeName === 'pwa_assets') {
        st[storeName] = st[storeName] || {};
        st[storeName][value.key] = value;
      } else {
        const list = st[storeName] || [];
        const idx = list.findIndex((x) => x.id === value.id);
        if (idx >= 0) list[idx] = value;
        else list.push(value);
        st[storeName] = list;
      }
      this._writeFallbackState(st);
    } else {
      await new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    if (this.cloudAdapter && storeName !== 'pwa_assets') {
      try {
        await this.cloudAdapter.onUpsert?.(storeName, value);
      } catch (err) {
        console.warn('Cloud sync upsert ditunda (offline):', err);
      }
    }
    return value;
  }

  async _delete(storeName, key) {
    if (this.useFallback) {
      const st = this._readFallbackState();
      if (storeName === 'settings' || storeName === 'pwa_assets') {
        delete st[storeName]?.[key];
      } else {
        st[storeName] = (st[storeName] || []).filter((x) => x.id !== key);
      }
      this._writeFallbackState(st);
    } else {
      await new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    if (this.cloudAdapter && storeName !== 'pwa_assets') {
      try {
        await this.cloudAdapter.onDelete?.(storeName, key);
      } catch (err) {
        console.warn('Cloud sync delete ditunda (offline):', err);
      }
    }
  }

  async _clearStore(storeName) {
    if (this.useFallback) {
      const st = this._readFallbackState();
      st[storeName] = (storeName === 'settings' || storeName === 'pwa_assets') ? {} : [];
      this._writeFallbackState(st);
      return;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------- SEED INITIAL DATA ----------

  async _ensureSeeded() {
    // 1. Cek apakah URL membawa paket Setup Link dari Admin (#setup=...)
    const hash = window.location.hash || '';
    const setupMatch = hash.match(/[#&]setup=([A-Za-z0-9_-]+)/);
    const alreadyInit = await this.getSetting('initialized');

    if (setupMatch) {
      try {
        const payload = decodeSetupPayload(setupMatch[1]);
        let shouldApply = !alreadyInit;
        if (alreadyInit) {
          shouldApply = confirm(
            `Terapkan pengaturan Buku Kas "${payload.p?.appName || this.workspaceId}" dari Link Setup Admin?\n(Catatan transaksi Anda yang sudah ada di perangkat ini tidak akan dihapus)`
          );
        }
        if (shouldApply) {
          await this.applySharedSetupPayload(payload, { preserveTransactions: Boolean(alreadyInit) });
        }
        // Bersihkan #setup=... dari URL agar rapi saat di-bookmark / di-install ke layar utama
        const cleanUrl = window.location.pathname + window.location.search;
        window.history.replaceState(null, '', cleanUrl);
        return;
      } catch (err) {
        console.warn('Gagal membaca parameter #setup dari URL:', err);
      }
    }

    if (alreadyInit) {
      const prof = await this.getProfile();
      registerWorkspaceInLocalRegistry(this.workspaceId, prof.appName, prof.activeTemplate);
      return;
    }

    // 2. Auto-deteksi template & nama awal dari parameter URL (?ws=...&tpl=...&name=...&clean=1)
    const params = new URLSearchParams(window.location.search);
    let tplId = params.get('tpl') || '';
    if (!WORKSPACE_TEMPLATES[tplId]) {
      if (/pribadi|keluarga|rumah|usaha|umkm|toko/i.test(this.workspaceId)) {
        tplId = 'umum';
      } else if (/rt|rw|warga|org|komunitas/i.test(this.workspaceId)) {
        tplId = 'organisasi';
      } else {
        tplId = 'masjid';
      }
    }

    const cleanEmpty = params.get('clean') === '1';
    await this.applyTemplate(tplId, {
      replaceTransactions: true,
      includeSampleData: !cleanEmpty,
      overwriteProfile: true
    });

    const urlName = (params.get('name') || '').trim();
    const urlSub = (params.get('sub') || '').trim();
    if (urlName || urlSub) {
      const currentProf = await this.getProfile();
      await this.saveProfile({
        ...currentProf,
        appName: urlName || currentProf.appName,
        shortName: (urlName || currentProf.shortName).slice(0, 20),
        subtitle: urlSub || currentProf.subtitle
      });
    }

    await this.setSetting('security', getDefaultSecurity());
    await this.setSetting('initialized', true);

    // Bersihkan parameter bootstrap sekali pakai (tpl/name/sub/clean) & sisakan ?ws=... saja
    if (params.has('tpl') || params.has('name') || params.has('sub') || params.has('clean')) {
      const nextUrl = this.workspaceId === 'default'
        ? window.location.pathname
        : `${window.location.pathname}?ws=${encodeURIComponent(this.workspaceId)}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }

  /**
   * Membangun paket ringkas Setup Admin untuk dibagikan via URL (#setup=...) ke HP Bendahara
   */
  async buildShareableSetupPayload() {
    const [profile, security, wallets, categories] = await Promise.all([
      this.getProfile(),
      this.getSecurity(),
      this.getWallets(),
      this.getCategories()
    ]);

    // Jangan sertakan gambar base64 besar di URL agar link tetap pendek & aman dibuka di WhatsApp
    const compactProfile = {
      ...profile,
      iconType: profile.iconType === 'custom' ? 'preset' : profile.iconType,
      customIconDataUrl: ''
    };

    return {
      v: 1,
      p: compactProfile,
      s: {
        adminPinHash: security.adminPinHash,
        adminPinIsDefault: security.adminPinIsDefault,
        allowTreasurerEditDelete: security.allowTreasurerEditDelete,
        signerLeftRole: security.signerLeftRole,
        signerLeftName: security.signerLeftName,
        signerRightRole: security.signerRightRole,
        signerRightName: security.signerRightName
      },
      w: wallets,
      c: categories
    };
  }

  async applySharedSetupPayload(payload, { preserveTransactions = true } = {}) {
    if (!payload || !payload.p) return;
    await this.saveProfile(payload.p);

    if (Array.isArray(payload.w) && payload.w.length > 0) {
      await this._clearStore('wallets');
      for (const w of payload.w) await this._put('wallets', w);
    }
    if (Array.isArray(payload.c) && payload.c.length > 0) {
      await this._clearStore('categories');
      for (const c of payload.c) await this._put('categories', c);
    }
    if (!preserveTransactions) {
      await this._clearStore('transactions');
    }

    const curSec = await this.getSecurity();
    if (payload.s) {
      await this.saveSecurity({
        ...curSec,
        adminPinHash: payload.s.adminPinHash || curSec.adminPinHash,
        adminPinIsDefault: payload.s.adminPinIsDefault ?? curSec.adminPinIsDefault,
        allowTreasurerEditDelete: payload.s.allowTreasurerEditDelete ?? true,
        signerLeftRole: payload.s.signerLeftRole || curSec.signerLeftRole,
        signerLeftName: payload.s.signerLeftName || '',
        signerRightRole: payload.s.signerRightRole || curSec.signerRightRole,
        signerRightName: payload.s.signerRightName || ''
      });
    }
    await this.setSetting('initialized', true);
  }

  // ---------- SETTINGS & PROFILE ----------

  async getSetting(key, defaultValue = null) {
    const row = await this._get('settings', key);
    return row ? row.value : defaultValue;
  }

  async setSetting(key, value) {
    await this._put('settings', { key, value });
    if (key === 'profile') {
      registerWorkspaceInLocalRegistry(this.workspaceId, value.appName, value.activeTemplate);
      try {
        localStorage.setItem(this.lsQuickBootKey, JSON.stringify({
          appName: value.appName,
          themeColor: value.themeColor
        }));
      } catch (_) {}
    }
    return value;
  }

  async getProfile() {
    const fallback = WORKSPACE_TEMPLATES.masjid.profile;
    return (await this.getSetting('profile')) || { ...fallback, activeTemplate: 'masjid' };
  }

  async saveProfile(profile) {
    return this.setSetting('profile', profile);
  }

  async getSecurity() {
    const saved = await this.getSetting('security');
    const defaults = getDefaultSecurity();
    if (!saved) return defaults;
    return {
      ...defaults,
      ...saved,
      adminPinHash: saved.adminPinHash || defaults.adminPinHash,
      adminPinIsDefault: saved.adminPinHash ? Boolean(saved.adminPinIsDefault) : true,
      allowTreasurerEditDelete: saved.allowTreasurerEditDelete ?? true
    };
  }

  async saveSecurity(security) {
    return this.setSetting('security', security);
  }

  // ---------- TEMPLATE APPLICATION ----------

  async applyTemplate(templateId, options = {}) {
    const {
      replaceTransactions = false,
      includeSampleData = false,
      overwriteProfile = true,
      mergeMode = false
    } = options;

    const tpl = WORKSPACE_TEMPLATES[templateId] || WORKSPACE_TEMPLATES.masjid;

    if (overwriteProfile) {
      await this.saveProfile({
        ...tpl.profile,
        activeTemplate: tpl.id
      });
    } else {
      const current = await this.getProfile();
      await this.saveProfile({ ...current, activeTemplate: tpl.id });
    }

    if (!mergeMode) {
      await this._clearStore('wallets');
      await this._clearStore('categories');
    }

    for (let i = 0; i < tpl.wallets.length; i++) {
      await this._put('wallets', { ...tpl.wallets[i], order: i });
    }
    for (let i = 0; i < tpl.categories.length; i++) {
      await this._put('categories', { ...tpl.categories[i], order: i });
    }

    if (replaceTransactions) {
      await this._clearStore('transactions');
      if (includeSampleData) {
        const samples = generateSampleTransactions(tpl.id);
        for (const tx of samples) {
          await this._put('transactions', tx);
        }
      }
    }
  }

  // ---------- WALLETS (DOMPET / POS KAS) ----------

  async getWallets() {
    const list = await this._getAll('wallets');
    return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  async saveWallet(wallet) {
    const record = {
      id: wallet.id || `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: wallet.name.trim(),
      color: wallet.color || '#0f766e',
      initialBalance: Number(wallet.initialBalance) || 0,
      order: wallet.order ?? Date.now()
    };
    return this._put('wallets', record);
  }

  async deleteWallet(id) {
    return this._delete('wallets', id);
  }

  // ---------- CATEGORIES ----------

  async getCategories() {
    const list = await this._getAll('categories');
    return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  async saveCategory(cat) {
    const record = {
      id: cat.id || `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cat.name.trim(),
      type: cat.type === 'expense' ? 'expense' : 'income',
      badge: cat.badge?.trim() || (cat.type === 'expense' ? '📤' : '📥'),
      order: cat.order ?? Date.now()
    };
    return this._put('categories', record);
  }

  async deleteCategory(id) {
    return this._delete('categories', id);
  }

  // ---------- TRANSACTIONS ----------

  async getTransactions() {
    const list = await this._getAll('transactions');
    return list.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  async saveTransaction(tx) {
    const now = Date.now();
    const record = {
      id: tx.id || `tx_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type: tx.type === 'expense' ? 'expense' : 'income',
      amount: Math.abs(Number(tx.amount) || 0),
      date: tx.date,
      categoryId: tx.categoryId,
      walletId: tx.walletId,
      party: (tx.party || '').trim(),
      note: (tx.note || '').trim(),
      receiptDataUrl: tx.receiptDataUrl || '',
      createdAt: tx.createdAt || now,
      updatedAt: now
    };
    return this._put('transactions', record);
  }

  async deleteTransaction(id) {
    return this._delete('transactions', id);
  }

  // ---------- DYNAMIC PWA ASSETS ----------

  async savePwaAsset(key, value) {
    if (this.useFallback) return; // Blob tidak disimpan di localStorage
    return this._put('pwa_assets', { key, value, updatedAt: Date.now() });
  }

  async getPwaAsset(key) {
    const row = await this._get('pwa_assets', key);
    return row ? row.value : null;
  }

  // ---------- FULL BACKUP & RESTORE ----------

  async exportBackupJSON() {
    const [profile, security, wallets, categories, transactions] = await Promise.all([
      this.getProfile(),
      this.getSecurity(),
      this.getWallets(),
      this.getCategories(),
      this.getTransactions()
    ]);

    return {
      app: 'KasKu-PWA',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile,
      security: {
        allowTreasurerEditDelete: security.allowTreasurerEditDelete ?? true,
        signerLeftRole: security.signerLeftRole || 'Ketua / Pengurus',
        signerLeftName: security.signerLeftName || '',
        signerRightRole: security.signerRightRole || 'Bendahara',
        signerRightName: security.signerRightName || ''
      },
      wallets,
      categories,
      transactions
    };
  }

  async importBackupJSON(payload) {
    if (!payload || !Array.isArray(payload.wallets) || !Array.isArray(payload.categories) || !Array.isArray(payload.transactions)) {
      throw new Error('Format file backup JSON tidak valid.');
    }

    await this._clearStore('wallets');
    await this._clearStore('categories');
    await this._clearStore('transactions');

    if (payload.profile) {
      await this.saveProfile(payload.profile);
    }
    if (payload.security) {
      const currentSec = await this.getSecurity();
      await this.saveSecurity({
        ...currentSec,
        allowTreasurerEditDelete: payload.security.allowTreasurerEditDelete ?? currentSec.allowTreasurerEditDelete,
        signerLeftRole: payload.security.signerLeftRole || currentSec.signerLeftRole,
        signerLeftName: payload.security.signerLeftName || '',
        signerRightRole: payload.security.signerRightRole || currentSec.signerRightRole,
        signerRightName: payload.security.signerRightName || ''
      });
    }

    for (const w of payload.wallets) await this._put('wallets', w);
    for (const c of payload.categories) await this._put('categories', c);
    for (const t of payload.transactions) await this._put('transactions', t);
    await this.setSetting('initialized', true);
  }

  async clearAllTransactions() {
    await this._clearStore('transactions');
  }
}

export const db = new FinanceRepository();
