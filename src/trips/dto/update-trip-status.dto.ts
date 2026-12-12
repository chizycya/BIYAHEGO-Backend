
import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateTripStatusDto {
  @ApiProperty({
    enum: ['Boarding', 'Departed', 'Completed'],
    example: 'Boarding',
  })
  @IsIn(['Boarding', 'Departed', 'Completed'])
  status_name!: 'Boarding' | 'Departed' | 'Completed';
}
