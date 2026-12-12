import React from 'react';
import { View } from 'react-native';
import * as premium from './reference-api/premium';
import { Query } from './screen-kit';
import { useApp } from './app-context';
import { Button, Card, Txt, styles } from './ui';
import { useFeatureCopy } from './locale';
import { dateTime } from './format';
import { StorePurchase } from './store-purchase';

export function PremiumPage({ history = false }: { history?: boolean }) {
  const { navigate } = useApp(),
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
                <Card key={`${item.subscriptionPublicId}/${item.createdAt}/${index}`}>
                  <Txt>
                    {(t.events as Readonly<Record<string, string>>)[item.eventType] ??
                      item.eventType.replace(/_/g, ' ')}
                  </Txt>
                  <Txt muted>{dateTime(item.createdAt)}</Txt>
                </Card>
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
      identity="premium-plans"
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
            <Txt>
              {t.groupLimit}: {data.status.groupCreationLimit}
            </Txt>
            <Txt>
              {t.mediaLimit}: {data.status.postMediaLimit}
            </Txt>
            <Txt>
              {t.storyLimit}: {data.status.dailyStoryLimit}
            </Txt>
            <Txt>{t.adFree}</Txt>
            <Txt>{t.showcase}</Txt>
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
