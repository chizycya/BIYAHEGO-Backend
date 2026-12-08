import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { trimText } from '../../common/helpers/transforms';

export class CreateSeatDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  vehicle_id!: number;

  @ApiProperty({ example: 1, description: 'See GET /api/reference/seat-types' })
  @IsInt()
  @Min(1)
  seat_type_id!: number;

  @ApiProperty({ example: 'A1', description: 'Unique inside one vehicle' })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  seat_number!: string;
}
