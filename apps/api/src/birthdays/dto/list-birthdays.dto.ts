import { IsOptional, Matches } from 'class-validator';

export class ListBirthdaysDto {
  /** Calendar month as YYYY-MM. Defaults to the current church month. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Use a month like 2026-11.' })
  month?: string;
}
