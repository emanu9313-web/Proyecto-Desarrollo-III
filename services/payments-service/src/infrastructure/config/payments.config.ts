/**
 * PROPÓSITO: Lee y valida las variables de entorno de pagos AL ARRANCAR. Si falta una obligatoria, el
 *   servicio no inicia y el mensaje dice cuál (regla de la guía, sección 6).
 * CAPA: infrastructure (configuración).
 * SE CONECTA CON: ConfigModule (payments-core.module.ts). En Docker los valores llegan de docker-compose.yml.
 * LIBRERÍAS: ninguna (validación propia).
 */
export interface PaymentsConfig {
  PORT: number;
  NODE_ENV: string;
  MONGO_URI: string;
  JWT_SECRET: string;
  INTERNAL_API_KEY: string;
  ORDERS_SERVICE_URL: string;
  ORDERS_TIMEOUT_MS: number;
  SIMULATED_LATENCY_MS: number;
  FRONTEND_ORIGIN: string;
}

const REQUIRED = ['MONGO_URI', 'JWT_SECRET', 'INTERNAL_API_KEY', 'ORDERS_SERVICE_URL'] as const;

function nonNegativeInt(raw: unknown, fallback: number, name: string, allowZero: boolean): number {
  const value = Number(raw ?? fallback);
  if (!Number.isInteger(value) || value < 0 || (!allowZero && value === 0)) {
    throw new Error(`payments-service: ${name} debe ser un entero ${allowZero ? 'mayor o igual a 0' : 'positivo'}`);
  }
  return value;
}

export function validatePaymentsEnv(raw: Record<string, unknown>): PaymentsConfig {
  const missing = REQUIRED.filter((name) => !String(raw[name] ?? '').trim());
  if (missing.length) {
    throw new Error(`payments-service no puede iniciar: faltan las variables de entorno ${missing.join(', ')}`);
  }
  return {
    PORT: nonNegativeInt(raw.PORT, 3004, 'PORT', false),
    NODE_ENV: String(raw.NODE_ENV ?? 'development'),
    MONGO_URI: String(raw.MONGO_URI),
    JWT_SECRET: String(raw.JWT_SECRET),
    INTERNAL_API_KEY: String(raw.INTERNAL_API_KEY),
    ORDERS_SERVICE_URL: String(raw.ORDERS_SERVICE_URL),
    ORDERS_TIMEOUT_MS: nonNegativeInt(raw.ORDERS_TIMEOUT_MS, 3000, 'ORDERS_TIMEOUT_MS', false),
    SIMULATED_LATENCY_MS: nonNegativeInt(raw.SIMULATED_LATENCY_MS, 800, 'SIMULATED_LATENCY_MS', true),
    FRONTEND_ORIGIN: String(raw.FRONTEND_ORIGIN ?? 'http://localhost:3000'),
  };
}
