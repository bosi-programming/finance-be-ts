import {
  Body,
  Catch,
  Controller,
  type ExceptionFilter,
  type ArgumentsHost,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../common/public.decorator';
import { AuthorizationService } from './authorization.service';
import { ClientsService } from './clients.service';
import { MetadataService } from './metadata.service';
import { TokensService } from './tokens.service';
import { OAuthError } from './oauth.errors';
import { RegistrationDto } from './dto/registration.dto';
import { AuthorizationDto, LoginDto } from './dto/authorization.dto';
import { TokenDto } from './dto/token.dto';
import type { Page } from './oauth.entity';
import { loginHtml } from './dto/authorization-page.dto';

function sendPage(res: Response, page: Page) {
  res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy':
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
  });
  if (page.kind === 'invalid')
    return res
      .status(400)
      .type('html')
      .send('<h1>Invalid authorization request</h1>');
  if (page.kind === 'redirect') return res.redirect(303, page.url);
  return res.status(200).type('html').send(loginHtml(page));
}

@Catch(OAuthError)
class OAuthErrorFilter implements ExceptionFilter {
  catch(error: OAuthError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .set('Cache-Control', 'no-store')
      .status(400)
      .json({ error: error.code, error_description: error.message });
  }
}
@Public()
@UseFilters(OAuthErrorFilter)
@Controller()
export class OAuthController {
  constructor(
    private readonly metadata: MetadataService,
    private readonly clients: ClientsService,
    private readonly authorization: AuthorizationService,
    private readonly tokens: TokensService,
  ) {}
  @Get([
    '.well-known/oauth-protected-resource',
    '.well-known/oauth-protected-resource/mcp',
  ])
  resource() {
    return this.metadata.protectedResource();
  }
  @Get('.well-known/oauth-authorization-server')
  server() {
    return this.metadata.server();
  }
  @Post('oauth/register')
  register(@Body() input: RegistrationDto) {
    return this.clients.register(input);
  }
  @Get('oauth/authorize')
  async authorize(@Query() input: AuthorizationDto, @Res() res: Response) {
    sendPage(res, await this.authorization.authorize(input));
  }
  @Post('oauth/authorize')
  async login(
    @Body() input: LoginDto,
    @Headers('origin') origin: string | undefined,
    @Res() res: Response,
  ) {
    sendPage(res, await this.authorization.login(input, origin));
  }
  @Post('oauth/token')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  exchange(@Body() input: TokenDto) {
    return this.tokens.exchange(input);
  }
}
