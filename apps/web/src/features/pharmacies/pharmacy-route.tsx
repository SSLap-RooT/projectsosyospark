import { fetchSession } from '../auth/session';
import { getMessages, type Locale } from '../locale';
import { ShellFrame } from '../shell/shell-frame';
import { PharmacyList } from './pharmacy-list';

export async function PharmacyRoute({ locale }: { locale: Locale }) {
  const session = await fetchSession();
  const user = session.authenticated ? session.user : null;
  const member = user?.accountKind === 'member' ? user : null;
  return (
    <ShellFrame
      messages={getMessages(locale)}
      locale={locale}
      provinceLabel={user?.location?.provinceName ?? ''}
      districtLabel={user?.location?.districtName ?? ''}
      homeHref={locale === 'tr' ? '/' : `/${locale}`}
      active="pharmacies"
      user={user?.profile ?? null}
      isAdmin={user ? user.platformRole !== 'standard_user' : false}
      {...(member ? { composeUser: member } : {})}
    >
      <PharmacyList
        locale={locale}
        initialProvince={user?.location?.provinceId ?? ''}
        initialDistrict={user?.location?.districtId ?? ''}
      />
    </ShellFrame>
  );
}
