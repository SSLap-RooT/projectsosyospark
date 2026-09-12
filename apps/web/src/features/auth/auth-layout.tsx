import type { ReactNode } from 'react';
import { Surface } from '@sosyospark/ui';
import type { Locale, Messages } from '../locale';
import { BrandMark } from '../shell/brand-mark';
import { ThemeToggle } from '../theme/theme-toggle';

export interface AuthLayoutProps {
  messages: Messages;
  title: string;
  lead?: string;
  locale?: Locale;
  children: ReactNode;
}

export function AuthLayout({ messages, title, lead, locale = 'tr', children }: AuthLayoutProps) {
  const m = messages.auth;

  return (
    <div className="auth-layout">
      <div className="auth-layout__inner">
        <aside className="auth-layout__story" aria-label={m.experienceTitle}>
          <div className="auth-layout__brand auth-layout__brand--story">
            <BrandMark title={messages.a11y.brandMark} />
            <div className="auth-layout__brand-text">
              <span className="auth-layout__brand-name">{messages.brandName}</span>
              <span className="auth-layout__brand-tagline">{messages.brandTagline}</span>
            </div>
          </div>

          <div className="auth-layout__story-copy">
            <p className="auth-layout__eyebrow">{messages.brandTagline}</p>
            <h2>{m.experienceTitle}</h2>
            <p>{m.experienceBody}</p>
          </div>

          <div className="auth-layout__feed-preview" aria-hidden="true">
            <div className="auth-layout__preview-card auth-layout__preview-card--main">
              <span />
              <div>
                <strong>{m.experienceStatPeople}</strong>
                <small>{messages.desktopNav.friends}</small>
              </div>
            </div>
            <div className="auth-layout__preview-card auth-layout__preview-card--offset">
              <span />
              <div>
                <strong>{m.experienceStatEvents}</strong>
                <small>{messages.desktopNav.events}</small>
              </div>
            </div>
            <div className="auth-layout__preview-row">
              <span>{m.experienceStatPlaces}</span>
              <span>{messages.desktopNav.groups}</span>
            </div>
          </div>
        </aside>

        <main className="auth-layout__main">
          <div className="auth-layout__brand auth-layout__brand--main">
            <BrandMark title={messages.a11y.brandMark} />
            <div className="auth-layout__brand-text">
              <span className="auth-layout__brand-name">{messages.brandName}</span>
              <span className="auth-layout__brand-tagline">{messages.brandTagline}</span>
            </div>
            <ThemeToggle locale={locale} variant="icon" />
          </div>

          <div className="auth-layout__heading">
            <h1 className="auth-layout__title">{title}</h1>
            {lead ? <p className="auth-layout__lead">{lead}</p> : null}
          </div>

          <Surface elevated className="auth-layout__surface">
            {children}
          </Surface>
        </main>
      </div>
    </div>
  );
}
