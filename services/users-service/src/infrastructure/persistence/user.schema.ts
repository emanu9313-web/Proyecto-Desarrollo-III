/**
 * INFRAESTRUCTURA — Esquema de MongoDB (Mongoose) para la colección "users".
 *
 * Es la forma en que el usuario se GUARDA en la base de datos. Es distinto de
 * la entidad de dominio User: el repositorio traduce entre ambos.
 * timestamps: true agrega createdAt y updatedAt automáticamente.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<UserRecord>;

@Schema({ timestamps: true, collection: 'users' })
export class UserRecord {
  @Prop({ required: true, trim: true }) fullName!: string;
  @Prop({ required: true, unique: true, lowercase: true, index: true }) email!: string;
  @Prop({ required: true, select: true }) passwordHash!: string;
  @Prop({ required: true, enum: ['STUDENT', 'TEACHER', 'STAFF'] }) role!: string;
  @Prop({ default: true }) isActive!: boolean;
}

export const UserSchema = SchemaFactory.createForClass(UserRecord);
// Índice único: no puede haber dos cuentas con el mismo correo, y las búsquedas por correo son rápidas.
UserSchema.index({ email: 1 }, { unique: true });
