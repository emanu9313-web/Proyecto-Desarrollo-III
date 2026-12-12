/**
 * PROPÓSITO: Adaptador HTTP de pedidos (FE-14, FE-15): checkout, historial paginado, detalle y cancelación.
 * CAPA: frontend · módulo orders · adaptador.
 * SE CONECTA CON: api-gateway → /api/orders/* (orders-service) mediante shared/api-client.ts.
 * LIBRERÍAS: ninguna.
 */
import { apiRequest } from '../../../shared/api-client';

export type OrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED';
export interface OrderLine { productId: string; name: string; unitPrice: number; quantity: number; subtotal: number; imageUrl: string | null }
export interface Order {
  id: string; orderNumber: string; status: OrderStatus; total: number; items: OrderLine[];
  deliveryMethod: string; notes?: string; paymentReference?: string; paidAt?: string; createdAt: string;
}
export interface OrderPage { items: Order[]; page: number; limit: number; total: number; totalPages: number }

export const httpOrdersRepository = {
  checkout: (notes?: string) => apiRequest<Order>('/orders/checkout', { method: 'POST', body: JSON.stringify({ deliveryMethod: 'PICKUP_ON_CAMPUS', ...(notes ? { notes } : {}) }) }),
  list: (page = 1, limit = 10) => apiRequest<OrderPage>(`/orders?page=${page}&limit=${limit}`),
  get: (id: string) => apiRequest<Order>(`/orders/${encodeURIComponent(id)}`),
  cancel: (id: string) => apiRequest<Order>(`/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
};
