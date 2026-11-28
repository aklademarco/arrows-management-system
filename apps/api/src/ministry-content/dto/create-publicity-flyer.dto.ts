import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePublicityFlyerDto {
  @IsString() @MinLength(1) @MaxLength(180) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) instructions?: string;
  @IsOptional() @IsUUID() eventId?: string;
  @IsOptional() @IsDateString() deadlineAt?: string;
  // Historical name: now an ACMS media URL, checked by MediaService.
  @IsString() @MaxLength(1000) cloudinaryUrl!: string;
  @IsString() @MinLength(1) @MaxLength(255) cloudinaryPublicId!: string;
  @IsString() @MinLength(1) @MaxLength(255) fileName!: string;
  @IsIn(['image/jpeg', 'image/png', 'image/webp']) mimeType!: string;
}
