/**
 * PROPÓSITO: Cliente HTTP con el que Pagos habla con Pedidos: consultar el pedido a pagar y marcarlo PAID.
 * CAPA: infrastructure (Interface Adapters) — implementa el puerto OrdersGateway.
 * SE CONECTA CON:
 *  - orders-service → GET/POST {ORDERS_SERVICE_URL}/internal/orders/... (solo red Docker).
 *  - ProcessPayment lo usa a través del puerto, sin saber que es HTTP.
 * LIBRERÍAS:
 *  - fetch (nativo de Node 18+): peticiones HTTP; AbortSignal.timeout pone el límite de tiempo.
 *  - @nestjs/common: @Injectable, @Inject y Logger.
 */
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  OrderAlreadyPaidError, OrderNotFoundError, OrderNotPayableError, OrdersUnavailableError,
} from '../../domain/errors/payments.errors';
import type { OrderForPayment, OrdersGateway } from '../../application/ports/payments.ports';

export const ORDERS_HTTP_OPTIONS = Symbol('ORDERS_HTTP_OPTIONS');

export interface OrdersHttpOptions {
  baseUrl: string;
  timeoutMs: number;
  internalKey: string;
}

interface HttpResult {
  status: number;
  body: unknown;
}

// CONEXIÓN: payments-service → orders-service. Autenticación: cabecera X-Internal-Key.
// Si Pedidos no responde en ORDERS_TIMEOUT_MS (tras 1 reintento) se lanza OrdersUnavailableError (503).
@Injectable()
export class HttpOrdersGateway implements OrdersGateway {
  private readonly logger = new Logger('HttpOrdersGateway');
  private readonly baseUrl: string;

  constructor(@Inject(ORDERS_HTTP_OPTIONS) private readonly options: OrdersHttpOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async getOrder(orderId: string): Promise<OrderForPayment> {
    const result = await this.request('GET', `/internal/orders/${encodeURIComponent(orderId)}`);
    if (result.status === 200 && isOrder(result.body)) return result.body;
    throw this.translate(result);
  }

  // [BLOQUE] Marcar pagado es idempotente por paymentId en Pedidos, por eso es seguro reintentar una vez.
  async markPaid(orderId: string, paymentId: string, paymentReference: string): Promise<void> {
    const result = await this.request('POST', `/internal/orders/${encodeURIComponent(orderId)}/mark-paid`, { paymentId, paymentReference });
    if (result.status === 200) return;
    throw this.translate(result);
  }

  /** 404 → pedido no encontrado; 409 → ya pagado o no pagable; cualquier otra cosa → Pedidos no disponible. */
  private translate(result: HttpResult): Error {
    const code = (result.body as { code?: string } | null)?.code;
    if (result.status === 404) return new OrderNotFoundError();
    if (result.status === 409 && code === 'ORDER_ALREADY_PAID') return new OrderAlreadyPaidError();
    if (result.status === 409) return new OrderNotPayableError();
    this.logger.warn(`Pedidos respondió ${result.status} de forma inesperada`);
    return new OrdersUnavailableError();
  }

  /** Petición con límite de tiempo y UN reintento solo ante error de red o timeout. */
  private async request(method: 'GET' | 'POST', path: string, body?: unknown): Promise<HttpResult> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const response = await fetch(`${this.baseUrl}${path}`, {
          method,
          headers: { 'content-type': 'application/json', 'x-internal-key': this.options.internalKey },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.options.timeoutMs),
        });
        const text = await response.text();
        let parsed: unknown = null;
        try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
        return { status: response.status, body: parsed };
      } catch (error) {
        // Nunca se registra la clave interna: solo método, ruta y motivo.
        this.logger.warn(`${method} ${path} falló (intento ${attempt}): ${(error as Error).name}`);
        if (attempt >= 2) throw new OrdersUnavailableError();
      }
    }
  }
}

function isOrder(body: unknown): body is OrderForPayment {
  const o = body as Partial<OrderForPayment> | null;
  return !!o && typeof o.id === 'string' && typeof o.userId === 'string' && typeof o.total === 'number' && typeof o.status === 'string';
}
