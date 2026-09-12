import type { Metadata } from 'next';
import { EmptyState, LinkButton } from '@sosyospark/ui';
import { getMessages } from '../../features/locale';

export const metadata: Metadata = {
  title: 'Çevrimdışı',
  description: 'SosyoSpark çevrimdışı uygulama kabuğu',
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  const messages = getMessages('tr');

  return (
    <main className="offline-page">
      <div className="offline-page__card">
        <EmptyState
          title={messages.offlineTitle}
          description={messages.offlineDescription}
          action={
            <LinkButton href="/antalya/muratpasa" variant="primary">
              {messages.offlineBackHome}
            </LinkButton>
          }
        />
      </div>
    </main>
  );
}
