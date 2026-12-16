import { PROFILE_IMAGE_MAX_BYTES } from '@sosyospark/contracts';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  BanGroupMemberRequest,
  AdminGroupUpdate,
  AdminGroupsQuery,
  CreateGroupRequest,
  CreateGroupPostRequest,
  CreateGroupCategoryRequest,
  Group,
  GroupBan,
  GroupDecisionRequest,
  GroupManagedComment,
  GroupManagedEvent,
  GroupMember,
  GroupMemberFilter,
  GroupModerationReasonRequest,
  UpdateGroupCategoryRequest,
  UpdateGroupMemberRoleRequest,
  UpdateGroupRequest,
} from '@sosyospark/contracts';
import { slugifyLocationName } from '@sosyospark/database';
import { avatarUrl } from '../auth/avatar-url.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { PostsService } from '../posts/posts.service.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import { PremiumService } from '../premium/premium.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { SocialRepository } from '../social/social.repository.js';
import { BadgesService } from '../badges/badges.service.js';
import {
  canAccessGroupManagement,
  canAdminModerateGroup,
  canBanMember,
  canChangeMemberRole,
  canEditGroup,
  canManageMembers,
  canModeratePosts,
  canRemoveMember,
  canSubmitGroup,
} from './group-policy.js';
import { GroupsRepository, type GroupMemberRow, type GroupRow } from './groups.repository.js';

const GROUP_IMAGE_MAX_BYTES = PROFILE_IMAGE_MAX_BYTES;

@Injectable()
export class GroupsService {
  constructor(
    @Inject(GroupsRepository) private readonly groups: GroupsRepository,
    @Inject(PostsService) private readonly posts: PostsService,
    @Inject(PremiumService) private readonly premium: PremiumService,
    @Inject(ModerationService) private readonly platformModeration: ModerationService,
    @Inject(SocialRepository) private readonly social: SocialRepository,
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
  ) {}

  async categories() {
    return { categories: await this.groups.categories() };
  }

  async adminCategories(scope: ViewerScope) {
    this.assertPlatformAdmin(scope);
    return { categories: await this.groups.listAllCategories() };
  }

  async createCategory(scope: ViewerScope, input: CreateGroupCategoryRequest) {
    this.assertPlatformAdmin(scope);
    const position = input.position ?? (await this.groups.nextCategoryPosition());
    const slug = await this.groups.createCategory({
      slug: input.slug,
      nameKey: input.nameKey,
      position,
      now: new Date(),
    });
    if (!slug) {
      throw groupError('GROUP_CATEGORY_EXISTS', HttpStatus.CONFLICT, 'Group category exists');
    }
    return this.adminCategories(scope);
  }

  async updateCategory(scope: ViewerScope, slug: string, input: UpdateGroupCategoryRequest) {
    this.assertPlatformAdmin(scope);
    const updated = await this.groups.updateCategory(slug, input, new Date());
    if (!updated) throw groupNotFound();
    return this.adminCategories(scope);
  }

