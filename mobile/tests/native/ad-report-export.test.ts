import { adReportCsv } from '../../src/ad-report-export';

it('exports all report rows and neutralizes spreadsheet formulas including leading whitespace', () => {
  const output = adReportCsv(
    {
      generatedAt: '2026-12-12T00:00:00.000Z',
      ads: [
        {
          publicId: '11111111-1111-4111-8111-111111111111',
          title: ' =HYPERLINK("https://unsafe.example")',
          source: 'manual',
          status: 'active',
          endsAt: null,
          trackingStartedAt: '2026-12-01T00:00:00.000Z',
          impressions: 100,
          clicks: 2,
        },
      ],
    },
    'tr',
  );
  expect(output.startsWith('\uFEFF')).toBe(true);
  expect(output.split('\r\n')).toHaveLength(2);
  expect(output).toContain('"\' =HYPERLINK(""https://unsafe.example"")"');
  expect(output).toContain('"100","2"');
});
