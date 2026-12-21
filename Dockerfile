# ==============================================================================
# SGEF — Sistema de Gestão de Escala de Férias Regulamentares (SRE Carangola / SEE-MG)
# Dockerfile Multiestágio Otimizado para Produção (Angular 21 SSR + Node.js/Express)
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Build
# ------------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Instalação de dependências corporativas com cache de pacotes
COPY package*.json ./
RUN npm ci --no-audit --prefer-offline

# Cópia do código-fonte completo
COPY . .

# Compilação unificada: Frontend Angular SSR + Backend Express
RUN npm run build && npm prune --omit=dev --no-audit

# ------------------------------------------------------------------------------
# Stage 2: Production (Imagem enxuta e segura)
# ------------------------------------------------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

# Configuração de variáveis de ambiente de produção
ENV NODE_ENV=production
ENV PORT=8080

# Cópia dos manifestos de dependência e módulos de runtime
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules

# Cópia estrita dos artefatos de build gerados (dist/app/browser e dist/app/server)
COPY --from=builder /app/dist ./dist

# Segurança: Execução como usuário sem privilégios (non-root)
USER node

# Exposição da porta de produção padrão Cloud Run / contêineres corporativos
EXPOSE 8080

# Inicialização do servidor Angular SSR / Express unificado
CMD ["node", "dist/app/server/server.mjs"]
