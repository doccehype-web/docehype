# Imagem de produção da loja Doce Hype (usada pelo Coolify: Build Pack = Dockerfile, base directory = /).
# O contexto é a raiz do repositório porque o seed lê ../dados e ../assets.
FROM node:22-bookworm-slim

# openssl: exigido pelo Prisma. ca-certificates: baixar fontes do Google no build.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /repo && chown node:node /repo

USER node
WORKDIR /repo/loja

ENV NEXT_TELEMETRY_DISABLED=1

# 1) dependências (camada em cache enquanto package*.json não mudar)
COPY --chown=node:node loja/package.json loja/package-lock.json ./
RUN npm ci

# 2) código + dados usados pelo seed
COPY --chown=node:node loja ./
COPY --chown=node:node dados /repo/dados
COPY --chown=node:node assets /repo/assets

RUN npm run build

ENV NODE_ENV=production PORT=3000
EXPOSE 3000

# O Coolify/Docker marca o container como saudável só se o site e o banco responderem.
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Chama o Next direto (scripts/run.mjs é só para o ambiente local e escuta em 127.0.0.1).
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000", "-H", "0.0.0.0"]
