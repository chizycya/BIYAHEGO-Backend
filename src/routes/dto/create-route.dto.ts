import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trimText } from '../../common/helpers/transforms';

export class CreateRouteDto {
  @ApiProperty({ example: 'Langihan Terminal' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  origin!: string;

  @ApiProperty({ example: 'Bancasi Airport' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  destination!: string;
}
