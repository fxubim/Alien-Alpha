# Alien Alpha

Screener koin Solana yang baru rilis. Terpisah dari Alien Scope, Alien Call, dan Alien IHSG.

1. **Call agent**: menilai koin berumur di bawah 24 jam. Fokus di bawah $100K (call mulai skor 65). Di atas $100K tetap tampil kalau skornya 75 ke atas. $1M hanya garis acuan, bukan target jual.
2. **KOL dan smart wallet**: koin yang mereka beli dan jual.
3. **Trending**: koin yang ramai diperdagangkan, dicari, dan dipantau.

Kotak pencarian (tombol `/`) menilai koin Solana apa pun menurut nama, simbol, atau alamat. Tautan `#call/<alamat>` langsung membuka analisanya. Menu Tampilan berisi empat varian warna dan sakelar gerak.

## Membuka di komputer

```
npm install
npm run dev
```

Lalu buka http://localhost:4400. Robot pencatat: `npm run robot` (jalan terus) atau `npm run robot -- 13` (13 menit). Jangan jalankan robot dan web bersamaan dari satu jaringan terlalu lama, karena keduanya berbagi batas panggilan Jupiter.

Uji: `npm test` dan `npm run typecheck`.

## Cara kerja

- `lib/engine.ts` adalah satu mesin untuk dua tempat: browser pengunjung (data langsung) dan robot GitHub Actions (mencatat saat web tidak dibuka).
- `lib/score.ts` berisi syarat wajib, skor, dan kalimat analisa. Ini aturan hitung, bukan model AI, dan bobotnya belum teruji.
- `lib/risk.ts` memeriksa pembuat dan keamanan: banyaknya koin yang pernah dirilis pembuatnya, sisa kepemilikannya, kunci likuiditas, kelompok dompet yang saling terhubung, pemegang terbesar di luar pool, dan jebakan kontrak. Empat yang terakhir dibaca dari RugCheck. Tanpa pindaian berumur di bawah 15 menit, koin tidak bisa jadi call, jadi kalau RugCheck mati, call berhenti. Aturan yang sama ada di `engine/risk.js` milik Alien Call.
- Batasnya dipilih dari uji maju 29 Des 2026: 159 koin dipindai lalu diikuti satu jam. Jatuh 80% ke atas: tanpa launchpad 29 dari 44, lewat launchpad 42 dari 115, dan yang lolos semua batas 23 dari 80. Batas dan hasil memakai data yang sama, jadi angka ini belum bukti. Banyaknya koin milik pembuat tidak konsisten membedakan hasil, jadi hanya memotong skor.
- Pembuat yang koinnya pernah terekam habis likuiditasnya diingat 30 hari, dan koin berikutnya ditolak.
- `lib/calls.ts` mencatat hasil setiap call dan satu koin acak sebagai pembanding.
- Catatan sebelum saringan keamanan dilengkapi robot (`fillOld`): alamat pembuat, launchpad, dan jumlah koin pembuat, karena nilainya hampir tidak berubah. Sebaran pemegang dan kunci likuiditas dibiarkan kosong, karena pindaian hari ini sudah melihat hasilnya. Pembuat yang koin lamanya terekam habis likuiditasnya masuk daftar hitam.
- `config/uji.json` berisi 159 koin uji 29 Des 2026 yang dipindai saat itu juga lalu diikuti satu jam. Isinya menambah tabel tanda risiko di Rapor, tidak mengubah skor.
- `lib/pda.ts` menghitung alamat pendamping KOL. Alamat utama mereka dibanjiri kiriman spam, alamat pendamping hanya disentuh saat mereka berdagang.
- Robot menulis `state.json` ke cabang `data` tiap 5 menit. Web membacanya lewat `/api/robot`.
- Satu putaran robot berjalan 5,5 jam. Jadwal GitHub sering terlewat, jadi jadwal yang datang saat robot masih jalan mengantre dan langsung menyambung.
- Koin yang sepi tidak dilupakan: DexScreener menjaganya 30 koin sekali panggil, dan yang ramai lagi dinilai ulang.
- Hasil call yang terlewat saat robot mati dilengkapi dari riwayat harga GeckoTerminal (`backfill` di `lib/calls.ts`).
- Selama catatan robot masih baru, browser tidak memanggil GeckoTerminal dan CoinGecko, karena batas keduanya ketat.

## Sumber data, semua gratis tanpa kunci

Jupiter Tokens V2, PumpPortal (kelahiran koin pump.fun), DexScreener, GeckoTerminal, CoinGecko, RugCheck (15 panggilan per menit), node Solana publik Pocket Network. Daftar smart wallet diambil dari catatan Alien Scope.

Syarat daftar KOL (`config/kol.json`): nama dan alamat sama persis di minimal dua situs berbeda.

## Batasan

- Pemeriksaan keamanan hanya menangkap risiko yang terlihat di rantai. Pembuat dengan dompet baru dan bersih tetap bisa menjual semua koinnya.
- Jupiter memberi sekitar satu panggilan tiap 2 detik. Koin baru dibaca berkala, jadi angka bisa telat 1 sampai 2 menit.
- Kalau semua jadwal GitHub terlewat selama satu putaran, tetap ada celah sampai jadwal berikutnya datang.
- Kelahiran koin di luar pump.fun hanya terlihat lewat daftar terbaru Jupiter.
