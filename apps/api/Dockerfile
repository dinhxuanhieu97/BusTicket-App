# API PNTicket — build từ thư mục gốc repo: docker build -f apps/api/Dockerfile .
# pnpm lấy đúng phiên bản trong "packageManager" của package.json gốc (corepack).
# ---- builder ----
FROM node:24-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter api...
COPY apps/api/ apps/api/
RUN pnpm --filter api build

# ---- runtime ----
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/
RUN corepack enable \
    && pnpm install --frozen-lockfile --filter api --prod \
    && pnpm store prune \
    && rm -rf /root/.cache /root/.local/share/pnpm
COPY --from=builder /app/apps/api/dist apps/api/dist
USER node
EXPOSE 3000
# Chạy migration (idempotent) rồi mới khởi động API — giống script "start" ở package.json gốc (Railway).
CMD ["sh", "-c", "node apps/api/dist/db/migrate-runner.js && exec node apps/api/dist/main.js"]
