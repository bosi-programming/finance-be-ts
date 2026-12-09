import { AccessTokenVerifier } from './mcp-resource';
import { Controller, Get, INestApplication, Req } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { AuthGuard } from './auth.guard';
import { Public } from './public.decorator';
import { type AuthenticatedRequest } from './session.decorators';
import { SessionVerifier } from './session-verifier';

class FakeSessionVerifier extends SessionVerifier {
  verify(token: string): Promise<number | null> {
    return Promise.resolve(token === 'good-token' ? 42 : null);
  }
}

@Controller('guarded')
class GuardedController {
  @Public()
  @Get('public')
  open(): string {
    return 'open';
  }

  @Get('private')
  closed(@Req() req: AuthenticatedRequest): {
    userId: number;
    sessionToken: string;
  } {
    return { userId: req.userId, sessionToken: req.sessionToken };
  }
}

@Public()
@Controller('public-class')
class PublicClassController {
  @Get()
  open(): string {
    return 'open';
  }
}

describe('AuthGuard', () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GuardedController, PublicClassController],
      providers: [
        {
          provide: AccessTokenVerifier,
          useValue: { verify: jest.fn(), challenge: jest.fn() },
        },
        { provide: SessionVerifier, useClass: FakeSessionVerifier },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>({
      logger: false,
    });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('guard lets a @Public() handler through with no header', async () => {
    const res = await request(app.getHttpServer()).get('/guarded/public');

    expect(res.status).toBe(200);
  });

  it('guard lets a handler of a @Public() class through with no header', async () => {
    const res = await request(app.getHttpServer()).get('/public-class');

    expect(res.status).toBe(200);
  });

  it('guard answers 401 with no Authorization header', async () => {
    const res = await request(app.getHttpServer()).get('/guarded/private');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    });
  });

  it('guard answers 401 for a header without the Bearer prefix', async () => {
    const res = await request(app.getHttpServer())
      .get('/guarded/private')
      .set('Authorization', 'good-token');

    expect(res.status).toBe(401);
  });

  it('guard answers 401 for another scheme with a valid token', async () => {
    const res = await request(app.getHttpServer())
      .get('/guarded/private')
      .set('Authorization', 'Basic good-token');

    expect(res.status).toBe(401);
  });

  it('guard answers 401 for an empty bearer token', async () => {
    const res = await request(app.getHttpServer())
      .get('/guarded/private')
      .set('Authorization', 'Bearer ');

    expect(res.status).toBe(401);
  });

  it('guard answers 401 when SessionVerifier.verify returns null', async () => {
    const res = await request(app.getHttpServer())
      .get('/guarded/private')
      .set('Authorization', 'Bearer bad-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    });
  });

  it('guard passes a valid token and sets request.userId and request.sessionToken', async () => {
    const res = await request(app.getHttpServer())
      .get('/guarded/private')
      .set('Authorization', 'Bearer good-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: 42, sessionToken: 'good-token' });
  });
});
