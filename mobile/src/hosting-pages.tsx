import React, { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import {
  createEventHostingRoundRequestSchema,
  updateEventHostingRoundRequestSchema,
  submitEventHostingOfferRequestSchema,
  updateEventHostingOfferRequestSchema,
  submitSealedHostingBidRequestSchema,
  updateSealedHostingBidRequestSchema,
  eventHostingOfferResponseSchema,
  sealedHostingBidResponseSchema,
} from '@sosyospark/contracts/event-hosting';
import type { Event as SparkEvent } from '@sosyospark/contracts';
import type { BusinessEventHostingOpportunity } from '@sosyospark/contracts/event-hosting';
import * as hosting from './reference-api/hosting';
import { tlToKurus } from './reference-api/finance';
import { api } from './runtime';
import { useApp } from './app-context';
import { Query } from './screen-kit';
import { NativeForm, text, integer, optionalText, type FormSpec } from './native-form';
import { Button, Card, Txt, useAction } from './ui';
import { statusLabel, dateTime, money } from './format';
import { useFeatureCopy } from './locale';

const bools = [
  'hasInternet',
  'smokingAllowed',
  'hasKidsArea',
  'hasAlcoholService',
  'hasAirConditioning',
  'hasMusic',
] as const;
export function HostingSetup({ event }: { event: SparkEvent }) {
  const facilities = useFeatureCopy('facilities');
  if (!event.viewerCanEdit || !['hosting_offers', 'sealed_hosting_bid'].includes(event.hostingMode))
    return null;
  return (
    <Query
      embedded
      identity={`hosting-setup/${event.publicId}`}
      load={() => hosting.fetchHostingRecommendation(event.publicId)}
    >
      {(recommendation, refresh) => (
        <>
          <Card>
            <Txt large translateText>
              Ev sahipliği
            </Txt>
            <Txt>
              {recommendation.participantCountLabel}: {recommendation.registeredParticipantCount}
            </Txt>
          </Card>
          <NativeForm
            embedded
            title="Ev sahipliği turu oluştur"
            fields={[
              { name: 'opensAt', label: 'Başlangıç', kind: 'datetime' },
              { name: 'closesAt', label: 'Bitiş', kind: 'datetime' },
              { name: 'minimumCapacity', label: 'Asgari kapasite', kind: 'integer' },
              { name: 'minimumRegistrationCount', label: 'Asgari kayıt sayısı', kind: 'integer' },
              ...(event.hostingMode === 'sealed_hosting_bid'
                ? [
                    {
                      name: 'requiredParticipationCredits',
                      label: 'Gerekli katılım hakkı',
                      kind: 'integer' as const,
                    },
                  ]
                : []),
              ...bools.map((name) => ({
                name,
                label: facilities.fields[name].label,
                kind: 'check' as const,
              })),
              {
                name: 'serviceType',
                label: facilities.serviceType,
                kind: 'select',
                options: [
                  { id: 'SELF_SERVICE', name: facilities.service.SELF_SERVICE },
                  { id: 'WAITER_SERVICE', name: facilities.service.WAITER_SERVICE },
                ],
              },
            ]}
            initial={{
              opensAt: new Date().toISOString(),
              closesAt: new Date(Date.now() + 86400_000).toISOString(),
              minimumCapacity: String(event.capacity),
              minimumRegistrationCount: '0',
              requiredParticipationCredits: '1',
            }}
            onSubmit={async (v) => {
              await hosting.createHostingRound(
                createEventHostingRoundRequestSchema.parse({
                  eventPublicId: event.publicId,
                  mode: event.hostingMode,
                  opensAt: text(v, 'opensAt'),
                  closesAt: text(v, 'closesAt'),
                  minimumCapacity: integer(v, 'minimumCapacity'),
                  minimumRegistrationCount: integer(v, 'minimumRegistrationCount'),
                  ...(event.hostingMode === 'sealed_hosting_bid'
                    ? { requiredParticipationCredits: integer(v, 'requiredParticipationCredits') }
                    : {}),
                  requiredFacilities: {
                    ...Object.fromEntries(bools.filter((key) => v[key]).map((key) => [key, true])),
                    ...(v.serviceType ? { serviceType: v.serviceType } : {}),
                  },
                }),
              );
              refresh();
            }}
          />
          <HostingManagement eventId={event.publicId} />
        </>
      )}
    </Query>
  );
}
export function HostingOpportunities({ profileId }: { profileId: string }) {
  return (
    <Query
      identity={`hosting-opportunities/${profileId}`}
      load={() => hosting.fetchBusinessHostingOpportunities(profileId)}
    >
      {(items, refresh) => (
        <>
          <Txt large translateText>
            Ev sahipliği fırsatları
          </Txt>
          {!items.length ? (
            <Card>
              <Txt muted translateText>
                Uygun ev sahipliği fırsatı bulunamadı.
              </Txt>
            </Card>
          ) : null}
          {items.map((item) => (
            <HostingOpportunity
              key={item.publicId}
              item={item}
              profileId={profileId}
              refresh={refresh}
            />
          ))}
        </>
      )}
    </Query>
  );
}
function HostingOpportunity({
  item,
  profileId,
  refresh,
}: {
  item: BusinessEventHostingOpportunity;
  profileId: string;
  refresh: () => void;
}) {
  const { navigate } = useApp(),
    { busy, run } = useAction();
  const idempotencyKey = useRef(Crypto.randomUUID());
  const mine = item.mode === 'hosting_offers' ? item.myOffer : item.myBid;
  const canSubmit =
    item.eligibility.eligible &&
    item.status === 'open' &&
    Date.now() >= Date.parse(item.opensAt) &&
    Date.now() < Date.parse(item.closesAt);
  const [editing, setEditing] = useState(false);
  const fields: FormSpec[] = [
    {
      name: 'participantBenefit',
      label: 'Katılımcılara sunulan avantaj',
      kind: 'textarea',
      maxLength: 4000,
    },
    { name: 'reservedCapacity', label: 'Ayrılan kapasite', kind: 'integer' },
    ...(item.mode === 'sealed_hosting_bid'
      ? [
          ...(!item.requiredParticipationCredits
            ? [{ name: 'amount', label: 'Teklif tutarı (TL)', kind: 'money' as const }]
            : []),
          {
            name: 'commitments',
            label: 'İmkan taahhütleri',
            kind: 'textarea' as const,
            hint: 'Her satıra bir taahhüt yaz.',
          },
        ]
      : []),
    { name: 'message', label: 'Mesaj', kind: 'textarea', maxLength: 2000 },
  ];
  return (
    <Card>
      <Txt large>{item.event.title}</Txt>
      <Txt>{item.event.description}</Txt>
      <Txt muted>
        {dateTime(item.event.startsAt)} · {statusLabel(item.status)}
      </Txt>
      <Txt>Kayıtlı katılımcı: {item.event.registeredParticipantCount}</Txt>
      <Txt>Asgari kapasite: {item.minimumCapacity}</Txt>
      {item.requiredParticipationCredits ? (
        <Txt>Gerekli katılım hakkı: {item.requiredParticipationCredits}</Txt>
      ) : null}
      <Button
        secondary
        title="Etkinliği gör"
        onPress={() => navigate({ name: 'event', slug: item.event.slug })}
      />
      {!item.eligibility.eligible ? (
        <Txt translateText>
          İşletmeniz bu fırsatın koşullarını karşılamıyor. Konum, kapasite ve imkan bilgilerinizi
          kontrol edin.
        </Txt>
      ) : null}
      {mine ? (
        <>
          <Txt>{statusLabel(mine.status)}</Txt>
          <Txt>{mine.participantBenefit}</Txt>
          <Txt>{mine.message}</Txt>
          {'hostingFeeOfferKurus' in mine && mine.hostingFeeOfferKurus ? (
            <Txt>{money(mine.hostingFeeOfferKurus)}</Txt>
          ) : null}
          {canSubmit && mine.status === 'submitted' ? (
            <>
              <Button secondary title="Teklifi düzenle" onPress={() => setEditing(!editing)} />
              <Button
                secondary
                title="Teklifi geri çek"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await api(
                      `/api/v1/event-hosting/rounds/${item.publicId}/${item.mode === 'hosting_offers' ? 'offers' : 'bids'}/${mine.publicId}/withdraw`,
                      { method: 'POST', body: {} },
                    );
                    refresh();
                  })
                }
              />
            </>
          ) : null}
        </>
      ) : null}
      {canSubmit && (!mine || mine.status === 'withdrawn' || editing) ? (
        <NativeForm
          embedded
          title={mine?.status === 'submitted' ? 'Teklifi güncelle' : 'Başvur'}
          fields={fields}
          initial={{
            participantBenefit: mine?.participantBenefit ?? '',
            message: mine?.message ?? '',
            reservedCapacity: String(
              mine && 'reservedCapacity' in mine
                ? mine.reservedCapacity
                : mine && 'committedCapacity' in mine
                  ? mine.committedCapacity
                  : item.minimumCapacity,
            ),
            commitments:
              mine && 'facilityCommitments' in mine ? mine.facilityCommitments.join('\n') : '',
          }}
          onSubmit={async (v) => {
            const common = {
              participantBenefit: text(v, 'participantBenefit'),
              message: optionalText(v, 'message'),
              idempotencyKey: idempotencyKey.current,
            };
            const update = mine?.status === 'submitted';
            if (item.mode === 'hosting_offers') {
              const body = {
                ...common,
                reservedCapacity: integer(v, 'reservedCapacity'),
                relevantOfferTerms: {},
              };
              if (update)
                await api(
                  `/api/v1/event-hosting/rounds/${item.publicId}/offers/${mine.publicId}`,
                  { method: 'PATCH', body: updateEventHostingOfferRequestSchema.parse(body) },
                  eventHostingOfferResponseSchema.parse,
                );
              else
                await hosting.submitFreeHostingOffer(
                  item.publicId,
                  submitEventHostingOfferRequestSchema.parse({
                    ...body,
                    businessProfilePublicId: profileId,
                  }),
                );
            } else {
              const body = {
                ...common,
                committedCapacity: integer(v, 'reservedCapacity'),
                facilityCommitments: text(v, 'commitments')
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean),
                ...(!item.requiredParticipationCredits
                  ? { hostingFeeOfferKurus: tlToKurus(text(v, 'amount')) }
                  : {}),
              };
              if (update)
                await api(
                  `/api/v1/event-hosting/rounds/${item.publicId}/bids/${mine.publicId}`,
                  { method: 'PATCH', body: updateSealedHostingBidRequestSchema.parse(body) },
                  sealedHostingBidResponseSchema.parse,
                );
              else
                await hosting.submitSealedHostingBid(
                  item.publicId,
                  submitSealedHostingBidRequestSchema.parse({
                    ...body,
                    businessProfilePublicId: profileId,
                  }),
                );
            }
            idempotencyKey.current = Crypto.randomUUID();
            setEditing(false);
            refresh();
          }}
        />
      ) : null}
    </Card>
  );
}

