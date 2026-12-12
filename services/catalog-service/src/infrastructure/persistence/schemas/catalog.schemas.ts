/**
 * PROPÓSITO: Esquemas de MongoDB del catálogo: cómo se GUARDAN productos, categorías y reservas.
 *   Son distintos de las entidades de dominio; los mappers traducen entre ambos.
 * CAPA: Frameworks & Drivers (esquemas Mongoose). Nunca salen de infrastructure.
 * SE CONECTA CON: catalog-db (base propia del servicio) a través de los repositorios Mongo.
 * LIBRERÍAS:
 *  - @nestjs/mongoose: decoradores @Schema/@Prop y SchemaFactory para definir colecciones.
 *  - mongoose: índices y tipos de documento.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

// _id es texto (UUID generado por la aplicación), no un ObjectId de Mongo.
@Schema({ collection: 'products', versionKey: false })
export class ProductRecord {
  @Prop({ type: String, required: true }) _id!: string;
  @Prop({ required: true, unique: true }) sku!: string;
  @Prop({ required: true }) name!: string;
  @Prop({ default: '' }) description!: string;
  @Prop({ required: true, min: 1 }) price!: number;
  @Prop({ required: true, index: true }) categoryId!: string;
  @Prop({ type: [String], default: [] }) imageUrls!: string[];
  // min: 0 es una segunda barrera; la principal es el filtro atómico de adjustStock.
  @Prop({ required: true, min: 0 }) stock!: number;
  @Prop({ default: true, index: true }) isActive!: boolean;
  @Prop({ required: true }) createdAt!: Date;
  @Prop({ required: true }) updatedAt!: Date;
}
export const ProductSchema = SchemaFactory.createForClass(ProductRecord);
// Índice de texto para la búsqueda por nombre y descripción (RF-C01). Ignora tildes y mayúsculas.
ProductSchema.index({ name: 'text', description: 'text' }, { default_language: 'spanish', name: 'product_text' });

@Schema({ collection: 'categories', versionKey: false })
export class CategoryRecord {
  @Prop({ type: String, required: true }) _id!: string;
  @Prop({ required: true, unique: true }) name!: string;
  @Prop({ required: true, unique: true }) slug!: string;
  @Prop() description?: string;
}
export const CategorySchema = SchemaFactory.createForClass(CategoryRecord);

@Schema({ _id: false, versionKey: false })
export class ReservationItemRecord {
  @Prop({ required: true }) productId!: string;
  @Prop({ required: true, min: 1 }) quantity!: number;
}
const ReservationItemSchema = SchemaFactory.createForClass(ReservationItemRecord);

// _id = reservationId = id del pedido: así la reserva es idempotente por pedido.
@Schema({ collection: 'reservations', versionKey: false })
export class ReservationRecord {
  @Prop({ type: String, required: true }) _id!: string;
  @Prop({ type: [ReservationItemSchema], required: true }) items!: ReservationItemRecord[];
  @Prop({ required: true, enum: ['RESERVED', 'RELEASED'] }) status!: 'RESERVED' | 'RELEASED';
  @Prop({ required: true }) createdAt!: Date;
}
export const ReservationSchema = SchemaFactory.createForClass(ReservationRecord);
