/**
 * PROPÓSITO: Mappers documento de Mongo ↔ entidad de dominio. Mantienen a Mongoose fuera del
 *   dominio: el dominio nunca ve un documento, y la base nunca recibe una entidad directamente.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: catalog.schemas.ts (forma guardada) y las entidades Product, Category e
 *   InventoryReservation (forma de negocio). Los usan los repositorios Mongo.
 * LIBRERÍAS: ninguna.
 */
import { Category } from '../../../domain/entities/category.entity';
import { InventoryReservation } from '../../../domain/entities/inventory-reservation.entity';
import { Product } from '../../../domain/entities/product.entity';
import type { CategoryRecord, ProductRecord, ReservationRecord } from '../schemas/catalog.schemas';

export const ProductMapper = {
  toDomain(doc: ProductRecord): Product {
    return Product.restore({
      id: doc._id, sku: doc.sku, name: doc.name, description: doc.description ?? '', price: doc.price,
      categoryId: doc.categoryId, imageUrls: doc.imageUrls ?? [], stock: doc.stock, isActive: doc.isActive,
      createdAt: new Date(doc.createdAt), updatedAt: new Date(doc.updatedAt),
    });
  },
  toPersistence(product: Product): ProductRecord {
    const { id, ...rest } = product.toSnapshot();
    return { _id: id, ...rest };
  },
};

export const CategoryMapper = {
  toDomain(doc: CategoryRecord): Category {
    return Category.restore({ id: doc._id, name: doc.name, slug: doc.slug, description: doc.description ?? undefined });
  },
  toPersistence(category: Category): CategoryRecord {
    const { id, ...rest } = category.toSnapshot();
    return { _id: id, ...rest };
  },
};

export const ReservationMapper = {
  toDomain(doc: ReservationRecord): InventoryReservation {
    return InventoryReservation.restore({
      reservationId: doc._id,
      items: doc.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      status: doc.status,
      createdAt: new Date(doc.createdAt),
    });
  },
  toPersistence(reservation: InventoryReservation): ReservationRecord {
    const { reservationId, ...rest } = reservation.toSnapshot();
    return { _id: reservationId, ...rest };
  },
};
