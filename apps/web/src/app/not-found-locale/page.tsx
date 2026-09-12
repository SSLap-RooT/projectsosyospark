import { ErrorState, LinkButton } from '@sosyospark/ui';

export default function InvalidLocalePage() {
  return (
    <main className="offline-page">
      <div className="offline-page__card">
        <ErrorState
          title="Desteklenmeyen dil"
          description="Desteklenen arayüz dilleri: Türkçe, English, Deutsch."
          action={
            <LinkButton href="/antalya/muratpasa" variant="secondary">
              Türkçe önizlemeye dön
            </LinkButton>
          }
        />
      </div>
    </main>
  );
}
