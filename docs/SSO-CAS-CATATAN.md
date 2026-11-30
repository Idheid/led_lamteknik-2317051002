# Catatan SSO Unila lewat CAS langsung (30 November 2026)

Penyedia `SSO_MODE="cas"` (`src/modules/bersama/sso/cas.ts`). Semua nama parameter dan atribut di bawah diambil dari
sumber yang disebut; tidak ada yang ditebak. Tidak ada `app_key`, ID Aplikasi, password, atau token di berkas ini.

## Sumber

- Paket Laravel/CodeIgniter `unila/sso`, https://github.com/muhammadikhsan94/sso-unila (Muhammad Ikhsan / Pak Ihsan,
  commit `af77a45`), diberikan Adrianne 30 Nov 2026. Paket ini membungkus **phpCAS 1.5.0** (`apereo/phpcas`), jadi
  alurnya protokol standar CAS 2.0, bukan fitur khusus Laravel.
- `SSO/SSO.php`: `CAS_SERVER_HOST = login.unila.ac.id`, `CAS_SERVER_URI = /cas`, `CAS_SERVER_PORT = 443`,
  `phpCAS::client(CAS_VERSION_2_0, …)`.
- `SSO::getUser()`: `username = phpCAS::getUser()`, atribut `nm_pengguna`, `email`, `a_aktif`.
- `phpcas.zip` di paket itu, `source/CAS/Client.php`: URL login `…/login?service=…`, validasi CAS 2.0
  `…/serviceValidate?service=…&ticket=…`, keluar `logout(['service' => …])` → `…/logout?service=…`.
- README paket: akun aplikasi dicocokkan lewat `username` (`User::where('username', SSO::getUser()->username)`), sama
  dengan keputusan Rencana 18 Nov (cocok lewat UNILA ID).

## Alur di aplikasi

1. `/api/sso/mulai` membuat `state` acak (cookie), lalu mengarahkan ke
   `https://login.unila.ac.id/cas/login?service=<SSO_URL_KEMBALI>?state=<state>`.
2. Pengguna login di halaman CAS Unila; CAS mengembalikan browser (GET) ke alamat kembali dengan `&ticket=ST-…`.
3. `/api/sso/kembali` memvalidasi tiket server-ke-server ke `…/cas/serviceValidate` dengan `service` yang sama persis,
   membaca `cas:user` dan atribut, lalu `putuskan` (nonaktif/mahasiswa ditolak, akun cocok masuk, selain itu Tamu).
4. Keluar: sesi aplikasi dihapus, lalu ke `…/cas/logout?service=<alamat>/login?keluar=sso`.
5. Masuk otomatis (permintaan Adrianne 30 Nov: sudah login di apps.unila.ac.id → tidak perlu login lagi): halaman masuk
   mengalihkan ke `/api/sso/mulai?diam=1` → `…/cas/login?service=…&gateway=true` (phpCAS `checkAuthentication`,
   `getServerLoginURL(gateway)`; `SSO::check()`). Sudah login SSO → kembali dengan tiket → masuk. Belum → kembali tanpa
   tiket → form masuk biasa (email dan kata sandi akun buatan Admin UPPS tetap bisa dipakai). Cookie `sso_dicoba`
   (15 menit) mencegah pemeriksaan berulang; sesudah Keluar tidak diperiksa lagi selama 15 menit.

Perbedaan dari paket PHP: sertifikat TLS server CAS tetap diperiksa (paket memanggil `setNoCasServerValidation`), dan
`state` dibawa di alamat kembali untuk mencegah tiket orang lain disisipkan (CSRF login).

## Uji ke server CAS Unila (30 Nov 2026, tanpa login, tanpa data pribadi)

- `GET …/cas/login?service=http://localhost:3000/api/sso/kembali` → **403**, halaman "Application not authorized /
  Tidak Diizinkan".
- `GET …/cas/serviceValidate?service=http://localhost:3000/api/sso/kembali&ticket=ST-uji-palsu` → **500**
  "Unauthorized Service Access".
- Artinya CAS Unila punya daftar alamat layanan yang diizinkan. Alamat localhost belum diizinkan, jadi login asli tidak
  bisa dicoba dari laptop. Menurut Adrianne, website sudah didaftarkan oleh pembimbing kedua (UPA TIK); `.env`
  pengembangan belum memuat domain produksi, jadi pendaftaran domain itu belum bisa diperiksa dari sini.

## Yang belum pasti

| Hal | Keterangan |
|---|---|
| Alamat yang didaftarkan | Harus sama dengan `SSO_URL_KEMBALI` (atau `BETTER_AUTH_URL` + `/api/sso/kembali`). Bila CAS menolak alamat yang membawa `?state=…`, minta pola alamat layanan diizinkan dengan query. |
| Bentuk nilai `a_aktif` | Belum diketahui. Kode menganggap `0`, `false`, `n`, `tidak`, `nonaktif` = tidak aktif; kosong atau nilai lain = aktif. Periksa saat uji pertama. |
| Peran (dosen/tendik/mahasiswa) | CAS tidak mengirim peran. Mahasiswa ditolak lewat domain email di `SSO_DOMAIN_EMAIL_DITOLAK`; domain email mahasiswa Unila perlu dipastikan. |
| Alamat belum diizinkan + masuk otomatis | CAS menampilkan "Application not authorized" alih-alih kembali, jadi pengguna tertahan di halaman Unila (sekali per 15 menit). Nyalakan `SSO_AKTIF=true` hanya di alamat yang sudah diizinkan. |
| Email | Dinormalkan huruf kecil (seperti username). |
| Akun lokal untuk uji | Minta alamat `http://localhost:3000/api/sso/kembali` ikut diizinkan bila ingin mencoba di laptop. |
