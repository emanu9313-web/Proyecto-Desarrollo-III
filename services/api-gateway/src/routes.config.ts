/**
 * PROPÓSITO: Tabla de enrutamiento del Gateway (GW-07): qué prefijo público va a qué microservicio, qué rutas
 *   son públicas (sin JWT, GW-08) y qué error devolver si el servicio no responde (GW-11).
 *   Las rutas /internal/* de los servicios NUNCA aparecen aquí: el Gateway no las enruta (GW-09).
 * CAPA: Frameworks & Drivers (configuración del Gateway).
 * SE CONECTA CON: proxy.ts (reenvía), gateway-auth.guard.ts (lista blanca) y los controladores de proxy.
 *   Destinos: users-service :3001, catalog-service :3002, orders-service :3003, payments-service :3004.
 * LIBRERÍAS: ninguna.
 */

export interface PublicRoute {
  method: string;
  path: string;
  /** exact: la ruta exacta; prefix: todo lo que empiece por path. */
  match: 'exact' | 'prefix';
}

export interface GatewayRoute {
  /** Prefijo público, por ejemplo /api/catalog. */
  prefix: string;
  /** Variable de entorno con la URL del servicio y su valor por defecto (desarrollo sin Docker). */
  envVar: string;
  defaultTarget: string;
  /** Respuesta 503 cuando el servicio no responde en 5 s. */
  unavailableCode: string;
  unavailableMessage: string;
  publicRoutes: PublicRoute[];
}

// La URL del servicio se lee en cada petición (no al importar), así el .env ya está cargado.
export const routesConfig: GatewayRoute[] = [
  {
    // Existente desde la Entrega 1: mismo destino y mismo código de error.
    prefix: '/api/auth',
    envVar: 'AUTH_SERVICE_URL',
    defaultTarget: 'http://localhost:3001',
    unavailableCode: 'AUTH_SERVICE_UNAVAILABLE',
    unavailableMessage: 'El servicio de autenticación no está disponible',
    publicRoutes: [{ method: 'POST', path: '/api/auth/login', match: 'exact' }],
  },
  {
    prefix: '/api/catalog',
    envVar: 'CATALOG_SERVICE_URL',
    defaultTarget: 'http://localhost:3002',
    unavailableCode: 'SERVICE_UNAVAILABLE',
    unavailableMessage: 'El servicio de catálogo no está disponible',
    // Un <img> no puede enviar Authorization: las imágenes del catálogo son públicas.
    publicRoutes: [{ method: 'GET', path: '/api/catalog/uploads/', match: 'prefix' }],
  },
  {
    prefix: '/api/orders',
    envVar: 'ORDERS_SERVICE_URL',
    defaultTarget: 'http://localhost:3003',
    unavailableCode: 'SERVICE_UNAVAILABLE',
    unavailableMessage: 'El servicio de pedidos no está disponible',
    publicRoutes: [],
  },
  {
    prefix: '/api/payments',
    envVar: 'PAYMENTS_SERVICE_URL',
    defaultTarget: 'http://localhost:3004',
    unavailableCode: 'SERVICE_UNAVAILABLE',
    unavailableMessage: 'El servicio de pagos no está disponible',
    publicRoutes: [],
  },
];

/** Ruta cuyo prefijo coincide con el path (por segmentos: /api/catalogo NO es /api/catalog). */
export function findRoute(path: string): GatewayRoute | undefined {
  return routesConfig.find((route) => path === route.prefix || path.startsWith(`${route.prefix}/`));
}

export function targetOf(route: GatewayRoute): string {
  return (process.env[route.envVar] || route.defaultTarget).replace(/\/+$/, '');
}

/** GW-08: ¿esta petición puede pasar sin JWT? */
export function isPublicRoute(method: string, path: string): boolean {
  return routesConfig.some((route) => route.publicRoutes.some((pub) =>
    pub.method === method && (pub.match === 'exact' ? path === pub.path : path.startsWith(pub.path))));
}
