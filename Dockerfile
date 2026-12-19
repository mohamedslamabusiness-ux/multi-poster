# لأي استضافة بتشغّل Docker (Railway, Fly.io, سيرفر خاص...)
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data UPLOADS_DIR=/data/uploads PORT=3000
VOLUME /data
EXPOSE 3000
CMD ["node", "src/server.js"]
