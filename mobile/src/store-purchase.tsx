import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Query } from './screen-kit';
import { Button, Card, Txt, useAction } from './ui';
import { api } from './runtime';
import { getSession } from './runtime';
import {
  mobileStoreCatalogSchema,
  mobileStoreCheckoutSchema,
  mobileStorePurchaseResultSchema,
  sessionResponseSchema,
  type MobileStoreProduct,
} from '@sosyospark/contracts';
import { useApp } from './app-context';

export type StoreProductKey = MobileStoreProduct;
type Purchase = { productId: string; purchaseToken: string; state: 'purchased' | 'pending' };
type Billing = {
  products: (ids: string[]) => Promise<{ productId: string; price: string; currency: string }[]>;
  purchase: (productId: string, accountId: string, checkoutId: string) => Promise<Purchase>;
  purchases: () => Promise<Purchase[]>;
  addListener: (event: 'purchasesUpdated', listener: () => void) => { remove: () => void };
};
const billing = requireOptionalNativeModule<Billing>('SosyoSparkBilling');
export function StorePurchase({
  product,
  organizationProfilePublicId,
  onCompleted,
}: {
  product: StoreProductKey;
  organizationProfilePublicId?: string;
  onCompleted: () => void;
}) {
  const { busy, run } = useAction(),
    [notice, setNotice] = useState('');
  const { user, updateUser } = useApp();
  return (
    <Query
      embedded
      identity={`store-catalog/${product}/${organizationProfilePublicId}`}
      load={async () => {
        const catalog = await api(
          '/api/v1/mobile/store/catalog',
          {},
          mobileStoreCatalogSchema.parse,
        );
        const entry = catalog.products.find((item) => item.key === product);
        if (!catalog.enabled || !entry || !billing) return { entry: null, details: null };
        const details = (await billing.products([entry.productId])).find(
          (item) => item.productId === entry.productId,
        );
        return details?.currency === 'TRY' ? { entry, details } : { entry: null, details: null };
      }}
    >
      {(data) => (
        <View style={{ gap: 8 }}>
          {notice ? <Txt>{notice}</Txt> : null}
          {data.entry && data.details ? (
            <>
              <Txt>{data.details.price}</Txt>
              <Txt muted translateText>
                Tek seferlik satın alma. Otomatik yenileme yapılmaz.
              </Txt>
              <Button
                title="Google Play ile satın al"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    const session = await getSession();
                    const checkout = await api(
                      '/api/v1/mobile/store/prepare',
                      {
                        method: 'POST',
                        body: {
                          product,
                          ...(organizationProfilePublicId ? { organizationProfilePublicId } : {}),
                        },
                      },
                      mobileStoreCheckoutSchema.parse,
                    );
                    let result: Purchase;
                    try {
                      result = await billing!.purchase(
                        checkout.productId,
                        checkout.accountId,
                        checkout.checkoutId,
                      );
                    } catch (error) {
                      if (
                        error &&
                        typeof error === 'object' &&
                        'code' in error &&
                        error.code === 'STORE_CANCELLED'
                      )
                        return;
                      throw error;
                    }
                    if ((await getSession())?.token !== session?.token) return;
                    if (result.state === 'pending') {
                      setNotice('Ödeme onayı bekleniyor. Onaylanınca satın alımın tamamlanacak.');
                      return;
                    }
                    const verified = await api(
                      '/api/v1/mobile/store/verify',
                      {
                        method: 'POST',
                        body: { productId: result.productId, purchaseToken: result.purchaseToken },
                      },
                      mobileStorePurchaseResultSchema.parse,
                    );
                    if (verified.status !== 'completed') {
                      setNotice('Ödeme onayı bekleniyor.');
                      return;
                    }
                    const current = await api(
                      '/api/v1/auth/session',
                      {},
                      sessionResponseSchema.parse,
                    );
                    if (current.user.id === user.id) updateUser(current.user);
                    setNotice('Satın alma tamamlandı.');
                    onCompleted();
                  })
                }
              />
              <Button
                secondary
                title="Satın alımları kontrol et"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    for (const purchase of await billing!.purchases())
                      if (purchase.state === 'purchased')
                        await api('/api/v1/mobile/store/verify', {
                          method: 'POST',
                          body: {
                            productId: purchase.productId,
                            purchaseToken: purchase.purchaseToken,
                          },
                        });
                    onCompleted();
                  })
                }
              />
            </>
          ) : (
            <Txt muted translateText>
              Google Play satın almaları henüz kullanıma açılmadı.
            </Txt>
          )}
        </View>
      )}
    </Query>
  );
}

/** Recover a pending purchase after payment completes, process restart or a missed UI callback. */
export function StorePurchaseRecovery() {
  const { user, updateUser } = useApp();
  useEffect(() => {
    if (!billing) return;
    let active = true,
      running = false,
      queued = false;
    const recover = async () => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        do {
          queued = false;
          const session = await getSession();
          const catalog = await api(
            '/api/v1/mobile/store/catalog',
            {},
            mobileStoreCatalogSchema.parse,
          );
          if (!catalog.enabled || !active) return;
          let changed = false;
          for (const purchase of await billing!.purchases()) {
            if (!active || (await getSession())?.token !== session?.token) return;
            if (
              purchase.state !== 'purchased' ||
              !catalog.products.some((product) => product.productId === purchase.productId)
            )
              continue;
            try {
              const result = await api(
                '/api/v1/mobile/store/verify',
                {
                  method: 'POST',
                  body: { productId: purchase.productId, purchaseToken: purchase.purchaseToken },
                },
                mobileStorePurchaseResultSchema.parse,
              );
              changed ||= result.status === 'completed';
            } catch {
              /* The purchase can belong to another signed-in SosyoSpark account. It remains recoverable. */
            }
          }
          if (changed && active) {
            const result = await api('/api/v1/auth/session', {}, sessionResponseSchema.parse);
            if (active && result.user.id === user.id) updateUser(result.user);
          }
        } while (active && queued);
      } catch {
        /* Retry on foreground or the next store event. */
      } finally {
        running = false;
      }
    };
    void recover();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recover();
    });
    const updates = billing.addListener('purchasesUpdated', () => void recover());
    return () => {
      active = false;
      listener.remove();
      updates.remove();
    };
  }, [user.id, updateUser]);
  return null;
}
