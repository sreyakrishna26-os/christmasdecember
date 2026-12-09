# Winter Whispers 2026 – Infonix Solutions (ready-made, MySQL)

No connection settings to edit. Database and table are created automatically.

## Option A – XAMPP (easiest on Windows)
1. Install XAMPP, start Apache and MySQL.
2. Copy this whole folder into C:\xampp\htdocs\ (e.g. as `winter`).
3. Open http://localhost/winter/

## Option B – Docker (MySQL included, one click)
Install Docker Desktop, then double-click `start.bat` (Windows) or run `./start.sh`.
Open http://localhost. Colleagues on your network use http://<your-PC-IP>.

## Option C – web hosting (cPanel etc.)
Upload the folder, then set DB_HOST/DB_NAME/DB_USER/DB_PASS in api/config.php. Make uploads/ writable.

Notes: uploads up to 32 MB; everyone with the link can view/upload/edit/delete; quiz answers are not truly secret;
animations and fonts load from public CDNs (internet needed).
