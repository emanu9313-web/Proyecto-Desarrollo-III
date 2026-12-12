# PROPÓSITO: imagen del frontend. Etapa build: compila React con Vite fijando VITE_API_URL (la URL del Gateway
# que usará el navegador); etapa final: nginx sirve los archivos estáticos (configuración en nginx.conf).
# CAPA: infraestructura (despliegue). SE CONECTA CON: docker-compose.yml (servicio frontend, puerto 3000).
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/users-service/package.json services/users-service/package.json
COPY services/catalog-service/package.json services/catalog-service/package.json
COPY services/orders-service/package.json services/orders-service/package.json
COPY services/payments-service/package.json services/payments-service/package.json
COPY services/api-gateway/package.json services/api-gateway/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --workspace @univalle/frontend
COPY frontend frontend
ARG VITE_API_URL=http://localhost:8080/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build --workspace @univalle/frontend

FROM nginx:stable-alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx && touch /tmp/nginx.pid && chown nginx:nginx /tmp/nginx.pid
USER nginx
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
