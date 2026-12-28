# syntax=docker/dockerfile:1
#
#   docker build -t presigned-url-demo-app:1.0.0 .     (docker compose up --build tự làm bước này)

# Node 26 là bản Active LTS (tháng 12/2026). Alpine cho image nhỏ.
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app

# Copy file khai báo dependency trước: code đổi mà dependency không đổi thì Docker dùng lại cache bước npm ci.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY server.js ./
COPY public ./public

# Image node:* có sẵn user "node". Không chạy app bằng root.
USER node
EXPOSE 3000
CMD ["node", "server.js"]
