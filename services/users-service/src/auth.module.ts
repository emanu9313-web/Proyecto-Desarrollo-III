/**
 * PROPÓSITO: Une puertos con adaptadores: UserRepository→MongoUserRepository, PasswordHasher→Bcrypt,
 *   TokenService→JWT; registra casos de uso, controladores, seed, LoginAttempts y el límite global
 *   ThrottlerModule (100 peticiones/min).
 * CAPA: Frameworks (ensamblado)
 * SE CONECTA CON: Lo importa AppModule.
 * LIBRERÍAS: @nestjs/common: Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes,
 *   excepciones); @nestjs/core: Núcleo de NestJS: crea la aplicación y el contenedor de inyección de
 *   dependencias; @nestjs/config: Lee variables de entorno (.env / docker-compose) y las valida al arrancar;
 *   @nestjs/jwt: Firma (users-service) y verifica (gateway y servicios) el JWT con JWT_SECRET;
 *   @nestjs/mongoose: Integra Mongoose con NestJS (conexión y registro de esquemas); @nestjs/throttler: Límite
 *   de peticiones por minuto (anti fuerza bruta / abuso). En payments se usa un guard propio por compatibilidad
 *   con Jest.
 */
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { GetCurrentUserUseCase } from './application/use-cases/get-current-user.use-case';
import { AuthController } from './infrastructure/http/auth.controller';
import { HealthController } from './infrastructure/http/health.controller';
import { AuthGuard } from './infrastructure/http/auth.guard';
import { MongoUserRepository } from './infrastructure/persistence/mongo-user.repository';
import { UserRecord, UserSchema } from './infrastructure/persistence/user.schema';
import { BcryptPasswordHasher } from './infrastructure/security/bcrypt-password-hasher';
import { JwtTokenService } from './infrastructure/security/jwt-token.service';
import {
  PASSWORD_HASHER, PasswordHasher, TOKEN_SERVICE, TokenService,
  USER_REPOSITORY, UserRepository,
} from './application/ports/auth.ports';
import { SeedUsers } from './infrastructure/seed/seed-users';
import { LoginAttempts } from './infrastructure/security/login-attempts';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: UserRecord.name, schema: UserSchema }]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: 3600 },
      }),
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
  ],
  controllers: [AuthController, HealthController],
  providers: [
    {
      provide: LoginUseCase,
      useFactory: (users: UserRepository, passwords: PasswordHasher, tokens: TokenService) =>
        new LoginUseCase(users, passwords, tokens),
      inject: [USER_REPOSITORY, PASSWORD_HASHER, TOKEN_SERVICE],
    },
    {
      provide: GetCurrentUserUseCase,
      useFactory: (users: UserRepository) => new GetCurrentUserUseCase(users),
      inject: [USER_REPOSITORY],
    },
    AuthGuard,
    MongoUserRepository,
    BcryptPasswordHasher,
    JwtTokenService,
    SeedUsers,
    LoginAttempts,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: USER_REPOSITORY, useExisting: MongoUserRepository },
    { provide: PASSWORD_HASHER, useExisting: BcryptPasswordHasher },
    { provide: TOKEN_SERVICE, useExisting: JwtTokenService },
  ],
})
export class AuthModule {}
