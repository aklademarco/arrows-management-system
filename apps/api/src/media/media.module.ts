import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaController } from './media.controller';
import { MediaRepository } from './media.repository';
import { MediaService } from './media.service';
import { MediaStorage } from './media-storage';

/** Global so feature modules can validate and release image references. */
@Global()
@Module({
  imports: [AuthModule],
  controllers: [MediaController],
  providers: [MediaRepository, MediaStorage, MediaService],
  exports: [MediaService],
})
export class MediaModule {}
