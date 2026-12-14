/**
 * cloud-sync-example.js (Opsional — Siap Pakai Saat Ingin Sinkronisasi Cloud)
 *
 * Contoh cara menghubungkan penyimpanan lokal (Offline-First) `db.js` ke Supabase atau Firebase
 * di kemudian hari tanpa perlu mengubah satu baris pun kode tampilan UI.
 *
 * Cara mengaktifkan:
 * Import file ini di `js/app.js` lalu panggil `db.registerCloudAdapter(supabaseAdapter)`.
 */

/*
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { db } from './db.js';

const supabase = createClient('https://PROJECT_ID.supabase.co', 'PUBLIC_ANON_KEY');

export const supabaseAdapter = {
  async onUpsert(collection, record) {
    // collection: 'settings' | 'wallets' | 'categories' | 'transactions'
    const { error } = await supabase.from(collection).upsert(record);
    if (error) throw error;
  },

  async onDelete(collection, id) {
    const pk = collection === 'settings' ? 'key' : 'id';
    const { error } = await supabase.from(collection).delete().eq(pk, id);
    if (error) throw error;
  }
};

// Aktifkan sinkronisasi otomatis:
// db.registerCloudAdapter(supabaseAdapter);
*/
