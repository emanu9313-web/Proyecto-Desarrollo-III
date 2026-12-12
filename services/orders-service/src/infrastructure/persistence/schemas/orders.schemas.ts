/**
 * PROPÓSITO: Esquemas de MongoDB de pedidos: cómo se GUARDAN el carrito y los pedidos.
 *   - carts: _id = userId, lo que garantiza UN carrito por usuario.
 *   - orders: _id = UUID, número de pedido único e índice (userId, createdAt desc) para el historial.
 * CAPA: Frameworks & Drivers (esquemas Mongoose). Nunca salen de infrastructure.
 * SE CONECTA CON: orders-db (base propia del servicio) a través de los repositorios Mongo.
 * LIBRERÍAS:
 *  - @nestjs/mongoose: decoradores @Schema/@Prop y SchemaFactory.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false, versionKey: false })
export class LineRecord {
  @Prop({ required: true }) productId!: string;
  @Prop({ required: true }) sku!: string;
  @Prop({ required: true }) name!: string;
  @Prop({ required: true, min: 1 }) unitPrice!: number;
  @Prop({ required: true, min: 1, max: 10 }) quantity!: number;
  @Prop({ type: String, default: null }) imageUrl!: string | null;
  // Solo en los pedidos: precio × cantidad al momento del checkout.
  @Prop() subtotal?: number;
}
const LineSchema = SchemaFactory.createForClass(LineRecord);

@Schema({ collection: 'carts', versionKey: false })
export class CartRecord {
  @Prop({ type: String, required: true }) _id!: string; // = userId (sub del JWT)
  @Prop({ type: [LineSchema], default: [] }) items!: LineRecord[];
  @Prop({ required: true }) updatedAt!: Date;
}
export const CartSchema = SchemaFactory.createForClass(CartRecord);

@Schema({ collection: 'orders', versionKey: false })
export class OrderRecord {
  @Prop({ type: String, required: true }) _id!: string; // UUID; también es el reservationId en Catálogo
  @Prop({ required: true, unique: true }) orderNumber!: string;
  @Prop({ required: true }) userId!: string;
  @Prop({ type: [LineSchema], required: true }) items!: LineRecord[];
  @Prop({ required: true, min: 1 }) total!: number;
  @Prop({ required: true, enum: ['PENDING_PAYMENT', 'PAID', 'CANCELLED'] }) status!: 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED';
  @Prop({ required: true, enum: ['PICKUP_ON_CAMPUS'] }) deliveryMethod!: 'PICKUP_ON_CAMPUS';
  @Prop() notes?: string;
  @Prop() paymentId?: string;
  @Prop() paymentReference?: string;
  @Prop() paidAt?: Date;
  @Prop({ required: true }) createdAt!: Date;
  @Prop({ required: true }) updatedAt!: Date;
}
export const OrderSchema = SchemaFactory.createForClass(OrderRecord);
// Historial del usuario, del más nuevo al más antiguo (CA-O12).
OrderSchema.index({ userId: 1, createdAt: -1 });
