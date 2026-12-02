import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../common/public.decorator';
import { CurrentUserId, SessionToken } from '../common/session.decorators';
import { AuthService } from './auth.service';
import { ConfirmQueryDto } from './dto/confirm-query.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { MeResponseDto } from './dto/me-response.dto';
import { SignUpDto } from './dto/sign-up.dto';

export const CONFIRMED_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Email confirmed</title>
</head>
<body>
<h1>Email confirmed</h1>
<p>You can now log in.</p>
</body>
</html>
`;

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('sign-up')
  signUp(@Body() body: SignUpDto): Promise<void> {
    return this.authService.signUp(body.email, body.password);
  }

  @Public()
  @Get('confirm')
  @Header('Content-Type', 'text/html')
  async confirm(@Query() query: ConfirmQueryDto): Promise<string> {
    await this.authService.confirm(query.token);
    return CONFIRMED_PAGE;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async logIn(@Body() body: LoginDto): Promise<LoginResponseDto> {
    const token = await this.authService.logIn(body.email, body.password);
    return { token };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logOut(@SessionToken() token: string): Promise<void> {
    return this.authService.logOut(token);
  }

  @Get('me')
  me(@CurrentUserId() userId: number): MeResponseDto {
    return this.authService.me(userId);
  }
}
