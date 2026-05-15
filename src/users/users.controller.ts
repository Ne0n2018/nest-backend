import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Список пользователей' })
  findAll() {
    return this.users.findAll();
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Список пользователей для админки (пагинация/поиск)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'take', required: false, example: 20 })
  @ApiQuery({ name: 'query', required: false, example: 'ivan' })
  adminList(
    @Query('page') page?: string,
    @Query('take') take?: string,
    @Query('query') query?: string,
  ) {
    return this.users.adminList(Number(page) || 1, Number(take) || 20, query);
  }

  @Post()
  @ApiOperation({ summary: 'Создание пользователя (без email-верификации)' })
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Обновление профиля текущего пользователя' })
  updateMe(@CurrentUser('id') userId: number, @Body() dto: UpdateUserDto) {
    return this.users.update(userId, dto);
  }

  @Patch(':id/role')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Сменить роль пользователя (только админ)' })
  updateRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.users.updateRole(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('jwt')
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Удалить пользователя (только админ)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.users.remove(id);
  }
}
