import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser } from '../auth/authenticated-user.decorator';
import {
  AuthenticatedGuard,
  type AuthenticatedPrincipal,
} from '../auth/authenticated.guard';
import { RATE_LIMITS } from '../common/security/rate-limits';
import { BirthdaysService } from './birthdays.service';
import { CreateBirthdayWishDto } from './dto/create-birthday-wish.dto';
import { ListBirthdaysDto } from './dto/list-birthdays.dto';

@Controller('birthdays')
@UseGuards(AuthenticatedGuard)
export class BirthdaysController {
  constructor(private readonly service: BirthdaysService) {}

  @Get()
  async list(
    @Query() query: ListBirthdaysDto,
    @AuthenticatedUser() user: AuthenticatedPrincipal,
  ) {
    return {
      success: true,
      message: 'Birthdays retrieved.',
      data: await this.service.list(query.month, user),
    };
  }

  @Post('wishes')
  @Throttle({ default: RATE_LIMITS.birthdayWish })
  async sendWish(
    @Body() body: CreateBirthdayWishDto,
    @AuthenticatedUser() user: AuthenticatedPrincipal,
  ) {
    return {
      success: true,
      message: 'Your birthday wish has been sent.',
      data: await this.service.sendWish(body, user),
    };
  }
}
