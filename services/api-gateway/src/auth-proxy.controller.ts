/**
 * PROXY DE AUTENTICACIÓN del Gateway.
 *
 * Captura cualquier método y ruta bajo /api/auth/* y la reenvía a
 * users-service en /auth/*. Ejemplo:
 *     POST /api/auth/login  →  POST http://users-service:3001/auth/login
 *     GET  /api/auth/me     →  GET  http://users-service:3001/auth/me
 *
 * Devuelve al cliente exactamente el código, tipo de contenido y cuerpo que
 * respondió el servicio. Si el servicio no responde en 5 s o está caído,
 * responde 503 AUTH_SERVICE_UNAVAILABLE (el Gateway no se queda colgado).
 */
import { All, Controller, HttpStatus, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { GatewayAuthGuard } from './gateway-auth.guard';
import { routesConfig } from './routes.config';

@Controller('api/auth')
@UseGuards(GatewayAuthGuard)
export class AuthProxyController {
  @All('{*path}') // cualquier método HTTP y cualquier subruta
  async proxy(@Req() request: Request, @Res() response: Response): Promise<void> {
    const target = routesConfig['/api/auth/*'];
    // Lo que va después de /api/auth (p. ej. "/login") se conserva al reenviar.
    const suffix = request.originalUrl.replace(/^\/api\/auth/, '') || '/';
    // Copia las cabeceras del cliente, excepto las que dependen de la conexión original.
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (!value || ['host', 'content-length', 'connection'].includes(name.toLowerCase())) continue;
      headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    // Envía la IP real del cliente: users-service la usa para limitar intentos fallidos.
    if (request.ip) headers.set('x-forwarded-for', request.ip);

    // Timeout de 5 segundos para no esperar indefinidamente a un servicio caído.
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 5_000);
    try {
      const upstream = await fetch(`${target}/auth${suffix}`, {
        method: request.method,
        headers,
        body: ['GET', 'HEAD'].includes(request.method) ? undefined : JSON.stringify(request.body ?? {}),
        signal: abort.signal,
      });
      const contentType = upstream.headers.get('content-type');
      if (contentType) response.setHeader('content-type', contentType);
      response.status(upstream.status).send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      // El servicio no respondió: error claro en lugar de un fallo genérico.
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: 503,
        code: 'AUTH_SERVICE_UNAVAILABLE',
        message: 'El servicio de autenticación no está disponible',
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
