/**
 * PROPÓSITO: Filtro global que convierte cualquier error en una respuesta JSON con el formato común
 *   { statusCode, code, message, details? }. Traduce los errores de dominio del catálogo a su código HTTP.
 *   Nunca devuelve el body recibido ni detalles internos.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: catalog.errors.ts (errores de dominio), ValidationPipe (errores 400) y los guards
 *   (401/403). Se registra en configure-app.ts.
 * LIBRERÍAS:
 *  - @nestjs/common: ExceptionFilter, HttpException y Logger.
 */
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { CatalogError } from '../../domain/errors/catalog.errors';

/** Código de negocio → estado HTTP (spec 04-catalog-service, sección Dominio). */
const STATUS_BY_CODE: Record<string, number> = {
  VALIDATION_ERROR: 400,
  PRODUCT_NOT_FOUND: 404,
  CATEGORY_NOT_FOUND: 404,
  DUPLICATE_SKU: 409,
  DUPLICATE_CATEGORY: 409,
  INSUFFICIENT_STOCK: 409,
  PRODUCT_UNAVAILABLE: 409,
  TOO_MANY_IMAGES: 409,
  RESERVATION_RELEASED: 409,
  UNSUPPORTED_IMAGE_TYPE: 415,
  IMAGE_TOO_LARGE: 413,
};

/** Código por defecto para errores HTTP que no traen uno propio. */
const CODE_BY_STATUS: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'IMAGE_TOO_LARGE',
  415: 'UNSUPPORTED_IMAGE_TYPE',
  429: 'TOO_MANY_REQUESTS',
};

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('CatalogErrors');

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    // [BLOQUE] Errores de negocio: su código decide el estado HTTP.
    if (exception instanceof CatalogError) {
      const statusCode = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
      return response.status(statusCode).json({
        statusCode,
        code: exception.code,
        message: exception.message,
        ...(exception.details !== undefined ? { details: exception.details } : {}),
      });
    }

    // [BLOQUE] Errores HTTP de NestJS (validación, guards, ruta inexistente, archivo grande…).
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      const fromBody = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
      return response.status(statusCode).json({
        statusCode,
        code: typeof fromBody.code === 'string' ? fromBody.code : CODE_BY_STATUS[statusCode] ?? 'HTTP_ERROR',
        message: typeof fromBody.code === 'string' && typeof fromBody.message === 'string' ? fromBody.message : defaultMessage(statusCode),
        ...(Array.isArray(fromBody.details) ? { details: fromBody.details } : {}),
      });
    }

    // [BLOQUE] Error inesperado: se registra solo el mensaje (nunca el body) y se responde genérico.
    this.logger.error((exception as Error)?.message ?? 'Error desconocido');
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno',
    });
  }
}

function defaultMessage(status: number): string {
  switch (status) {
    case 401: return 'Debes iniciar sesión';
    case 403: return 'No tienes permiso para esta acción';
    case 404: return 'Recurso no encontrado';
    case 413: return 'La imagen supera el tamaño máximo permitido';
    case 429: return 'Demasiadas solicitudes. Intenta de nuevo en un momento';
    default: return 'La solicitud no es válida';
  }
}
