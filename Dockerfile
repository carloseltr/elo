# API do Elo + site de vendas + painel web da liderança (/app, com SERVE_PANEL=true).
# Os apps das lojas levam a própria interface no pacote.
# Instância única: os ouvintes do culto (SSE) ficam em memória.
FROM node:24-slim AS web
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production \
    ELO_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DB_PATH=/data/elo.sqlite \
    TRUST_PROXY=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server ./server
COPY src/shared ./src/shared
COPY scripts/church-create.ts scripts/db-backup.ts scripts/launch-check.ts ./scripts/
COPY --from=web /build/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "server/index.ts"]
