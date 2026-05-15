import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ example: 'a1b2c3...', description: 'Токен из ссылки в письме' })
  @IsString()
  token!: string;

  @ApiProperty({ example: 'newSecret123', minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string;
}
