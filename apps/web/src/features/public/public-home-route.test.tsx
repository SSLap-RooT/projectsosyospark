import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicHomeRoute } from './public-home-route';
const mocks = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock('../auth/session', () => ({ fetchSession: mocks.session }));
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error('redirect:' + path);
  },
}));
afterEach(() => vi.unstubAllGlobals());
describe('signed-in home navigation', () => {
  it.each(['tr', 'en', 'de'] as const)(
    'redirects the %s root to the member district before loading guest content',
    async (locale) => {
      mocks.session.mockResolvedValue({
        authenticated: true,
        user: {
          accountKind: 'member',
          hasLocation: true,
          interestSurveyRequired: false,
          interestSurveyCompleted: true,
          location: { provinceSlug: 'amasya', districtSlug: 'merkez' },
        },
      });
      const fetcher = vi.fn();
      vi.stubGlobal('fetch', fetcher);
      const expected = (locale === 'tr' ? '' : '/' + locale) + '/amasya/merkez';
      await expect(PublicHomeRoute({ locale })).rejects.toThrow('redirect:' + expected);
      expect(fetcher).not.toHaveBeenCalled();
    },
  );
});
