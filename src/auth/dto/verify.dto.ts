import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class VerifyDto {
  @ApiProperty({
    example: '123456',
    description: '6-значный код из письма-подтверждения',
  })
  @IsString()
  @IsNotEmpty()
  code!: string;
}
