import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../s3/s3.service';
import { buildS3Key } from '../products/products.service';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';

@Injectable()
export class IngredientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
  ) {}

  findAll() {
    return this.prisma.ingredient.findMany({ orderBy: { id: 'asc' } });
  }

  async findOne(id: number) {
    const ingredient = await this.prisma.ingredient.findUnique({
      where: { id },
    });
    if (!ingredient) throw new NotFoundException('Ингредиент не найден');
    return ingredient;
  }

  async create(dto: CreateIngredientDto, file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Необходимо загрузить изображение');
    }

    const imageUrl = await this.s3.uploadImage(
      buildS3Key('ingredients', file),
      file.buffer,
      file.mimetype,
    );

    return this.prisma.ingredient.create({
      data: {
        name: dto.name,
        price: dto.price,
        imageUrl,
      },
    });
  }

  async update(
    id: number,
    dto: UpdateIngredientDto,
    file?: Express.Multer.File,
  ) {
    const existing = await this.findOne(id);

    let imageUrl: string | undefined;
    if (file) {
      imageUrl = await this.s3.uploadImage(
        buildS3Key('ingredients', file),
        file.buffer,
        file.mimetype,
      );
      await this.s3.deleteByUrl(existing.imageUrl);
    }

    return this.prisma.ingredient.update({
      where: { id },
      data: {
        name: dto.name,
        price: dto.price,
        imageUrl,
      },
    });
  }

  async remove(id: number) {
    const ingredient = await this.findOne(id);
    try {
      await this.prisma.ingredient.delete({ where: { id } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2003'
      ) {
        throw new ConflictException(
          'Ингредиент используется в продуктах/корзинах — сначала отвяжите его',
        );
      }
      throw e;
    }

    await this.s3.deleteByUrl(ingredient.imageUrl);

    return { ok: true };
  }
}