  private assertPlatformAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') {
      throw groupError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Admin required');
    }
  }

  async create(scope: ViewerScope, input: CreateGroupRequest): Promise<Group> {
    await this.platformModeration.assertMutationAllowed(scope.userId, 'group_creation');
    await this.premium.assertCanCreateGroup(scope.userId);
    const publicId = await this.groups.createGroup({
      scope,
      name: input.name.trim(),
      description: input.description.trim(),
      ...(input.categorySlug ? { categorySlug: input.categorySlug } : {}),
      interestCategoryPublicId: input.interestCategoryPublicId,
      interestPublicIds: input.interestPublicIds,
      groupScope: input.scope,
      slug: `${slugifyLocationName(input.name)}-${randomUUID().slice(0, 8)}`,
      now: new Date(),
    });
    if (!publicId) {
      throw groupError(
        'GROUP_CATEGORY_NOT_FOUND',
        HttpStatus.BAD_REQUEST,
        'Group category not found',
      );
    }
    const group = await this.groups.findByPublicIdForAdmin(publicId, scope.userId);
    if (!group) throw new Error('Created group not found');
    await this.badges.evaluateAfterGroupChange(scope.userId);
    return toGroup(group, scope.userId);
  }

  async list(
    scope: ViewerScope,
    limit: number,
    cursor?: string,
    category?: string,
    recommended?: boolean,
    q?: string,
  ) {
    const listParams: {
      limit: number;
      cursor?: string;
      category?: string;
      recommended?: boolean;
      q?: string;
    } = { limit: limit + 1 };
    if (q) listParams.q = q;
    if (cursor) listParams.cursor = cursor;
    if (category) listParams.category = category;
    if (recommended) listParams.recommended = true;
    const rows = await this.groups.listVisible(scope, listParams);
    const page = rows.slice(0, limit);
    return {
      groups: await this.withFriendsInGroup(
        scope.userId,
        page.map((row) => toGroup(row, scope.userId)),
      ),
      nextCursor: rows.length > limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async getVisibleByPublicIds(scope: ViewerScope, publicIds: readonly string[]): Promise<Group[]> {
    const rows = await this.groups.findVisibleByPublicIds(scope, publicIds);
    return this.withFriendsInGroup(
      scope.userId,
      rows.map((row) => toGroup(row, scope.userId)),
    );
  }

  async mine(userId: string, limit: number, cursor?: string) {
    const rows = await this.groups.listMine(userId, limit + 1, cursor);
    const page = rows.slice(0, limit);
    return {
      groups: await this.withFriendsInGroup(
        userId,
        page.map((row) => toGroup(row, userId)),
      ),
      nextCursor: rows.length > limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async pending(scope: ViewerScope, limit: number, cursor?: string) {
    this.assertPlatformAdmin(scope);
    const rows = await this.groups.listPendingForAdmin(scope, limit + 1, cursor);
    const page = rows.slice(0, limit);
    return {
      groups: page.map((row) => toGroup(row, scope.userId)),
      nextCursor: rows.length > limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async adminList(scope: ViewerScope, query: AdminGroupsQuery) {
    this.assertPlatformAdmin(scope);
    const rows = await this.groups.listForAdmin(scope, query);
    const page = rows.slice(0, query.limit);
    return {
      groups: page.map((row) => toGroup(row, scope.userId)),
      nextCursor: rows.length > query.limit ? page.at(-1)!.publicId : null,
    };
  }

  private async requireAdminGroup(scope: ViewerScope, publicId: string) {
    this.assertPlatformAdmin(scope);
    const group = await this.groups.findByPublicIdForAdmin(publicId, scope.userId);
    if (!group) throw groupNotFound();
    if (!canAdminModerateGroup(scope, group))
      throw groupError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Outside admin scope');
    return group;
  }

  async adminGet(scope: ViewerScope, publicId: string) {
    return toGroup(await this.requireAdminGroup(scope, publicId), scope.userId);
  }

  async adminUpdate(scope: ViewerScope, publicId: string, input: AdminGroupUpdate) {
    await this.requireAdminGroup(scope, publicId);
    await this.groups.adminUpdate(scope, publicId, input);
    return this.adminGet(scope, publicId);
  }

  async adminRemove(scope: ViewerScope, publicId: string, reason: string) {
    const group = await this.requireAdminGroup(scope, publicId);
    await this.groups.transitionGroup({
      groupId: group.id,
      actorUserId: scope.userId,
      toStatus: 'archived',
      reason,
      now: new Date(),
      adminScope: scope,
    });
    return this.adminGet(scope, publicId);
  }

  async adminReactivate(scope: ViewerScope, publicId: string, reason: string) {
    const group = await this.requireAdminGroup(scope, publicId);
    await this.groups.transitionGroup({
      groupId: group.id,
      actorUserId: scope.userId,
      toStatus: 'active',
      reason,
      now: new Date(),
      adminScope: scope,
      adminAction: 'reactivate',
    });
    return this.adminGet(scope, publicId);
  }

  async get(scope: ViewerScope, slug: string): Promise<Group | null> {
    const row = await this.groups.findBySlugForViewer(scope, slug, true);
    if (!row) return null;
    const [group] = await this.withFriendsInGroup(scope.userId, [toGroup(row, scope.userId)]);
    if (!group) return null;
    const spokespersons = await this.groups.listSpokespersons(row.id);
    return { ...group, spokespersons };
  }

  async update(scope: ViewerScope, slug: string, input: UpdateGroupRequest): Promise<Group | null> {
    const current = await this.requireGroup(scope, slug, true);
    if (!canEditGroup({ viewerUserId: scope.userId, membershipRole: activeRole(current) })) {
      throw groupNotFound();
    }
    const values: Partial<{
      name: string;
      description: string;
      categorySlug: string;
      scope: 'province' | 'district';
      interestCategoryPublicId: string;
      interestPublicIds: string[];
    }> = {};
    if (input.name !== undefined) values.name = input.name;
    if (input.description !== undefined) values.description = input.description;
    if (input.categorySlug !== undefined) values.categorySlug = input.categorySlug;
    if (input.scope !== undefined) values.scope = input.scope;
    if (input.interestCategoryPublicId !== undefined)
      values.interestCategoryPublicId = input.interestCategoryPublicId;
    if (input.interestPublicIds !== undefined) values.interestPublicIds = input.interestPublicIds;
    const publicId = await this.groups.updateGroup(slug, values, scope, new Date());
    if (!publicId) {
      throw groupError(
        'GROUP_CATEGORY_NOT_FOUND',
        HttpStatus.BAD_REQUEST,
        'Group category not found',
      );
    }
    await this.groups.recordModerationAction({
      groupId: current.id,
      actorUserId: scope.userId,
      action: 'update_group',
      targetType: 'group',
      targetRef: slug,
      metadata: values,
    });
    const updated = await this.groups.findByPublicIdForAdmin(publicId, scope.userId);
    return updated ? toGroup(updated, scope.userId) : null;
  }

  async submit(scope: ViewerScope, slug: string): Promise<Group> {
    const group = await this.requireGroup(scope, slug, true);
    if (!canSubmitGroup({ viewerUserId: scope.userId, membershipRole: activeRole(group) }, group)) {
      throw groupNotFound();
    }
    await this.groups.transitionGroup({
      groupId: group.id,
      actorUserId: scope.userId,
      toStatus: 'pending_approval',
      now: new Date(),
    });
    const updated = await this.groups.findByPublicIdForAdmin(group.publicId, scope.userId);
    if (!updated) throw groupNotFound();
    return toGroup(updated, scope.userId);
  }

  async adminDecision(
    scope: ViewerScope,
    publicId: string,
    action: 'approve' | 'reject' | 'request-changes',
    input: GroupDecisionRequest,
  ): Promise<Group> {
    const group = await this.requireAdminGroup(scope, publicId);
    if (group.status !== 'pending_approval') {
      throw groupNotFound();
    }
    if (action !== 'approve' && !input.reason?.trim()) {
      throw new HttpException({ code: 'GROUP_DECISION_REASON_REQUIRED' }, HttpStatus.BAD_REQUEST);
    }
    const toStatus =
      action === 'approve' ? 'active' : action === 'reject' ? 'rejected' : 'changes_requested';
    const transition: {
      groupId: string;
      actorUserId: string;
      toStatus: 'active' | 'rejected' | 'changes_requested';
      reason?: string;
      now: Date;
      adminScope: ViewerScope;
    } = {
      groupId: group.id,
      actorUserId: scope.userId,
      toStatus,
      now: new Date(),
      adminScope: scope,
    };
    if (input.reason) transition.reason = input.reason;
    await this.groups.transitionGroup(transition);
    const updated = await this.groups.findByPublicIdForAdmin(publicId, scope.userId);
    if (!updated) throw groupNotFound();
    return toGroup(updated, scope.userId);
  }

  async join(scope: ViewerScope, slug: string): Promise<Group> {
    const ok = await this.groups.join(slug, scope, new Date());
    if (ok === 'banned') {
      throw groupError(
        'GROUP_MEMBER_BANNED',
        HttpStatus.FORBIDDEN,
        'You are banned from this group',
      );
    }
    if (!ok) throw groupNotFound();
    await this.badges.evaluateAfterGroupChange(scope.userId);
    return this.mustGet(scope, slug);
  }

  async leave(scope: ViewerScope, slug: string): Promise<void> {
    const ok = await this.groups.leave(slug, scope.userId, new Date());
    if (!ok) {
      throw groupError(
        'GROUP_LAST_OWNER',
        HttpStatus.CONFLICT,
        'Last owner cannot leave the group',
      );
    }
  }

  async members(
    scope: ViewerScope,
    slug: string,
    limit: number,
    cursor?: string,
    filter?: GroupMemberFilter,
    q?: string,
  ) {
    const group = await this.requireGroup(scope, slug, true);
    const viewerIsActiveMember = Boolean(group.viewerRole && group.viewerStatus === 'active');
    if (group.viewerStatus === 'banned' || (filter === 'banned' && !viewerIsActiveMember)) {
      throw groupNotFound();
    }
    const rows = await this.groups.members(slug, limit + 1, cursor, filter ?? 'all', q);
    const page = rows.slice(0, limit);
    return {
      members: page.map(toMember),
      nextCursor: rows.length > limit ? (page.at(-1)?.username ?? null) : null,
    };
  }

  async changeRole(
    scope: ViewerScope,
    slug: string,
    username: string,
    input: UpdateGroupMemberRoleRequest,
  ): Promise<Group> {
    const group = await this.requireGroup(scope, slug, true);
    if (!canManageMembers({ viewerUserId: scope.userId, membershipRole: activeRole(group) })) {
      throw groupNotFound();
    }
    const members = await this.groups.members(slug, 100);
    const target = members.find(
      (member) => member.username.toLowerCase() === username.toLowerCase(),
    );
    if (
      !target ||
      !canChangeMemberRole({
        actorRole: activeRole(group),
        targetRole: target.role,
        nextRole: input.role,
      })
    ) {
      throw groupNotFound();
    }
    const changed = await this.groups.setMemberRole(slug, username, input.role, new Date());
    if (!changed) throw groupNotFound();
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'change_role',
      targetType: 'member',
      targetRef: username,
      metadata: { role: input.role },
    });
    return this.mustGet(scope, slug);
  }

  async removeMember(scope: ViewerScope, slug: string, username: string): Promise<void> {
    const group = await this.requireGroup(scope, slug, true);
    if (!canManageMembers({ viewerUserId: scope.userId, membershipRole: activeRole(group) })) {
      throw groupNotFound();
    }
    const members = await this.groups.members(slug, 100);
    const target = members.find(
      (member) => member.username.toLowerCase() === username.toLowerCase(),
    );
    if (!target || !canRemoveMember({ actorRole: group.viewerRole, targetRole: target.role })) {
      throw groupNotFound();
    }
    const ok = await this.groups.removeMember(slug, username, new Date());
    if (!ok) throw groupNotFound();
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'remove_member',
      targetType: 'member',
      targetRef: username,
    });
  }

  async postsForGroup(scope: ViewerScope, slug: string, limit: number, cursor?: string) {
    const group = await this.requireGroup(scope, slug, true);
    if (group.status !== 'active') {
      return { posts: [], nextCursor: null };
    }
    return this.posts.getGroupFeed(scope, group.id, limit, cursor);
  }

  async createPost(scope: ViewerScope, slug: string, input: CreateGroupPostRequest) {
    const group = await this.requireGroup(scope, slug, false);
    if (group.status !== 'active') throw groupNotFound();
    if (group.viewerStatus === 'banned') {
      throw groupError(
        'GROUP_MEMBER_BANNED',
        HttpStatus.FORBIDDEN,
        'You are banned from this group',
      );
    }
    const role = await this.groups.activeMembership(group.id, scope.userId);
    if (!role) throw groupNotFound();
    const post = await this.posts.createGroupPost(scope, group.id, input);
    await this.groups.incrementPostCount(group.id, new Date());
    return post;
  }

  async hidePost(
    scope: ViewerScope,
    slug: string,
    publicId: string,
    input: GroupModerationReasonRequest = {},
  ): Promise<void> {
    const group = await this.requireActiveManager(scope, slug, 'moderate');
    const hidden = await this.posts.hideGroupPost(group.id, publicId);
    if (!hidden) throw groupNotFound();
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'hide_post',
      targetType: 'post',
      targetRef: publicId,
      reason: input.reason ?? null,
    });
  }

  async banMember(
    scope: ViewerScope,
    slug: string,
    username: string,
    input: BanGroupMemberRequest,
  ): Promise<void> {
    const group = await this.requireActiveManager(scope, slug, 'members');
    const members = await this.groups.members(slug, 100);
    const target = members.find(
      (member) => member.username.toLowerCase() === username.toLowerCase(),
    );
    if (
      !target ||
      !canBanMember({
        actorRole: activeRole(group),
        targetRole: target.role,
        isSelf: target.userId === scope.userId,
      })
    ) {
      throw groupNotFound();
    }
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      throw groupError(
        'GROUP_BAN_INVALID_EXPIRY',
        HttpStatus.BAD_REQUEST,
        'Ban expiry must be in the future',
      );
    }
    const result = await this.groups.banMember({
      slug,
      username,
      actorUserId: scope.userId,
      reason: input.reason ?? null,
      expiresAt,
      now: new Date(),
    });
    if (result === 'owner' || !result) throw groupNotFound();
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'ban_member',
      targetType: 'member',
      targetRef: username,
      reason: input.reason ?? null,
    });
  }

  async unbanMember(scope: ViewerScope, slug: string, username: string): Promise<void> {
    const group = await this.requireActiveManager(scope, slug, 'members');
    const ok = await this.groups.unbanMember({
      slug,
      username,
      actorUserId: scope.userId,
      now: new Date(),
    });
    if (!ok) throw groupNotFound();
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'unban_member',
      targetType: 'member',
      targetRef: username,
    });
  }

  async bans(scope: ViewerScope, slug: string) {
    const group = await this.requireActiveManager(scope, slug, 'moderate');
    return { bans: (await this.groups.listBans(group.id)).map(toBan) };
  }

  async managedComments(scope: ViewerScope, slug: string, limit: number, cursor?: string) {
    const group = await this.requireActiveManager(scope, slug, 'moderate');
    const rows = await this.groups.listGroupComments(group.id, limit + 1, cursor);
    const page = rows.slice(0, limit);
    return {
      comments: page.map(toManagedComment),
      nextCursor: rows.length > limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async hideComment(
    scope: ViewerScope,
    slug: string,
    commentPublicId: string,
    input: GroupModerationReasonRequest = {},
  ): Promise<void> {
    const group = await this.requireActiveManager(scope, slug, 'moderate');
    const hidden = await this.groups.hideGroupComment(group.id, commentPublicId, new Date());
    if (!hidden) throw groupNotFound();
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'hide_comment',
      targetType: 'comment',
      targetRef: commentPublicId,
      reason: input.reason ?? null,
    });
  }

  async managedEvents(scope: ViewerScope, slug: string) {
    const group = await this.requireGroup(scope, slug, true);
    const includeUnpublished = canEditGroup({
      viewerUserId: scope.userId,
      membershipRole: activeRole(group),
    });
    if (!includeUnpublished && group.status !== 'active') {
      return { events: [] as GroupManagedEvent[] };
    }
    const rows = await this.groups.listGroupEvents(group.id, includeUnpublished);
    return { events: rows.map(toManagedEvent) };
  }

  async moderation(scope: ViewerScope, slug: string) {
    const group = await this.requireActiveManager(scope, slug, 'moderate');
    const [reports, bans, actions] = await Promise.all([
      this.groups.listGroupReports(group.id, group.publicId),
      this.groups.listBans(group.id),
      this.groups.listModerationActions(group.id),
    ]);
    return {
      reports: reports.map((row) => ({
        publicId: row.publicId,
        targetType: row.targetType,
        targetPublicId: row.targetPublicId,
        reasonCode: row.reasonCode,
        status: row.status,
        createdAt: iso(row.createdAt) ?? new Date(0).toISOString(),
      })),
      bans: bans.map(toBan),
      actions: actions.map((row) => ({
        action: row.action,
        actorUsername: row.actorUsername,
        targetType: row.targetType,
        targetRef: row.targetRef,
        reason: row.reason,
        createdAt: iso(row.createdAt) ?? new Date(0).toISOString(),
      })),
    };
  }

  async uploadAppearance(
    scope: ViewerScope,
    slug: string,
    kind: 'avatar' | 'cover',
    body: Buffer,
    contentType: string | undefined,
  ): Promise<Group> {
    const group = await this.requireActiveManager(scope, slug, 'edit');
    const declared = normalizeImageContentType(contentType);
    if (!declared) {
      throw groupError(
        'GROUP_IMAGE_UNSUPPORTED_TYPE',
        HttpStatus.BAD_REQUEST,
        'Unsupported image type',
      );
    }
    if (body.length === 0) {
      throw groupError('GROUP_IMAGE_EMPTY', HttpStatus.BAD_REQUEST, 'Image is empty');
    }
    if (body.length > GROUP_IMAGE_MAX_BYTES) {
      throw groupError('GROUP_IMAGE_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, 'Image is too large');
    }
    let optimized: Awaited<ReturnType<typeof createOptimizedPlatformImage>>;
    try {
      optimized = await createOptimizedPlatformImage(body, {
        maxEdge: kind === 'avatar' ? 512 : 1920,
      });
    } catch {
      throw groupError('GROUP_IMAGE_INVALID', HttpStatus.BAD_REQUEST, 'Invalid image');
    }
    if (optimized.source.mimeType !== declared) {
      throw groupError(
        'GROUP_IMAGE_CONTENT_TYPE_MISMATCH',
        HttpStatus.BAD_REQUEST,
        'Content type mismatch',
      );
    }
    const key = this.storage.createGroupImageKey(group.publicId, kind, 'webp');
    const previous = kind === 'avatar' ? group.avatarKey : group.coverKey;
    await this.storage.putObject({ key, body: optimized.webp, mimeType: 'image/webp' });
    await this.groups.updateAppearance(
      slug,
      kind === 'avatar' ? { avatarKey: key } : { coverKey: key },
      new Date(),
    );
    if (previous && previous !== key) {
      await this.storage.deleteObject(previous).catch(() => undefined);
    }
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'update_appearance',
      targetType: 'group',
      targetRef: kind,
    });
    return this.mustGet(scope, slug);
  }

  async clearAppearance(
    scope: ViewerScope,
    slug: string,
    kind: 'avatar' | 'cover',
  ): Promise<Group> {
    const group = await this.requireActiveManager(scope, slug, 'edit');
    const previous = kind === 'avatar' ? group.avatarKey : group.coverKey;
    await this.groups.updateAppearance(
      slug,
      kind === 'avatar' ? { avatarKey: null } : { coverKey: null },
      new Date(),
    );
    if (previous) {
      await this.storage.deleteObject(previous).catch(() => undefined);
    }
    await this.groups.recordModerationAction({
      groupId: group.id,
      actorUserId: scope.userId,
      action: 'clear_appearance',
      targetType: 'group',
      targetRef: kind,
    });
    return this.mustGet(scope, slug);
  }

  async appearanceContent(scope: ViewerScope, slug: string, kind: 'avatar' | 'cover') {
    const group = await this.requireGroup(scope, slug, true);
    const key = kind === 'avatar' ? group.avatarKey : group.coverKey;
    if (!key) {
      throw groupError('GROUP_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND, 'Image not found');
    }
    return this.storage.getObject(key);
  }

  private async withFriendsInGroup(userId: string, groups: Group[]): Promise<Group[]> {
    const counts = await this.social.friendsInGroupCounts(
      userId,
      groups.map((group) => group.publicId),
    );
    const byId = new Map(counts.map((row) => [row.publicId, Number(row.count)]));
    return groups.map((group) => ({
      ...group,
      friendsInGroupCount: byId.get(group.publicId) ?? 0,
    }));
  }

  private async mustGet(scope: ViewerScope, slug: string): Promise<Group> {
    const group = await this.get(scope, slug);
    if (!group) throw groupNotFound();
    return group;
  }

  private async requireActiveManager(
    scope: ViewerScope,
    slug: string,
    access: 'edit' | 'members' | 'moderate',
  ): Promise<GroupRow> {
    const group = await this.requireGroup(scope, slug, true);
    const subject = { viewerUserId: scope.userId, membershipRole: activeRole(group) };
    const allowed =
      access === 'edit'
        ? canEditGroup(subject)
        : access === 'members'
          ? canManageMembers(subject)
          : canModeratePosts(subject);
    if (!allowed) throw groupNotFound();
    return group;
  }

  private async requireGroup(
    scope: ViewerScope,
    slug: string,
    includeInactiveOwn: boolean,
  ): Promise<GroupRow> {
    const group = await this.groups.findBySlugForViewer(scope, slug, includeInactiveOwn);
    if (!group) throw groupNotFound();
    return group;
  }
}

