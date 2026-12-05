import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { parseTrustProxy } from './abuse/client-ip';
import { parseZaloSecretKeys } from './abuse/zalo-phone';
import { AppModule } from './app.module';
import { intEnv } from './common/env';
import { HttpErrorFilter } from './common/http-error.filter';

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

/**
 * Phân tích CORS_ORIGINS: danh sách origin cách nhau bởi dấu phẩy, hoặc "*" để cho phép tất cả.
 * Ví dụ: "https://miniapp.zalo.me,https://h5.zdn.vn"
 * Nếu không đặt, CORS bị tắt (chỉ dùng khi Mini App và API cùng origin hoặc qua Vite proxy).
 */
function parseCorsOrigins(raw: string | undefined): string | string[] | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (trimmed === '*') return '*';
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(
    AppModule.forRoot({
      databaseUrl: requiredEnv('DATABASE_URL'),
      bookingTokenSecret: requiredEnv('BOOKING_TOKEN_SECRET'),
      authTokenSecret: requiredEnv('AUTH_TOKEN_SECRET'),
      zaloSecretKeys: parseZaloSecretKeys(process.env.ZALO_APP_SECRET_KEYS),
      // Tác vụ nền (ms; đặt 0 để tắt): tạo chuyến theo lịch, dọn đơn giữ chỗ quá hạn, email báo nhà xe.
      // Biến để trống dùng mặc định (không còn bị hiểu thành 0 = tắt).
      scheduleIntervalMs: intEnv('TRIP_SCHEDULE_INTERVAL_MS', process.env.TRIP_SCHEDULE_INTERVAL_MS, { default: 60_000, min: 0 }),
      holdSweepIntervalMs: intEnv('HOLD_SWEEP_INTERVAL_MS', process.env.HOLD_SWEEP_INTERVAL_MS, { default: 60_000, min: 0 }),
      staffAlertIntervalMs: intEnv('STAFF_ALERT_INTERVAL_MS', process.env.STAFF_ALERT_INTERVAL_MS, { default: 30_000, min: 0 }),
      dashboardUrl: process.env.DASHBOARD_URL,
      // Access token quản trị ngắn hạn (mặc định 15 phút); dashboard tự đổi refresh token lấy token mới.
      authAccessTtlSeconds: intEnv('AUTH_ACCESS_TTL_SECONDS', process.env.AUTH_ACCESS_TTL_SECONDS, { default: 900, min: 1 }),
      authRequireMfa: process.env.AUTH_REQUIRE_MFA === 'true',
    }),
  );
  app.useGlobalFilters(new HttpErrorFilter());

  // CORS: cho phép Mini App / Web gọi API từ origin khác.
  // Đặt CORS_ORIGINS=* để bật cho mọi origin (chỉ dùng khi phát triển hoặc đứng sau Caddy đã lọc).
  const corsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);
  if (corsOrigins) {
    app.enableCors({
      origin: corsOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Booking-Token', 'X-Phone-Token', 'Idempotency-Key', 'X-Booking-Retry-Token'],
      credentials: true,
    });
  }

  // Chỉ tin X-Forwarded-For khi chạy sau proxy/load balancer đã biết (vd. TRUST_PROXY=1 = một tầng proxy).
  // Không đặt thì dùng IP kết nối trực tiếp — client không thể giả IP để né giới hạn tần suất.
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  if (trustProxy !== undefined) app.getHttpAdapter().getInstance().set('trust proxy', trustProxy);
  app.enableShutdownHooks();
  await app.listen(intEnv('PORT', process.env.PORT, { default: 3000, min: 0 }));
}

void bootstrap();
