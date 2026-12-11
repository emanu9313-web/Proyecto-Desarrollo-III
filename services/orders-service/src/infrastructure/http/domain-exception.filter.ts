/**
 * PROPÓSITO: Filtro global que convierte cualquier error en { statusCode, code, message, details? }.
 *   Traduce los errores de dominio de pedidos a su código HTTP. Nunca devuelve el body recibido.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: orders.errors.ts, ValidationPipe y los guards. Se registra en configure-app.ts.
 * LIBRERÍAS:
 *  - @nestjs/common: ExceptionFilter, HttpException y Logger.
 */
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { OrdersError } from '../../domain/errors/orders.errors';

/** Código de negocio → estado HTTP (spec 05-orders-service, sección Dominio). */
const STATUS_BY_CODE: Record<string, number> = {
  VALIDATION_ERROR: 400,
  CART_ITEM_NOT_FOUND: 404,
  PRODUCT_NOT_FOUND: 404,
  ORDER_NOT_FOUND: 404,
  EMPTY_CART: 409,
  CART_LIMIT_EXCEEDED: 409,
  PRODUCT_UNAVAILABLE: 409,
  INSUFFICIENT_STOCK: 409,
  INVALID_ORDER_STATE: 409,
  ORDER_NOT_PAYABLE: 409,
  ORDER_ALREADY_PAID: 409,
  CATALOG_UNAVAILABLE: 503,
};

const CODE_BY_STATUS: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'TOO_MANY_REQUESTS',
};

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('OrdersErrors');

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    // [BLOQUE] Errores de negocio: su código decide el estado HTTP.
    if (exception instanceof OrdersError) {
      const statusCode = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
      return response.status(statusCode).json({
        statusCode,
        code: exception.code,
        message: exception.message,
        ...(exception.details !== undefined ? { details: exception.details } : {}),
      });
    }

    // [BLOQUE] Errores HTTP de NestJS (validación, guards, ruta inexistente…).
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      const fromBody = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
      const hasOwnCode = typeof fromBody.code === 'string';
      return response.status(statusCode).json({
        statusCode,
        code: hasOwnCode ? fromBody.code : CODE_BY_STATUS[statusCode] ?? 'HTTP_ERROR',
        message: hasOwnCode && typeof fromBody.message === 'string' ? fromBody.message : defaultMessage(statusCode),
        ...(Array.isArray(fromBody.details) ? { details: fromBody.details } : {}),
      });
    }

    // [BLOQUE] Error inesperado (por ejemplo, la base de datos falló): 500 genérico, solo se registra el mensaje.
    this.logger.error((exception as Error)?.message ?? 'Error desconocido');
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno. Intenta de nuevo',
    });
  }
}

function defaultMessage(status: number): string {
  switch (status) {
    case 401: return 'Debes iniciar sesión';
    case 403: return 'No tienes permiso para esta acción';
    case 404: return 'Recurso no encontrado';
    case 429: return 'Demasiadas solicitudes. Intenta de nuevo en un momento';
    default: return 'La solicitud no es válida';
  }
}
