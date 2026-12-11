/**
 * PROPÓSITO: Cliente HTTP que le permite a Pedidos hablar con Catálogo (consultar precios, reservar y
 *   liberar inventario).
 * CAPA: infrastructure (Interface Adapters) — implementa el puerto CatalogGateway.
 * SE CONECTA CON:
 *  - catalog-service → GET/POST {CATALOG_SERVICE_URL}/internal/... (solo red Docker).
 *  - AddItemToCart, UpdateCartItem, Checkout y CancelOrder lo usan a través del puerto, sin saber que es HTTP.
 * LIBRERÍAS:
 *  - fetch (nativo de Node 18+): peticiones HTTP sin librerías extra; AbortSignal.timeout pone el límite de tiempo.
 *  - @nestjs/common: @Injectable, @Inject y Logger.
 */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { CatalogUnavailableError, InsufficientStockError, ProductUnavailableError } from '../../domain/errors/orders.errors';
import type { CatalogGateway, CatalogProduct, ReserveItem } from '../../application/ports/orders.ports';

export const CATALOG_HTTP_OPTIONS = Symbol('CATALOG_HTTP_OPTIONS');

export interface CatalogHttpOptions {
  baseUrl: string;
  timeoutMs: number;
  internalKey: string;
}

interface HttpResult {
  status: number;
  body: unknown;
}

// CONEXIÓN: orders-service → catalog-service. Autenticación: cabecera X-Internal-Key.
// Si Catálogo no responde en CATALOG_TIMEOUT_MS se lanza CatalogUnavailableError (el filtro lo
// convierte en 503) y el carrito del usuario queda intacto.
@Injectable()
export class HttpCatalogGateway implements CatalogGateway {
  private readonly logger = new Logger('HttpCatalogGateway');
  private readonly baseUrl: string;

  constructor(@Inject(CATALOG_HTTP_OPTIONS) private readonly options: CatalogHttpOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async getProductsByIds(ids: string[]): Promise<CatalogProduct[]> {
    if (!ids.length) return [];
    const result = await this.request('GET', `/internal/products?ids=${encodeURIComponent(ids.join(','))}`);
    if (result.status !== 200 || !Array.isArray(result.body)) throw this.unavailable(result);
    return result.body as CatalogProduct[];
  }

  // [BLOQUE] Reserva el inventario de un pedido. Es idempotente: repetir la misma reservationId
  // no descuenta el stock dos veces, por eso es seguro reintentar una vez.
  async reserve(reservationId: string, items: ReserveItem[]): Promise<void> {
    const result = await this.request('POST', '/internal/inventory/reserve', { reservationId, items });
    if (result.status === 200) return;
    if (result.status === 409) {
      const body = (result.body ?? {}) as { code?: string; details?: { productIds?: string[] } };
      const productIds = body.details?.productIds ?? [];
      if (body.code === 'INSUFFICIENT_STOCK') throw new InsufficientStockError(productIds);
      if (body.code === 'PRODUCT_UNAVAILABLE') throw new ProductUnavailableError(productIds);
    }
    throw this.unavailable(result);
  }

  // [BLOQUE] Libera la reserva (cancelación o compensación). También idempotente.
  async release(reservationId: string): Promise<void> {
    const result = await this.request('POST', '/internal/inventory/release', { reservationId });
    if (result.status !== 200) throw this.unavailable(result);
  }

  /**
   * Hace la petición con límite de tiempo. Ante un error de RED o TIMEOUT reintenta una sola vez
   * (todas las operaciones son seguras de repetir). Un 4xx/5xx no se reintenta.
   */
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
        this.logger.warn(`${method} ${path.split('?')[0]} falló (intento ${attempt}): ${(error as Error).name}`);
        if (attempt >= 2) throw new CatalogUnavailableError();
      }
    }
  }

  private unavailable(result: HttpResult): CatalogUnavailableError {
    this.logger.warn(`Catálogo respondió ${result.status} de forma inesperada`);
    return new CatalogUnavailableError();
  }
}
