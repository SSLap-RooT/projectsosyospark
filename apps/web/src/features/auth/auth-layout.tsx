import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  IconCalendar,
  IconCompass,
  IconGroups,
  IconLock,
  IconSparkle,
  IconTicket,
} from '../../components/icons';
import type { Locale, Messages } from '../locale';
import { BrandMark } from '../shell/brand-mark';
import { ThemeToggle } from '../theme/theme-toggle';
import { AuthDiscovery } from './auth-discovery';
import { authDiscoveryCopy } from './auth-discovery-copy';
import { authPath } from './routes';

export interface AuthLayoutProps {
  messages: Messages;
  title: string;
  lead?: string;
  locale?: Locale;
  mode?: 'login' | 'register' | undefined;
  children: ReactNode;
}

export function AuthLayout({
  messages,
  title,
  lead,
  locale = 'tr',
  mode,
  children,
}: AuthLayoutProps) {
  const t = authDiscoveryCopy[locale];
  const features = [
    { Icon: IconCalendar, label: t.events },
    { Icon: IconCompass, label: t.instant },
    { Icon: IconGroups, label: t.groups },
    { Icon: IconTicket, label: t.offers },
  ];
  return (
    <div className={`auth-entry${mode ? ` auth-entry--${mode}` : ''}`}>
      <div className="auth-entry__inner">
        <aside className="auth-entry__story" aria-label={t.eyebrow}>
          <div className="auth-entry__brand-row">
            <Link className="auth-entry__brand" href="/" aria-label={messages.brandName}>
              <BrandMark title={messages.a11y.brandMark} width={38} height={38} />
              <span>{messages.brandName}</span>
            </Link>
            <div className="auth-entry__mobile-theme">
              <ThemeToggle locale={locale} variant="icon" />
            </div>
          </div>
          <div className="auth-entry__experience">
            <div className="auth-entry__copy">
              <p className="auth-entry__eyebrow">
                <span />
                {t.eyebrow}
              </p>
              <h2>
                {t.headline}
                <br /> <em>{t.headlineAccent}</em>
              </h2>
              <p className="auth-entry__intro">{t.intro}</p>
            </div>
            <AuthDiscovery locale={locale} />
            <div className="auth-entry__features">
              {features.map(({ Icon, label }) => (
                <div key={label}>
                  <span>
                    <Icon size={20} />
                  </span>
                  <strong>{label}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="auth-entry__passport">
            <span>
              <IconSparkle size={22} />
            </span>
            <div>
              <strong>{t.passport}</strong>
              <p>{t.passportBody}</p>
            </div>
            <div className="auth-entry__passport-stamps" aria-hidden="true">
              <IconCalendar size={18} />
              <IconTicket size={18} />
              <IconGroups size={18} />
            </div>
          </div>
        </aside>
        <main className="auth-entry__main">
          <div className="auth-entry__main-brand">
            <Link className="auth-entry__brand" href="/" aria-label={messages.brandName}>
              <BrandMark title={messages.a11y.brandMark} width={38} height={38} />
              <span>{messages.brandName}</span>
            </Link>
            <ThemeToggle locale={locale} variant="icon" />
          </div>
          <div className="auth-entry__toolbar">
            {mode ? (
              <nav
                className="auth-entry__tabs"
                aria-label={
                  locale === 'tr'
                    ? 'Hesap erişimi'
                    : locale === 'de'
                      ? 'Kontozugang'
                      : 'Account access'
                }
              >
                <Link
                  href={authPath(locale, 'login')}
                  aria-current={mode === 'login' ? 'page' : undefined}
                >
                  {t.login}
                </Link>
                <Link
                  href={authPath(locale, 'registerMember')}
                  aria-current={mode === 'register' ? 'page' : undefined}
                >
                  {t.register}
                </Link>
              </nav>
            ) : (
              <span />
            )}
            <div className="auth-entry__desktop-theme">
              <ThemeToggle locale={locale} variant="icon" />
            </div>
          </div>
          <div className="auth-entry__form-area">
            <div className="auth-entry__heading">
              <h1>
                {mode === 'login' ? t.loginTitle : mode === 'register' ? t.registerTitle : title}
              </h1>
              <p>{mode === 'login' ? t.loginLead : mode === 'register' ? t.registerLead : lead}</p>
            </div>
            <div className="auth-entry__surface">{children}</div>
            <p className="auth-entry__secure">
              <IconLock size={14} />
              {t.secure}
            </p>
          </div>
          <div className="auth-entry__bottom">
            <span>
              © {new Date().getFullYear()} {messages.brandName}
            </span>
            <Link href="/yardim">
              {locale === 'tr'
                ? 'Yardıma mı ihtiyacın var?'
                : locale === 'de'
                  ? 'Hilfe'
                  : 'Need a hand?'}
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
