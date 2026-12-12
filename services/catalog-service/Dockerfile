# PROPÓSITO: imagen de catalog-service. Etapa build: instala dependencias del workspace (con el
# package-lock.json de la raíz) y compila TypeScript; etapa runtime: solo node_modules + dist, usuario node.
# CAPA: infraestructura (despliegue). SE CONECTA CON: docker-compose.yml (servicio catalog-service).
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/users-service/package.json services/users-service/package.json
COPY services/catalog-service/package.json services/catalog-service/package.json
COPY services/orders-service/package.json services/orders-service/package.json
COPY services/payments-service/package.json services/payments-service/package.json
COPY services/api-gateway/package.json services/api-gateway/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --workspace @univalle/catalog-service
COPY services/catalog-service services/catalog-service
RUN npm run build --workspace @univalle/catalog-service

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/services/catalog-service/dist ./services/catalog-service/dist
# Imágenes de ejemplo del seed (solo se usan con NODE_ENV distinto de production).
COPY --from=build --chown=node:node /app/services/catalog-service/seed-assets ./services/catalog-service/seed-assets
# Carpeta de imágenes subidas: se crea con dueño node para que el volumen catalog-uploads sea escribible.
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3002
CMD ["node", "services/catalog-service/dist/main.js"]
