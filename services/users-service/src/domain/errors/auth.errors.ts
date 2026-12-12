/**
 * PROPÓSITO: Errores de negocio (INVALID_EMAIL_DOMAIN, INVALID_CREDENTIALS).
 * CAPA: Domain
 * SE CONECTA CON: Los traduce a HTTP auth-exception.filter.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
export class InvalidEmailDomainError extends Error {
  readonly code = 'INVALID_EMAIL_DOMAIN';

  constructor() {
    super('Solo se permiten correos @correounivalle.edu.co');
    this.name = 'InvalidEmailDomainError';
  }
}

export class InvalidCredentialsError extends Error {
  readonly code = 'INVALID_CREDENTIALS';

  constructor() {
    super('Credenciales inválidas');
    this.name = 'InvalidCredentialsError';
  }
}