export function HostingManagement({
  groupSlug,
  eventId,
}: {
  groupSlug?: string;
  eventId?: string;
}) {
  const { busy, run } = useAction();
  return (
    <Query
      embedded
      identity={`hosting-management/${groupSlug}/${eventId}`}
      load={() => hosting.fetchManagedHostingRounds(groupSlug)}
    >
      {(rounds, refresh) => (
        <>
          {rounds
            .filter((round) => !eventId || round.eventPublicId === eventId)
            .map((round) => (
              <Card key={round.publicId}>
                <Txt large>{round.event.title}</Txt>
                <Txt>
                  {statusLabel(round.status)} · {statusLabel(round.approvalStatus)}
                </Txt>
                <Txt>{round.approvalReason}</Txt>
                <Txt muted>
                  {dateTime(round.opensAt)} – {dateTime(round.closesAt)}
                </Txt>
                {round.sealedBidsHidden ? (
                  <Txt translateText>Kapalı teklifler tur sona erene kadar gizlidir.</Txt>
                ) : null}
                {round.status === 'draft' && round.approvalStatus === 'approved' ? (
                  <Button
                    title="Turu aç"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await hosting.openHostingRound(round.publicId);
                        refresh();
                      })
                    }
                  />
                ) : null}
                {round.approvalStatus === 'rejected' ||
                round.approvalStatus === 'changes_requested' ? (
                  <>
                    <NativeForm
                      embedded
                      title="Turu düzenle"
                      fields={[
                        { name: 'opensAt', label: 'Başlangıç', kind: 'datetime' },
                        { name: 'closesAt', label: 'Bitiş', kind: 'datetime' },
                        { name: 'minimumCapacity', label: 'Asgari kapasite', kind: 'integer' },
                      ]}
                      initial={round}
                      onSubmit={async (v) => {
                        await hosting.updateHostingRound(
                          round.publicId,
                          updateEventHostingRoundRequestSchema.parse({
                            opensAt: text(v, 'opensAt'),
                            closesAt: text(v, 'closesAt'),
                            minimumCapacity: integer(v, 'minimumCapacity'),
                          }),
                        );
                        refresh();
                      }}
                    />
                    <Button
                      title="Yeniden onaya gönder"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await hosting.resubmitHostingRound(round.publicId);
                          refresh();
                        })
                      }
                    />
                  </>
                ) : null}
                {(round.offers ?? []).map((offer) => (
                  <Card key={offer.publicId}>
                    <Txt>{offer.venueIdentity.displayName}</Txt>
                    <Txt>{offer.participantBenefit}</Txt>
                    <Txt>Kapasite: {offer.reservedCapacity}</Txt>
                    <Txt>{offer.message}</Txt>
                    {round.status === 'closed' &&
                    !round.assignment &&
                    offer.status === 'submitted' ? (
                      <NativeForm
                        embedded
                        title="Ev sahibini seç"
                        fields={[
                          { name: 'reason', label: 'Gerekçe', kind: 'textarea', maxLength: 1000 },
                        ]}
                        onSubmit={async (v) => {
                          await hosting.selectHostingWinner(round.publicId, {
                            sourceOfferPublicId: offer.publicId,
                            reason: text(v, 'reason'),
                          });
                          refresh();
                        }}
                      />
                    ) : null}
                  </Card>
                ))}
                {round.assignment ? (
                  <Card>
                    <Txt large>{round.assignment.officialVenue.displayName}</Txt>
                    <Txt>{round.assignment.participantBenefit}</Txt>
                    <Txt>{statusLabel(round.assignment.status)}</Txt>
                  </Card>
                ) : null}
                {(round.status === 'closed' || round.status === 'failed') && !round.assignment ? (
                  <NativeForm
                    embedded
                    title="Yeniden açılma isteği"
                    fields={[
                      { name: 'reason', label: 'Gerekçe', kind: 'textarea' },
                      { name: 'closesAt', label: 'Yeni kapanış', kind: 'datetime' },
                    ]}
                    initial={{ closesAt: new Date(Date.now() + 86400_000).toISOString() }}
                    onSubmit={async (v) => {
                      await hosting.requestHostingRoundReopen(
                        round.publicId,
                        text(v, 'reason'),
                        text(v, 'closesAt'),
                      );
                      refresh();
                    }}
                  />
                ) : null}
              </Card>
            ))}
        </>
      )}
    </Query>
  );
}
