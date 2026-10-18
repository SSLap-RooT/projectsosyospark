// Isolated browser-smoke fixture. Never part of a Next.js route or deployed UI.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { SessionUser } from '@sosyospark/contracts';
import '@sosyospark/ui/styles.css';
import '../../src/app/globals.css';
import { getMessages } from '../../src/features/locale';
import { ComposeProvider, useCompose } from '../../src/features/feed/compose-sheet';
import { EventFeedComposer } from '../../src/features/feed/event-feed-composer';
import { NewsAdminPage } from '../../src/features/news/news-admin-page';
import { AdminRoleProvider } from '../../src/features/admin/admin-role';

const user: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'news-fixture@example.com',
  status: 'active',
  emailVerified: true,
  hasLocation: true,
  location: null,
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    email: 'news-fixture@example.com',
    username: 'yerelmuhabir',
    firstName: 'Deniz',
    lastName: 'Örnek',
    displayName: 'Deniz',
    hideLastName: true,
    bio: null,
    avatarKey: null,
    avatarUrl: null,
    memberSince: '2026-01-01T00:00:00.000Z',
    themePreference: 'light',
  },
  premium: {
    isPremium: false,
    premiumExpiresAt: null,
    groupCreationLimit: 3,
    postMediaLimit: 4,
    standardGroupCreationLimit: 3,
    premiumGroupCreationLimit: 10,
    standardPostMediaLimit: 4,
    premiumPostMediaLimit: 4,
    showcaseEnabled: false,
    dailyStoryLimit: 2,
    adFree: false,
  },
  accountKind: 'member',
  managedOrganization: null,
  platformRole: 'standard_user',
  interestSurveyCompleted: true,
  interestSurveyRequired: false,
};
const eligibility = {
  canPost: true,
  reason: null,
  events: [],
  interests: [
    {
      publicId: '00000000-0000-4000-8000-000000000002',
      slug: 'fotografcilik',
      name: 'Fotoğrafçılık',
    },
  ],
  interestPostsToday: 0,
  interestPostsDailyLimit: 3,
};

function Preview() {
  const compose = useCompose();
  const [admin, setAdmin] = useState(false);
  return (
    <main style={{ maxWidth: 680, margin: '0 auto', padding: 12 }}>
      <h1>SosyoSpark · İzole arayüz testi</h1>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button className="ss-button ss-button--primary" onClick={() => compose?.openCompose()}>
          Paylaş
        </button>
        <button
          className="ss-button ss-button--secondary"
          onClick={() => setAdmin((value) => !value)}
        >
          Yönetimi göster
        </button>
      </div>
      {admin ? (
        <AdminRoleProvider role="super_admin">
          <NewsAdminPage locale="tr" />
        </AdminRoleProvider>
      ) : (
        <EventFeedComposer
          locale="tr"
          messages={getMessages('tr')}
          user={user}
          eligibility={eligibility}
          loading={false}
          error={null}
          onRetry={() => undefined}
          onCreated={async () => undefined}
        />
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <ComposeProvider locale="tr" messages={getMessages('tr')} user={user}>
    <Preview />
  </ComposeProvider>,
);
