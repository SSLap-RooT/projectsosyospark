import { parseDateValue } from '../../src/date-value';

test.each([
  ['2026-12-08 08:28:06.912994+00', '2026-12-08T08:28:06.912Z'],
  ['2026-12-08 11:28:06+03', '2026-12-08T08:28:06.000Z'],
  ['2026-12-08T11:28:06.1+0300', '2026-12-08T08:28:06.100Z'],
  ['2026-12-08T08:28:06.912Z', '2026-12-08T08:28:06.912Z'],
])('normalizes actual PostgreSQL and ISO timestamp %s', (input, expected) => {
  expect(parseDateValue(input)?.toISOString()).toBe(expected);
});
test('invalid dates have an explicit absent result', () => {
  expect(parseDateValue('not-a-date')).toBeNull();
  expect(parseDateValue(new Date(NaN))).toBeNull();
});
