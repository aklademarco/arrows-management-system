import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../auth/authenticated.guard';
import type { BirthdaysRepository } from './birthdays.repository';
import { BirthdaysService } from './birthdays.service';

const pastor: AuthenticatedPrincipal = {
  id: 'pastor-user',
  churchId: 'church-id',
  email: 'pastor@example.test',
  roles: ['MEMBER', 'PASTOR'],
};
const leader: AuthenticatedPrincipal = {
  ...pastor,
  id: 'leader-user',
  roles: ['MEMBER', 'DEPARTMENT_LEADER'],
};
const member: AuthenticatedPrincipal = { ...pastor, roles: ['MEMBER'] };

const ama = {
  memberId: 'ama-member',
  userId: 'ama-user',
  firstName: 'Ama',
  lastName: 'Mensah',
  otherNames: null,
  profilePhotoUrl: null,
  dateOfBirth: '1990-11-28',
};

function setup(
  overrides: Partial<Record<keyof BirthdaysRepository, jest.Mock>> = {},
) {
  const repository = {
    churchTimeZone: jest.fn().mockResolvedValue('Africa/Accra'),
    celebrantsInMonth: jest.fn().mockResolvedValue([ama]),
    wishesSentBy: jest.fn().mockResolvedValue([]),
    findCelebrant: jest.fn().mockResolvedValue(ama),
    senderName: jest.fn().mockResolvedValue('Kofi Boateng'),
    createWish: jest
      .fn()
      .mockResolvedValue({ id: 'wish-id', createdAt: new Date() }),
    ...overrides,
  };
  return {
    repository,
    service: new BirthdaysService(repository as unknown as BirthdaysRepository),
  };
}

describe('BirthdaysService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-28T10:00:00Z') });
  });
  afterEach(() => jest.useRealTimers());

  it('gives pastors the whole church and never returns the birth year', async () => {
    const { service, repository } = setup();
    const result = await service.list(undefined, pastor);

    expect(repository.celebrantsInMonth).toHaveBeenCalledWith('church-id', 11, {
      kind: 'CHURCH',
    });
    expect(result).toMatchObject({
      month: '2026-11',
      today: '2026-11-28',
      scope: 'CHURCH',
    });
    expect(result.celebrants[0]).toMatchObject({
      memberId: 'ama-member',
      celebrationDate: '2026-11-28',
      isToday: true,
      wishSentAt: null,
    });
    expect(JSON.stringify(result)).not.toContain('1990');
  });

  it('limits department leaders to the teams they lead', async () => {
    const { service, repository } = setup();
    const result = await service.list('2026-02', leader);

    expect(repository.celebrantsInMonth).toHaveBeenCalledWith('church-id', 2, {
      kind: 'TEAM',
      leaderUserId: 'leader-user',
      today: '2026-11-28',
    });
    expect(repository.wishesSentBy).toHaveBeenCalledWith(
      'leader-user',
      '2026-02-01',
      '2026-02-28',
    );
    expect(result.scope).toBe('TEAM');
  });

  it('marks celebrants already wished by the viewer', async () => {
    const sentAt = new Date('2026-11-28T08:00:00Z');
    const { service } = setup({
      wishesSentBy: jest.fn().mockResolvedValue([
        {
          celebrantMemberId: 'ama-member',
          celebrationDate: '2026-11-28',
          createdAt: sentAt,
        },
      ]),
    });
    const result = await service.list(undefined, pastor);
    expect(result.celebrants[0].wishSentAt).toBe(sentAt);
  });

  it('refuses members without a leadership role', async () => {
    const { service } = setup();
    await expect(service.list(undefined, member)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.sendWish({ memberId: 'ama-member', message: 'Hi' }, member),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('sends a wish on the birthday', async () => {
    const { service, repository } = setup();
    await service.sendWish(
      { memberId: 'ama-member', message: 'Happy birthday!' },
      leader,
    );
    expect(repository.findCelebrant).toHaveBeenCalledWith(
      'church-id',
      'ama-member',
      { kind: 'TEAM', leaderUserId: 'leader-user', today: '2026-11-28' },
    );
    expect(repository.createWish).toHaveBeenCalledWith({
      churchId: 'church-id',
      senderUserId: 'leader-user',
      senderName: 'Kofi Boateng',
      celebrantMemberId: 'ama-member',
      celebrantUserId: 'ama-user',
      celebrationDate: '2026-11-28',
      message: 'Happy birthday!',
    });
  });

  it('rejects wishes outside the birthday, to oneself, out of scope, or twice', async () => {
    await expect(
      setup({
        findCelebrant: jest
          .fn()
          .mockResolvedValue({ ...ama, dateOfBirth: '1990-11-29' }),
      }).service.sendWish({ memberId: 'ama-member', message: 'Hi' }, pastor),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      setup({
        findCelebrant: jest
          .fn()
          .mockResolvedValue({ ...ama, userId: 'pastor-user' }),
      }).service.sendWish({ memberId: 'ama-member', message: 'Hi' }, pastor),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      setup({
        findCelebrant: jest.fn().mockResolvedValue(null),
      }).service.sendWish({ memberId: 'ama-member', message: 'Hi' }, leader),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      setup({
        createWish: jest.fn().mockResolvedValue(null),
      }).service.sendWish({ memberId: 'ama-member', message: 'Hi' }, pastor),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
