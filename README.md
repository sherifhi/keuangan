# KasKu PWA — Aplikasi Manajemen Keuangan Fleksibel (Offline-First)

Aplikasi Web berbasis **PWA (Progressive Web App)** yang ringan, modern, responsif, berjalan **100% offline tanpa database server rumit**, dan dapat di-install langsung ke layar utama HP (**Android & iOS**) maupun PC.

Dirancang fleksibel untuk berbagai keperluan dengan kustomisasi identitas penuh:
- 🕌 **Kas Mushola / Masjid** (Infaq Jumat, Kotak Amal, Zakat, Donasi Renovasi, Listrik/Air, Honor Marbot)
- 🏢 **Kas Organisasi / Komunitas / RT-RW** (Iuran Rutin, Kas Sosial, Acara Warga, Keamanan & Kebersihan)
- 💼 **Keuangan Umum / UMKM / Keluarga** (Pemasukan Utama, Penjualan/Jasa, Modal, Tagihan, Tabungan)

---

## 📂 Struktur Folder

```text
Keungan App/
├── index.html                  # Halaman utama aplikasi (5 menu responsif + modal + layar kunci PIN)
├── manifest.json               # Web App Manifest standar PWA
├── sw.js                       # Service Worker (Offline caching + Dynamic Manifest & Icon dari IndexedDB)
├── Jalankan-Aplikasi.bat       # Peluncur cepat 1-klik di Windows (tanpa perlu install Node/Python)
├── start-server.ps1            # Server HTTP lokal ringan berbasis PowerShell (.NET HttpListener)
├── README.md                   # Panduan penggunaan & instalasi PWA
├── assets/
│   └── icons/                  # Ikon bawaan PWA (192x192, 512x512, apple-touch-icon PNG & SVG)
├── css/
│   └── styles.css              # Desain Mobile-First, Bottom Navigation, tema dinamis & Print stylesheet
└── js/
    ├── app.js                  # Logika utama dashboard, transaksi, filter, laporan, CSV/JSON & PIN
    ├── db.js                   # Penyimpanan lokal IndexedDB + fallback localStorage + CloudAdapter hook
    ├── templates.js            # Preset ikon, warna tema, mata uang & template keperluan
    ├── branding.js             # Engine kustomisasi identitas live & generator aset ikon PWA
    ├── report-image.js         # Generator gambar infografis laporan PNG untuk dikirim ke Grup WhatsApp
    └── cloud-sync-example.js   # Contoh blueprint penghubung ke Supabase / Firebase di masa depan
```

---

## 🚀 Cara Menjalankan Aplikasi

> **Catatan PWA:** Fitur *Service Worker* dan *Install ke Layar Utama* memerlukan protokol `http://localhost` atau `https://` (bukan klik ganda langsung `file://`).

### Cara 1: Klik Ganda di Windows (Tanpa Install Node.js / Python)
1. Klik dua kali file **`Jalankan-Aplikasi.bat`** (atau jalankan `.\start-server.ps1` di PowerShell).
2. Browser akan otomatis membuka **`http://localhost:8080`**.

### Cara 2: Menggunakan VS Code / Python / Node.js (Opsional)
- **VS Code:** Klik kanan `index.html` → **Open with Live Server**.
- **Python:** `python -m http.server 8080`
- **Node.js:** `npx serve .`

---

## 📲 Cara Meng-install PWA ke Layar Utama HP (Android & iOS)

