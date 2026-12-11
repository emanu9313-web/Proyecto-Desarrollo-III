/**
 * PROPÓSITO: Caso de uso interno «liberar inventario» (RF-C07). Pedidos lo llama al cancelar un pedido
 *   o como compensación si el checkout falla después de reservar.
 *   - Solo repone si la reserva está RESERVED; repetirlo no cambia nada (CA-C12).
 *   - Si la reserva no existe (el checkout falló antes de crearla), responde éxito sin tocar el stock,
 *     para que la compensación de Pedidos siempre pueda reintentarse sin riesgo.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository e InventoryReservationRepository;
 *   lo invoca InternalController (POST /internal/inventory/release).
 *   CONEXIÓN: orders-service → catalog-service, solo red Docker, con X-Internal-Key.
 * LIBRERÍAS: ninguna.
 */
import { ReservationView } from '../dto/catalog.views';
import type { InventoryReservationRepository, ProductRepository } from '../ports/catalog.ports';

export class ReleaseInventoryUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly reservations: InventoryReservationRepository,
  ) {}

  async execute(reservationId: string): Promise<ReservationView> {
    const reservation = await this.reservations.findById(reservationId);
    if (!reservation || reservation.status === 'RELEASED') return { reservationId, status: 'RELEASED' };

    // requireActive: false → se repone aunque el producto se haya desactivado después de reservar.
    for (const item of reservation.items) {
      await this.products.adjustStock(item.productId, item.quantity, { requireActive: false });
    }
    reservation.release();
    await this.reservations.save(reservation);
    return { reservationId, status: 'RELEASED' };
  }
}
