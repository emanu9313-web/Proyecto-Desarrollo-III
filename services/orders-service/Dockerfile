# PROPÓSITO: imagen de orders-service. Etapa build: instala dependencias del workspace (con el
# package-lock.json de la raíz) y compila TypeScript; etapa runtime: solo node_modules + dist, usuario node.
# CAPA: infraestructura (despliegue). SE CONECTA CON: docker-compose.yml (servicio orders-service).
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/users-service/package.json services/users-service/package.json
COPY services/catalog-service/package.json services/catalog-service/package.json
COPY services/orders-service/package.json services/orders-service/package.json
COPY services/payments-service/package.json services/payments-service/package.json
COPY services/api-gateway/package.json services/api-gateway/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --workspace @univalle/orders-service
COPY services/orders-service services/orders-service
RUN npm run build --workspace @univalle/orders-service

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/services/orders-service/dist ./services/orders-service/dist
USER node
EXPOSE 3003
CMD ["node", "services/orders-service/dist/main.js"]
