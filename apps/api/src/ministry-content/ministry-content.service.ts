import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../auth/authenticated.guard';
import type { CreatePublicityFlyerDto } from './dto/create-publicity-flyer.dto';
import type { CreateSongListDto } from './dto/create-song-list.dto';
import { MediaService } from '../media/media.service';
import { MinistryContentRepository } from './ministry-content.repository';
import type { MinistryContentAction } from './dto/update-content-status.dto';
import type { AdminPrincipal } from '../auth/admin.guard';

@Injectable()
export class MinistryContentService {
  constructor(
    private readonly repository: MinistryContentRepository,
    private readonly media: MediaService,
  ) {}

  async overview(user: AuthenticatedPrincipal) {
    const [access, items] = await Promise.all([
      this.repository.getAccess(user.id, user.churchId),
      this.repository.list(user.id, user.churchId),
    ]);
    return { ...access, items };
  }

  adminOverview(admin: AdminPrincipal) {
    return this.repository.listAll(admin.churchId);
  }

  async createFlyer(
    body: CreatePublicityFlyerDto,
    user: AuthenticatedPrincipal,
  ) {
    const access = await this.repository.getAccess(user.id, user.churchId);
    if (!access.canSubmitFlyer)
      throw new ForbiddenException(
        'Only an active Publicity department leader can send flyers.',
      );
    if (!access.mediaDepartment)
      throw new BadRequestException(
        'Create an active Media department before sending a flyer.',
      );
    await this.media.assertUsable(
      { url: body.cloudinaryUrl, key: body.cloudinaryPublicId },
      { url: null, key: null },
      {
        churchId: user.churchId,
        purpose: 'PUBLICITY_FLYER',
        userId: user.id,
      },
    );
    return this.repository.createFlyer({
      ...body,
      churchId: user.churchId,
      senderUserId: user.id,
      targetDepartmentId: access.mediaDepartment.id,
    });
  }

  async createSongList(body: CreateSongListDto, user: AuthenticatedPrincipal) {
    const access = await this.repository.getAccess(user.id, user.churchId);
    if (!access.canSubmitSongList)
      throw new ForbiddenException(
        'Only an active Choir department leader can publish song lists.',
      );
    if (!access.choirDepartment || !access.mediaDepartment)
      throw new BadRequestException(
        'Active Choir and Media departments are required before publishing a song list.',
      );
    return this.repository.createSongList({
      ...body,
      churchId: user.churchId,
      senderUserId: user.id,
      choirDepartmentId: access.choirDepartment.id,
      mediaDepartmentId: access.mediaDepartment.id,
    });
  }

  async updateStatus(
    contentId: string,
    action: MinistryContentAction,
    user: AuthenticatedPrincipal,
  ) {
    const access = await this.repository.getAccess(user.id, user.churchId);
    if (
      !access.canManageMediaWork &&
      !user.roles.some((role) => role === 'ADMIN' || role === 'SUPER_ADMIN')
    )
      throw new ForbiddenException(
        'Only active Media members can update ministry work.',
      );
    return this.repository.updateStatus({
      contentId,
      churchId: user.churchId,
      actorUserId: user.id,
      action,
    });
  }
}
