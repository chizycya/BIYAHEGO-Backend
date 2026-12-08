import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { RegisterDto } from '../../auth/dto/register.dto';

/** Used by an admin to create a user. Same fields as register, plus an optional role_id. */
export class CreateUserDto extends RegisterDto {
  @ApiPropertyOptional({ example: 1, description: 'Defaults to the customer role' })
  @IsOptional()
  @IsInt()
  @Min(1)
  role_id?: number;
}
