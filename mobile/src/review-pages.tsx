import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { reviewInputSchema, type Review } from '@sosyospark/contracts';
import * as reviews from './reference-api/reviews';
import { Query } from './screen-kit';
import { NativeForm, text, integer } from './native-form';
import { Button, Card, Txt, styles, useAction, useTheme } from './ui';
import { useApp } from './app-context';
import { ReportForm } from './safety-pages';

function ReviewCard({ review, refresh }: { review: Review; refresh: () => void }) {
  const { navigate } = useApp(),
    { busy, run } = useAction();
  const [editing, setEditing] = useState(false),
    [reporting, setReporting] = useState(false);
  return (
    <Card>
      <Txt>{review.author.displayName}</Txt>
      <Txt>
        {'★'.repeat(review.rating)}
        {'☆'.repeat(5 - review.rating)}
      </Txt>
      <Txt>{review.body}</Txt>
      <Button
        secondary
        title="Profili gör"
        onPress={() => navigate({ name: 'profile', username: review.author.username })}
      />
      <View style={styles.row}>
        {review.viewerCanEdit ? (
          <Button secondary title="Düzenle" onPress={() => setEditing(!editing)} />
        ) : null}
        {review.viewerCanDelete ? (
          <Button
            secondary
            title="Sil"
            disabled={busy}
            onPress={() =>
              Alert.alert('Değerlendirmeyi sil', 'Bu değerlendirme silinsin mi?', [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Sil',
                  style: 'destructive',
                  onPress: () =>
                    void run(async () => {
                      await reviews.deleteReview(review.publicId);
                      refresh();
                    }),
                },
              ])
            }
          />
        ) : null}
        {review.viewerCanReport ? (
          <Button secondary title="Bildir" onPress={() => setReporting(!reporting)} />
        ) : null}
      </View>
      {editing ? (
        <ReviewEditor
          initial={review}
          onSave={async (rating, body) => {
            await reviews.updateReview(review.publicId, reviewInputSchema.parse({ rating, body }));
            refresh();
          }}
        />
      ) : null}
      {reporting ? <ReportForm targetType="review" targetPublicId={review.publicId} /> : null}
    </Card>
  );
}
function ReviewEditor({
  initial,
  onSave,
}: {
  initial?: { rating: number; body: string };
  onSave: (rating: number, body: string) => Promise<void>;
}) {
  return (
    <NativeForm
      embedded
      title="Değerlendir"
      fields={[
        {
          name: 'rating',
          label: 'Puan',
          kind: 'select',
          options: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), name: `${n} ${'★'.repeat(n)}` })),
        },
        { name: 'body', label: 'Değerlendirmen', kind: 'textarea', maxLength: 2000 },
      ]}
      initial={initial ? { rating: String(initial.rating), body: initial.body } : { rating: '5' }}
      onSubmit={async (values) => {
        const value = reviewInputSchema.parse({
          rating: integer(values, 'rating'),
          body: text(values, 'body'),
        });
        await onSave(value.rating, value.body);
      }}
    />
  );
}
export function EventReviews({ slug }: { slug: string }) {
  const [target, setTarget] = useState<'event' | 'business'>('event'),
    [cursor, setCursor] = useState<string>();
  return (
    <Query
      embedded
      identity={`event-reviews/${slug}/${cursor ?? ''}`}
      load={() => reviews.fetchEventReviews(slug, cursor)}
    >
      {(data, refresh) => (
        <>
          <Card>
            <Txt large>Değerlendirmeler</Txt>
            <Txt>
              {data.summary.average.toFixed(1)} / 5 · {data.summary.count} değerlendirme
            </Txt>
          </Card>
          {data.reviews.map((review) => (
            <ReviewCard key={review.publicId} review={review} refresh={refresh} />
          ))}
          {data.nextCursor ? (
            <Button
              secondary
              title="Diğer değerlendirmeler"
              onPress={() => setCursor(data.nextCursor!)}
            />
          ) : null}
          {data.eligibility.canReviewEvent || data.eligibility.canReviewBusiness ? (
            <>
              {data.business ? (
                <View style={styles.row}>
                  <Button
                    secondary={target !== 'event'}
                    title="Etkinlik"
                    onPress={() => setTarget('event')}
                  />
                  <Button
                    secondary={target !== 'business'}
                    title="İşletme"
                    onPress={() => setTarget('business')}
                  />
                </View>
              ) : null}
              {(
                target === 'event'
                  ? data.eligibility.canReviewEvent
                  : data.eligibility.canReviewBusiness
              ) ? (
                <ReviewEditor
                  initial={data.ownReviews[target] ?? undefined}
                  onSave={async (rating, body) => {
                    const own = data.ownReviews[target];
                    if (own) await reviews.updateReview(own.publicId, { rating, body });
                    else await reviews.createReview(slug, { target, rating, body });
                    refresh();
                  }}
                />
              ) : null}
            </>
          ) : (
            <Card>
              <Txt muted>
                Etkinlik bittikten ve katılımın doğrulandıktan sonra değerlendirme yapabilirsin.
              </Txt>
            </Card>
          )}
        </>
      )}
    </Query>
  );
}
export function BusinessReviews({ slug }: { slug: string }) {
  const [event, setEvent] = useState<string | null>(null),
    [cursor, setCursor] = useState<string>();
  return (
    <Query
      embedded
      identity={`business-reviews/${slug}/${cursor ?? ''}`}
      load={() => reviews.fetchBusinessReviews(slug, 20, cursor)}
    >
      {(data, refresh) => (
        <>
          <Card>
            <Txt large>Değerlendirmeler</Txt>
            <Txt>
              {data.summary.average.toFixed(1)} / 5 · {data.summary.count} değerlendirme
            </Txt>
          </Card>
          {data.reviews.map((review) => (
            <ReviewCard key={review.publicId} review={review} refresh={refresh} />
          ))}
          {data.nextCursor ? (
            <Button
              secondary
              title="Diğer değerlendirmeler"
              onPress={() => setCursor(data.nextCursor!)}
            />
          ) : null}
          {data.eligibleEvents.map((item) => (
            <View key={item.slug}>
              <Button
                secondary
                title={`${item.title} · Değerlendir`}
                onPress={() => setEvent(event === item.slug ? null : item.slug)}
              />
              {event === item.slug ? (
                <ReviewEditor
                  onSave={async (rating, body) => {
                    if (item.reviewPublicId)
                      await reviews.updateReview(item.reviewPublicId, { rating, body });
                    else
                      await reviews.createReview(item.slug, { target: 'business', rating, body });
                    setEvent(null);
                    refresh();
                  }}
                />
              ) : null}
            </View>
          ))}
          {!data.reviews.length ? (
            <Card>
              <Txt muted>Henüz bir değerlendirme yok.</Txt>
            </Card>
          ) : null}
        </>
      )}
    </Query>
  );
}
