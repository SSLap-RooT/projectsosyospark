import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendUnique, profilePanelPath } from '../src/profile-data.ts';

test('profile tabs load the same independent resources as the mobile website', () => {
  assert.equal(profilePanelPath('ali', 'posts'), '/api/v1/posts/profile/ali?limit=10');
  assert.equal(profilePanelPath('ali', 'friends'), '/api/v1/users/ali/friends?limit=20');
  assert.equal(profilePanelPath('ali', 'groups'), '/api/v1/users/ali/groups');
  assert.equal(profilePanelPath('ali', 'events'), '/api/v1/users/ali/events');
  assert.equal(profilePanelPath('ali', 'stories'), '/api/v1/stories/users/ali/archive');
  assert.equal(profilePanelPath('ali', 'showcase'), '/api/v1/showcase/items/user/ali');
  assert.equal(profilePanelPath('ali', 'about'), null);
  assert.equal(profilePanelPath('ali', 'interests'), null);
  assert.equal(
    profilePanelPath('a/b?x=1', 'posts'),
    '/api/v1/posts/profile/a%2Fb%3Fx%3D1?limit=10',
  );
});
test('loading more retains previous posts and friends without duplicating overlapping pages', () => {
  const first = [{ id: 'a' }, { id: 'b' }],
    second = [{ id: 'b' }, { id: 'c' }, { id: 'c' }];
  const merged = appendUnique(first, second, (item) => item.id);
  assert.deepEqual(
    merged.map((item) => item.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    first.map((item) => item.id),
    ['a', 'b'],
  );
});
