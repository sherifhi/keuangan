/**
 * branding.js
 * Mengelola tema warna dinamis, render ikon preset / logo unggahan,
 * pembaruan manifest PWA dinamis (via IndexedDB + Service Worker & Blob fallback),
 * serta generator paket aset PWA (icon-192.png, icon-512.png, manifest.json).
 */

import { PRESET_ICONS } from './templates.js';
import { db } from './db.js';

export function hexToRgb(hex) {
  const clean = (hex || '#0f766e').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export function darkenHex(hex, factor = 0.82) {
  const { r, g, b } = hexToRgb(hex);
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lightenHex(hex, mix = 0.88) {
  const { r, g, b } = hexToRgb(hex);
  const blend = (v) => Math.round(v + (255 - v) * mix).toString(16).padStart(2, '0');
  return `#${blend(r)}${blend(g)}${blend(b)}`;
}

/**
 * Terapkan warna tema secara live ke CSS Variables & meta theme-color
 */
export function applyThemeColor(hex) {
  const color = hex || '#0f766e';
  const { r, g, b } = hexToRgb(color);
  const root = document.documentElement;
  root.style.setProperty('--primary', color);
  root.style.setProperty('--primary-dark', darkenHex(color, 0.8));
  root.style.setProperty('--primary-soft', lightenHex(color, 0.88));
  root.style.setProperty('--primary-rgb', `${r}, ${g}, ${b}`);

  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) metaTheme.setAttribute('content', color);
}

/**
 * Render avatar ikon ke dalam elemen HTML
 */
export function renderBrandAvatar(el, profile) {
  if (!el) return;
  if (el.id === 'preview-custom-icon') {
    el.style.background = profile.themeColor || '#0f766e';
  } else {
    el.style.background = '';
  }
  if (profile.iconType === 'custom' && profile.customIconDataUrl) {
    el.innerHTML = `<img src="${profile.customIconDataUrl}" alt="Logo" />`;
  } else {
    const preset = PRESET_ICONS[profile.iconPreset] || PRESET_ICONS.masjid;
    el.innerHTML = preset.svg;
  }
}

/**
 * Menggambar ikon aplikasi (preset SVG atau gambar kustom) ke Canvas ukuran tertentu (mis. 192 / 512)
 */
export async function generateAppIconCanvas(profile, size = 512, rounded = true) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const bg = profile.themeColor || '#0f766e';
  const bgDark = darkenHex(bg, 0.82);

  // Background gradien
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, bgDark);

  ctx.fillStyle = grad;
  if (rounded) {
    const r = size * 0.22;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(size, 0, size, size, r);
    ctx.arcTo(size, size, 0, size, r);
    ctx.arcTo(0, size, 0, 0, r);
    ctx.arcTo(0, 0, size, 0, r);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, size, size);
  }

  // Gambar logo kustom atau SVG preset di tengah
  let imgSrc = '';
  if (profile.iconType === 'custom' && profile.customIconDataUrl) {
    imgSrc = profile.customIconDataUrl;
  } else {
    const preset = PRESET_ICONS[profile.iconPreset] || PRESET_ICONS.masjid;
    const whiteSvg = preset.svg.replace(/currentColor/g, '#ffffff');
    imgSrc = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(whiteSvg);
  }

  try {
    const img = await loadImage(imgSrc);
    if (profile.iconType === 'custom' && profile.customIconDataUrl) {
      // Gambar kustom dengan padding rapi
      const pad = size * 0.12;
      const box = size - pad * 2;
      const ratio = Math.min(box / img.width, box / img.height);
      const w = img.width * ratio;
      const h = img.height * ratio;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    } else {
      const pad = size * 0.16;
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
    }
  } catch (e) {
    // Fallback inisial teks jika gambar gagal dimuat
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(size * 0.42)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = (profile.shortName || profile.appName || 'K').slice(0, 2).toUpperCase();
    ctx.fillText(initials, size / 2, size / 2);
  }

  return canvas;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function canvasToBlob(canvas, type = 'image/png') {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type));
}

/**
 * Memperbarui seluruh identitas aplikasi di DOM + Dynamic PWA Manifest & Icons di IndexedDB
 */
