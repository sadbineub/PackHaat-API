import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ApiSuccess } from '../../common/api-response.js';
import {
  AccountTokenDto,
  EmailDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth-dto.js';
import { CookieCsrfGuard, CurrentUser, Public } from './auth-guards.js';
import { AuthService, type AuthPrincipal } from './auth-service.js';
import { AUTH_SETTINGS, type AuthSettings } from './auth-settings.js';

const accepted = 'If the account is eligible, an email will be sent';
const CookieHeader = () =>
  ApiHeader({
    name: 'X-PackHaat-Client',
    required: true,
    description: 'Set to 1 for cookie-based authentication requests',
  });

@ApiTags('authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly service: AuthService,
    @Inject(AUTH_SETTINGS) private readonly settings: AuthSettings,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(202)
  @ApiOperation({ summary: 'Request customer registration' })
  async register(@Body() body: RegisterDto) {
    await this.service.register(body.email, body.password);
    return new ApiSuccess(null, accepted);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @UseGuards(CookieCsrfGuard)
  @CookieHeader()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Sign in and set the refresh cookie' })
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.sendCredentials(
      response,
      await this.service.login(body.email, body.password),
    );
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @UseGuards(CookieCsrfGuard)
  @CookieHeader()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Rotate the refresh cookie and issue an access token',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const prefix = this.cookieName + '=';
    const values =
      request.headers.cookie
        ?.split(';')
        .map((value) => value.trim())
        .filter((value) => value.startsWith(prefix)) ?? [];
    const token = values.length === 1 ? values[0].slice(prefix.length) : '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new UnauthorizedException();
    return this.sendCredentials(response, await this.service.refresh(token));
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(CookieCsrfGuard)
  @CookieHeader()
  @ApiBearerAuth()
  async logout(
    @CurrentUser() user: AuthPrincipal,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.service.logout(user, false);
    response.clearCookie(this.cookieName, this.cookieOptions);
  }

  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(CookieCsrfGuard)
  @CookieHeader()
  @ApiBearerAuth()
  async logoutAll(
    @CurrentUser() user: AuthPrincipal,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.service.logout(user, true);
    response.clearCookie(this.cookieName, this.cookieOptions);
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  me(@CurrentUser() user: AuthPrincipal) {
    return {
      id: user.id,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      roles: user.roles,
      permissions: user.permissions,
    };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(202)
  async forgot(@Body() body: EmailDto) {
    await this.service.requestAccountToken(body.email, 'RESET_PASSWORD');
    return new ApiSuccess(null, accepted);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(204)
  async reset(@Body() body: ResetPasswordDto) {
    await this.service.consumeAccountToken(
      body.token,
      'RESET_PASSWORD',
      body.password,
    );
  }

  @Public()
  @Post('verify-email')
  @HttpCode(204)
  async verify(@Body() body: AccountTokenDto) {
    await this.service.consumeAccountToken(body.token, 'VERIFY_EMAIL');
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(202)
  async resend(@Body() body: EmailDto) {
    await this.service.requestAccountToken(body.email, 'VERIFY_EMAIL');
    return new ApiSuccess(null, accepted);
  }

  private get cookieName() {
    return this.settings.secureCookie
      ? '__Host-packhaat_refresh'
      : 'packhaat_refresh';
  }

  private get cookieOptions() {
    return {
      httpOnly: true,
      secure: this.settings.secureCookie,
      sameSite: 'lax' as const,
      path: '/',
    };
  }

  private sendCredentials(
    response: Response,
    credentials: Awaited<ReturnType<AuthService['login']>>,
  ) {
    response.cookie(this.cookieName, credentials.refreshToken, {
      ...this.cookieOptions,
      expires: credentials.expiresAt,
    });
    return {
      accessToken: credentials.accessToken,
      tokenType: 'Bearer',
      expiresIn: this.settings.accessSeconds,
    };
  }
}
