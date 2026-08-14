# Autentikasi

## Token dan Session

Login menghasilkan access token berumur pendek dan refresh token berumur lebih
panjang. Refresh token disimpan sebagai hash pada `user_sessions`. Setiap refresh
mengganti hash token sehingga token sebelumnya tidak dapat dipakai kembali.

Frontend menyimpan access token hanya pada `sessionStorage`. Refresh token berada
pada cookie HTTP-only dengan `SameSite=Lax`; mode production mengaktifkan `Secure`.

## Endpoint

- `POST /auth/login`
- `POST /auth/logout`
- `POST /auth/refresh`
- `GET /auth/me`
- `PATCH /auth/me`
- `POST /auth/change-password`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`
- `GET /auth/sessions`
- `DELETE /auth/sessions/:id`
- `GET /auth/login-history`

Mengganti atau mereset password mencabut seluruh session user.

Frontend mencoba refresh access token satu kali ketika menerima status 401.
Apabila refresh cookie tidak valid, data session browser dibersihkan dan user
diarahkan kembali ke halaman login.

## Reset Password

Request reset selalu memberi response generik. Token mentah tidak disimpan dan
tidak dikembalikan API. Pada development, `MAIL_MODE=console` memakai transport
JSON dan menulis URL reset ke log API. Pada production, aplikasi mewajibkan
`MAIL_MODE=smtp` dan mengirim email melalui konfigurasi `SMTP_*`.

Pengiriman email reset password berjalan melalui queue BullMQ `email` dengan job
`password-reset`. Jika enqueue gagal, API melakukan fallback pengiriman langsung
agar request tetap dapat selesai.
