import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsPositive, Max, Min } from 'class-validator';

export class CreateFareDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  route_id!: number;

  @ApiProperty({ example: 1, description: 'See GET /api/reference/seat-types' })
  @IsInt()
  @Min(1)
  seat_type_id!: number;

  @ApiProperty({ example: 80, description: 'Price per seat in pesos' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999999.99)
  base_fare!: number;
}
