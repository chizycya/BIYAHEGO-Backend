import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { trimText } from '../../common/helpers/transforms';

export class CreateVehicleDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  operator_id!: number;

  @ApiProperty({ example: 'ABC 1234' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  plate_number!: string;

  @ApiProperty({ example: 'Airport Van' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  vehicle_type!: string;
}
