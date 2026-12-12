/**
 * PROPÓSITO: Módulo raíz del Gateway: ConfigModule, JwtModule y los controladores en orden Internal → AuthProxy
 *   → ServicesProxy → Health (el orden importa: /api/internal se bloquea primero).
 * CAPA: Frameworks (ensamblado)
 * SE CONECTA CON: Lo carga main.ts.
 * LIBRERÍAS: @nestjs/common: Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes,
 *   excepciones); @nestjs/config: Lee variables de entorno (.env / docker-compose) y las valida al arrancar;
 *   @nestjs/jwt: Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET.
 */
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthProxyController } from './auth-proxy.controller';
import { GatewayAuthGuard } from './gateway-auth.guard';
import { HealthController } from './health.controller';
import { InternalRoutesController, ServicesProxyController } from './services-proxy.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  // Orden: /api/internal (404) primero, luego /api/auth y al final el proxy genérico /api/*.
  controllers: [InternalRoutesController, AuthProxyController, ServicesProxyController, HealthController],
  providers: [GatewayAuthGuard],
})
export class AppModule {}
