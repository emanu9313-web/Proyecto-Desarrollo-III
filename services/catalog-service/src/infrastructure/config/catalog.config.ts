/**
 * PROPÓSITO: Lee y valida las variables de entorno del catálogo AL ARRANCAR. Si falta una obligatoria,
 *   el servicio no inicia y el mensaje dice cuál falta (regla de la guía, sección 6).
 * CAPA: infrastructure (configuración).
 * SE CONECTA CON: ConfigModule (catalog.module.ts), que llama a validateCatalogEnv con process.env y el .env
 *   del propio servicio. En Docker los valores llegan desde docker-compose.yml.
 * LIBRERÍAS: ninguna (validación propia, sin librerías extra).
 */

export interface CatalogConfig {
  PORT: number;
  NODE_ENV: string;
  MONGO_URI: string;
  JWT_SECRET: string;
  INTERNAL_API_KEY: string;
  UPLOADS_DIR: string;
  UPLOADS_PUBLIC_PATH: string;
  MAX_IMAGE_MB: number;
  SEED_ASSETS_DIR: string;
  FRONTEND_ORIGIN: string;
}

const REQUIRED = ['MONGO_URI', 'JWT_SECRET', 'INTERNAL_API_KEY'] as const;

export function validateCatalogEnv(raw: Record<string, unknown>): CatalogConfig {
  const missing = REQUIRED.filter((name) => !String(raw[name] ?? '').trim());
  if (missing.length) {
    throw new Error(`catalog-service no puede iniciar: faltan las variables de entorno ${missing.join(', ')}`);
  }
  const port = Number(raw.PORT ?? 3002);
  const maxImageMb = Number(raw.MAX_IMAGE_MB ?? 2);
  if (!Number.isInteger(port) || port <= 0) throw new Error('catalog-service: PORT debe ser un número entero positivo');
  if (!(maxImageMb > 0)) throw new Error('catalog-service: MAX_IMAGE_MB debe ser un número mayor que 0');

  return {
    PORT: port,
    NODE_ENV: String(raw.NODE_ENV ?? 'development'),
    MONGO_URI: String(raw.MONGO_URI),
    JWT_SECRET: String(raw.JWT_SECRET),
    INTERNAL_API_KEY: String(raw.INTERNAL_API_KEY),
    UPLOADS_DIR: String(raw.UPLOADS_DIR ?? './uploads'),
    UPLOADS_PUBLIC_PATH: String(raw.UPLOADS_PUBLIC_PATH ?? '/api/catalog/uploads').replace(/\/+$/, ''),
    MAX_IMAGE_MB: maxImageMb,
    SEED_ASSETS_DIR: String(raw.SEED_ASSETS_DIR ?? './seed-assets'),
    FRONTEND_ORIGIN: String(raw.FRONTEND_ORIGIN ?? 'http://localhost:3000'),
  };
}
