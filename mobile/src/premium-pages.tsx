import React from 'react';
import { View } from 'react-native';
import * as premium from './reference-api/premium';
import { Query } from './screen-kit';
import { useApp } from './app-context';
import { Button, Card, Txt, styles } from './ui';
import { premiumHistoryDetails } from '@sosyospark/contracts';
import { useLocale, useFeatureCopy } from './locale';
import { dateTime } from './format';
import { StorePurchase } from './store-purchase';

function HistoryDetails({
  item,
}: {
  item: Awaited<ReturnType<typeof premium.fetchPremiumHistory>>[number];
}) {
  const { locale } = useLocale();
  const info = premiumHistoryDetails(item, locale);
  return (
    <Card>
      <Txt large bold>
        {info.title}
      </Txt>
      <Txt muted>{dateTime(item.createdAt)}</Txt>
      {info.plan || info.source ? (
        <Txt bold>{[info.plan, info.source].filter(Boolean).join(' · ')}</Txt>
      ) : null}
      {item.startsAt && item.expiresAt ? (
        <View>
          <Txt muted>{info.period}</Txt>
          <Txt>
            {dateTime(item.startsAt)} – {dateTime(item.expiresAt)}
          </Txt>
        </View>
      ) : null}
      {info.note ? <Txt muted>{info.note}</Txt> : null}
    </Card>
  );
}

export function PremiumPage({ history = false }: { history?: boolean }) {
  const { navigate, user } = useApp(),
    t = useFeatureCopy('premium');
  const nav = (
    <View style={styles.row}>
      <Button secondary={!history} title={t.title} onPress={() => navigate({ name: 'premium' })} />
      <Button
        secondary={history}
        title={t.history}
        onPress={() => navigate({ name: 'premiumHistory' })}
      />
    </View>
  );
  if (history)
    return (
      <Query identity="premium-history" load={premium.fetchPremiumHistory}>
        {(items) => (
          <>
            {nav}
            <Txt large>{t.history}</Txt>
            {items.length ? (
              items.map((item, index) => (
                <HistoryDetails
                  key={`${item.subscriptionPublicId}/${item.createdAt}/${index}`}
                  item={item}
                />
              ))
            ) : (
              <Card>
                <Txt muted>{t.emptyHistory}</Txt>
              </Card>
            )}
          </>
        )}
      </Query>
    );
  return (
    <Query
      identity={`premium-plans/${JSON.stringify(user.premium)}`}
      load={async () => ({
        plans: await premium.fetchPremiumPlans(),
        status: await premium.fetchPremiumStatus(),
      })}
    >
      {(data, refresh) => (
        <>
          {nav}
          <Card>
            <Txt large>{data.status.isPremium ? t.active : t.standard}</Txt>
            {data.status.premiumExpiresAt ? (
              <Txt>
                {t.expires}: {dateTime(data.status.premiumExpiresAt)}
              </Txt>
            ) : null}
          </Card>
          <Card>
            <Txt large>{t.benefits}</Txt>
            <Txt muted>Premium kişisel sınırlarını artırır. Reklam veya vitrin ilanı içermez.</Txt>
            {!data.status.isPremium ? (
              <Button
                secondary
                title="Ücretsiz devam et"
                onPress={() => navigate({ name: 'feed' })}
              />
            ) : null}
            <Txt>
              {t.groupLimit}: {data.status.premiumGroupCreationLimit} / {t.standardLimit}:{' '}
              {data.status.standardGroupCreationLimit}
            </Txt>
            <Txt>
              {t.mediaLimit}: {data.status.premiumPostMediaLimit} / {t.standardLimit}:{' '}
              {data.status.standardPostMediaLimit}
            </Txt>
            <Txt>
              {t.storyLimit}: {data.status.premiumDailyStoryLimit ?? '—'} / {t.standardLimit}:{' '}
              {data.status.standardDailyStoryLimit ?? '—'}
            </Txt>
            <Txt>
              {t.interestLimit}: {data.status.premiumInterestPostDailyLimit ?? '—'} /{' '}
              {t.standardLimit}: {data.status.standardInterestPostDailyLimit ?? '—'}
            </Txt>
            {data.status.premiumBadgeEnabled ? <Txt>{t.badge}</Txt> : null}
            {data.status.premiumAdFree ? <Txt>{t.adFree}</Txt> : null}
            {data.status.premiumShowcaseEnabled ? <Txt>{t.showcase}</Txt> : null}
          </Card>
          {data.plans
            .filter((plan) => plan.active)
            .map((plan) => (
              <Card key={plan.publicId}>
                <Txt large>{plan.code === 'monthly' ? t.monthly : t.yearly}</Txt>
                <Txt>
                  {plan.durationDays} {t.days}
                </Txt>
                <StorePurchase
                  product={plan.code === 'monthly' ? 'premium_monthly' : 'premium_yearly'}
                  onCompleted={refresh}
                />
              </Card>
            ))}
        </>
      )}
    </Query>
  );
}
export function RetiredWalletPage() {
  const t = useFeatureCopy('finance');
  return (
    <Card>
      <Txt>{t.retiredService}</Txt>
    </Card>
  );
}
