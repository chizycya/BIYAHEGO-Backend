import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { normalizeEmail } from '../../common/helpers/transforms';

export class LoginDto {
  @ApiProperty({ example: 'juan@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(191)
  email!: string;

  @ApiProperty({ example: 'secret123' })
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password!: string;
}
