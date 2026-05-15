import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(cookieParser());

  app.enableCors({
    origin: process.env.FRONTEND_URL?.split(',') ?? 'http://localhost:3000',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  app.setGlobalPrefix('api');

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Next Pizza API')
    .setDescription('REST API for the Next Pizza shop (NestJS backend).')
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Paste the JWT from POST /auth/login here.',
      },
      'jwt',
    )
    .addCookieAuth('access_token', {
      type: 'apiKey',
      in: 'cookie',
      name: 'access_token',
      description:
        'JWT cookie set by /auth/login, /auth/verify and /auth/google/callback.',
    })
    .addCookieAuth('cartToken', {
      type: 'apiKey',
      in: 'cookie',
      name: 'cartToken',
      description: 'Anonymous cart token set by POST /cart.',
    })
    .addTag('auth', 'Регистрация, логин, Google OAuth, JWT')
    .addTag('users', 'Пользователи и профиль')
    .addTag('products', 'Каталог пицц и товаров')
    .addTag('ingredients', 'Ингредиенты для фильтров')
    .addTag('cart', 'Корзина (анонимная по cookie cartToken)')
    .addTag('checkout', 'Оформление заказа и колбэк оплаты')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      withCredentials: true,
    },
  });

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port);

  Logger.log(
    `🍕 Next Pizza NestJS backend running on http://localhost:${port}/api`,
    'Bootstrap',
  );
  Logger.log(
    `📚 Swagger docs available at http://localhost:${port}/api/docs`,
    'Bootstrap',
  );
}

bootstrap();