function activeRole(row: GroupRow): GroupRow['viewerRole'] {
  return row.viewerStatus === 'active' ? row.viewerRole : null;
}

function toGroup(row: GroupRow, viewerUserId: string): Group {
  const subject = { viewerUserId, membershipRole: activeRole(row) };
  return {
    publicId: row.publicId,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: { slug: row.categorySlug, nameKey: row.categoryNameKey },
    interestCategoryPublicId: row.interestCategoryPublicId ?? null,
    interestReviewRequired: row.interestReviewRequired ?? true,
    interests: row.interests ?? [],
    scope: row.scope,
    status: row.status,
    provinceId: row.provinceId,
    districtId: row.districtId,
    memberCount: Number(row.memberCount),
    postCount: Number(row.postCount),
    avatarUrl: row.avatarKey ? `/api/v1/groups/${row.slug}/avatar` : null,
    coverUrl: row.coverKey ? `/api/v1/groups/${row.slug}/cover` : null,
    rejectionReason: row.rejectionReason,
    submittedAt: iso(row.submittedAt),
    approvedAt: iso(row.approvedAt),
    createdAt: iso(row.createdAt) ?? new Date(0).toISOString(),
    viewerMembership:
      row.viewerRole && row.viewerStatus
        ? { role: row.viewerRole, status: row.viewerStatus }
        : null,
    viewerCanEdit: canEditGroup(subject),
    viewerCanManage: canAccessGroupManagement(subject),
    viewerCanManageMembers: canManageMembers(subject),
    viewerCanModeratePosts: canModeratePosts(subject),
    viewerCanSubmit: canSubmitGroup(subject, row),
    friendsInGroupCount: 0,
    spokespersons: [],
  };
}

