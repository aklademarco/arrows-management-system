import {
  INestApplication,
  ValidationPipe,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthenticatedGuard } from '../auth/authenticated.guard';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

const user = { id: 'u1', churchId: 'c1', email: 'a@b.test', roles: ['MEMBER'] };

class FakeGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    context.switchToHttp().getRequest<{ user: typeof user }>().user = user;
    return true;
  }
}

// The first sharp call in a worker loads its native library; allow for a busy machine.
jest.setTimeout(30_000);

describe('MediaController (HTTP)', () => {
  let app: INestApplication<App>;
  const upload = jest.fn().mockResolvedValue({ key: 'k', url: 'u' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])],
      controllers: [MediaController],
      providers: [{ provide: MediaService, useValue: { upload } }],
    })
      .overrideGuard(AuthenticatedGuard)
      .useClass(FakeGuard)
      .compile();
    app = moduleRef.createNestApplication();
    // Same strict pipe as main.ts.
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => upload.mockClear());

  it('accepts a multipart upload with a purpose', async () => {
    await request(app.getHttpServer())
      .post('/media')
      .field('purpose', 'PROFILE_PHOTO')
      .attach('file', Buffer.from('bytes'), {
        filename: 'a.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({ buffer: Buffer.from('bytes') }),
      'PROFILE_PHOTO',
      user,
    );
  });

  it('rejects an unknown purpose', async () => {
    await request(app.getHttpServer())
      .post('/media')
      .field('purpose', 'ANYTHING')
      .attach('file', Buffer.from('bytes'), 'a.png')
      .expect(400);
    expect(upload).not.toHaveBeenCalled();
  });

  it('rejects files over the size limit', async () => {
    await request(app.getHttpServer())
      .post('/media')
      .field('purpose', 'PROFILE_PHOTO')
      .attach('file', Buffer.alloc(8 * 1024 * 1024 + 1), 'big.png')
      .expect(413);
    expect(upload).not.toHaveBeenCalled();
  });
});
