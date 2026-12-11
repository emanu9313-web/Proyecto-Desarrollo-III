/**
 * PROPÓSITO: Lee y valida las variables de entorno de pedidos AL ARRANCAR. Si falta una obligatoria, el
 *   servicio no inicia y el mensaje dice cuál (regla de la guía, sección 6).
 * CAPA: infrastructure (configuración).
 * SE CONECTA CON: ConfigModule (orders-core.module.ts). En Docker los valores llegan de docker-compose.yml.
 * LIBRERÍAS: ninguna (validación propia).
 */
export interface OrdersConfig {
  PORT: number;
  NODE_ENV: string;
  MONGO_URI: string;
  JWT_SECRET: string;
  INTERNAL_API_KEY: string;
  CATALOG_SERVICE_URL: string;
  CATALOG_TIMEOUT_MS: number;
  FRONTEND_ORIGIN: string;
}

const REQUIRED = ['MONGO_URI', 'JWT_SECRET', 'INTERNAL_API_KEY', 'CATALOG_SERVICE_URL'] as const;

export function validateOrdersEnv(raw: Record<string, unknown>): OrdersConfig {
  const missing = REQUIRED.filter((name) => !String(raw[name] ?? '').trim());
  if (missing.length) {
    throw new Error(`orders-service no puede iniciar: faltan las variables de entorno ${missing.join(', ')}`);
  }
  const port = Number(raw.PORT ?? 3003);
  const timeout = Number(raw.CATALOG_TIMEOUT_MS ?? 3000);
  if (!Number.isInteger(port) || port <= 0) throw new Error('orders-service: PORT debe ser un número entero positivo');
  if (!Number.isInteger(timeout) || timeout <= 0) throw new Error('orders-service: CATALOG_TIMEOUT_MS debe ser un entero positivo (ms)');

  return {
    PORT: port,
    NODE_ENV: String(raw.NODE_ENV ?? 'development'),
    MONGO_URI: String(raw.MONGO_URI),
    JWT_SECRET: String(raw.JWT_SECRET),
    INTERNAL_API_KEY: String(raw.INTERNAL_API_KEY),
    CATALOG_SERVICE_URL: String(raw.CATALOG_SERVICE_URL),
    CATALOG_TIMEOUT_MS: timeout,
    FRONTEND_ORIGIN: String(raw.FRONTEND_ORIGIN ?? 'http://localhost:3000'),
  };
}
