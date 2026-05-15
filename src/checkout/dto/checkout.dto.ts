import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CheckoutDto {
  @ApiProperty({ example: 'Иван' })
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ example: 'Петров' })
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({ example: 'ivan@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '+7 999 123-45-67' })
  @IsString()
  @MinLength(5)
  phone!: string;

  @ApiProperty({ example: 'г. Москва, ул. Ленина, 1' })
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiProperty({
    required: false,
    example: 'Оставить у двери',
  })
  @IsOptional()
  @IsString()
  comment?: string;
}
