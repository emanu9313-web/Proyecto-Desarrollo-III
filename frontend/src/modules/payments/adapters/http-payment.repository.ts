/**
 * PROPÓSITO: Adaptador HTTP de la pasarela simulada (FE-16): métodos y bancos de prueba, y procesar un pago.
 *   Los datos de la tarjeta solo viajan en la petición: nunca se guardan ni se registran en consola.
 * CAPA: frontend · módulo payments · adaptador.
 * SE CONECTA CON: api-gateway → /api/payments/* (payments-service) mediante shared/api-client.ts.
 * LIBRERÍAS: ninguna.
 */
import { apiRequest } from '../../../shared/api-client';

export interface PaymentMethods {
  notice: string;
  banks: Array<{ code: string; name: string }>;
  testCards: Array<{ number: string; brand: string; result: string; failureCode?: string }>;
}
export interface Payment { id: string; reference: string; amount: number; status: string; cardBrand?: string; cardLast4?: string; bankCode?: string; failureCode?: string; message: string }
export type PayRequest =
  | { orderId: string; method: 'CARD'; card: { holderName: string; number: string; expMonth: number; expYear: number; cvv: string } }
  | { orderId: string; method: 'PSE'; pse: { bankCode: string } };

export const httpPaymentRepository = {
  methods: () => apiRequest<PaymentMethods>('/payments/methods'),
  pay: (request: PayRequest) => apiRequest<Payment>('/payments', { method: 'POST', body: JSON.stringify(request) }),
};
