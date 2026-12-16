
import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Redirect,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('Auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Create a customer account' })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @ApiOperation({
    summary: 'Log in and receive an access token',
  })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get('verify-email')
  @Redirect()
  @ApiOperation({ summary: 'Verify account email address' })
  async verifyEmail(@Query('token') token: string) {
    await this.auth.verifyEmail(token);

    const frontendUrl = (
      process.env.FRONTEND_URL || 'http://localhost:5173'
    ).split(',')[0].trim();

    return {
      url: `${frontendUrl.replace(/\/+$/, '')}/login`,
      statusCode: 302,
    };
  }
}
