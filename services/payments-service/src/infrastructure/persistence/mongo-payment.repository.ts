/**
 * PROPÓSITO: Adaptador de salida que implementa PaymentRepository sobre MongoDB, con su mapper
 *   documento ↔ entidad. Traduce el choque con el índice único parcial (error 11000 de MongoDB) a
 *   DuplicateApprovedPaymentError, para que ProcessPayment reembolse y responda 409.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: payments-db (colección payments); los casos de uso lo usan por el puerto.
 * LIBRERÍAS:
 *  - @nestjs/mongoose: @InjectModel para recibir el modelo.
 *  - mongoose: consultas e índices.
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { Payment, PaymentSnapshot } from '../../domain/entities/payment.entity';
import { DuplicateApprovedPaymentError, PaymentRepository } from '../../application/ports/payments.ports';
import { PaymentRecord } from './schemas/payment.schema';

// [BLOQUE] Mapper documento ↔ entidad: los campos opcionales ausentes no se inventan.
const toPayment = (doc: PaymentRecord): Payment => {
  const optional = <K extends keyof PaymentRecord>(key: K) => (doc[key] !== undefined && doc[key] !== null ? { [key]: doc[key] } : {});
  return Payment.restore({
    id: doc._id,
    reference: doc.reference,
    orderId: doc.orderId,
    userId: doc.userId,
    amount: doc.amount,
    method: doc.method,
    status: doc.status,
    ...optional('cardBrand'),
    ...optional('cardLast4'),
    ...optional('bankCode'),
    ...optional('authorizationCode'),
    ...optional('failureCode'),
    createdAt: new Date(doc.createdAt),
    ...(doc.processedAt ? { processedAt: new Date(doc.processedAt) } : {}),
    ...(doc.refundedAt ? { refundedAt: new Date(doc.refundedAt) } : {}),
  } as PaymentSnapshot);
};

@Injectable()
export class MongoPaymentRepository implements PaymentRepository, OnModuleInit {
  constructor(@InjectModel(PaymentRecord.name) private readonly model: Model<PaymentRecord>) {}

  // El índice único parcial debe existir ANTES de aceptar pagos, o la protección anti doble cobro no aplica.
  async onModuleInit() {
    await this.model.init();
  }

  async save(payment: Payment) {
    const { id, ...data } = payment.toSnapshot();
    try {
      await this.model.updateOne({ _id: id }, { $set: data }, { upsert: true }).exec();
    } catch (error) {
      if ((error as { code?: number }).code === 11000 && data.status === 'APPROVED') {
        throw new DuplicateApprovedPaymentError(data.orderId);
      }
      throw error;
    }
  }

  async findById(id: string) {
    const doc = await this.model.findById(id).lean<PaymentRecord>().exec();
    return doc ? toPayment(doc) : null;
  }

  async findByOrder(orderId: string) {
    const docs = await this.model.find({ orderId }).sort({ createdAt: -1, _id: 1 }).lean<PaymentRecord[]>().exec();
    return docs.map(toPayment);
  }
}
