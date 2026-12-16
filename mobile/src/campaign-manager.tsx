import React, { useState } from 'react';
import {
  createPromoCampaignSchema,
  updatePromoCampaignSchema,
  promoCampaignResponseSchema,
  promoCampaignCategorySchema,
  type PromoCampaign,
} from '@sosyospark/contracts';
import * as campaigns from './reference-api/campaigns';
import { Query } from './screen-kit';
import { NativeForm, text, type FormSpec } from './native-form';
import { Button, Card, Field, Txt, styles, useAction } from './ui';
import { RemoteImage } from './remote-media';
import { QrScanner } from './qr';
import { chooseMedia, uploadMedia } from './media';
import { statusLabel, dateTime } from './format';

export function CampaignManager({
  organizationId,
  profileId,
  provinceId,
  districtId,
}: {
  organizationId: string;
  profileId: string;
  provinceId: string;
  districtId: string;
}) {
  const [creating, setCreating] = useState(false),
    [editing, setEditing] = useState<string | null>(null);
  const { busy, run } = useAction();
  return (
    <Query
      identity={`managed-campaigns/${organizationId}/${profileId}`}
      load={() => campaigns.fetchManagedCampaigns(organizationId, profileId)}
    >
      {(items, refresh) => (
        <>
          <Txt large translateText>
            Kampanyalar
          </Txt>
          <Button title="Kampanya oluştur" onPress={() => setCreating(!creating)} />
          {creating ? (
            <CampaignEditor
              profileId={profileId}
              provinceId={provinceId}
              districtId={districtId}
              onSaved={() => {
                setCreating(false);
                refresh();
              }}
            />
          ) : null}
          {items
            .filter((item) => item.organizationProfilePublicId === profileId)
            .map((item) => (
              <Card key={item.publicId}>
                {item.imageUrl ? <RemoteImage uri={item.imageUrl} style={styles.image} /> : null}
                <Txt large>{item.title}</Txt>
                <Txt>{item.benefitText}</Txt>
                <Txt muted>
                  {statusLabel(item.status)} · {dateTime(item.endsAt)}
                </Txt>
                <Txt>{item.rejectionReason}</Txt>
                {item.participantCount != null ? (
                  <Txt>
                    Alınan kod · {item.participantCount} · Kullanılan · {item.redeemedCount ?? 0} ·
                    Süresi dolan · {item.expiredCount ?? '—'}
                  </Txt>
                ) : null}
                {['draft', 'rejected', 'changes_requested'].includes(item.status) ? (
                  <>
                    <Button
                      secondary
                      title="Düzenle"
                      onPress={() => setEditing(editing === item.publicId ? null : item.publicId)}
                    />
                    <Button
                      secondary
                      title="Görsel yükle"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          const asset = await chooseMedia(false);
                          if (asset) {
                            await uploadMedia(
                              `/api/v1/campaigns/${item.publicId}/image`,
                              asset,
                              promoCampaignResponseSchema.parse,
                            );
                            refresh();
                          }
                        })
                      }
                    />
                    <Button
                      title="Onaya gönder"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await campaigns.submitCampaign(item.publicId);
                          refresh();
                        })
                      }
                    />
                  </>
                ) : null}
                {item.status === 'active' ? (
                  <Button
                    secondary
                    title="Duraklat"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await campaigns.pauseCampaign(item.publicId);
                        refresh();
                      })
                    }
                  />
                ) : null}
                {item.status === 'paused' ? (
                  <Button
                    secondary
                    title="Devam ettir"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await campaigns.resumeCampaign(item.publicId);
                        refresh();
                      })
                    }
                  />
                ) : null}
                {!['expired', 'cancelled'].includes(item.status) ? (
                  <Button
                    secondary
                    title="Arşivle"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await campaigns.archiveCampaign(item.publicId);
                        refresh();
                      })
                    }
                  />
                ) : null}
                {editing === item.publicId ? (
                  <CampaignEditor
                    item={item}
                    profileId={profileId}
                    provinceId={provinceId}
                    districtId={districtId}
                    onSaved={() => {
                      setEditing(null);
                      refresh();
                    }}
                  />
                ) : null}
              </Card>
            ))}
          {!items.length ? (
            <Card>
              <Txt muted translateText>
                Henüz bir kampanya yok.
              </Txt>
            </Card>
          ) : null}
          <CampaignCodeRedeemer />
        </>
      )}
    </Query>
  );
}
function CampaignEditor({
  item,
  profileId,
  provinceId,
  districtId,
  onSaved,
}: {
  item?: PromoCampaign;
  profileId: string;
  provinceId: string;
  districtId: string;
  onSaved: () => void;
}) {
  const fields: FormSpec[] = [
    { name: 'title', label: 'Başlık', maxLength: 120 },
    { name: 'description', label: 'Açıklama', kind: 'textarea', maxLength: 2000 },
    { name: 'benefitText', label: 'Sunulan avantaj', kind: 'textarea', maxLength: 240 },
    { name: 'termsText', label: 'Kullanım koşulları', kind: 'textarea', maxLength: 4000 },
    {
      name: 'category',
      label: 'Kategori',
      kind: 'select',
      options: promoCampaignCategorySchema.options.map((id) => ({
        id,
        name: {
          food: 'Yiyecek',
          beverage: 'İçecek',
          retail: 'Mağazacılık',
          services: 'Hizmetler',
          events: 'Etkinlikler',
          other: 'Diğer',
        }[id],
      })),
    },
    { name: 'startsAt', label: 'Başlangıç', kind: 'datetime' },
    { name: 'endsAt', label: 'Bitiş', kind: 'datetime' },
  ];
  return (
    <NativeForm
      embedded
      title={item ? 'Kampanyayı düzenle' : 'Kampanya oluştur'}
      fields={fields}
      initial={
        item ?? {
          category: 'other',
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
        }
      }
      onSubmit={async (v) => {
        const body = Object.fromEntries(fields.map((field) => [field.name, text(v, field.name)]));
        if (item)
          await campaigns.updateCampaign(item.publicId, updatePromoCampaignSchema.parse(body));
        else
          await campaigns.createCampaign(
            createPromoCampaignSchema.parse({
              ...body,
              organizationProfilePublicId: profileId,
              provinceId,
              districtId,
            }),
          );
        onSaved();
      }}
    />
  );
}
export function CampaignCodeRedeemer() {
  const [code, setCode] = useState(''),
    [lookup, setLookup] = useState<Awaited<ReturnType<typeof campaigns.lookupCampaignCode>> | null>(
      null,
    ),
    [used, setUsed] = useState(false);
  const { busy, run } = useAction();
  return (
    <Card>
      <Txt large translateText>
        Kampanya kodu doğrula
      </Txt>
      <QrScanner
        onScan={(value) => {
          if (busy) return;
          setCode(value.trim().toUpperCase());
          setLookup(null);
          setUsed(false);
        }}
      />
      <Field
        label="Kampanya kodu"
        editable={!busy}
        value={code}
        onChangeText={(v) => {
          setCode(v.toUpperCase());
          setLookup(null);
          setUsed(false);
        }}
        autoCapitalize="characters"
      />
      <Button
        secondary
        title="Kodu kontrol et"
        disabled={busy || !code.trim()}
        onPress={() =>
          void run(async () => {
            setLookup(await campaigns.lookupCampaignCode(code.trim()));
          })
        }
      />
      {lookup ? (
        <>
          <Txt>{lookup.participation.campaignTitle}</Txt>
          <Txt>{lookup.participation.benefitText}</Txt>
          <Txt>
            {lookup.participation.status === 'issued'
              ? 'Geçerli · Henüz kullanılmadı'
              : statusLabel(lookup.participation.status)}
          </Txt>
          <Txt>
            {lookup.participation.organizationName} ·{' '}
            {lookup.participation.redeemedAt
              ? new Date(lookup.participation.redeemedAt).toLocaleString('tr-TR')
              : ''}
          </Txt>
          {!used && lookup.participation.status === 'issued' ? (
            <Button
              title="Kullanımı onayla"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  try {
                    await campaigns.redeemCampaignCode(code.trim());
                  } catch (error) {
                    const latest = await campaigns.lookupCampaignCode(code.trim());
                    setLookup(latest);
                    if (latest.participation.status !== 'redeemed') throw error;
                    return;
                  }
                  setUsed(true);
                  setLookup(null);
                  setLookup(await campaigns.lookupCampaignCode(code.trim()));
                })
              }
            />
          ) : null}
        </>
      ) : null}
      {used ? <Txt translateText>Kod kullanıldı.</Txt> : null}
    </Card>
  );
}
