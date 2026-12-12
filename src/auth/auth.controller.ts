import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { BOOKS, MODULES } from '../books';
import { AuthGuard, COOKIE } from './auth.guard';
import { AuthService, SimUser } from './auth.service';

class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) // like Yugminds emailTransform
  @IsEmail() @MaxLength(254) email: string;
  @IsString() @MaxLength(200) password: string;
}

const TTL_MS = 12 * 60 * 60 * 1000;
const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/api' };

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  // Per IP; high enough for a whole computer lab behind one IP (same as Yugminds).
  @Throttle({ default: { limit: 100, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { user, token } = await this.auth.login(dto.email, dto.password);
    res.cookie(COOKIE, token, { ...cookie, maxAge: TTL_MS });
    return this.me(user);
  }

  @UseGuards(AuthGuard)
  @Get('me')
  async getMe(@Req() req: Request & { simUser: SimUser }) {
    return this.me(req.simUser);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE, cookie);
  }

  private async me(user: SimUser) {
    return { user, books: await this.auth.booksFor(user), catalog: BOOKS, modules: MODULES };
  }
}
