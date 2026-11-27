/**
 * TABLA DE ENRUTAMIENTO del Gateway: prefijo público → URL interna del microservicio.
 *
 * Para conectar un servicio nuevo (catálogo, pedidos, pagos…) se agrega aquí
 * su prefijo y su URL, y un controlador proxy equivalente a AuthProxyController.
 */
export const routesConfig = {
  '/api/auth/*': process.env.AUTH_SERVICE_URL ?? 'http://localhost:3001',
  // Los servicios de catálogo, pedidos y pagos se habilitarán en otra entrega.
} as const;
