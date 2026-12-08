import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { normalizeEmail, trimText } from '../../common/helpers/transforms';

export class RegisterDto {
  @ApiProperty({ example: 'Juan Dela Cruz' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  full_name!: string;

  @ApiProperty({ example: 'juan@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(191)
  email!: string;

  @ApiProperty({ example: 'secret123', minLength: 6, maxLength: 72 })
  @IsString()
  @MinLength(6)
  @MaxLength(72) // bcrypt only uses the first 72 bytes of a password
  password!: string;

  @ApiPropertyOptional({ example: '09171234567' })
  @Transform(trimText)
  @IsOptional()
  @Matches(/^[0-9+\-\s]{7,20}$/, { message: 'mobile_number must contain 7 to 20 digits, spaces, + or -' })
  mobile_number?: string;
}
