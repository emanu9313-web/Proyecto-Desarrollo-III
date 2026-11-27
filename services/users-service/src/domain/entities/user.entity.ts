/**
 * CAPA DE DOMINIO — Entidad Usuario.
 *
 * Representa a una persona de la comunidad Univalle dentro del negocio.
 * Es TypeScript puro: no conoce NestJS, MongoDB ni HTTP. Por eso se puede
 * probar y reutilizar sin infraestructura.
 */
import { Email } from '../value-objects/email.vo';

/** Vinculación con la universidad: estudiante, docente o personal administrativo. */
export type UserRole = 'STUDENT' | 'TEACHER' | 'STAFF';

/** Datos que componen a un usuario. passwordHash es la contraseña ya cifrada, nunca la original. */
export interface UserProps {
  id: string;
  fullName: string;
  email: Email;
  passwordHash: string;
  role: UserRole;
  isActive: boolean; // una cuenta inactiva no puede iniciar sesión
}

export class User {
  // Constructor privado: los usuarios se crean siempre con User.create(...).
  private constructor(readonly props: UserProps) {}

  static create(props: UserProps): User {
    return new User(props);
  }

  get id(): string { return this.props.id; }
  get fullName(): string { return this.props.fullName; }
  get email(): Email { return this.props.email; }
  get passwordHash(): string { return this.props.passwordHash; }
  get role(): UserRole { return this.props.role; }
  get isActive(): boolean { return this.props.isActive; }
}

/**
 * Versión "pública" del usuario: lo único que se devuelve al exterior.
 * No incluye passwordHash ni isActive, para no filtrar datos sensibles.
 */
export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
}

/** Convierte la entidad completa en su versión pública segura para responder por HTTP. */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email.value,
    role: user.role,
  };
}
