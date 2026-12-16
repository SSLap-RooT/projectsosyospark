import { pushRoute } from '../../src/push-route';
test('uses a ticket for promotions and a public slug for event reminders', () => {
  const ticketId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  expect(pushRoute({ kind: 'event', slug: 'festival', ticketId })).toEqual({
    name: 'ticket',
    id: ticketId,
  });
  expect(pushRoute({ kind: 'event', slug: 'festival' })).toEqual({
    name: 'event',
    slug: 'festival',
  });
  expect(pushRoute({ kind: 'event', slug: '../private', ticketId: 'bad' })).toEqual({
    name: 'notifications',
  });
});