export async function syncBrandingEverywhere(profile) {
  applyThemeColor(profile.themeColor);

  document.title = `${profile.appName} — Manajemen Keuangan`;
  const appleTitle = document.getElementById('meta-apple-title');
  if (appleTitle) appleTitle.setAttribute('content', profile.shortName || profile.appName);

  // Update teks judul & subjudul di Sidebar, Topbar, Laporan, dan Layar PIN
  const titleIds = ['side-brand-title', 'top-brand-title', 'rep-org-name', 'pin-app-name'];
  titleIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = profile.appName;
  });

  const subIds = ['side-brand-subtitle', 'top-brand-subtitle', 'rep-org-sub'];
  subIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = profile.subtitle || 'Manajemen Keuangan Transparan';
  });

  // Update avatar di semua tempat
  const avatarIds = ['side-brand-avatar', 'top-brand-avatar', 'rep-brand-avatar', 'pin-brand-avatar', 'preview-custom-icon'];
  avatarIds.forEach((id) => {
    renderBrandAvatar(document.getElementById(id), profile);
  });

  // Generate PNG icons untuk favicon, apple-touch-icon, dan dynamic PWA manifest
  try {
    const [canvas180, canvas192, canvas512] = await Promise.all([
      generateAppIconCanvas(profile, 180, false),
      generateAppIconCanvas(profile, 192, true),
      generateAppIconCanvas(profile, 512, true)
    ]);

    const dataUrl180 = canvas180.toDataURL('image/png');
    const dataUrl192 = canvas192.toDataURL('image/png');

    const favEl = document.getElementById('link-favicon');
    const appleEl = document.getElementById('link-apple-icon');
    if (favEl) favEl.href = dataUrl192;
    if (appleEl) appleEl.href = dataUrl180;

    const [blob180, blob192, blob512] = await Promise.all([
      canvasToBlob(canvas180),
      canvasToBlob(canvas192),
      canvasToBlob(canvas512)
    ]);

    const wsId = db.workspaceId || 'default';
    const wsQuery = wsId === 'default' ? '' : `ws=${encodeURIComponent(wsId)}&`;
    const startUrl = wsId === 'default' ? './index.html' : `./index.html?ws=${encodeURIComponent(wsId)}`;

    const dynamicManifest = {
      id: startUrl,
      name: profile.appName,
      short_name: (profile.shortName || profile.appName).slice(0, 20),
      description: profile.subtitle || 'Aplikasi Manajemen Keuangan PWA',
      start_url: startUrl,
      scope: './',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: '#f3f6f5',
      theme_color: profile.themeColor || '#0f766e',
      icons: [
        {
          src: `./assets/icons/icon-192.png?${wsQuery}v=${Date.now()}`,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any'
        },
        {
          src: `./assets/icons/icon-512.png?${wsQuery}v=${Date.now()}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable'
        }
      ]
    };

    // Simpan ke IndexedDB agar Service Worker menyajikan manifest & icon kustom dari origin asli!
    await Promise.all([
      db.savePwaAsset('manifest', JSON.stringify(dynamicManifest, null, 2)),
      db.savePwaAsset('icon-192', blob192),
      db.savePwaAsset('icon-512', blob512),
      db.savePwaAsset('apple-touch-icon', blob180)
    ]);

    // Refresh tag <link rel="manifest"> dengan parameter ws & cache-buster agar browser memuat manifest workspace ini
    const manifestLink = document.getElementById('link-manifest');
    if (manifestLink) {
      manifestLink.href = `./manifest.json?${wsQuery}v=${Date.now()}`;
    }
  } catch (err) {
    console.warn('Gagal memperbarui aset ikon dinamis:', err);
  }
}

/**
 * Generator Aset PWA: Mengunduh manifest.json, icon-192.png, dan icon-512.png kustom
 * untuk pengguna yang ingin meng-host secara permanen di server/hosting.
 */
export async function downloadPwaAssetPack(profile) {
  const canvas192 = await generateAppIconCanvas(profile, 192, true);
  const canvas512 = await generateAppIconCanvas(profile, 512, true);

  const manifestObj = {
    name: profile.appName,
    short_name: (profile.shortName || profile.appName).slice(0, 20),
    description: profile.subtitle || 'Aplikasi Manajemen Keuangan PWA',
    start_url: './index.html',
    scope: './',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#f3f6f5',
    theme_color: profile.themeColor || '#0f766e',
    icons: [
      {
        src: './assets/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: './assets/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable'
      }
    ]
  };

  triggerDownloadDataUrl(canvas192.toDataURL('image/png'), 'icon-192.png');
  setTimeout(() => {
    triggerDownloadDataUrl(canvas512.toDataURL('image/png'), 'icon-512.png');
  }, 250);
  setTimeout(() => {
    const blob = new Blob([JSON.stringify(manifestObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDownloadDataUrl(url, 'manifest.json');
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }, 500);
}

function triggerDownloadDataUrl(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Kompres gambar unggahan (logo / foto bukti) agar ringan disimpan offline
 */
export function compressImageFile(file, maxDim = 720, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = async () => {
      // Jika SVG, simpan langsung sebagai data URL tanpa rasterisasi paksa
      if (file.type === 'image/svg+xml') {
        resolve(reader.result);
        return;
      }
      try {
        const img = await loadImage(reader.result);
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
        const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outType, quality));
      } catch (e) {
        reject(e);
      }
    };
    reader.readAsDataURL(file);
  });
}
