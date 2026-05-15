import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hashSync } from 'bcryptjs';
import { User } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { VerificationUserTemplate } from '../email/templates/verification-user.template';
import { PasswordResetTemplate } from '../email/templates/password-reset.template';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

export interface GoogleUser {
  provider: string;
  providerId: string;
  email: string;
  fullName: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly email: EmailService,
  ) {}

  signToken(user: Pick<User, 'id' | 'email' | 'role'>) {
    return this.jwt.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findFirst({
      where: { email: dto.email },
    });

    if (existing) {
      if (!existing.verified) {
        throw new BadRequestException('Почта не подтверждена');
      }
      throw new ConflictException('Пользователь уже существует');
    }

    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        email: dto.email,
        password: hashSync(dto.password, 10),
      },
    });

    const code = Math.floor(100000 + Math.random() * 900000).toString();

    await this.prisma.verificationCode.create({
      data: { code, userId: user.id },
    });

    await this.email.send(
      user.email,
      'Next Pizza / 📝 Подтверждение регистрации',
      VerificationUserTemplate({ code }),
    );

    return { id: user.id, email: user.email, fullName: user.fullName };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException('Неверный email или пароль');
    }

    const passwordValid = await compare(dto.password, user.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Неверный email или пароль');
    }

    if (!user.verified) {
      throw new ForbiddenException('Почта не подтверждена');
    }

    return {
      access_token: this.signToken(user),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }

  async verify(code: string) {
    const verificationCode = await this.prisma.verificationCode.findFirst({
      where: { code },
    });

    if (!verificationCode) {
      throw new BadRequestException('Неверный код');
    }

    const user = await this.prisma.user.update({
      where: { id: verificationCode.userId },
      data: { verified: new Date() },
    });

    await this.prisma.verificationCode.delete({
      where: { id: verificationCode.id },
    });

    return {
      access_token: this.signToken(user),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }

  async me(userId: number) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        verified: true,
        phone: true,
        address: true,
        createdAt: true,
      },
    });
  }

  /**
   * Отправляет на почту пользователя письмо с одноразовой ссылкой
   * для смены пароля. Ссылка ведёт на фронт `${FRONTEND_URL}/reset-password?token=...`,
   * где у пользователя спрашивают новый пароль.
   */
  async requestPasswordReset(userId: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('Пользователь не найден');

    // удаляем старые активные токены, чтобы не накапливались
    await this.prisma.passwordResetToken.deleteMany({
      where: { userId, usedAt: null },
    });

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 30); // 30 минут

    await this.prisma.passwordResetToken.create({
      data: { userId, token, expiresAt },
    });

    const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
    const link = `${frontend}/reset-password?token=${token}`;

    await this.email.send(
      user.email,
      'Next Pizza / 🔐 Смена пароля',
      PasswordResetTemplate({ link, fullName: user.fullName }),
    );

    return { ok: true };
  }

  async confirmPasswordReset(token: string, newPassword: string) {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { token },
    });
    if (!record) throw new BadRequestException('Ссылка недействительна');
    if (record.usedAt) {
      throw new BadRequestException('Ссылка уже была использована');
    }
    if (record.expiresAt < new Date()) {
      throw new BadRequestException('Срок действия ссылки истёк');
    }

    await this.prisma.user.update({
      where: { id: record.userId },
      data: { password: hashSync(newPassword, 10) },
    });

    await this.prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    return { ok: true };
  }

  async handleGoogleLogin(googleUser: GoogleUser) {
    if (!googleUser?.email) {
      throw new UnauthorizedException('Google не вернул email');
    }

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { provider: googleUser.provider, providerId: googleUser.providerId },
          { email: googleUser.email },
        ],
      },
    });

    if (user) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          provider: googleUser.provider,
          providerId: googleUser.providerId,
        },
      });
    } else {
      user = await this.prisma.user.create({
        data: {
          email: googleUser.email,
          fullName: googleUser.fullName,
          password: hashSync(googleUser.providerId, 10),
          verified: new Date(),
          provider: googleUser.provider,
          providerId: googleUser.providerId,
        },
      });
    }

    return {
      access_token: this.signToken(user),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }
}
