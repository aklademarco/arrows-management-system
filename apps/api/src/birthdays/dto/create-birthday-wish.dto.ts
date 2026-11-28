import { Transform } from 'class-transformer';
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

function trim({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateBirthdayWishDto {
  @IsUUID()
  memberId!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Write a birthday message before sending.' })
  @MaxLength(500, {
    message: 'Keep the birthday message under 500 characters.',
  })
  message!: string;
}
