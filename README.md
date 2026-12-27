# Alien Early (nama sementara)

Screener koin Solana yang baru rilis. Terpisah dari Alien Scope, Alien Call, dan Alien IHSG.

1. **Call agent**: menilai koin berumur di bawah 24 jam. Fokus di bawah $100K (call mulai skor 65). Di atas $100K tetap tampil kalau skornya 75 ke atas. $1M hanya garis acuan, bukan target jual.
2. **KOL dan smart wallet**: koin yang mereka beli dan jual.
3. **Trending**: koin yang ramai diperdagangkan, dicari, dan dipantau.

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
- `lib/calls.ts` mencatat hasil setiap call dan satu koin acak sebagai pembanding.
- `lib/pda.ts` menghitung alamat pendamping KOL. Alamat utama mereka dibanjiri kiriman spam, alamat pendamping hanya disentuh saat mereka berdagang.
- Robot menulis `state.json` ke cabang `data`. Web membacanya lewat `/api/robot`.

## Sumber data, semua gratis tanpa kunci

Jupiter Tokens V2, PumpPortal (kelahiran koin pump.fun), DexScreener, GeckoTerminal, CoinGecko, node Solana publik Pocket Network. Daftar smart wallet diambil dari catatan Alien Scope.

Syarat daftar KOL (`config/kol.json`): nama dan alamat sama persis di minimal dua situs berbeda.

## Batasan

- Jupiter memberi sekitar satu panggilan tiap 2 detik. Koin baru dibaca berkala, jadi angka bisa telat 1 sampai 2 menit.
- Jadwal GitHub Actions bisa telat, jadi catatan robot punya celah beberapa menit.
- Kelahiran koin di luar pump.fun hanya terlihat lewat daftar terbaru Jupiter.
