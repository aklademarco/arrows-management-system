import { IsIn } from 'class-validator';
import { MEDIA_PURPOSES, type MediaPurpose } from '../media-config';

export class UploadMediaDto {
  @IsIn(MEDIA_PURPOSES)
  purpose!: MediaPurpose;
}
