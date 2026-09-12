import { describe, expect, it } from 'vitest';
import {
  MAX_ACTIVE_STORIES,
  groupStoriesIntoRings,
  storiesResponseSchema,
  type Story,
} from './stories.js';

function story(overrides: Partial<Story> & Pick<Story, 'publicId' | 'author'>): Story {
  return {
    visibility: 'public',
    text: null,
    media: {
      id: '00000000-0000-4000-8000-000000000010',
      mimeType: 'image/png',
      width: 720,
      height: 1280,
      sizeBytes: 1200,
      url: `/api/v1/stories/${overrides.publicId}/media/00000000-0000-4000-8000-000000000010`,
    },
    viewerCount: 0,
    viewedByViewer: false,
    viewerCanDelete: false,
    createdAt: '2026-08-15T10:00:00.000Z',
    expiresAt: '2026-08-16T10:00:00.000Z',
    ...overrides,
  };
}

const samet = {
  userId: '11111111-1111-4111-8111-111111111111',
  username: 'samet',
  displayName: 'Samet',
  avatarKey: null,
};

const ada = {
  userId: '22222222-2222-4222-8222-222222222222',
  username: 'ada',
  displayName: 'Ada Lovelace',
  avatarKey: null,
};

describe('story grouping', () => {
  it('shows one strip ring per author even with multiple active stories', () => {
    const stories = [
      story({ publicId: '10000000-0000-4000-8000-000000000004', author: samet }),
      story({ publicId: '10000000-0000-4000-8000-000000000003', author: samet }),
      story({ publicId: '10000000-0000-4000-8000-000000000002', author: samet }),
      story({ publicId: '10000000-0000-4000-8000-000000000001', author: samet }),
    ];

    const rings = groupStoriesIntoRings(stories);
    expect(rings).toHaveLength(1);
    expect(rings[0]?.author.displayName).toBe('Samet');
    expect(rings[0]?.storyCount).toBe(4);
    expect(rings[0]?.items.map((item) => item.publicId)).toEqual([
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002',
      '10000000-0000-4000-8000-000000000003',
      '10000000-0000-4000-8000-000000000004',
    ]);
    expect(rings[0]?.startPublicId).toBe('10000000-0000-4000-8000-000000000001');
  });

  it('keeps the viewer ring first and starts playback at the first unread item', () => {
    const stories = [
      story({
        publicId: '10000000-0000-4000-8000-000000000020',
        author: ada,
        viewedByViewer: true,
      }),
      story({
        publicId: '10000000-0000-4000-8000-000000000012',
        author: samet,
        viewedByViewer: false,
      }),
      story({
        publicId: '10000000-0000-4000-8000-000000000011',
        author: samet,
        viewedByViewer: true,
      }),
      story({
        publicId: '10000000-0000-4000-8000-000000000010',
        author: ada,
        viewedByViewer: true,
        viewerCanDelete: true,
      }),
    ];

    const rings = groupStoriesIntoRings(stories, ada.userId);
    expect(rings.map((ring) => ring.author.username)).toEqual(['ada', 'samet']);
    expect(rings[1]?.startPublicId).toBe('10000000-0000-4000-8000-000000000012');
    expect(rings[0]?.viewedByViewer).toBe(true);
  });

  it('accepts grouped list payloads and keeps the active story cap at 5', () => {
    expect(MAX_ACTIVE_STORIES).toBe(5);
    const parsed = storiesResponseSchema.parse({
      stories: [],
      quota: { activeCount: 5, maxActive: MAX_ACTIVE_STORIES },
    });
    expect(parsed.rings).toEqual([]);
    expect(parsed.quota?.activeCount).toBe(5);
  });
});
