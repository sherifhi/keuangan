/**
 * report-image.js
 * Generator Gambar Infografis Laporan Keuangan berbasis HTML5 Canvas (100% Offline, Tanpa Library Eksternal)
 * untuk langsung dikirim ke Grup WhatsApp Jamaah / Warga / Pengurus melalui Web Share API atau Unduh PNG.
 */

import { generateAppIconCanvas, darkenHex, lightenHex } from './branding.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let clipped = str;
  while (clipped.length > 0 && ctx.measureText(clipped + '…').width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped + '…';
}

/**
 * Menghasilkan DataURL & Blob PNG gambar laporan keuangan siap kirim ke Grup WhatsApp
 */
export async function renderWhatsAppReportImage({
  profile,
  security,
  periodLabel,
  openingBalance,
  totalIncome,
  totalExpense,
  closingBalance,
  walletBalances,
  categorySummary,
  transactions,
  formatMoney
}) {
  const W = 1000;
  const PAD = 48;
  const CONTENT_W = W - PAD * 2;

  const incomeCats = categorySummary.filter((c) => c.type === 'income');
  const expenseCats = categorySummary.filter((c) => c.type === 'expense');
  const maxTxRows = Math.min(transactions.length, 8);

  // Hitung tinggi dinamis kanvas secara presisi
  let H = 230; // Header
  H += 210;    // 4 Kotak Ringkasan Saldo
  H += 72 + Math.ceil(Math.max(walletBalances.length, 1) / 2) * 72 + 24; // Saldo Pos Kas (2 kolom)
  H += 70 + Math.max(incomeCats.length, 1) * 52 + 24; // Rekap Pemasukan
  H += 70 + Math.max(expenseCats.length, 1) * 52 + 24; // Rekap Pengeluaran

  if (maxTxRows > 0) {
    H += 74 + maxTxRows * 52 + (transactions.length > maxTxRows ? 44 : 16) + 20;
  }

  const hasSigners = Boolean(security?.signerLeftName || security?.signerRightName);
  if (hasSigners) {
    H += 130;
  }
  H += 74; // Footer timestamp

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const liveCssTheme = typeof document !== 'undefined'
    ? getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
    : '';
  const theme = (liveCssTheme && liveCssTheme.startsWith('#'))
    ? liveCssTheme
    : (profile.themeColor || '#0f766e');
  const themeDark = darkenHex(theme, 0.8);
  const themeSoft = lightenHex(theme, 0.9);

  // Background Utama
  ctx.fillStyle = '#f4f7f6';
  ctx.fillRect(0, 0, W, H);

  // 1. HEADER BANNER (100% senada dengan warna tema aplikasi)
  const headerGrad = ctx.createLinearGradient(0, 0, W, 210);
  headerGrad.addColorStop(0, theme);
  headerGrad.addColorStop(1, themeDark);
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, 206);

  // Dekorasi lingkaran halus di header
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.arc(W - 80, 40, 140, 0, Math.PI * 2);
  ctx.fill();

  // Ikon Aplikasi di Header (selalu menggunakan warna tema aktif)
  const iconCanvas = await generateAppIconCanvas({ ...profile, themeColor: theme }, 112, true);
  ctx.save();
  drawRoundedRect(ctx, PAD - 3, 44, 106, 106, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.drawImage(iconCanvas, PAD, 47, 100, 100);
  ctx.restore();

  // Judul Lembaga & Periode
  const textX = PAD + 124;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('LAPORAN REKAPITULASI KEUANGAN', textX, 68);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, profile.appName, W - textX - PAD), textX, 110);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '21px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, profile.subtitle || '', W - textX - PAD), textX, 140);

  // Pill Periode
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  const pillText = `📅 Periode: ${periodLabel}`;
  const pillW = Math.min(ctx.measureText(pillText).width + 32, W - textX - PAD);
  drawRoundedRect(ctx, textX, 154, pillW, 34, 17);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(truncateText(ctx, pillText, pillW - 24), textX + 16, 177);

  let y = 232;

  // 2. EMPAT KOTAK RINGKASAN UTAMA (2x2)
  const boxGap = 18;
  const boxW = (CONTENT_W - boxGap) / 2;
  const boxH = 88;

  const summaryCards = [
    { label: 'Saldo Awal Periode', val: formatMoney(openingBalance), bg: '#ffffff', border: '#e2e8f0', color: '#334155' },
    { label: 'Total Kas Masuk (+)', val: '+ ' + formatMoney(totalIncome), bg: '#f0fdf4', border: '#bbf7d0', color: '#15803d' },
    { label: 'Total Kas Keluar (-)', val: '- ' + formatMoney(totalExpense), bg: '#fff1f2', border: '#fecdd3', color: '#be123c' },
    { label: 'SALDO AKHIR SAAT INI', val: formatMoney(closingBalance), bg: themeSoft, border: theme, color: themeDark }
  ];

  summaryCards.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = PAD + col * (boxW + boxGap);
    const by = y + row * (boxH + 14);

    drawRoundedRect(ctx, bx, by, boxW, boxH, 16);
    ctx.fillStyle = item.bg;
    ctx.fill();
    ctx.lineWidth = idx === 3 ? 2.5 : 1.5;
    ctx.strokeStyle = item.border;
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(item.label, bx + 20, by + 32);

    ctx.fillStyle = item.color;
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, item.val, boxW - 40), bx + 20, by + 68);
  });

  y += boxH * 2 + 42;

  // 3. POSISI SALDO PER POS / DOMPET KAS
  const walletRows = Math.ceil(Math.max(walletBalances.length, 1) / 2);
  const walletCardH = 62 + walletRows * 72;
  drawRoundedRect(ctx, PAD, y, CONTENT_W, walletCardH, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('💼 Posisi Saldo per Pos / Dompet Kas', PAD + 22, y + 38);

  const wColW = (CONTENT_W - 60) / 2;
  walletBalances.forEach((w, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const wx = PAD + 22 + col * (wColW + 16);
    const wy = y + 54 + row * 68;

    drawRoundedRect(ctx, wx, wy, wColW, 56, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    // Garis aksen warna dompet
    drawRoundedRect(ctx, wx, wy, 7, 56, 4);
    ctx.fillStyle = w.color || theme;
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, w.name, wColW * 0.54), wx + 18, wy + 34);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(w.balance), wx + wColW - 14, wy + 35);
    ctx.textAlign = 'left';
  });

  y += walletCardH + 22;

  // Helper menggambar seksi rekap kategori
  const drawCategorySection = (title, items, accentColor, emptyMsg) => {
    const rowCount = Math.max(items.length, 1);
    const secH = 66 + rowCount * 52;
    drawRoundedRect(ctx, PAD, y, CONTENT_W, secH, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, PAD + 22, y + 38);

    if (items.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'italic 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(emptyMsg, PAD + 22, y + 86);
    } else {
      items.forEach((cat, i) => {
        const ry = y + 56 + i * 50;
        if (i > 0) {
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(PAD + 22, ry);
          ctx.lineTo(PAD + CONTENT_W - 22, ry);
          ctx.stroke();
        }
        ctx.fillStyle = '#1e293b';
        ctx.font = '600 20px system-ui, -apple-system, sans-serif';
        ctx.fillText(truncateText(ctx, `${cat.badge || '•'}  ${cat.name} (${cat.count}x)`, CONTENT_W * 0.62), PAD + 22, ry + 33);

        ctx.fillStyle = accentColor;
        ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(formatMoney(cat.total), PAD + CONTENT_W - 22, ry + 33);
        ctx.textAlign = 'left';
      });
    }

    y += secH + 22;
  };

  // 4. REKAP KATEGORI PEMASUKAN & PENGELUARAN
  drawCategorySection('⬇️ Rincian Kas Masuk per Kategori', incomeCats, '#15803d', 'Belum ada pemasukan pada periode ini');
  drawCategorySection('⬆️ Rincian Kas Keluar per Kategori', expenseCats, '#be123c', 'Belum ada pengeluaran pada periode ini');

  // 5. MUTASI TERBARU PERIODE INI (MAKS 8 BARIS)
  if (maxTxRows > 0) {
    const hasMore = transactions.length > maxTxRows;
    const txSecH = 66 + maxTxRows * 52 + (hasMore ? 38 : 10);
    drawRoundedRect(ctx, PAD, y, CONTENT_W, txSecH, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('📋 Catatan Transaksi Periode Ini', PAD + 22, y + 38);

    transactions.slice(0, maxTxRows).forEach((tx, i) => {
      const ry = y + 56 + i * 50;
      if (i > 0) {
        ctx.strokeStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(PAD + 22, ry);
        ctx.lineTo(PAD + CONTENT_W - 22, ry);
        ctx.stroke();
      }

      const label = tx.party ? `${tx.categoryName} — ${tx.party}` : tx.categoryName;
      ctx.fillStyle = '#64748b';
      ctx.font = '18px system-ui, -apple-system, sans-serif';
      ctx.fillText(tx.dateShort, PAD + 22, ry + 32);

      ctx.fillStyle = '#1e293b';
      ctx.font = '600 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(ctx, label, CONTENT_W - 340), PAD + 128, ry + 32);

      const isInc = tx.type === 'income';
      ctx.fillStyle = isInc ? '#15803d' : '#be123c';
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${isInc ? '+' : '-'} ${formatMoney(tx.amount)}`, PAD + CONTENT_W - 22, ry + 32);
      ctx.textAlign = 'left';
    });

    if (hasMore) {
      ctx.fillStyle = '#64748b';
      ctx.font = 'italic 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`+ ${transactions.length - maxTxRows} transaksi lainnya tercatat di laporan lengkap.`, PAD + 22, y + txSecH - 16);
    }

    y += txSecH + 20;
  }

  // 6. PENANDATANGAN PENGURUS (OPSIONAL JIKA DIISI)
  if (hasSigners) {
    drawRoundedRect(ctx, PAD, y, CONTENT_W, 110, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    const colCenter1 = PAD + CONTENT_W * 0.25;
    const colCenter2 = PAD + CONTENT_W * 0.75;
    ctx.textAlign = 'center';

    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(security.signerLeftRole || 'Mengetahui', colCenter1, y + 36);
    ctx.fillText(security.signerRightRole || 'Bendahara', colCenter2, y + 36);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(security.signerLeftName || '........................', colCenter1, y + 84);
    ctx.fillText(security.signerRightName || '........................', colCenter2, y + 84);

    ctx.textAlign = 'left';
    y += 126;
  }

  // 7. FOOTER TIMESTAMP
  const nowStr = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  ctx.fillStyle = '#64748b';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Dibuat otomatis dari Aplikasi ${profile.appName} • ${nowStr}`, W / 2, H - 28);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));

  return { dataUrl, blob };
}

/**
 * Menyusun teks caption ringkas WhatsApp untuk mendampingi gambar laporan
 */
export function buildWhatsAppCaption({
  profile,
  periodLabel,
  openingBalance,
  totalIncome,
  totalExpense,
  closingBalance,
  walletBalances,
  formatMoney
}) {
  const lines = [
    `*LAPORAN KEUANGAN ${profile.appName.toUpperCase()}*`,
    profile.subtitle ? `_${profile.subtitle}_` : '',
    `📅 Periode: *${periodLabel}*`,
    `────────────────────`,
    `• Saldo Awal: ${formatMoney(openingBalance)}`,
    `• Pemasukan (+): *${formatMoney(totalIncome)}*`,
    `• Pengeluaran (-): *${formatMoney(totalExpense)}*`,
    `• *SALDO AKHIR: ${formatMoney(closingBalance)}*`,
    `────────────────────`,
    `*Rincian Pos Kas:*`
  ].filter(Boolean);

  walletBalances.forEach((w) => {
    lines.push(`▫ ${w.name}: ${formatMoney(w.balance)}`);
  });

  lines.push(`────────────────────`);
  lines.push(`_Terima kasih atas kepercayaan & partisipasinya._`);
  return lines.join('\n');
}
