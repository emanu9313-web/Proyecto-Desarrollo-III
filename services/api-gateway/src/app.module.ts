/**
 * MÓDULO RAÍZ del API Gateway.
 *
 * - Carga variables de entorno (.env).
 * - Configura JwtModule con el MISMO JWT_SECRET que usa users-service, para
 *   poder verificar los tokens que este emite.
 * - Registra el proxy de autenticación, el health check y el guard de JWT.
 */
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthProxyController } from './auth-proxy.controller';
import { GatewayAuthGuard } from './gateway-auth.guard';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [AuthProxyController, HealthController],
  providers: [GatewayAuthGuard],
})
export class AppModule {}
