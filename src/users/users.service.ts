import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { hashSync } from 'bcryptjs';

import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';

const USER_LIST_SELECT = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  verified: true,
  provider: true,
  phone: true,
  address: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({ select: USER_LIST_SELECT });
  }

  async adminList(page = 1, take = 20, query?: string) {
    const skip = (page - 1) * take;
    const where: Prisma.UserWhereInput = query
      ? {
          OR: [
            { email: { contains: query, mode: 'insensitive' } },
            { fullName: { contains: query, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { id: 'desc' },
        select: USER_LIST_SELECT,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total, page, take };
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_LIST_SELECT,
    });
    if (!user) throw new NotFoundException('Пользователь не найден');
    return user;
  }

  async create(dto: CreateUserDto) {
    return this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        email: dto.email,
        password: hashSync(dto.password, 10),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
      },
    });
  }

  async update(userId: number, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    // Пароль через этот эндпоинт не меняем — для смены пароля
    // используется отдельный flow с подтверждением по почте.
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName ?? user.fullName,
        email: dto.email ?? user.email,
        phone: dto.phone === undefined ? user.phone : dto.phone || null,
        address: dto.address === undefined ? user.address : dto.address || null,
      },
      select: USER_LIST_SELECT,
    });
  }

  async updateRole(userId: number, dto: UpdateUserRoleDto) {
    await this.findOne(userId);
    return this.prisma.user.update({
      where: { id: userId },
      data: { role: dto.role },
      select: USER_LIST_SELECT,
    });
  }

  async remove(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { cart: true },
    });
    if (!user) throw new NotFoundException('Пользователь не найден');

    try {
      // Зависимости: VerificationCode, Cart, Orders. Orders удалять нельзя — отвязываем.
      await this.prisma.verificationCode.deleteMany({ where: { userId } });
      if (user.cart) {
        await this.prisma.cartItem.deleteMany({
          where: { cartId: user.cart.id },
        });
        await this.prisma.cart.delete({ where: { id: user.cart.id } });
      }
      await this.prisma.order.updateMany({
        where: { userId },
        data: { userId: null },
      });
      await this.prisma.user.delete({ where: { id: userId } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2003'
      ) {
        throw new ConflictException(
          'Пользователь связан с другими сущностями — удалите их вручную',
        );
      }
      throw e;
    }

    return { ok: true };
  }
}
