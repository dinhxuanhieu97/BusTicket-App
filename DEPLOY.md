# Hướng dẫn triển khai PNTicket

Hiện trạng production (06/12/2026): chạy trên **VPS AZDIGI** bằng Docker Compose — xem **Phương án B**.
Railway (Phương án A) đã ngừng và project `mindful-respect` đã xóa ngày 06/12/2026; phần A chỉ giữ để tham khảo.

| Thành phần | Ở đâu |
|---|---|
| API (NestJS) | VPS `pn-app-01` (`157.10.200.117`), container `api`, domain `https://api.dienmaykimbien.com.vn` |
| Database | VPS, container `db` (PostgreSQL 18), volume `pgdata` |
| Admin Dashboard | VPS, container `dashboard` (Next.js có BFF), repo `BusTicket-DashboardAdmin`, domain `https://dashboard.dienmaykimbien.com.vn` |
| HTTPS | VPS, container `caddy` (Let's Encrypt), cũng phục vụ `api-staging.` / `dashboard-staging.` |
| Mini App khách | Zalo Mini App "Đặt vé xe Hoài Ân", App ID `2835786331064843363` |

---

## Phương án A — Railway (đã ngừng 06/12/2026, chỉ để tham khảo)

**Tại sao Railway?** Shared hosting không chạy được Node.js hay PostgreSQL.
Railway deploy từ GitHub, tự cấp HTTPS, hỗ trợ custom domain — phí ~$5–10/tháng (gói Trial có $5 credit).

> **Lưu ý chung về Railway:** mọi thay đổi (thêm biến, thêm database, bật networking…) chỉ được **xếp hàng** —
> phải bấm **Deploy** ở thanh *"Apply N changes"* góc trên bên trái thì mới có hiệu lực.

### Bước 1 — Đăng ký Railway

Truy cập [railway.app](https://railway.app) → **Login with GitHub**.

### Bước 2 — Tạo project, service API và PostgreSQL

1. **New Project → Deploy from GitHub repo** → chọn `dinhxuanhieu97/PhongNhungTicket`.
   Repo không có nhánh `main`; nhánh đang dùng là `claude/zealous-wright-h92iz1`.
2. Railway dùng Railpack, đọc script `build`/`start` ở `package.json` gốc
   (`start` = chạy migration rồi mới chạy API — DB phải kết nối được thì API mới lên).
3. Trên canvas: chuột phải → **Database** → **PostgreSQL**. Kiểm tra canvas có **đúng 1** ô Postgres
   (đừng thêm nhầm Redis — ứng dụng không dùng Redis).

### Bước 3 — Đặt biến môi trường cho service API

Service API → **Variables** → **Raw Editor**, dán (thay 2 secret bằng giá trị thật):

```
DATABASE_URL="${{Postgres.DATABASE_URL}}"
BOOKING_TOKEN_SECRET="<64 ký tự hex>"
AUTH_TOKEN_SECRET="<64 ký tự hex khác>"
CORS_ORIGINS="https://miniapp.zalo.me,https://h5.zdn.vn"
TRUST_PROXY="1"
PORT="3000"
```

- Sinh secret trên máy: `openssl rand -hex 32` (chạy 2 lần, mỗi secret một giá trị). **Không** commit, không gửi qua chat.
- `DATABASE_URL` phải là **tham chiếu** `${{Postgres.DATABASE_URL}}` (đúng tên service `Postgres`), **không dán cứng**
  URL — dán cứng URL của một DB đã xóa sẽ lỗi `getaddrinfo ENOTFOUND postgres.railway.internal`.
- Bấm **Update Variables** → kiểm tra hiện đủ **6 Service Variables** → bấm **Deploy**.
- Admin Dashboard gọi API từ máy chủ của nó (BFF), không gọi từ trình duyệt, nên **không** cần thêm vào `CORS_ORIGINS`.
- Nút "Dùng tên và số điện thoại Zalo" ở trang đặt vé cần thêm biến
  `ZALO_APP_SECRET_KEYS="PN=<Secret Key của Mini App>"` (mỗi nhà xe một Mini App: `PN=...,ABC=...`).
  Secret Key lấy ở https://developers.zalo.me → **Quản lý ứng dụng** → chọn Zalo App gắn với Mini App → **Khóa bí mật của ứng dụng**. Không đặt biến này thì
  nút vẫn hiện nhưng báo khách nhập tay.
- Email báo nhà xe (khách đặt vé / gửi ảnh chuyển khoản): không cần biến bí mật nào — chủ xe nhập tài khoản gửi mail
  (vd. Gmail + **mật khẩu ứng dụng**) trong Dashboard › Cài đặt › Thông báo email; mật khẩu lưu mã hóa bằng `AUTH_TOKEN_SECRET`
  (đổi biến này thì phải nhập lại mật khẩu mail). Tùy chọn: `DASHBOARD_URL="https://dashboard.dienmaykimbien.com.vn"` để thư
  có link mở thẳng đơn; `STAFF_ALERT_INTERVAL_MS` (mặc định 30000, `0` = tắt gửi).

### Bước 4 — Gắn domain api.dienmaykimbien.com.vn

1. Service API → **Settings** → **Networking** → **Custom Domain** → nhập `api.dienmaykimbien.com.vn`.
2. **Target port = `3000`** (trùng biến `PORT`). Railway có thể tự điền port khác (vd. 8080/8083) →
   API vẫn chạy nhưng domain trả **502 "Application failed to respond"**. Sửa bằng nút bút chì ở dòng domain.
3. Railway hiện CNAME target (vd. `xxxxxxxx.up.railway.app`). Vào **DNS Manager của shared hosting** thêm:
   - Type `CNAME` · Name `api` · Value `<target Railway đưa>` · TTL 3600
4. Đợi 5–30 phút; Railway tự cấp HTTPS (dấu tích xanh cạnh domain).

Admin Dashboard là service Railway riêng, gắn domain `dashboard.dienmaykimbien.com.vn` (xem Bước 8).

### Bước 5 — Khởi tạo dữ liệu (seed + tài khoản admin)

Script chạy **trên máy bạn**, kết nối DB Railway qua đường public tạm thời.

1. **Bật truy cập công khai cho Postgres (tạm):** service Postgres → **Settings → Networking → Public networking →
   TCP Proxy** (port `5432`) → bấm **Deploy** ở thanh "Apply changes". Đợi Postgres Online.
2. **Lấy URL thật:** service Postgres → nút **Connect** → tab **Public Network** → copy **Connection URL**.
   Dạng đúng: `postgresql://postgres:<mật-khẩu>@<tên>.proxy.rlwy.net:<port>/railway`.
   Nếu thấy `${{...}}` là đang chép *mẫu* — nghĩa là TCP Proxy chưa được Deploy.
3. **Chạy script trong panel Terminal** (không dùng ô `!` của Claude — script cần nhập tay):

   ```bash
   ./apps/api/scripts/railway-init-db.sh
   ```

   - Dán URL rồi Enter (hoặc chỉ Enter nếu URL đang nằm trong clipboard). Phải thấy
     `URL hợp lệ, host: …proxy.rlwy.net:…` thì seed mới chạy.
   - Seed tạo nhà xe `PN`, 2 xe mẫu, tuyến TP.HCM → Hoài Ân và **2 chuyến demo** (hủy trước khi bán thật).
     Chạy lại seed khi đã có nhà xe `PN` sẽ tự bỏ qua.
   - Sau đó nhập họ tên, SĐT, mật khẩu admin (ẩn khi gõ). Lần đăng nhập đầu bắt buộc bật 2FA.
4. **Tắt truy cập công khai:** Postgres → Settings → Networking → xóa TCP Proxy → **Deploy**.

### Bước 6 — Kiểm tra API

```bash
curl "https://api.dienmaykimbien.com.vn/api/v1/operators/PN/trips?date=YYYY-MM-DD"
```

| Kết quả | Ý nghĩa |
|---|---|
| `{"trips":[...]}` (200) | Thành công |
| `{"trips":[]}` (200) | Nhà xe có, nhưng ngày đó không có chuyến (chuyến demo của seed rơi vào "ngày mai" tính theo **UTC**) |
| `NOT_FOUND "Không tìm thấy nhà xe."` (404) | DB chưa seed (Bước 5) |
| `502 Application failed to respond` | Sai target port của domain (Bước 4) hoặc API đang crash — xem Deploy Logs |

Kiểm tra CORS cho Mini App:

```bash
curl -s -o /dev/null -D - -X OPTIONS -H "Origin: https://h5.zdn.vn" \
  -H "Access-Control-Request-Method: POST" https://api.dienmaykimbien.com.vn/api/v1/bookings | grep -i allow-origin
```

**Đọc lỗi trong Deploy Logs:**

| Log | Cách sửa |
|---|---|
| `Migration failed: getaddrinfo ENOTFOUND postgres.railway.internal` | Chưa có Postgres trong project hoặc `DATABASE_URL` không phải `${{Postgres.DATABASE_URL}}` |
| `Missing environment variable BOOKING_TOKEN_SECRET` (hoặc `AUTH_…`) | Chưa thêm secret, hoặc thêm nhưng chưa bấm Deploy |
| `DB up to date` + `Nest application successfully started` | API đã chạy |

### Bước 7 — Build và deploy Mini App Zalo

**Chuẩn bị một lần:**

1. Vào [miniapp.zaloplatforms.com](https://miniapp.zaloplatforms.com) → tài khoản nhà phát triển "Đặt vé xe Hoài Ân"
   → **Tạo Mini App** (Doanh nghiệp/Hộ kinh doanh · Giao thông vận tải · Vận chuyển hành khách, đặt xe).
   Mô tả **không** được chứa ký tự đặc biệt như `–`, `( )`, `/`.
2. Lấy **App ID của Mini App** trong *Mini App List* (dòng `ID: …`). Đừng nhầm với số trong URL
   `/developers/<số>` — đó là ID tài khoản nhà phát triển; dùng nhầm sẽ báo `Invalid Mini App ID`.
3. Cài CLI: `npm install -g zmp-cli`.
4. Trong `apps/miniapp`:
   - `.env` có `APP_ID=2835786331064843363` (file này không commit).
   - `.env.production` (không commit) — dùng khi build bản phát hành:

     ```
     VITE_API_BASE_URL=https://api.dienmaykimbien.com.vn
     VITE_OPERATOR_CODE=PN
     VITE_OPERATOR_NAME=Đặt vé xe Hoài Ân
     ```
5. Đăng nhập (trong panel Terminal, đứng ở `apps/miniapp`): `zmp login` → chọn QR → quét bằng Zalo **trong 60 giây**.
   Token được lưu vào `apps/miniapp/.env` (biến `ZMP_TOKEN`) → luôn chạy `zmp` từ thư mục này.

**Mỗi lần phát hành:**

```bash
cd apps/miniapp
./deploy-zalo.sh
```

Script tự `pnpm build`, tạm thay `app-config.json` bằng bản build sinh ra (có danh sách CSS/JS), chạy `zmp deploy`, xong thì khôi phục.
Trả lời CLI:

- *This is not a ZMP Project…* → **Deploy your existing project**
- *Where is your dist folder?* → `www`
- *Version status* → **Testing** (mở bằng QR cho người thử, không cần Zalo duyệt) hoặc **Development**
- *Description* → mô tả ngắn thay đổi của bản này

Kết quả đúng: `✔ Deploy Done!` + mã QR "View app at" + hạn mức (Testing tối đa 60 lần, Development 300 lần).

**Lỗi thường gặp:**

| Lỗi | Nguyên nhân / cách sửa |
|---|---|
| `Invalid Mini App ID` | `APP_ID` là ID tài khoản nhà phát triển hoặc tài khoản Zalo đăng nhập không có quyền với Mini App |
| `No asset defined… listSyncJS, listAsyncJS, listCSS` | Chạy `zmp deploy` trực tiếp → dùng `./deploy-zalo.sh` |
| CLI đòi đăng nhập lại | Đang chạy ngoài `apps/miniapp` (không thấy `ZMP_TOKEN`), hoặc token hết hạn → `zmp login` |
| Không thấy QR / không nhập được | Đang chạy bằng ô `!` của Claude → chạy trong panel Terminal hoặc app Terminal của macOS |
| Mini App mở được nhưng không tải chuyến | Origin của Zalo chưa có trong `CORS_ORIGINS` (Bước 3) |

Cảnh báo `NODE_TLS_REJECT_UNAUTHORIZED` khi chạy `zmp` là do chính zmp-cli đặt — bỏ qua.

**Lên bản chính thức (Production):** cần Zalo duyệt. Trước khi nộp: hủy chuyến demo, cấu hình SePay (Bước 9),
kiểm tra tên nhà xe, banner Mini App (1920×1080).

### Bước 8 — Admin Dashboard (Next.js trên Railway)

- Dashboard là ứng dụng Next.js có phần máy chủ (BFF): trình duyệt chỉ nói chuyện với dashboard; dashboard giữ phiên
  đăng nhập trong cookie và tự gọi API. **Không** build ra file tĩnh, không đặt trên shared hosting.
- Repo `BusTicket-DashboardAdmin`, service Railway riêng, domain `https://dashboard.dienmaykimbien.com.vn`.
- Biến (chỉ phía máy chủ, không dùng tiền tố `NEXT_PUBLIC_`): `PNTICKET_API_URL=https://api.dienmaykimbien.com.vn`,
  `APP_ORIGIN=https://dashboard.dienmaykimbien.com.vn`, tùy chọn `PNTICKET_TRIP_WRITE_OPERATOR_ID`; xem `.env.example`
  của repo dashboard. Khi bật `PNTICKET_TRUSTED_CLIENT_IP_HEADER` thì đặt cùng `PNTICKET_LOGIN_PROXY_KEY` cho cả
  dashboard và API.
- API đặt `DASHBOARD_URL=https://dashboard.dienmaykimbien.com.vn` để email báo nhà xe có link mở đơn.

### Bước 9 — Cấu hình webhook SePay

Trong [SePay](https://my.sepay.vn) → Tài khoản ngân hàng → Webhook:
- **URL**: `https://api.dienmaykimbien.com.vn/api/v1/webhooks/payments/sepay`
- **Nội dung**: JSON
- Lưu API key và cấu hình tài khoản nhận tiền qua `PUT /api/v1/admin/operators/:operatorId/payment-account`
  (xem docs/SETUP-NHA-XE.md).

### Cập nhật ứng dụng

- **API:** push lên nhánh đang gắn với Railway → Railway tự build lại. Nếu Settings → Source báo
  *"Auto deploy unavailable / Could not load branches"* → bấm **Retry** hoặc kết nối lại GitHub; tạm thời bấm
  **Deploy/Redeploy** tay trong tab Deployments.
- **Mini App:** `cd apps/miniapp && ./deploy-zalo.sh`.

### Dọn dẹp / bảo mật

- Tắt TCP Proxy của Postgres khi không cần chạy script từ máy.
- Xóa service thừa trên canvas (vd. Redis) để không tốn credit.
- Secret và `ZMP_TOKEN` chỉ nằm trong Railway Variables / `.env` trên máy — không commit, không in ra màn hình chia sẻ.

---

## CI/CD (GitHub Actions + Railway)

Áp dụng cho cả `BusTicket-App` và `BusTicket-DashboardAdmin`.

**CI (`.github/workflows/ci.yml`)**: chạy khi mở hoặc cập nhật PR, push lên `main` hoặc nhánh `hieufeature_*`.

| Job | Backend | Dashboard |
|---|---|---|
| `quick-checks` | typecheck, unit test, build API; typecheck, test, build Mini App | Prettier, typecheck, unit test, build |
| sau `quick-checks` | `integration`: test với PostgreSQL 17 dùng một lần trong container CI | `e2e`: Playwright với API giả, lưu trace khi lỗi |
| `claude-review` (chỉ PR) | Claude review và bình luận trên PR. File nhạy cảm (auth, payments, bookings, trips, migration) dùng Opus + effort cao (Sonnet + effort cao khi dùng token gói Pro) | tương tự; file nhạy cảm là proxy, phiên đăng nhập, `app/api` |

**@claude (`.github/workflows/claude.yml`)**: gõ `@claude` trong issue hoặc PR để hỏi hoặc giao việc. Chỉ người có quyền ghi vào repo mới kích hoạt được. Claude tạo nhánh `hieufeature_...` và mở PR, không push thẳng `main`.

**CD**: **chưa có tự deploy** kể từ khi bỏ Railway (06/12/2026). Merge vào `main` không còn tự lên production; deploy tay
trên VPS theo Phương án B → *Cập nhật phiên bản*. Tự deploy qua GitHub Actions + SSH là việc tiếp theo.

**Thiết lập một lần**:
1. Cài GitHub App Claude cho hai repo: <https://github.com/apps/claude>, hoặc chạy `/install-github-app` trong Claude Code ở terminal.
2. Thêm thông tin xác thực Claude vào **Settings → Secrets and variables → Actions** của mỗi repo (chưa có secret nào thì `claude-review` tự bỏ qua, CI vẫn chạy):
   - **Khuyến nghị — gói Claude Pro/Max, không tính phí thêm:** chạy `claude setup-token` trên máy, đăng nhập, rồi lưu token vào secret `CLAUDE_CODE_OAUTH_TOKEN`. Review tính vào hạn mức của gói (dùng chung với lúc bạn dùng Claude); file nhạy cảm review bằng Sonnet + effort cao thay vì Opus để tiết kiệm hạn mức. Token hết hạn thì chạy lại lệnh và cập nhật secret. Token này là bí mật: không dán vào chat, issue hay file.
   - **Dự phòng — API key Console (tính phí theo token):** secret `ANTHROPIC_API_KEY`; chỉ dùng khi không có `CLAUDE_CODE_OAUTH_TOKEN`. Nên đặt giới hạn chi tiêu tháng trong Console.
3. Bảo vệ nhánh `main`: bắt buộc PR, bắt buộc các check `Typecheck, unit tests, build` và `Integration tests (PostgreSQL)` (backend) hoặc `Format, typecheck, unit tests, build` và `E2E (Playwright, fake API)` (dashboard) phải qua.

---

## Phương án B — VPS với Docker Compose

Một VPS chạy cả bốn thành phần bằng `docker-compose.prod.yml`. Kế hoạch chuyển từ Railway từng giai đoạn: `ke-hoach-chuyen-vps.md` ở thư mục workspace.

| Service | Ảnh | Mở ra ngoài | Giới hạn RAM |
|---|---|---|---|
| `caddy` | `caddy:2-alpine` | 80, 443 (TCP + UDP) — HTTPS tự động | 256 MB |
| `api` | build từ `apps/api/Dockerfile`; chạy `migrate-runner.js` rồi `main.js` | không (mạng Docker) | 512 MB |
| `dashboard` | build từ `Dockerfile` của repo `BusTicket-DashboardAdmin` (Next.js standalone) | không | 512 MB |
| `db` | `postgres:${POSTGRES_VERSION:-18}-alpine`, volume `pgdata` | không; mạng `backend` nội bộ, dashboard không chạm được | 768 MB |

- Dashboard chỉ chấp nhận API qua `https`. Compose gắn tên `API_DOMAIN` làm alias của container `caddy` trong mạng Docker,
  nên dashboard gọi `https://API_DOMAIN` đi nội bộ tới Caddy, vẫn với chứng chỉ thật.
- Caddy ghi đè header `X-Pnticket-Client-Ip` bằng IP thật của người dùng; dashboard chuyển IP đó cho API kèm
  `PNTICKET_LOGIN_PROXY_KEY` để giới hạn số lần đăng nhập theo từng người.
- Log mỗi container tối đa 5 × 10 MB.

### Yêu cầu

- Ubuntu 24.04, ≥ 3 GB RAM, nên có ≥ 2 GB swap (build Next.js tốn RAM).
- ufw mở 22, 80, 443. DNS bản ghi **A** của các tên cần phục vụ trỏ về IP VPS.
- Docker Engine + plugin compose:

  ```bash
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker $USER   # đăng xuất rồi đăng nhập lại
  ```

### Lấy mã nguồn

Hai repo đặt cạnh nhau (compose build dashboard từ `DASHBOARD_DIR`, mặc định `../BusTicket-DashboardAdmin`):

```bash
mkdir -p ~/pnticket && cd ~/pnticket
git clone git@github.com:dinhxuanhieu97/BusTicket-App.git
git clone git@github.com:dinhxuanhieu97/BusTicket-DashboardAdmin.git
cd BusTicket-App
```

### Cấu hình `.env.production`

```bash
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

- `API_DOMAIN`, `DASHBOARD_DOMAIN`: tên chính (một tên mỗi biến) mà dashboard dùng.
- `API_HOSTS`, `DASHBOARD_HOSTS`: mọi tên Caddy phục vụ, cách nhau bằng dấu phẩy. **Chỉ** liệt kê tên đã trỏ DNS
  về VPS — tên còn trỏ Railway làm Caddy xin chứng chỉ thất bại lặp lại.
- `BOOKING_TOKEN_SECRET`, `AUTH_TOKEN_SECRET`: chép đúng giá trị trên Railway (đổi thì link vé cũ hỏng, mọi người bị
  đăng xuất và phải nhập lại mật khẩu email trong Dashboard).
- `PNTICKET_LOGIN_PROXY_KEY`, `DB_PASSWORD`: sinh mới (`openssl rand -hex 32`, `openssl rand -hex 24`).
- `POSTGRES_VERSION`: không thấp hơn phiên bản lớn của DB nguồn (Railway đang chạy 18, mặc định 18), vì `pg_restore` không nạp được dump của
  bản mới hơn vào bản cũ hơn. Chỉ đổi được trước lần khởi động đầu tiên (sau đó phải dump/restore).
- Production: tên thật là `API_DOMAIN`/`DASHBOARD_DOMAIN`; tên staging chỉ nằm trong `API_HOSTS`/`DASHBOARD_HOSTS` như tên phụ.
- Stack thử có dữ liệu chép từ production: đặt `STAFF_ALERT_INTERVAL_MS=0` để không gửi lại email báo nhà xe. Không đặt trên production.

### Khởi động

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.production ps     # api, dashboard, db: healthy
docker compose -f docker-compose.prod.yml --env-file .env.production logs -f api caddy
```

Kiểm tra: `https://API_DOMAIN/api/v1/operators/PN/open-routes` trả JSON; `https://DASHBOARD_DOMAIN/login` hiện trang
đăng nhập.

Dữ liệu: nạp dump chép từ Railway bằng `deploy/restore.sh`. Ảnh API runtime chưa có `seed`/`create-admin` (các script này
cần `ts-node`), nên chưa khởi tạo được một DB trống ngay trên VPS.

### Cập nhật phiên bản

```bash
cd ~/pnticket/BusTicket-DashboardAdmin && git pull
cd ~/pnticket/BusTicket-App && git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker image prune -f
```

API tự chạy migration còn thiếu khi khởi động.

### Sao lưu và khôi phục

- `deploy/backup.sh`: `pg_dump -Fc` vào `BACKUP_DIR` (mặc định `/var/backups/pnticket`, quyền 700), kiểm tra đọc được
  rồi mới giữ, giữ `BACKUP_KEEP` bản mới nhất (mặc định 14). Cron hằng ngày:

  ```bash
  sudo mkdir -p /var/backups/pnticket && sudo chown $USER /var/backups/pnticket
  crontab -e
  # 30 2 * * * /home/deploy/pnticket/BusTicket-App/deploy/backup.sh >> /home/deploy/pnticket/backup.log 2>&1
  ```

  Bản sao lưu nằm cùng VPS không chống được mất VPS: chép thêm một bản ra ngoài (máy khác, lưu trữ đám mây).
- **Đang cài trên production (06/12/2026)**: cron của user `deploy` lúc 02:30 chạy `backup.sh` với
  `BACKUP_DIR=/home/deploy/pnticket/backups` (không cần sudo), giữ 14 bản; xong thì `rclone copy` bản mới lên Google Drive
  (`gdrive:pnticket-backups`, scope `drive.file` — rclone chỉ thấy file do nó tạo) và xóa bản trên Drive cũ hơn 60 ngày.
  Log: `~/pnticket/backup.log` (mỗi lần có dòng `backup OK` và `offsite OK`). Xem: `crontab -l`, `rclone lsl gdrive:pnticket-backups`.
  Token Google nằm trong `~/.config/rclone/rclone.conf` (quyền 600); hết hiệu lực thì chạy `rclone config reconnect gdrive:`.
- **Khôi phục thử định kỳ** mà không đụng DB đang chạy: nạp bản mới nhất vào một database tạm rồi so số dòng:

  ```bash
  c() { docker compose -f docker-compose.prod.yml --env-file .env.production "$@"; }
  f=$(ls -1t ~/pnticket/backups/*.dump | head -1)
  c exec -T db psql -U pnticket -d postgres -c "CREATE DATABASE pnticket_restore_test"
  c exec -T db pg_restore -U pnticket -d pnticket_restore_test --no-owner --no-acl --exit-on-error < "$f"
  # so số dòng các bảng chính giữa pnticket và pnticket_restore_test, rồi:
  c exec -T db psql -U pnticket -d postgres -c "DROP DATABASE pnticket_restore_test"
  ```
- `deploy/restore.sh <file.dump>`: **xóa toàn bộ** DB `pnticket` rồi nạp lại từ file (hỏi xác nhận, dừng api và dashboard
  trong lúc nạp). Dùng cho cả dump lấy từ Railway (`--no-owner --no-acl`).

### Chuyển tên miền thật sang VPS (cutover)

1. Dừng API trên Railway, chép dữ liệu lần cuối (`deploy/restore.sh`).
2. Đổi bản ghi A của `api` và `dashboard` về IP VPS.
3. Sửa `.env.production`: `API_DOMAIN`/`DASHBOARD_DOMAIN` thành tên thật; thêm tên thật vào `API_HOSTS`/`DASHBOARD_HOSTS`;
   bỏ `STAFF_ALERT_INTERVAL_MS=0` nếu đã đặt.
4. `docker compose -f docker-compose.prod.yml --env-file .env.production up -d` rồi xem `logs caddy` tới khi có chứng chỉ
   cho tên thật. Trong vài phút DNS chưa cập nhật, dashboard có thể báo lỗi gọi API.
