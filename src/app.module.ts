import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin.controller';
import { AssignmentsController } from './assignments/assignments.controller';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { GrantsController } from './grants.controller';
import { PrismaService } from './prisma.service';
import { ProgressController } from './progress/progress.controller';
import { YugmindsService } from './yugminds/yugminds.service';

/** For the host's health check: GET /api/health → 200 when the server is up. */
@Controller('health')
class HealthController { @Get() ok() { return { ok: true }; } }

@Module({
  imports: [
    JwtModule.register({ secret: process.env.SIM_JWT_SECRET, signOptions: { expiresIn: '12h' } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
  ],
  controllers: [HealthController, AuthController, AssignmentsController, AdminController, GrantsController, ProgressController],
  providers: [YugmindsService, PrismaService, AuthService, AuthGuard, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
