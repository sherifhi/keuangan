/**
 * templates.js
 * Preset ikon, tema warna, mata uang, dan template keperluan (Masjid/Mushola, Organisasi/RT, Pribadi/Usaha, UMKM).
 */

export const PRESET_ICONS = {
  masjid: {
    id: 'masjid',
    label: 'Masjid / Mushola',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 8C32 8 35 12 35 14.5C35 16.4 33.6 18 32 18C30.4 18 29 16.4 29 14.5C29 12 32 8 32 8Z" fill="currentColor"/>
      <path d="M18 32C18 23.5 24.3 18 32 18C39.7 18 46 23.5 46 32H18Z" fill="currentColor"/>
      <rect x="10" y="24" width="6" height="30" rx="2" fill="currentColor"/>
      <path d="M13 17L16 24H10L13 17Z" fill="currentColor"/>
      <rect x="48" y="24" width="6" height="30" rx="2" fill="currentColor"/>
      <path d="M51 17L54 24H48L51 17Z" fill="currentColor"/>
      <path d="M16 34H48V54H37V43C37 40.2 34.8 38 32 38C29.2 38 27 40.2 27 43V54H16V34Z" fill="currentColor"/>
    </svg>`
  },
  wallet: {
    id: 'wallet',
    label: 'Dompet / Kas Umum',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 18C12 14.7 14.7 12 18 12H46C48.2 12 50 13.8 50 16V18H18C16.9 18 16 18.9 16 20C16 21.1 16.9 22 18 22H50C52.2 22 54 23.8 54 26V48C54 50.2 52.2 52 50 52H18C14.7 52 12 49.3 12 46V18Z" fill="currentColor"/>
      <rect x="38" y="32" width="16" height="10" rx="4" fill="#ffffff" fill-opacity="0.3"/>
      <circle cx="43" cy="37" r="2.8" fill="#fbbf24"/>
    </svg>`
  },
  organization: {
    id: 'organization',
    label: 'Organisasi / RT-RW',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 10L54 22V26H10V22L32 10Z" fill="currentColor"/>
      <rect x="15" y="28" width="6" height="20" rx="1.5" fill="currentColor"/>
      <rect x="29" y="28" width="6" height="20" rx="1.5" fill="currentColor"/>
      <rect x="43" y="28" width="6" height="20" rx="1.5" fill="currentColor"/>
      <rect x="10" y="50" width="44" height="5" rx="2" fill="currentColor"/>
    </svg>`
  },
  home: {
    id: 'home',
    label: 'Rumah / Keluarga',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 11L55 29.5L51.2 34L32 18.6L12.8 34L9 29.5L32 11Z" fill="currentColor"/>
      <path d="M16 33L32 20.2L48 33V52C48 53.1 47.1 54 46 54H37V41C37 39.3 35.7 38 34 38H30C28.3 38 27 39.3 27 41V54H18C16.9 54 16 53.1 16 52V33Z" fill="currentColor"/>
    </svg>`
  },
  store: {
    id: 'store',
    label: 'UMKM / Usaha',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 12H50L55 25C55 28.3 52.3 31 49 31C46.4 31 44.2 29.4 43.3 27.1C42.4 29.4 40.2 31 37.6 31C35 31 32.8 29.4 32 27.1C31.2 29.4 29 31 26.4 31C23.8 31 21.6 29.4 20.7 27.1C19.8 29.4 17.6 31 15 31C11.7 31 9 28.3 9 25L14 12Z" fill="currentColor"/>
      <path d="M14 33H50V53H38V41H26V53H14V33Z" fill="currentColor"/>
    </svg>`
  }
};

export const THEME_PRESETS = [
  { id: 'emerald', name: 'Hijau Zamrud (Masjid)', color: '#0f766e' },
  { id: 'green', name: 'Hijau Daun (Kas Umum)', color: '#15803d' },
  { id: 'blue', name: 'Biru Samudra (Organisasi)', color: '#1d4ed8' },
  { id: 'indigo', name: 'Indigo Modern', color: '#4338ca' },
  { id: 'amber', name: 'Emas Terracotta (UMKM)', color: '#b45309' },
  { id: 'rose', name: 'Merah Marun (Keluarga)', color: '#be123c' },
  { id: 'slate', name: 'Abu Elegan', color: '#334155' }
];

export const CURRENCY_PRESETS = [
  { code: 'IDR', symbol: 'Rp', locale: 'id-ID', label: 'Rupiah (Rp)', decimals: 0 },
  { code: 'MYR', symbol: 'RM', locale: 'ms-MY', label: 'Ringgit (RM)', decimals: 2 },
  { code: 'USD', symbol: '$', locale: 'en-US', label: 'US Dollar ($)', decimals: 2 },
  { code: 'SGD', symbol: 'S$', locale: 'en-SG', label: 'Singapore Dollar (S$)', decimals: 2 },
  { code: 'SAR', symbol: 'SAR', locale: 'ar-SA', label: 'Saudi Riyal (SAR)', decimals: 2 }
];

export const WORKSPACE_TEMPLATES = {
  masjid: {
    id: 'masjid',
    name: 'Mushola / Masjid',
    description: 'Pos Infaq Jumat, Kotak Amal, Zakat, Renovasi, Listrik/Air & Honor Marbot.',
    profile: {
      appName: 'Kas Mushola Al-Ikhlas',
      shortName: 'Kas Mushola',
      subtitle: 'Jl. Melati No. 12 — Transparansi Kas & Infaq Jamaah',
      currency: 'IDR',
      themeColor: '#0f766e',
      iconType: 'preset',
      iconPreset: 'masjid',
      customIconDataUrl: ''
    },
    wallets: [
      { id: 'w_tunai', name: 'Kas Tunai Bendahara', color: '#0f766e', initialBalance: 0 },
      { id: 'w_bank', name: 'Rekening Bank Syariah', color: '#0284c7', initialBalance: 0 },
      { id: 'w_renovasi', name: 'Dana Pembangunan / Renovasi', color: '#b45309', initialBalance: 0 },
      { id: 'w_sosial', name: 'Dana Sosial & Yatim', color: '#7c3aed', initialBalance: 0 }
    ],
    categories: [
      { id: 'c_infaq_jumat', name: 'Infaq Jumat', type: 'income', badge: '🕌' },
      { id: 'c_kotak_harian', name: 'Kotak Amal Harian', type: 'income', badge: '📥' },
      { id: 'c_zakat', name: 'Zakat / Infaq Khusus', type: 'income', badge: '🌙' },
      { id: 'c_donasi_renov', name: 'Donasi Renovasi', type: 'income', badge: '🧱' },
      { id: 'c_donatur_tetap', name: 'Donatur Tetap', type: 'income', badge: '🤝' },
      { id: 'c_phbi', name: 'Infaq Pengajian / PHBI', type: 'income', badge: '📖' },
      { id: 'c_listrik_air', name: 'Operasional Listrik & Air', type: 'expense', badge: '💡' },
      { id: 'c_kebersihan', name: 'Kebersihan & Perlengkapan', type: 'expense', badge: '🧹' },
      { id: 'c_honor_marbot', name: 'Honor Marbot / Penceramah', type: 'expense', badge: '👳' },
      { id: 'c_konsumsi', name: 'Konsumsi Jamaah / Pengajian', type: 'expense', badge: '🍱' },
      { id: 'c_pemeliharaan', name: 'Perbaikan & Renovasi', type: 'expense', badge: '🛠️' },
      { id: 'c_santunan', name: 'Santunan Sosial & Yatim', type: 'expense', badge: '💝' }
    ]
  },

  organisasi: {
    id: 'organisasi',
    name: 'Kas Organisasi / Komunitas / RT',
    description: 'Iuran Rutin Warga/Anggota, Kas Sosial, Acara/Kegiatan & Perlengkapan.',
    profile: {
      appName: 'Kas Warga RT 05 / RW 02',
      shortName: 'Kas RT 05',
      subtitle: 'Laporan Kas Warga, Keamanan & Dana Sosial',
      currency: 'IDR',
      themeColor: '#1d4ed8',
      iconType: 'preset',
      iconPreset: 'organization',
      customIconDataUrl: ''
    },
    wallets: [
      { id: 'w_kas_utama', name: 'Kas Tunai Bendahara', color: '#1d4ed8', initialBalance: 0 },
      { id: 'w_rek_org', name: 'Rekening Kas Bersama', color: '#0891b2', initialBalance: 0 },
      { id: 'w_kas_sosial', name: 'Dana Sosial / Duka', color: '#7c3aed', initialBalance: 0 }
    ],
    categories: [
      { id: 'c_iuran_rutin', name: 'Iuran Rutin Bulanan', type: 'income', badge: '🗓️' },
      { id: 'c_kas_sosial_in', name: 'Iuran Kas Sosial', type: 'income', badge: '🤲' },
      { id: 'c_donasi_acara', name: 'Sumbangan Kegiatan / Acara', type: 'income', badge: '🎉' },
      { id: 'c_sponsor', name: 'Donatur / Kas Lainnya', type: 'income', badge: '⭐' },
      { id: 'c_acara', name: 'Biaya Kegiatan / Acara', type: 'expense', badge: '🎪' },
      { id: 'c_keamanan_sampah', name: 'Operasional Keamanan & Kebersihan', type: 'expense', badge: '🛡️' },
      { id: 'c_perlengkapan', name: 'Perlengkapan & Inventaris', type: 'expense', badge: '📦' },
      { id: 'c_santunan_warga', name: 'Santunan Sosial / Warga Sakit', type: 'expense', badge: '💐' },
      { id: 'c_konsumsi_rapat', name: 'Konsumsi Rapat / Kerja Bakti', type: 'expense', badge: '☕' }
    ]
  },

  umum: {
    id: 'umum',
    name: 'Keuangan Umum / Pribadi / Usaha',
    description: 'Pemasukan Utama, Penjualan/Jasa, Kebutuhan Pokok, Tagihan & Tabungan.',
    profile: {
      appName: 'Keuangan Keluarga & Usaha',
      shortName: 'KasKu',
      subtitle: 'Catatan Pemasukan, Pengeluaran & Tabungan Harian',
      currency: 'IDR',
      themeColor: '#15803d',
      iconType: 'preset',
      iconPreset: 'wallet',
      customIconDataUrl: ''
    },
    wallets: [
      { id: 'w_dompet', name: 'Dompet Tunai', color: '#15803d', initialBalance: 0 },
      { id: 'w_bank_utama', name: 'Rekening Bank Utama', color: '#1d4ed8', initialBalance: 0 },
      { id: 'w_ewallet', name: 'E-Wallet / QRIS', color: '#0891b2', initialBalance: 0 },
      { id: 'w_tabungan', name: 'Pos Tabungan & Darurat', color: '#7c3aed', initialBalance: 0 }
    ],
    categories: [
      { id: 'c_gaji', name: 'Pemasukan Utama / Gaji', type: 'income', badge: '💼' },
      { id: 'c_penjualan', name: 'Penjualan / Jasa', type: 'income', badge: '🛍️' },
      { id: 'c_bonus', name: 'Bonus & Pendapatan Lain', type: 'income', badge: '✨' },
      { id: 'c_pokok', name: 'Kebutuhan Pokok & Makan', type: 'expense', badge: '🍚' },
      { id: 'c_tagihan', name: 'Tagihan Listrik, Air & Internet', type: 'expense', badge: '📱' },
      { id: 'c_modal', name: 'Modal Usaha / Operasional', type: 'expense', badge: '🏪' },
      { id: 'c_transport', name: 'Transportasi & BBM', type: 'expense', badge: '🛵' },
      { id: 'c_pendidikan', name: 'Kesehatan & Pendidikan', type: 'expense', badge: '📚' },
      { id: 'c_tabungan_out', name: 'Alokasi Tabungan / Sedekah', type: 'expense', badge: '🌱' }
    ]
  }
};

/**
 * Membuat contoh transaksi awal (opsional) agar pengguna baru langsung melihat visualisasi laporan.
 */
export function generateSampleTransactions(templateId = 'masjid') {
  const today = new Date();
  const fmt = (daysAgo) => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  if (templateId === 'organisasi') {
    return [
      { id: 'tx_sample_1', type: 'income', amount: 1500000, date: fmt(6), categoryId: 'c_iuran_rutin', walletId: 'w_kas_utama', party: 'Warga Blok A & B (30 KK)', note: 'Iuran bulanan rutin', createdAt: Date.now() - 600000 },
      { id: 'tx_sample_2', type: 'income', amount: 450000, date: fmt(4), categoryId: 'c_kas_sosial_in', walletId: 'w_kas_sosial', party: 'Kolektif Warga', note: 'Kas sosial bulan ini', createdAt: Date.now() - 400000 },
      { id: 'tx_sample_3', type: 'expense', amount: 600000, date: fmt(2), categoryId: 'c_keamanan_sampah', walletId: 'w_kas_utama', party: 'Petugas Kebersihan', note: 'Insentif pengangkutan sampah', createdAt: Date.now() - 200000 },
      { id: 'tx_sample_4', type: 'expense', amount: 185000, date: fmt(1), categoryId: 'c_konsumsi_rapat', walletId: 'w_kas_utama', party: 'Warung Bu Siti', note: 'Snack rapat bulanan warga', createdAt: Date.now() - 100000 }
    ];
  }

  if (templateId === 'umum') {
    return [
      { id: 'tx_sample_1', type: 'income', amount: 5500000, date: fmt(7), categoryId: 'c_gaji', walletId: 'w_bank_utama', party: 'Gaji Bulanan', note: 'Pemasukan utama', createdAt: Date.now() - 700000 },
      { id: 'tx_sample_2', type: 'income', amount: 850000, date: fmt(3), categoryId: 'c_penjualan', walletId: 'w_ewallet', party: 'Pelanggan Order', note: 'Penjualan akhir pekan', createdAt: Date.now() - 300000 },
      { id: 'tx_sample_3', type: 'expense', amount: 420000, date: fmt(2), categoryId: 'c_tagihan', walletId: 'w_bank_utama', party: 'PLN & Internet', note: 'Token listrik & WiFi rumah', createdAt: Date.now() - 200000 },
      { id: 'tx_sample_4', type: 'expense', amount: 275000, date: fmt(0), categoryId: 'c_pokok', walletId: 'w_dompet', party: 'Belanja Mingguan', note: 'Beras, sayur & lauk', createdAt: Date.now() - 50000 }
    ];
  }

  // Default: Mushola / Masjid
  return [
    { id: 'tx_sample_1', type: 'income', amount: 1850000, date: fmt(5), categoryId: 'c_infaq_jumat', walletId: 'w_tunai', party: 'Jamaah Sholat Jumat', note: 'Kotak infaq Jumat pekan ini', createdAt: Date.now() - 500000 },
    { id: 'tx_sample_2', type: 'income', amount: 1000000, date: fmt(4), categoryId: 'c_donasi_renov', walletId: 'w_renovasi', party: 'Hamba Allah (Blok C)', note: 'Wakaf perbaikan tempat wudhu', createdAt: Date.now() - 400000 },
    { id: 'tx_sample_3', type: 'income', amount: 340000, date: fmt(2), categoryId: 'c_kotak_harian', walletId: 'w_tunai', party: 'Kotak Amal Teras', note: 'Pembukaan kotak amal pekanan', createdAt: Date.now() - 200000 },
    { id: 'tx_sample_4', type: 'expense', amount: 325000, date: fmt(1), categoryId: 'c_listrik_air', walletId: 'w_tunai', party: 'PLN & PDAM', note: 'Token listrik mushola & air', createdAt: Date.now() - 100000 },
    { id: 'tx_sample_5', type: 'expense', amount: 400000, date: fmt(0), categoryId: 'c_honor_marbot', walletId: 'w_tunai', party: 'Bpk. Ahmad (Marbot)', note: 'Bisyarah kebersihan & perawatan', createdAt: Date.now() - 40000 }
  ];
}
