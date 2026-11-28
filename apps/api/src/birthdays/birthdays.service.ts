import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../auth/authenticated.guard';
import { celebrationDate, churchClock } from './birthday-dates';
import {
  BirthdaysRepository,
  type BirthdayScope,
} from './birthdays.repository';
import type { CreateBirthdayWishDto } from './dto/create-birthday-wish.dto';

@Injectable()
export class BirthdaysService {
  constructor(private readonly repository: BirthdaysRepository) {}

  /** Pastors see the whole church; department leaders see their teams. */
  private scope(user: AuthenticatedPrincipal, today: string): BirthdayScope {
    if (user.roles.includes('PASTOR')) return { kind: 'CHURCH' };
    if (user.roles.includes('DEPARTMENT_LEADER'))
      return { kind: 'TEAM', leaderUserId: user.id, today };
    throw new ForbiddenException(
      'A pastor or department leader role is required to view birthdays.',
    );
  }

  private async today(churchId: string) {
    const timeZone = await this.repository.churchTimeZone(churchId);
    return churchClock(new Date(), timeZone);
  }

  async list(month: string | undefined, user: AuthenticatedPrincipal) {
    const clock = await this.today(user.churchId);
    const scope = this.scope(user, clock.date);
    const selected = month ?? clock.month;
    const year = Number(selected.slice(0, 4));
    const monthNumber = Number(selected.slice(5, 7));

    const people = await this.repository.celebrantsInMonth(
      user.churchId,
      monthNumber,
      scope,
    );
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const wishes = await this.repository.wishesSentBy(
      user.id,
      `${selected}-01`,
      `${selected}-${String(lastDay).padStart(2, '0')}`,
    );
    const wishedAt = new Map(
      wishes.map((wish) => [
        `${wish.celebrantMemberId}:${wish.celebrationDate}`,
        wish.createdAt,
      ]),
    );

    return {
      month: selected,
      today: clock.date,
      scope: scope.kind,
      // Only day and month leave the API: never the birth year or age.
      celebrants: people.map((person) => {
        const date = celebrationDate(person.dateOfBirth, year);
        return {
          memberId: person.memberId,
          firstName: person.firstName,
          lastName: person.lastName,
          otherNames: person.otherNames,
          profilePhotoUrl: person.profilePhotoUrl,
          celebrationDate: date,
          isToday: date === clock.date,
          isSelf: person.userId === user.id,
          wishSentAt: wishedAt.get(`${person.memberId}:${date}`) ?? null,
        };
      }),
    };
  }

  async sendWish(body: CreateBirthdayWishDto, user: AuthenticatedPrincipal) {
    const clock = await this.today(user.churchId);
    const scope = this.scope(user, clock.date);
    const celebrant = await this.repository.findCelebrant(
      user.churchId,
      body.memberId,
      scope,
    );
    if (!celebrant)
      throw new NotFoundException(
        scope.kind === 'TEAM'
          ? 'You can only send wishes to members of the departments you lead.'
          : 'This member was not found.',
      );
    if (celebrant.userId === user.id)
      throw new BadRequestException(
        'You cannot send a birthday wish to yourself.',
      );
    const date = celebrationDate(
      celebrant.dateOfBirth,
      Number(clock.date.slice(0, 4)),
    );
    if (date !== clock.date)
      throw new BadRequestException(
        `Birthday wishes can only be sent on ${celebrant.firstName}'s birthday.`,
      );

    const senderName =
      (await this.repository.senderName(user.id)) ?? 'your church leadership';
    const wish = await this.repository.createWish({
      churchId: user.churchId,
      senderUserId: user.id,
      senderName,
      celebrantMemberId: celebrant.memberId,
      celebrantUserId: celebrant.userId,
      celebrationDate: date,
      message: body.message,
    });
    if (!wish)
      throw new ConflictException(
        `You have already sent ${celebrant.firstName} a birthday wish today.`,
      );
    return { id: wish.id, sentAt: wish.createdAt };
  }
}
