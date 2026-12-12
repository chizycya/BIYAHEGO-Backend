
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class VerifyBoardingDto {
  @ApiProperty({
    example: '4821',
    description: 'Four-digit passenger boarding PIN',
  })
  @IsString()
  @Matches(/^\d{4}$/, {
    message: 'Boarding PIN must contain exactly four digits',
  })
  pin!: string;
}
