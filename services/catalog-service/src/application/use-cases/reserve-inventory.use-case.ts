/**
 * PROPÓSITO: Caso de uso interno «reservar inventario» para el checkout de Pedidos (RF-C07).
 *   - Todo o nada: si un ítem no alcanza, ningún stock cambia (CA-C10).
 *   - Idempotente por reservationId: repetir no descuenta dos veces (CA-C11).
 *   - Sin sobreventa con peticiones simultáneas, gracias al descuento atómico del repositorio (CA-C14).
 *   - Compensación: si algo falla a mitad de camino, repone lo que ya había descontado.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository, InventoryReservationRepository y Clock;
 *   lo invoca InternalController (POST /internal/inventory/reserve).
 *   CONEXIÓN: orders-service → catalog-service, solo red Docker, con X-Internal-Key.
 * LIBRERÍAS: ninguna.
 */
import { InventoryReservation, ReservationItem } from '../../domain/entities/inventory-reservation.entity';
import { InsufficientStockError, ProductUnavailableError, ReservationReleasedError } from '../../domain/errors/catalog.errors';
import { ReservationView } from '../dto/catalog.views';
import type { Clock, InventoryReservationRepository, ProductRepository } from '../ports/catalog.ports';

export class ReserveInventoryUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly reservations: InventoryReservationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(reservationId: string, rawItems: ReservationItem[]): Promise<ReservationView> {
    // 1. Validar y crear la reserva en memoria (también une líneas repetidas del mismo producto).
    const reservation = InventoryReservation.create(reservationId, rawItems, this.clock.now());

    // 2. Idempotencia: si ya existe, no se descuenta otra vez (CA-C11).
    const existing = await this.reservations.findById(reservation.reservationId);
    if (existing?.status === 'RESERVED') return { reservationId: existing.reservationId, status: 'RESERVED' };
    if (existing?.status === 'RELEASED') throw new ReservationReleasedError();

    // 3. Revisión previa para informar TODOS los productos con problema de una vez (CA-C08, CA-C10).
    await this.assertAvailable(reservation.items);

    // 4. Descuento atómico ítem por ítem; si uno falla (otra compra se llevó la última unidad),
    //    se repone lo ya descontado y no queda nada a medias (CA-C14).
    const done: ReservationItem[] = [];
    try {
      for (const item of reservation.items) {
        const ok = await this.products.adjustStock(item.productId, -item.quantity, { requireActive: true });
        if (!ok) throw await this.reasonFor(item);
        done.push(item);
      }
      // 5. Solo cuando todos los descuentos funcionaron, la reserva queda RESERVED.
      await this.reservations.save(reservation);
    } catch (error) {
      await this.compensate(done);
      throw error;
    }
    return { reservationId: reservation.reservationId, status: 'RESERVED' };
  }

  private async assertAvailable(items: ReservationItem[]): Promise<void> {
    const found = new Map((await this.products.findByIds(items.map((i) => i.productId))).map((p) => [p.id, p]));
    const unavailable = items.filter((i) => !found.get(i.productId)?.isActive).map((i) => i.productId);
    if (unavailable.length) throw new ProductUnavailableError(unavailable);
    const insufficient = items.filter((i) => found.get(i.productId)!.stock.quantity < i.quantity).map((i) => i.productId);
    if (insufficient.length) throw new InsufficientStockError(insufficient);
  }

  /** Explica por qué falló el descuento atómico de un ítem. */
  private async reasonFor(item: ReservationItem): Promise<Error> {
    const product = await this.products.findById(item.productId);
    return product?.isActive ? new InsufficientStockError([item.productId]) : new ProductUnavailableError([item.productId]);
  }

  /** Repone lo descontado. Se intentan todos aunque alguno falle (mejor esfuerzo). */
  private async compensate(done: ReservationItem[]): Promise<void> {
    await Promise.allSettled(done.map((i) => this.products.adjustStock(i.productId, i.quantity, { requireActive: false })));
  }
}
