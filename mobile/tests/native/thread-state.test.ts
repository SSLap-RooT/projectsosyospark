import { mergeThread } from '../../src/thread-state';
test('older messages survive polling, duplicates update in place, and chronology is stable', () => {
  const older = {
    publicId: 'one',
    createdAt: '2026-01-01T00:00:00Z',
    body: 'older',
    deleted: false,
  };
  const newer = {
    publicId: 'two',
    createdAt: '2026-01-01T00:00:01Z',
    body: 'newer',
    deleted: false,
  };
  const initial = mergeThread([], [newer, older]);
  const updated = mergeThread(initial, [
    { ...newer, body: '', deleted: true },
    { ...newer, publicId: 'three', createdAt: '2026-01-01T00:00:02Z' },
  ]);
  expect(updated.map((m) => m.publicId)).toEqual(['one', 'two', 'three']);
  expect(updated[1]).toMatchObject({ body: '', deleted: true });
  expect(initial[1]).toEqual(newer);
});
