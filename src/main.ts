import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  // Listen on all interfaces so Expo Go on a phone can reach this API.
  await app.listen(port, '0.0.0.0');
  console.log(`expenses-api listening on http://0.0.0.0:${port}`);
}
bootstrap();
