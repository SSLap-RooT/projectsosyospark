import { participationAccountResponseSchema } from '@sosyospark/contracts';
import { api } from './runtime';
import React, { useState } from 'react';
import * as Crypto from 'expo-crypto';
import { auctionBidRequestSchema, type BusinessAuction } from '@sosyospark/contracts/auctions';
import * as auctions from './reference-api/auctions';
import { Query, Pages, Tabs } from './screen-kit';
import { NativeForm, text, type FormSpec } from './native-form';
import { useApp } from './app-context';
import { Button, Card, Txt, useAction } from './ui';
import { dateLocale, useFeatureCopy } from './locale';
import { statusLabel } from './format';

export function AuctionsPage({ mine = false }: { mine?: boolean }) {
  const { navigate } = useApp();
  return (
    <Query identity="auction-access" load={auctions.fetchAuctionAccess}>
      {(allowed) =>
        allowed ? (
          <>
            <Tabs
              value={mine ? 'mine' : 'all'}
              items={[
                { id: 'all', label: 'İhaleler' },
                { id: 'mine', label: 'Tekliflerim' },
              ]}
              onChange={(id) => navigate({ name: id === 'mine' ? 'myBids' : 'auctions' })}
            />
            {mine ? (
              <Pages
                embedded
                identity="my-bids"
                load={async (cursor) => {
                  const data = await auctions.fetchMyAuctionBids({ cursor, limit: 20 });
                  return { items: data.bids, nextCursor: data.nextCursor };
                }}
                itemKey={(item) => item.publicId}
                empty="Henüz teklifin yok."
                render={(item) => (
                  <Card>
                    <Txt large>{item.eventTitle}</Txt>
                    <Txt>{statusLabel(item.status)}</Txt>
                    <Txt>{item.amountKurus ? auctions.kurusToTl(item.amountKurus) : ''}</Txt>
                    <Button
                      title="İhaleyi incele"
                      onPress={() => navigate({ name: 'auction', id: item.auctionPublicId })}
                    />
                  </Card>
                )}
              />
            ) : (
              <Pages
                embedded
                identity="auctions"
                load={async (cursor) => {
                  const data = await auctions.fetchAuctions({ cursor, limit: 20 });
                  return { items: data.auctions, nextCursor: data.nextCursor };
                }}
                itemKey={(item) => item.publicId}
                empty="Uygun ihale bulunamadı."
                render={(auction) => <AuctionCard auction={auction} />}
              />
            )}
          </>
        ) : (
          <Card>
            <Txt translateText>İhaleler yalnız yetkili işletme hesaplarına açıktır.</Txt>
          </Card>
        )
      }
    </Query>
  );
}
function AuctionCard({ auction }: { auction: BusinessAuction }) {
  const { navigate } = useApp(),
    t = useFeatureCopy('auctions');
  return (
    <Card>
      <Txt large>{auction.eventTitle}</Txt>
      <Txt muted>{statusLabel(auction.status)}</Txt>
      <Txt>{new Date(auction.closesAt).toLocaleString(dateLocale())}</Txt>
      <Txt>Asgari kapasite: {auction.minimumCapacity}</Txt>
      {auction.requiredParticipationCredits ? (
        <Txt>Gerekli katılım hakkı: {auction.requiredParticipationCredits}</Txt>
      ) : null}
      <Button
        secondary
        title="İhaleyi incele"
        onPress={() => navigate({ name: 'auction', id: auction.publicId })}
      />
    </Card>
  );
}
export function AuctionPage({ id }: { id: string }) {
  const { navigate } = useApp(),
    { busy, run } = useAction(),
    t = useFeatureCopy('auctions');
  const [key] = useState(Crypto.randomUUID);
  return (
    <Query identity={`auction/${id}`} load={() => auctions.fetchAuction(id)}>
      {(auction, refresh) => {
        const canBid =
          auction.status === 'open' &&
          Date.now() >= Date.parse(auction.opensAt) &&
          Date.now() < Date.parse(auction.closesAt) &&
          auction.myEligibility?.eligible;
        const fields: FormSpec[] = [
          ...(!auction.requiredParticipationCredits
            ? [{ name: 'amount', label: 'Teklif tutarı (TL)', kind: 'money' as const }]
            : []),
          {
            name: 'participantBenefit',
            label: 'Katılımcılara sağlayacağınız avantaj',
            kind: 'textarea',
            maxLength: 4000,
          },
          {
            name: 'facilityCommitments',
            label: 'İmkan taahhütleri',
            kind: 'textarea',
            hint: 'Her satıra bir taahhüt yaz.',
          },
        ];
        return (
          <>
            <AuctionCard auction={auction} />
            <Card>
              <Txt>{auction.organization.description}</Txt>
              <Txt>{auction.organization.addressText}</Txt>
              {auction.requiredAmenities.map((item) => (
                <Txt key={item.slug}>{item.nameKey}</Txt>
              ))}
              {Object.entries(auction.requiredFacilities)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <Txt key={k}>
                    {k}: {String(v)}
                  </Txt>
                ))}
              {auction.codeHolderBenefits.map((item, index) => (
                <Txt key={index}>
                  {item.title}: {item.description}
                </Txt>
              ))}
              <Button
                secondary
                title="Etkinliği gör"
                onPress={() => navigate({ name: 'event', slug: auction.eventSlug })}
              />
              {auction.winnerOrganizationName ? (
                <Txt>Seçilen işletme: {auction.winnerOrganizationName}</Txt>
              ) : null}
              {auction.myEligibility?.checks.map((check) => (
                <Txt key={check.key}>
                  {check.key}: {check.actualValue ?? '—'} / {check.requiredValue ?? '—'} ·{' '}
                  {check.met ? 'Uygun' : 'Uygun değil'}
                </Txt>
              ))}
              {auction.myEligibility && !auction.myEligibility.eligible ? (
                <Txt translateText>İşletmeniz bu ihale için gereken koşulları karşılamıyor.</Txt>
              ) : null}
            </Card>
            {auction.myEligibility?.organizationProfilePublicId &&
            auction.requiredParticipationCredits ? (
              <Query
                embedded
                identity={'rights/' + id + '/' + auction.myBid?.status}
                load={() =>
                  api(
                    `/api/v1/organizations/${auction.myEligibility?.organizationProfilePublicId}/participation-rights`,
                    {},
                    participationAccountResponseSchema.parse,
                  )
                }
              >
                {(data) => {
                  const hold =
                    auction.myBid?.status === 'submitted'
                      ? 0
                      : (auction.requiredParticipationCredits ?? 0);
                  return (
                    <Card>
                      <Txt>
                        Kullanılabilir · {data.account.availableCredits} · Ek ayrılacak · {hold} ·
                        Serbest kalacak · {Math.max(0, data.account.availableCredits - hold)}
                      </Txt>
                      <Txt>
                        Son tarih · {new Date(auction.closesAt).toLocaleString(dateLocale())}.
                        Seçilirsen belirtilen kapasite ve imkânlarla ev sahipliği yapmalısın.
                      </Txt>
                    </Card>
                  );
                }}
              </Query>
            ) : null}
            {auction.myBid ? (
              <Card>
                <Txt large translateText>
                  Teklifim
                </Txt>
                <Txt>{statusLabel(auction.myBid.status)}</Txt>
                {auction.myBid.amountKurus ? (
                  <Txt>{auctions.kurusToTl(auction.myBid.amountKurus)}</Txt>
                ) : null}
                <Txt>Kapasite: {auction.myBid.capacitySnapshot}</Txt>
                <Txt>{auction.myBid.disqualificationReason}</Txt>
                {auction.myBid.revisions.map((revision) => (
                  <Txt key={revision.revisionNumber}>
                    {revision.revisionNumber} ·{' '}
                    {new Date(revision.createdAt).toLocaleString(dateLocale())} ·{' '}
                    {revision.amountKurus
                      ? auctions.kurusToTl(revision.amountKurus)
                      : revision.capacitySnapshot}
                  </Txt>
                ))}
                {canBid && auction.myBid.status === 'submitted' ? (
                  <Button
                    secondary
                    title="Teklifi geri çek"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await auctions.withdrawAuctionBid(id);
                        refresh();
                      })
                    }
                  />
                ) : null}
              </Card>
            ) : null}
            {canBid &&
            (!auction.myBid ||
              auction.myBid.status === 'submitted' ||
              auction.myBid.status === 'withdrawn') ? (
              <NativeForm
                embedded
                title={auction.myBid?.status === 'submitted' ? 'Teklifi güncelle' : 'Başvur'}
                fields={fields}
                onSubmit={async (v) => {
                  const body = auctionBidRequestSchema.parse({
                    organizationProfilePublicId: auction.myEligibility!.organizationProfilePublicId,
                    participantBenefit: text(v, 'participantBenefit'),
                    facilityCommitments: text(v, 'facilityCommitments')
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                    idempotencyKey: key,
                    ...(!auction.requiredParticipationCredits
                      ? { amountKurus: auctions.tlToKurus(text(v, 'amount')) }
                      : {}),
                  });
                  if (auction.myBid?.status === 'submitted')
                    await auctions.updateAuctionBid(id, body);
                  else await auctions.submitAuctionBid(id, body);
                  refresh();
                }}
              />
            ) : null}
            {auction.paymentObligation ? (
              <Card>
                <Txt large translateText>
                  Ödeme durumu
                </Txt>
                <Txt>{auctions.kurusToTl(auction.paymentObligation.amountDueKurus)}</Txt>
                <Txt>
                  {auction.paymentObligation.status} ·{' '}
                  {new Date(auction.paymentObligation.dueAt).toLocaleString(dateLocale())}
                </Txt>
              </Card>
            ) : null}
          </>
        );
      }}
    </Query>
  );
}
