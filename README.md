# nest-next-with-auth

Bản viết lại (parity) của project `nest-vue-with-auth` với stack:

- **API**: NestJS 11 + Prisma 6 (PostgreSQL) + CASL
- **Web**: Next.js 16 (App Router) + React 19 + shadcn/ui + Tailwind CSS 4
- **Monorepo**: pnpm workspace (`apps/api`, `apps/web`)

## Tính năng

- Đăng nhập / đăng xuất / refresh token rotation, cookie `httpOnly`
- Bắt buộc đổi mật khẩu lần đầu hoặc sau khi admin reset
- Khóa tạm 15 phút sau 10 lần sai mật khẩu
- Quản lý Users: tìm kiếm/lọc, tạo, sửa, khóa/mở, xóa mềm, khôi phục,
  xóa vĩnh viễn, reset mật khẩu, export CSV
- Quản lý Roles: CRUD + gán permissions
- Quản lý Permissions: CRUD, action/subject, inverted (deny), thứ tự ưu tiên
- Audit logs: API + trang quản lý (lọc actor/action/subject, tìm chi tiết theo
  subject, snapshot create/delete, diff before/after cho update, toggle JSON gốc;
  yêu cầu quyền `read all`)
- Phân quyền CASL ở backend, FE chỉ hiển thị/ẩn theo quyền
- Role `super_admin` được bảo vệ: không cho đổi tên, vô hiệu hóa, giảm quyền hoặc xóa
- CSRF double-submit cookie, rate limit, helmet/CSP nonce, CORS credentials
- Tự đăng xuất sau 30 phút không hoạt động (mặc định tắt; bật bằng
  `NEXT_PUBLIC_INACTIVITY_ENABLED=true`)

## Cấu trúc

```
apps/
  api/            NestJS API
    prisma/       schema, migrations, seed
    src/
      auth/       login/refresh/logout/change-password
      users/      CRUD + soft delete + reset password + export
      roles/      CRUD + sync permissions
      permissions/
      ability/    CASL factory + PoliciesGuard
      audit/      audit log
      common/     CSRF guard, interceptor, decorator
  web/            Next.js app
    src/app/      routes (login tại /, app trong route group (app))
    src/components/  auth provider, app shell, shadcn/ui
    src/lib/      api client, CSRF, auth store, permission checks
    src/proxy.ts  CSP nonce + security headers
deploy/           nginx example
docker-compose.yml
```

## Yêu cầu

- Node.js >= 22
- pnpm 11
- PostgreSQL 17 (hoặc dùng `docker-compose.yml`)

## Chạy local

```bash
# 1. Cài dependencies
pnpm install

# 2. Tạo database (nếu dùng Docker)
docker compose up -d

# 3. Cấu hình env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# Sửa DATABASE_URL + JWT secrets trong apps/api/.env
# (JWT secrets >= 32 ký tự và phải khác nhau: openssl rand -base64 48)

# 4. Sinh Prisma client + áp migration
# (migration đã bao gồm schema + partial unique index username/email)
pnpm db:generate
pnpm db:deploy

# Nếu DB đã tạo bằng db:push từ trước, baseline 1 lần rồi mới dùng migration:
# pnpm --filter api exec prisma migrate resolve --applied 20261126000000_init

# 5. Seed dữ liệu mặc định
pnpm db:seed

# Nếu nâng cấp DB đã có audit log cũ, backfill search text một lần:
# pnpm audit:backfill

# 6. Chạy cả API và Web
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/api/health

### Tài khoản seed

| Username | Mật khẩu | Role |
|---|---|---|
| `super_admin` | `123456` | super_admin |
| `admin` | `123456` | admin |
| `user` | `123456` | user |

Tất cả tài khoản seed đều bị bắt buộc đổi mật khẩu ở lần đăng nhập đầu.

## Scripts

| Lệnh | Mô tả |
|---|---|
| `pnpm dev` | Chạy API + Web song song |
| `pnpm dev:api` / `pnpm dev:web` | Chạy riêng từng app |
| `pnpm build` | Build cả API và Web |
| `pnpm typecheck` / `pnpm lint` | Kiểm tra type/lint |
| `pnpm test` | Unit tests API + Web |
| `pnpm test:cov` | Unit tests API kèm coverage |
| `pnpm test:e2e` | E2E API (cần PostgreSQL đã chạy + seed) |
| `pnpm db:generate` | `prisma generate` |
| `pnpm db:push` | Chỉ thử nghiệm nhanh schema; không dùng khi đã có migration |
| `pnpm db:migrate` | Tạo migration mới (dev) |
| `pnpm db:migrate:status` | Xem trạng thái migration |
| `pnpm db:deploy` | Áp migration (production/CI) |
| `pnpm db:seed` | Seed permissions/roles/users |
| `pnpm audit:backfill` | Backfill `detailsSearch` cho audit log cũ |
| `pnpm db:reset` | Reset DB + chạy lại migration + seed |
| `pnpm db:indexes` | Chỉ cần khi DB được tạo bằng `db:push` (migration đã có index) |

## Mô hình xác thực

1. `POST /api/auth/login` → set 3 cookie: `access_token` (15m, httpOnly),
   `refresh_token` (7d, httpOnly), `csrf_token` (đọc được từ JS).
2. FE không lưu token; chỉ lưu thông tin user (kèm roles/permissions) trong
   `localStorage` để hiển thị/ẩn UI.
3. Request dùng `credentials: 'include'`; request thay đổi dữ liệu gửi thêm
   header `X-CSRF-Token` (double submit).
4. Gặp 401 → FE tự gọi `/auth/refresh` (single-flight) rồi retry một lần.
5. Refresh token được rotate mỗi lần; phát hiện reuse → tăng `tokenVersion`,
   thu hồi toàn bộ session.
6. Đổi mật khẩu / bị khóa / đổi role / đổi status → `tokenVersion` tăng,
   access token cũ mất hiệu lực ngay.

## Tests

```bash
pnpm test        # API unit (Jest) + Web unit (Vitest)
pnpm test:cov    # API coverage
pnpm test:e2e    # Cần PostgreSQL đang chạy và đã seed dữ liệu
```

E2E sẽ tạo user tạm (`e2e_...`) rồi tự dọn dẹp, không đụng dữ liệu seed.

## Lưu ý production

- Đặt `NODE_ENV=production`, `COOKIE_SECURE=true`, `CORS_ORIGINS=https://...`
  và `TRUST_PROXY=true` khi chạy sau nginx.
- Chạy `pnpm db:deploy` thay vì `db:push` (migration đã bao gồm partial indexes).
- Seed được phép chạy cả ở production; đặt `ALLOW_SEED=false` nếu muốn chặn.
- CSP + security headers do `apps/web/src/proxy.ts` set (nonce mỗi request);
  không set thêm CSP ở nginx để tránh xung đột nonce.
- Audit detail search dùng `pg_trgm` + GIN index trên `detailsSearch`; với bảng
  rất lớn nên tạo index `CONCURRENTLY` ngoài migration và backfill theo batch.
- Dev dùng Next rewrites `/api` → `http://localhost:4000`, production dùng
  nginx proxy cùng origin (xem `deploy/nginx.conf.example`).
