import { describe, expect, it } from 'vitest';
import {
  createPostCommentRequestSchema,
  createPostRequestSchema,
  feedQuerySchema,
  postCommentsQuerySchema,
  POST_BODY_MAX_LENGTH,
  POST_COMMENT_BODY_MAX_LENGTH,
} from './posts.js';

describe('post contracts', () => {
  it('rejects client supplied geo identifiers', () => {
    const parsed = createPostRequestSchema.safeParse({
      scope: 'district',
      visibility: 'public',
      body: 'Hello',
      provinceId: 'c5442d12-1f45-4a07-bf57-9e106908ad75',
    });

    expect(parsed.success).toBe(false);
  });

  it('requires body or media and trims whitespace body', () => {
    expect(
      createPostRequestSchema.safeParse({
        scope: 'district',
        visibility: 'public',
        body: '   ',
        mediaTokens: [],
      }).success,
    ).toBe(false);

    const parsed = createPostRequestSchema.parse({
      scope: 'province',
      visibility: 'same_city',
      eventPublicId: '00000000-0000-4000-8000-000000000099',
      body: '  local note  ',
    });

    expect(parsed.body).toBe('local note');
  });

  it('bounds body length, media count and feed limit', () => {
    expect(
      createPostRequestSchema.safeParse({
        scope: 'district',
        visibility: 'public',
        body: 'x'.repeat(POST_BODY_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);

    expect(
      createPostRequestSchema.safeParse({
        scope: 'district',
        visibility: 'public',
        mediaTokens: [
          '00000000-0000-4000-8000-000000000001',
          '00000000-0000-4000-8000-000000000002',
          '00000000-0000-4000-8000-000000000003',
          '00000000-0000-4000-8000-000000000004',
          '00000000-0000-4000-8000-000000000005',
        ],
      }).success,
    ).toBe(false);

    expect(feedQuerySchema.safeParse({ limit: '999' }).success).toBe(false);
  });

  it('validates post comment body, client mutation id and pagination bounds', () => {
    expect(createPostCommentRequestSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(
      createPostCommentRequestSchema.safeParse({
        body: 'x'.repeat(POST_COMMENT_BODY_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      createPostCommentRequestSchema.safeParse({
        body: 'hello',
        userId: '00000000-0000-4000-8000-000000000001',
      }).success,
    ).toBe(false);
    expect(
      createPostCommentRequestSchema.safeParse({
        body: 'hello',
        clientMutationId: '00000000-0000-4000-8000-000000000001',
      }).success,
    ).toBe(true);
    expect(postCommentsQuerySchema.safeParse({ limit: '999' }).success).toBe(false);
  });
});