function toMember(row: GroupMemberRow): GroupMember {
  const displayName = row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`;
  return {
    username: row.username,
    displayName,
    avatarKey: row.avatarKey,
    avatarUrl: avatarUrl(row.userId, row.avatarKey),
    role: row.role,
    status: row.status,
    joinedAt: iso(row.joinedAt) ?? new Date(0).toISOString(),
  };
}

function toBan(row: {
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  userId: string;
  reason: string | null;
  bannedAt: Date | string;
  expiresAt: Date | string | null;
  bannedByUsername: string;
}): GroupBan {
  return {
    username: row.username,
    displayName: row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`,
    avatarUrl: avatarUrl(row.userId, row.avatarKey),
    reason: row.reason,
    bannedAt: iso(row.bannedAt) ?? new Date(0).toISOString(),
    expiresAt: iso(row.expiresAt),
    bannedByUsername: row.bannedByUsername,
  };
}

function toManagedComment(row: {
  publicId: string;
  postPublicId: string;
  body: string | null;
  authorUsername: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  createdAt: Date | string;
}): GroupManagedComment {
  return {
    publicId: row.publicId,
    postPublicId: row.postPublicId,
    body: row.body,
    authorUsername: row.authorUsername,
    authorDisplayName: row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`,
    createdAt: iso(row.createdAt) ?? new Date(0).toISOString(),
  };
}

function toManagedEvent(row: {
  publicId: string;
  slug: string;
  title: string;
  status: string;
  startsAt: Date | string;
  endsAt: Date | string;
}): GroupManagedEvent {
  return {
    publicId: row.publicId,
    slug: row.slug,
    title: row.title,
    status: row.status as GroupManagedEvent['status'],
    startsAt: iso(row.startsAt) ?? new Date(0).toISOString(),
    endsAt: iso(row.endsAt) ?? new Date(0).toISOString(),
  };
}

function normalizeImageContentType(
  contentType: string | undefined,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const normalized = contentType?.split(';')[0]?.trim().toLowerCase();
  if (normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp') {
    return normalized;
  }
  return null;
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function groupNotFound(): HttpException {
  return groupError('GROUP_NOT_FOUND', HttpStatus.NOT_FOUND, 'Group not found');
}

function groupError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
