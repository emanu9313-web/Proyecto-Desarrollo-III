/**
 * PROPÓSITO: Registro de una reserva de inventario hecha por Pedidos durante el checkout.
 *   Su id (reservationId) es el id del pedido, lo que permite que reservar y liberar sean
 *   idempotentes: repetir la misma operación no descuenta ni repone dos veces (CA-C11, CA-C12).
 * CAPA: domain (Entities).
 * SE CONECTA CON: ReserveInventoryUseCase y ReleaseInventoryUseCase.
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/catalog.errors';

export type ReservationStatus = 'RESERVED' | 'RELEASED';

export interface ReservationItem {
  productId: string;
  quantity: number;
}

export interface ReservationSnapshot {
  reservationId: string;
  items: ReservationItem[];
  status: ReservationStatus;
  createdAt: Date;
}

export class InventoryReservation {
  private constructor(
    readonly reservationId: string,
    readonly items: ReservationItem[],
    private _status: ReservationStatus,
    readonly createdAt: Date,
  ) {}

  /** Valida y agrupa las líneas: dos líneas del mismo producto se suman en una sola. */
  static create(reservationId: string, items: ReservationItem[], now: Date): InventoryReservation {
    return new InventoryReservation(InventoryReservation.validId(reservationId), InventoryReservation.mergeItems(items), 'RESERVED', now);
  }

  static restore(s: ReservationSnapshot): InventoryReservation {
    return new InventoryReservation(s.reservationId, s.items.map((i) => ({ ...i })), s.status, s.createdAt);
  }

  /** Normaliza una lista de ítems sin crear la reserva (lo usa el caso de uso antes de descontar). */
  static mergeItems(items: ReservationItem[]): ReservationItem[] {
    if (!items.length) throw new ValidationError('La reserva debe tener al menos un producto');
    const merged = new Map<string, number>();
    for (const item of items) {
      if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new ValidationError('Cada producto de la reserva necesita un id y una cantidad entera mayor que 0');
      }
      merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
    }
    return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
  }

  get status(): ReservationStatus {
    return this._status;
  }

  /** Marca la reserva como liberada. Devuelve false si ya estaba liberada (no hay que reponer otra vez). */
  release(): boolean {
    if (this._status === 'RELEASED') return false;
    this._status = 'RELEASED';
    return true;
  }

  toSnapshot(): ReservationSnapshot {
    return { reservationId: this.reservationId, items: this.items.map((i) => ({ ...i })), status: this._status, createdAt: this.createdAt };
  }

  private static validId(id: string): string {
    if (!id || !id.trim()) throw new ValidationError('La reserva necesita un reservationId');
    return id.trim();
  }
}
