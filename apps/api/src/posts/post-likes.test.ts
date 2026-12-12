import { describe, expect, it, vi } from 'vitest';
import { PostsService } from './posts.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';

describe('post like directory', () => {
  it('never queries identities when the parent post is not visible', async () => {
    const repository = {
      findVisiblePostByPublicId: vi.fn(async () => null),
      listPostLikes: vi.fn(),
    };
    const service = Object.create(PostsService.prototype) as PostsService;
    Object.assign(service, { posts: repository });
    expect(await service.getLikes({ userId: 'viewer' } as ViewerScope, 'post', 20)).toBeNull();
    expect(repository.listPostLikes).not.toHaveBeenCalled();
  });
  it('returns only public identity fields, masks hidden surnames and bounds the page', async () => {
    const repository = {
      findVisiblePostByPublicId: vi.fn(async () => ({})),
      listPostLikes: vi.fn(async () => [
        {
          userId: 'private-id',
          username: 'ada',
          cursor: 'ada',
          firstName: 'Ada',
          lastName: 'PrivateSurname',
          hideLastName: true,
          avatarKey: null,
        },
        {
          userId: 'other-id',
          username: 'deniz',
          cursor: 'deniz',
          firstName: 'Deniz',
          lastName: 'Surname',
          hideLastName: false,
          avatarKey: null,
        },
      ]),
    };
    const service = Object.create(PostsService.prototype) as PostsService;
    Object.assign(service, { posts: repository });
    const result = await service.getLikes({ userId: 'viewer' } as ViewerScope, 'post', 1);
    expect(result).toEqual({
      users: [{ username: 'ada', displayName: 'Ada', avatarUrl: null }],
      nextCursor: 'ada',
    });
    expect(repository.listPostLikes).toHaveBeenCalledWith(
      { userId: 'viewer' },
      'post',
      2,
      undefined,
    );
  });
});
