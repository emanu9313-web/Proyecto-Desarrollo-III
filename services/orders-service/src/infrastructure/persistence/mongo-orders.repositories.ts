/**
 * PROPÓSITO: Adaptadores de salida que implementan CartRepository y OrderRepository sobre MongoDB, con
 *   sus mappers documento ↔ entidad (así Mongoose nunca llega al dominio).
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: orders-db (colecciones carts y orders); los casos de uso los usan por los puertos.
 * LIBRERÍAS:
 *  - @nestjs/mongoose: @InjectModel para recibir los modelos.
 *  - mongoose: consultas, paginación e índices.
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { Cart } from '../../domain/entities/cart.entity';
import { Order } from '../../domain/entities/order.entity';
import type { CartRepository, OrderRepository, Page, PageRequest } from '../../application/ports/orders.ports';
import { CartRecord, LineRecord, OrderRecord } from './schemas/orders.schemas';

// [BLOQUE] Mappers documento ↔ entidad.
const toCart = (doc: CartRecord): Cart =>
  Cart.restore({
    userId: doc._id,
    items: doc.items.map((i) => ({ productId: i.productId, sku: i.sku, name: i.name, unitPrice: i.unitPrice, quantity: i.quantity, imageUrl: i.imageUrl ?? null })),
    updatedAt: new Date(doc.updatedAt),
  });

const toOrder = (doc: OrderRecord): Order =>
  Order.restore({
    id: doc._id,
    orderNumber: doc.orderNumber,
    userId: doc.userId,
    items: doc.items.map((i: LineRecord) => ({
      productId: i.productId, sku: i.sku, name: i.name, unitPrice: i.unitPrice, quantity: i.quantity, subtotal: i.subtotal ?? i.unitPrice * i.quantity, imageUrl: i.imageUrl ?? null,
    })),
    total: doc.total,
    status: doc.status,
    deliveryMethod: doc.deliveryMethod,
    ...(doc.notes ? { notes: doc.notes } : {}),
    ...(doc.paymentId ? { paymentId: doc.paymentId, paymentReference: doc.paymentReference, paidAt: doc.paidAt ? new Date(doc.paidAt) : undefined } : {}),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
  });

@Injectable()
export class MongoCartRepository implements CartRepository {
  constructor(@InjectModel(CartRecord.name) private readonly model: Model<CartRecord>) {}

  async findByUserId(userId: string) {
    const doc = await this.model.findById(userId).lean<CartRecord>().exec();
    return doc ? toCart(doc) : null;
  }

  async save(cart: Cart) {
    const { userId, items, updatedAt } = cart.toSnapshot();
    await this.model.updateOne({ _id: userId }, { $set: { items, updatedAt } }, { upsert: true }).exec();
  }

  async delete(userId: string) {
    await this.model.deleteOne({ _id: userId }).exec();
  }
}

@Injectable()
export class MongoOrderRepository implements OrderRepository, OnModuleInit {
  constructor(@InjectModel(OrderRecord.name) private readonly model: Model<OrderRecord>) {}

  // Espera a que existan los índices (número de pedido único, historial) antes de atender peticiones.
  async onModuleInit() {
    await this.model.init();
  }

  async save(order: Order) {
    const { id, ...data } = order.toSnapshot();
    await this.model.updateOne({ _id: id }, { $set: data }, { upsert: true }).exec();
  }

  async findById(id: string) {
    const doc = await this.model.findById(id).lean<OrderRecord>().exec();
    return doc ? toOrder(doc) : null;
  }

  // El userId va dentro del filtro: un usuario nunca puede leer un pedido ajeno (CA-O06).
  async findByIdAndUser(id: string, userId: string) {
    const doc = await this.model.findOne({ _id: id, userId }).lean<OrderRecord>().exec();
    return doc ? toOrder(doc) : null;
  }

  async listByUser(userId: string, page: PageRequest): Promise<Page<Order>> {
    const [docs, total] = await Promise.all([
      this.model.find({ userId }).sort({ createdAt: -1, _id: 1 }).skip((page.page - 1) * page.limit).limit(page.limit).lean<OrderRecord[]>().exec(),
      this.model.countDocuments({ userId }).exec(),
    ]);
    return { items: docs.map(toOrder), page: page.page, limit: page.limit, total, totalPages: Math.ceil(total / page.limit) };
  }
}
