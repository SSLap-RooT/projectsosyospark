import { authPath, type AuthRouteKey } from '../auth/routes';
import type { Locale } from '../locale';

// Web console pages are separate from the route map shared with the native application.
export type AdminRoute = AuthRouteKey | 'adminPayments';
const payments = {
  tr: '/yonetim/finans/yapilan-odemeler',
  en: '/en/admin/finance/payments',
  de: '/de/admin/finanzen/zahlungen',
};
export function adminPath(locale: Locale, route: AdminRoute) {
  return route === 'adminPayments' ? payments[locale] : authPath(locale, route);
}
