/**
 * CAPA DE APLICACIÓN — PUERTOS (interfaces) de la autenticación.
 *
 * Los casos de uso declaran QUÉ necesitan, no CÓMO se hace:
 *   - UserRepository: guardar y buscar usuarios.
 *   - PasswordHasher: cifrar y comparar contraseñas.
 *   - TokenService:   firmar y verificar tokens de sesión.
 *
 * Las implementaciones reales viven en infrastructure/ y se conectan en
 * auth.module.ts. En las pruebas se reemplazan por dobles en memoria.
 */
import { Email } from '../../domain/value-objects/email.vo';
import { User } from '../../domain/entities/user.entity';

// Las interfaces de TypeScript no existen en tiempo de ejecución, por eso NestJS
// necesita estos Symbol como "llaves" para inyectar la implementación correcta.
export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export const TOKEN_SERVICE = Symbol('TOKEN_SERVICE');

export interface UserRepository {
  findByEmail(email: Email): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<void>;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

/** Información que viaja dentro del JWT: id del usuario (sub) y su rol. */
export interface TokenPayload {
  sub: string;
  role: string;
}

export interface TokenService {
  sign(payload: TokenPayload): { token: string; expiresIn: number };
  verify(token: string): TokenPayload;
}
