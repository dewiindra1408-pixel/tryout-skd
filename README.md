# TryOut SKD CPNS 2026 · Paket HOTS Tingkat Lanjut

Website simulasi CAT berisi 110 soal (30 TWK, 35 TIU, 45 TKP), timer 100 menit, skor otomatis,
riwayat nilai, dan pembahasan lengkap. Situs statis: tanpa server, tanpa build, tanpa dependensi.
Latihan mandiri, bukan soal resmi BKN. Komposisi mengacu pada kisi-kisi SKD 2026 (KepmenPANRB No. 674 Tahun 2026).

## Fitur
- Simulasi penuh (110 soal, 100 menit) atau latihan per subtes (TWK 25 menit, TIU 45 menit, TKP 25 menit)
- Tampilan CAT: navigasi nomor, tanda ragu-ragu, simpan otomatis, lanjut setelah halaman di-refresh
- Skor sesuai aturan: TWK dan TIU benar 5, TKP bobot 1 sampai 5, ambang batas 65 / 80 / 166
- Hasil per subtes dan per aspek, riwayat nilai dengan grafik, ekspor dan impor cadangan (.json)
- Pembahasan setiap soal, termasuk gambar soal figural, dengan filter benar / salah / kosong / ragu-ragu
- Mode terang dan gelap, nyaman di ponsel, pintasan keyboard (A-E, panah, R)

## Struktur
```
index.html            halaman utama (semua tampilan dirender oleh app.js)
404.html              halaman untuk alamat yang salah
assets/css/style.css  gaya dan tema
assets/js/data.js     110 soal, kunci, bobot TKP, dan pembahasan
assets/js/core.js     logika penilaian (tanpa DOM)
assets/js/app.js      alur aplikasi: tes, timer, hasil, pembahasan, riwayat
assets/img/figural/   gambar soal figural nomor 57-65
```

## Menjalankan di komputer sendiri
Cukup buka `index.html` di browser, atau jalankan server lokal:
```
python3 -m http.server 8000
```
lalu buka http://localhost:8000

## Deploy ke GitHub Pages
Lihat file panduan PDF. Ringkasnya: upload seluruh isi folder ini ke repositori publik,
lalu Settings > Pages > Deploy from a branch > main / (root).

## Catatan data
Riwayat disimpan di localStorage browser (kunci `skd2026.*`). Data tidak dikirim ke server mana pun.
Font Plus Jakarta Sans dimuat dari Google Fonts; bila offline, browser memakai font sistem.
