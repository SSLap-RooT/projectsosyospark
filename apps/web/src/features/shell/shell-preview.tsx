import Link from 'next/link';
import type { SessionUser } from '@sosyospark/contracts';
import { IconCalendar, IconGroups, IconMapPin, IconUsers } from '../../components/icons';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';

/**
 * District landing for viewers without a session. It presents the real scope and
 * the two real entry points (sign in / sign up) instead of a skeleton preview.
 */
export function ShellPreview({
  messages,
  locale,
  provinceLabel,
  districtLabel,
  user,
}: {
  messages: Messages;
  locale: Locale;
  provinceLabel: string;
  districtLabel: string;
  user?: SessionUser;
}) {
  const highlights = [
    { Icon: IconUsers, title: messages.desktopNav.friends, body: messages.onboarding.nearbyBody },
    { Icon: IconGroups, title: messages.desktopNav.groups, body: messages.groups.lead },
    {
      Icon: IconCalendar,
      title: messages.desktopNav.events,
      body: messages.onboarding.localFeedBody,
    },
  ];

  return (
    <div className="ss-page">
      <section className="gate">
        <span className="gate__scope">
          <IconMapPin size={16} />
          {provinceLabel} · {districtLabel}
        </span>
        <h1 className="gate__title">{messages.auth.experienceTitle}</h1>
        <p className="gate__lead">{messages.auth.experienceBody}</p>
        <div className="ss-btn-row">
          {user ? (
            <Link className="ss-button ss-button--primary" href={authPath(locale, 'profile')}>
              {messages.auth.profileLink}
            </Link>
          ) : (
            <>
              <Link className="ss-button ss-button--primary" href={authPath(locale, 'login')}>
                {messages.auth.loginSubmit}
              </Link>
              <Link className="ss-button ss-button--secondary" href={authPath(locale, 'register')}>
                {messages.auth.goToRegister}
              </Link>
            </>
          )}
        </div>
      </section>

      <div className="ss-cards">
        {highlights.map((item) => (
          <section key={item.title} className="ss-panel ss-panel--pad gate__card">
            <span className="gate__card-icon">
              <item.Icon size={22} />
            </span>
            <h2>{item.title}</h2>
            <p>{item.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
