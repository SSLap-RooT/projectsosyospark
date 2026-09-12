import { describe, expect, it } from 'vitest';
import {
  canAccessGroupManagement,
  canBanMember,
  canChangeMemberRole,
  canEditGroup,
  canManageMembers,
  canModeratePosts,
  canRemoveMember,
} from './group-policy.js';

describe('group policy', () => {
  it('lets owner and admin edit and manage members', () => {
    expect(canEditGroup({ viewerUserId: 'a', membershipRole: 'owner' })).toBe(true);
    expect(canEditGroup({ viewerUserId: 'a', membershipRole: 'admin' })).toBe(true);
    expect(canEditGroup({ viewerUserId: 'a', membershipRole: 'moderator' })).toBe(false);
    expect(canManageMembers({ viewerUserId: 'a', membershipRole: 'moderator' })).toBe(false);
    expect(canManageMembers({ viewerUserId: 'a', membershipRole: 'member' })).toBe(false);
  });

  it('lets moderators access management and moderate content only', () => {
    const moderator = { viewerUserId: 'm', membershipRole: 'moderator' as const };
    expect(canAccessGroupManagement(moderator)).toBe(true);
    expect(canModeratePosts(moderator)).toBe(true);
    expect(canEditGroup(moderator)).toBe(false);
    expect(canBanMember({ actorRole: 'moderator', targetRole: 'member', isSelf: false })).toBe(
      false,
    );
  });

  it('forbids member and non-member management', () => {
    expect(canAccessGroupManagement({ viewerUserId: 'x', membershipRole: 'member' })).toBe(false);
    expect(canAccessGroupManagement({ viewerUserId: 'x', membershipRole: null })).toBe(false);
  });

  it('never allows banning owners or self', () => {
    expect(canBanMember({ actorRole: 'owner', targetRole: 'owner', isSelf: false })).toBe(false);
    expect(canBanMember({ actorRole: 'owner', targetRole: 'member', isSelf: true })).toBe(false);
    expect(canBanMember({ actorRole: 'admin', targetRole: 'owner', isSelf: false })).toBe(false);
    expect(canBanMember({ actorRole: 'owner', targetRole: 'member', isSelf: false })).toBe(true);
    expect(canBanMember({ actorRole: 'admin', targetRole: 'moderator', isSelf: false })).toBe(true);
  });

  it('keeps last-owner demote/remove decisions at the repository while policy blocks admin vs owner', () => {
    expect(
      canChangeMemberRole({ actorRole: 'admin', targetRole: 'owner', nextRole: 'member' }),
    ).toBe(false);
    expect(canRemoveMember({ actorRole: 'admin', targetRole: 'owner' })).toBe(false);
    expect(
      canChangeMemberRole({ actorRole: 'owner', targetRole: 'admin', nextRole: 'member' }),
    ).toBe(true);
  });
});
