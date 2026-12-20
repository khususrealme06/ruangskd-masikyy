# RUANGSKD_MASIKYY

PWA latihan SKD HOTS dengan 100 soal orisinal, lima paket, dan latihan TWK/TIU/TKP terpisah. Soal mengikuti topik pada kisi-kisi yang dibagikan; aplikasi ini bukan produk resmi atau sumber bocoran.

## Pemantauan peserta melalui Google Sheets

Tanpa konfigurasi, latihan tetap berfungsi tetapi hasil hanya tersimpan di perangkat peserta. Untuk merekam nama/nama panggilan, paket, skor, jawaban per soal, dan percobaan yang diselesaikan:

1. Buat Google Sheet baru di akun yang akan menjadi pemilik data.
2. Dari Sheet, pilih **Ekstensi → Apps Script**. Ganti isi file script dengan [`Code.gs`](Code.gs).
3. Jalankan `initializeTracker` sekali dari editor Apps Script dan setujui akses. Script membuat tab **Ringkasan Percobaan** dan **Rincian Jawaban**.
4. Pilih **Deploy → New deployment → Web app**. Set **Execute as: Me** dan akses **Anyone**, lalu deploy dan salin URL yang berakhir dengan `/exec`.
5. Isi URL tersebut ke `config.js` pada baris `window.RUANGSKD_TRACKING_URL`, simpan, lalu push perubahan ke branch `main`. GitHub Pages akan menerbitkan versi yang terhubung.

Pemilik Sheet dapat melihat jumlah percobaan per nama pada tab ringkasan dan status jawaban pada tab rincian. Percobaan yang selesai dihitung; sesi yang ditinggalkan tidak dikirim. Nama tidak diverifikasi, jadi peserta sebaiknya memakai nama panggilan dan tidak memasukkan data sensitif. Pemberitahuan pencatatan ditampilkan sebelum latihan. Sheet tetap privat kecuali pemilik membagikannya.

Endpoint web app menerima kiriman publik dan dapat disalahgunakan atau menerima data palsu; validasi di script membatasi format, tetapi tidak membuktikan identitas peserta. Jangan gunakan untuk data rahasia atau penilaian resmi. Pemilik dapat menonaktifkan deployment Apps Script kapan saja.

## Penerbitan web

Workflow GitHub Actions menerbitkan isi repo ke GitHub Pages saat ada perubahan pada `main`. Jika diminta, buka **Settings → Pages** dan pilih **GitHub Actions** sebagai sumber deployment.

URL aplikasi setelah deployment: `https://khususrealme06.github.io/ruangskd-masikyy/`
