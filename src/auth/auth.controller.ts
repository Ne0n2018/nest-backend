import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { AuthService, GoogleUser } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyDto } from './dto/verify.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Регистрация нового пользователя' })
  @ApiBody({ type: RegisterDto })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Вход по email и паролю',
    description: 'Возвращает access_token и ставит cookie access_token.',
  })
  @ApiOkResponse({
    description: 'JWT и профиль пользователя',
    schema: {
      example: {
        access_token: 'eyJhbGci...',
        user: {
          id: 1,
          email: 'ivan@example.com',
          fullName: 'Иван Петров',
          role: 'USER',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Неверный email или пароль' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto);
    res.cookie('access_token', result.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });
    return result;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Выход: очистка cookie access_token' })
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('access_token');
    return { ok: true };
  }

  @Get('verify')
  @ApiOperation({
    summary: 'Подтверждение email по коду из письма',
    description:
      'После успеха ставит access_token cookie и делает redirect на FRONTEND_URL/?verified.',
  })
  @ApiQuery({ name: 'code', required: true, example: '123456' })
  async verify(
    @Query() query: VerifyDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verify(query.code);
    res.cookie('access_token', result.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });
    const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
    return res.redirect(`${frontend}/?verified`);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Текущий пользователь (по JWT)' })
  @ApiUnauthorizedResponse({ description: 'JWT отсутствует или невалиден' })
  me(@CurrentUser('id') userId: number) {
    return this.auth.me(userId);
  }

  @Post('password-reset/request')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({
    summary: 'Запросить смену пароля — на почту придёт ссылка',
    description:
      'Шлёт пользователю письмо с ссылкой `${FRONTEND_URL}/reset-password?token=...`. Токен живёт 30 минут.',
  })
  requestPasswordReset(@CurrentUser('id') userId: number) {
    return this.auth.requestPasswordReset(userId);
  }

  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Подтвердить смену пароля по токену из письма',
  })
  confirmPasswordReset(@Body() dto: ResetPasswordDto) {
    return this.auth.confirmPasswordReset(dto.token, dto.password);
  }

  @Get('google')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({
    summary: 'Старт Google OAuth',
    description: 'Делает redirect на Google consent-screen.',
  })
  googleAuth() {
    // Passport redirects to Google
  }

  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({
    summary: 'Callback Google OAuth',
    description:
      'Создаёт/обновляет пользователя, ставит access_token cookie и делает redirect на FRONTEND_URL/?auth=google.',
  })
  async googleAuthCallback(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const googleUser = req.user as GoogleUser;
    const result = await this.auth.handleGoogleLogin(googleUser);

    res.cookie('access_token', result.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });

    const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
    return res.redirect(`${frontend}/?auth=google`);
  }
}
