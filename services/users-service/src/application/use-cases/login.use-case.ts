/**
 * CAPA DE APLICACIÓN — Caso de uso "Iniciar sesión".
 *
 * Flujo:
 *   1. Valida que el correo sea institucional (antes de tocar la base de datos).
 *   2. Busca al usuario; si no existe o está inactivo → credenciales inválidas.
 *   3. Compara la contraseña con su hash bcrypt.
 *   4. Firma un JWT con { sub: id, role } y devuelve token + datos públicos.
 *
 * Solo depende de puertos (interfaces), así que no sabe nada de MongoDB,
 * bcrypt o JWT concretos.
 */
import { InvalidCredentialsError } from '../../domain/errors/auth.errors';
import { toPublicUser } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { PASSWORD_HASHER, PasswordHasher, TOKEN_SERVICE, TokenService, USER_REPOSITORY, UserRepository } from '../ports/auth.ports';

export class LoginUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async execute(input: { email: string; password: string }) {
    const email = Email.create(input.email); // lanza InvalidEmailDomainError si no es @correounivalle.edu.co
    const user = await this.users.findByEmail(email);
    if (!user || !user.isActive) throw new InvalidCredentialsError();

    // Compara la contraseña escrita con el hash guardado (nunca se guarda la contraseña original).
    const matches = await this.passwords.compare(input.password, user.passwordHash);
    if (!matches) throw new InvalidCredentialsError();

    const { token, expiresIn } = this.tokens.sign({ sub: user.id, role: user.role });
    // toPublicUser quita el hash de la contraseña antes de responder.
    return { accessToken: token, expiresIn, user: toPublicUser(user) };
  }
}
