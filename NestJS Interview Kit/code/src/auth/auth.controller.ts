import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { IsEmail, MaxLength, MinLength } from 'class-validator';
import { AuthService } from './auth.service.js';
import { Public } from './decorators.js';

export class CredentialsDto {
  @IsEmail()
  email: string;

  @MinLength(10)
  @MaxLength(72)
  password: string;
}

@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() dto: CredentialsDto) {
    return this.auth.register(dto.email, dto.password);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() dto: CredentialsDto) {
    return this.auth.login(dto.email, dto.password);
  }
}
