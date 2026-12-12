/**
 * PROPÓSITO: Adaptador HTTP del carrito real (FE-13): el carrito vive en orders-service, así se conserva
 *   entre dispositivos y el checkout usa los precios y el stock actuales.
 * CAPA: frontend · módulo cart · adaptador.
 * SE CONECTA CON: api-gateway → /api/orders/cart/* (orders-service) mediante shared/api-client.ts.
 * LIBRERÍAS: ninguna.
 */
import { apiRequest } from '../../../shared/api-client';
import type { ServerCart } from '../ports/cart.repository';

export const httpCartRepository = {
  get: () => apiRequest<ServerCart>('/orders/cart'),
  add: (productId: string, quantity: number) => apiRequest<ServerCart>('/orders/cart/items', { method: 'POST', body: JSON.stringify({ productId, quantity }) }),
  setQuantity: (productId: string, quantity: number) => apiRequest<ServerCart>(`/orders/cart/items/${encodeURIComponent(productId)}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
  remove: (productId: string) => apiRequest<ServerCart>(`/orders/cart/items/${encodeURIComponent(productId)}`, { method: 'DELETE' }),
  clear: () => apiRequest<ServerCart>('/orders/cart', { method: 'DELETE' }),
};
