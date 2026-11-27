/**
 * CAPA DE APLICACIÓN — Caso de uso "Obtener el usuario actual" (GET /auth/me).
 *
 * Recibe el id que venía dentro del JWT y devuelve los datos públicos del
 * usuario. El frontend lo usa al recargar la página para saber quién está
 * conectado. Si el usuario ya no existe o fue desactivado, se rechaza.
 */
import { InvalidCredentialsError } from '../../domain/errors/auth.errors';
import { toPublicUser } from '../../domain/entities/user.entity';
import { USER_REPOSITORY, UserRepository } from '../ports/auth.ports';

export class GetCurrentUserUseCase {
  constructor(private readonly users: UserRepository) {}

  async execute(id: string) {
    const user = await this.users.findById(id);
    if (!user || !user.isActive) throw new InvalidCredentialsError();
    return toPublicUser(user);
  }
}
