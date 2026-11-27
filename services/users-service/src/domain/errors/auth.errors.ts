/**
 * CAPA DE DOMINIO — Errores de negocio de la autenticación.
 *
 * Cada error lleva un "code" estable que el frontend puede interpretar.
 * El dominio solo lanza estos errores; AuthExceptionFilter (infraestructura)
 * decide qué código HTTP corresponde a cada uno.
 */
/** El correo no pertenece al dominio @correounivalle.edu.co → HTTP 400. */
export class InvalidEmailDomainError extends Error {
  readonly code = 'INVALID_EMAIL_DOMAIN';

  constructor() {
    super('Solo se permiten correos @correounivalle.edu.co');
    this.name = 'InvalidEmailDomainError';
  }
}

/**
 * Correo o contraseña incorrectos → HTTP 401.
 * Se usa el MISMO mensaje para "no existe" y "clave errada" a propósito,
 * para no revelar qué correos están registrados.
 */
export class InvalidCredentialsError extends Error {
  readonly code = 'INVALID_CREDENTIALS';

  constructor() {
    super('Credenciales inválidas');
    this.name = 'InvalidCredentialsError';
  }
}
