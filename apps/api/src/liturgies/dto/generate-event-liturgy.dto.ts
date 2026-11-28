import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class GenerateEventLiturgyDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  preacherName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  sermonTitle?: string;

  // Must be an ACMS media URL; checked by MediaService.
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  preacherImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  preacherImagePublicId?: string;
}
