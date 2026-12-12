/**
 * PROPÓSITO: Módulo raíz: ConfigModule (lee ../../.env y .env), MongooseModule (conexión con MONGO_URI) y
 *   AuthModule.
 * CAPA: Frameworks (ensamblado)
 * SE CONECTA CON: Lo carga main.ts.
 * LIBRERÍAS: @nestjs/common: Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes,
 *   excepciones); @nestjs/config: Lee variables de entorno (.env / docker-compose) y las valida al arrancar;
 *   @nestjs/mongoose: Integra Mongoose con NestJS (conexión y registro de esquemas).
 */
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { AuthModule } from "./auth.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri:
          config.get<string>("MONGO_URI") ??
          config.get<string>("MONGODB_URI") ??
          "mongodb://127.0.0.1:27017/univalle-shop",
      }),
    }),
    AuthModule,
  ],
})
export class AppModule {}
