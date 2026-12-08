import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimText } from '../../common/helpers/transforms';

export class CreateOperatorDto {
  @ApiProperty({ example: 'Butuan Airport Shuttle' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  operator_name!: string;

  @ApiPropertyOptional({ example: '0917 000 0000' })
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  contact_number?: string;
}
