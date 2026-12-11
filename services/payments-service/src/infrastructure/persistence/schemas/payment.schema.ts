/**
 * PROPÓSITO: Esquema de MongoDB de los pagos: cómo se GUARDA cada intento. A propósito NO tiene campos para
 *   el número completo, el vencimiento, el CVV ni el titular de la tarjeta (RF-P07).
 *   El índice ÚNICO PARCIAL { orderId } donde status = APPROVED garantiza, en la propia base de datos, un
 *   solo pago aprobado por pedido aunque lleguen dos peticiones al mismo tiempo (RF-P08, CA-P09).
 * CAPA: Frameworks & Drivers (esquema Mongoose). Nunca sale de infrastructure.
 * SE CONECTA CON: payments-db (base propia del servicio) a través de MongoPaymentRepository.
 * LIBRERÍAS:
 *  - @nestjs/mongoose: decoradores @Schema/@Prop y SchemaFactory.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'payments', versionKey: false })
export class PaymentRecord {
  @Prop({ type: String, required: true }) _id!: string; // UUID
  @Prop({ required: true, unique: true }) reference!: string;
  @Prop({ required: true }) orderId!: string;
  @Prop({ required: true }) userId!: string;
  @Prop({ required: true, min: 1 }) amount!: number;
  @Prop({ required: true, enum: ['CARD', 'PSE'] }) method!: 'CARD' | 'PSE';
  @Prop({ required: true, enum: ['APPROVED', 'DECLINED', 'FAILED', 'REFUNDED'] }) status!: 'APPROVED' | 'DECLINED' | 'FAILED' | 'REFUNDED';
  @Prop({ enum: ['VISA', 'MASTERCARD'] }) cardBrand?: 'VISA' | 'MASTERCARD';
  @Prop({ match: /^\d{4}$/ }) cardLast4?: string; // solo los últimos 4 dígitos
  @Prop() bankCode?: string;
  @Prop() authorizationCode?: string;
  @Prop() failureCode?: string;
  @Prop({ required: true }) createdAt!: Date;
  @Prop() processedAt?: Date;
  @Prop() refundedAt?: Date;
}

export const PaymentSchema = SchemaFactory.createForClass(PaymentRecord);
// Anti doble cobro: un solo APPROVED por pedido (la base de datos lo impone, no solo el código).
PaymentSchema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { status: 'APPROVED' }, name: 'one_approved_per_order' });
// Intentos de un pedido y pagos de un usuario, del más nuevo al más antiguo.
PaymentSchema.index({ orderId: 1, createdAt: -1 });
PaymentSchema.index({ userId: 1, createdAt: -1 });
