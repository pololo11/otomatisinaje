# Otomatisin Aja

## Pratinjau di HP

Setiap hari GitHub Actions membuat dua video dan menjadwalkan TikTok pukul 12.00 dan 18.00 WIB tanpa persetujuan. Mulai 19 Desember 2026, YouTube Shorts otomatis pukul 18.00 WIB saja. Video siang tetap tersedia untuk diunggah manual. Instagram tetap manual. Tugas T3 mengirim pratinjau di percakapan pada 11.30 dan 15.00 WIB jika host T3 aktif.

1. Saat laptop mati, login di browser HP dan buka [Releases](https://github.com/pololo11/otomatisinaje/releases). Pilih tanggal dan jam tayang. Jangan klik **Publish release** karena repositori ini publik.
2. Unduh video.mp4 dan caption.txt untuk Instagram. Paket Git terenkripsi, sedangkan draf privat menyimpan pratinjau yang dapat dibuka oleh akun dengan akses tulis.
3. Status **Terjadwal** berarti kedua kanal menerima jadwal. Jika status masih **Tinjau**, periksa workflow dan Buffer sebelum melakukan pemulihan. Jangan mengirim dua kali.

## Jadwal WIB

Produksi siang dimulai pukul 10.30 dengan target draf tersedia pukul 11.30 untuk tayang pukul 12.00. Produksi sore dimulai pukul 14.00 dengan target draf tersedia pukul 15.00 untuk tayang pukul 18.00. Draf muncul setelah render selesai. GitHub bisa menunda cron. Buka [Produksi harian](https://github.com/pololo11/otomatisinaje/actions/workflows/production.yml) untuk memeriksa atau menjalankan slot yang belum tersedia secara manual (langsung menjadwalkan publikasi) dengan format YYYY-MM-DD-1200 atau YYYY-MM-DD-1800. Setelah 60 hari tanpa aktivitas repo publik, cek apakah jadwal perlu diaktifkan kembali.

Soft selling hanya Rabu, Jumat, Sabtu, Minggu. Hari lainnya untuk edukasi dengan humor. Produksi memilih naskah dari bank terenkripsi, merotasi acara dan produk, memanfaatkan kecocokan kata dari sampel Apify bila tersedia, dan mengutamakan naskah yang belum digunakan. Naskah dapat berulang sesudah bank habis. Isi video pihak ketiga tidak disalin. Animasi karakter berasal dari klip referensi. Teks, indikator waktu dan musik dibuat saat render.

## Pemeliharaan

Runner GitHub menggunakan Node 24, Python, Pillow, NumPy, FFmpeg dan DejaVu Sans. Jalankan node --test untuk pengujian lokal. Simpan VIDEO_KEY sebagai 64 digit heksadesimal di luar Git. Jangan mengganti kunci tanpa mengenkripsi ulang aset dan memperhitungkan draf tertunda. Gunakan GitHub Actions secrets BUFFER_API_KEY, YOUTUBE_CHANNEL_ID, TIKTOK_CHANNEL_ID dan APIFY_TOKEN. Batasi akses tulis hanya untuk pengelola tepercaya.

Sesudah render, workflow mencocokkan hash paket, video, caption dan jam tayang. Paket dikomit dalam bentuk terenkripsi, kemudian job yang sama memanggil Buffer. Tag claim mencegah pengiriman ulang. Jika permintaan berhenti sesudah penguncian, periksa status di Buffer. Jangan jalankan watcher lokal bersamaan.
## Suara karakter dan musik

Volt memakai suara cepat bernada tinggi, Komet cerah, Rotor rendah, dan Siklon lebih tenang. Pengisi suara untuk empat balon dialog mengikuti label tokoh, lalu karakter tengah membaca empat tips dan karakter kiri menutup video. Tiap klip disesuaikan dengan durasi adegan. Musik mengecil selama dialog. Tema instrumental dipilih dari tanggal Sabtu terakhir menurut tanggal tayang WIB dan dipakai hingga Jumat.

Runner membaca arsip audio terenkripsi dan menghentikan render jika suara yang dibutuhkan tidak tersedia. Untuk memperbarui naskah atau profil suara, siapkan work/scripts.txt sesuai katalog, jalankan python cloud/voices.py dengan edge-tts (teks dikirim ke layanan suara), periksa dengan python cloud/check_audio.py, kemudian jalankan node --env-file=.env.publish cloud/audio-assets.mjs pack. Simpan hanya arsip terenkripsi di Git. Untuk pengujian jalankan python cloud/test_sound.py.
Narasi mencakup judul POV, dialog, pengantar dan nomor setiap langkah, pertanyaan, serta ajakan penutup lengkap dengan domain promosi. Waktu kartu mengikuti panjang rekaman suara. Durasi 38 detik.
Status **Terjadwal TikTok saja** pada siang hari berarti YouTube manual. Jika muncul sore hari, cek batas harian Buffer. Setelah batas dicabut, pengelola dapat mengaktifkan kembali kedua slot dengan mengatur variabel repositori YOUTUBE_SLOTS ke both.
