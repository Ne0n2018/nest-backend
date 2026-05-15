import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { IngredientsService } from './ingredients.service';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { ImageFilePipe } from '../common/pipes/image-file.pipe';

@ApiTags('ingredients')
@Controller('ingredients')
export class IngredientsController {
  constructor(private readonly ingredients: IngredientsService) {}

  @Get()
  @ApiOperation({ summary: 'Список всех ингредиентов (для фильтров)' })
  findAll() {
    return this.ingredients.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить ингредиент по ID' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.ingredients.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({
    summary: 'Создать ингредиент (только админ)',
    description:
      'multipart/form-data. Обязательно нужно приложить файл в поле "image" — он будет загружен в S3, а ссылка сохранена в imageUrl.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Моцарелла' },
        price: { type: 'number', example: 50 },
        image: {
          type: 'string',
          format: 'binary',
          description: 'Изображение ингредиента (jpeg/png/webp/gif, до 5 МБ)',
        },
      },
      required: ['name', 'price', 'image'],
    },
  })
  @UseInterceptors(FileInterceptor('image'))
  create(
    @Body() dto: CreateIngredientDto,
    @UploadedFile(new ImageFilePipe()) image: Express.Multer.File,
  ) {
    return this.ingredients.create(dto, image);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({
    summary: 'Обновить ингредиент (только админ)',
    description:
      'multipart/form-data. Если передан файл в поле "image" — старая картинка удаляется из S3, новая загружается.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        price: { type: 'number' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('image'))
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIngredientDto,
    @UploadedFile(new ImageFilePipe({ optional: true }))
    image?: Express.Multer.File,
  ) {
    return this.ingredients.update(id, dto, image);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Удалить ингредиент (только админ)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.ingredients.remove(id);
  }
}
