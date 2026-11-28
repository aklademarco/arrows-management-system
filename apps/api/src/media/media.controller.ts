import {
  Body,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser } from '../auth/authenticated-user.decorator';
import {
  AuthenticatedGuard,
  type AuthenticatedPrincipal,
} from '../auth/authenticated.guard';
import { RATE_LIMITS } from '../common/security/rate-limits';
import { UploadMediaDto } from './dto/upload-media.dto';
import { MediaService } from './media.service';

/** Uploads are held in memory (max 8 MB) and re-encoded before touching disk. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

@Controller('media')
@UseGuards(AuthenticatedGuard)
export class MediaController {
  constructor(private readonly service: MediaService) {}

  @Post()
  @Throttle({ default: RATE_LIMITS.mediaUpload })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  async upload(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Body() body: UploadMediaDto,
    @AuthenticatedUser() user: AuthenticatedPrincipal,
  ) {
    return {
      success: true,
      message: 'Image uploaded.',
      data: await this.service.upload(file, body.purpose, user),
    };
  }
}