Agar bisa diakses dari HP dan di-install oleh Bendahara/Pengurus:
1. **Unggah Gratis ke Hosting Statis HTTPS** (cukup *drag-and-drop* folder ini ke **[Netlify Drop](https://app.netlify.com/drop)**, **Vercel**, **Cloudflare Pages**, atau **GitHub Pages**).
2. Buka link HTTPS tersebut di HP Anda:
   - *(Tips: Ubah terlebih dahulu **Nama Lembaga**, **Warna Tema**, dan **Logo/Ikon** di menu **Pengaturan**, lalu klik Simpan — Service Worker otomatis memperbarui ikon & nama PWA Anda!)*
3. **Di HP Android (Chrome / Edge):**
   - Ketuk tombol **📲 Install** di pojok kanan atas aplikasi, atau buka menu titik tiga **(⋮)** browser → **Instal aplikasi / Tambahkan ke layar utama**.
4. **Di iPhone / iPad (Safari iOS):**
   - Ketuk ikon **Share / Bagikan** (kotak dengan panah ke atas ⬆️) → pilih **Tambah ke Layar Utama (*Add to Home Screen*)** → ketuk **Tambah**.

Setelah terpasang, aplikasi dapat dibuka penuh (*standalone*) dan **tetap berfungsi normal meskipun tanpa kuota internet**.

---

## 👥 Pemisahan Antarmuka: Bendahara vs Admin

Aplikasi ini memisahkan tampilan operasional harian **Bendahara** dan tampilan konfigurasi **Admin**:

1. **👤 Mode Bendahara (Tampilan Default Harian):**
   - Antarmuka bersih tanpa menu pengaturan teknis (navigasi bawah khusus 4 menu: **Ringkasan**, **Riwayat**, **+ Input Kas**, dan **Laporan Warga**).
   - Fokus pada **pencatatan pemasukan & pengeluaran** (beserta foto nota) serta **publikasi laporan ke warga/jamaah** (Cetak Papan Pengumuman, Kirim Gambar Infografis ke Grup WhatsApp, dan Unduh CSV).
2. **🛡️ Mode Admin (Dilindungi PIN Admin — Default Awal: `1234`):**
   - Klik tombol **🔑 Admin / Setup Admin** lalu masukkan **PIN Admin** (`1234` untuk pertama kali, dapat langsung diganti di tab *Hak Akses & PIN*).
   - Mengelola **Setup Aplikasi** dalam 4 sub-panel terstruktur:
     - **🎨 Identitas & Template:** Nama lembaga, warna tema, logo/ikon PWA, dan template keperluan.
     - **🗂️ Pos Kas & Kategori:** Tambah/edit/hapus dompet kas, saldo awal, dan kategori pemasukan/pengeluaran.
     - **🔐 Hak Akses & PIN:** Ganti PIN Admin, atur apakah Bendahara diizinkan mengedit/menghapus transaksi lama atau hanya input baru saja, aktifkan PIN kunci layar Bendahara, dan atur nama Ketua & Bendahara pada tanda tangan laporan.
     - **💾 Database & Backup:** Backup/Restore penuh `.JSON`, Impor massal `.CSV`, dan Reset seluruh transaksi.

---

## 🔗 Cara Menggunakan 1 Link GitHub Pages untuk Banyak Keperluan (Bendahara, Pribadi, RT, UMKM)

Meskipun di-publish pada **satu alamat GitHub Pages** (`https://sherifhi.github.io/keuangan/`), aplikasi mendukung **Multi-Buku Kas (`?ws=...`)** dan **Generator Link Setup Bendahara (`#setup=...`)** sehingga data tidak pernah bercampur:

1. **Membuat Link Khusus untuk HP Bendahara (Masjid / RT / Organisasi):**
   - Masuk ke **Mode Admin** → atur Nama Lembaga, Warna Tema, Ikon, Pos Dompet, Kategori, Penandatangan, dan **ganti PIN Admin**.
   - Buka tab **🔗 Link Bendahara & Multi-Kas** → klik **🔗 Buat Link Setup Bendahara** → kirimkan link tersebut ke WhatsApp Bendahara.
   - Saat Bendahara membuka link tersebut di HP-nya, seluruh pengaturan Admin otomatis diterapkan dan aplikasi terbuka dalam **Mode Bendahara** siap dipakai & di-install!
2. **Memakai untuk Keuangan Pribadi / Usaha di HP Sendiri Tanpa Bercampur:**
   - Setiap parameter `?ws=kode` memiliki database IndexedDB yang **100% terpisah**. Contoh:
     - Kas Masjid: `https://sherifhi.github.io/keuangan/?ws=masjid`
     - Kas RT: `https://sherifhi.github.io/keuangan/?ws=rt05`
     - Keuangan Pribadi: `https://sherifhi.github.io/keuangan/?ws=pribadi`
   - Anda juga dapat membuat & berpindah antar buku kas langsung lewat tab **🔗 Link Bendahara & Multi-Kas** di Panel Admin.

---

## ✨ Sorotan Fitur Utama

1. **Kustomisasi Identitas & Dynamic PWA Icons:** Edit Nama Aplikasi/Lembaga, Subjudul/Alamat, Mata Uang, Warna Tema, pilih preset ikon (Masjid, Dompet, Organisasi, Rumah, UMKM) atau unggah logo sendiri, lengkap dengan tombol **Generator Aset PWA**.
2. **Kirim Gambar Laporan ke Grup WhatsApp:** Membuat gambar infografis PNG beresolusi tajam langsung di perangkat (*offline HTML5 Canvas*) dan mengirimkannya ke Grup WA lewat *Web Share API* (HP) atau *Copy Image / Download* (PC).
3. **Laporan Resmi Siap Cetak (*Print-Friendly*):** Format lembar pengumuman lengkap dengan Saldo Awal, Kas Masuk, Kas Keluar, Saldo Akhir, Rekap Pos Kas, Rekap Kategori, dan kolom tanda tangan Ketua & Bendahara.
4. **Backup & Ekspor Fleksibel:** Backup/Restore penuh dalam format `.JSON` serta Ekspor/Impor spreadsheet `.CSV` (kompatibel penuh dengan Microsoft Excel).
5. **Kunci Layar PIN 4-Digit:** Melindungi data kas agar tidak diubah sembarangan ketika perangkat dipinjam.
