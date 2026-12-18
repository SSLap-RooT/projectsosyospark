import { locationField } from './business-coordinates';
import { CampaignPoster } from './campaign-poster';
import React, { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  createOrganizationRequestSchema,
  businessHandleIssue,
  createOrganizationProfileRequestSchema,
  updateOrganizationProfileRequestSchema,
  updateOrganizationRequestSchema,
  updateBusinessFacilitiesRequestSchema,
  organizationManageResponseSchema,
  BOOST_PACKAGES,
  type BoostPackageType,
  type OrganizationManage,
  type Post,
  type BusinessFacilities,
} from '@sosyospark/contracts';
import * as orgs from './reference-api/organizations';
import { api } from './runtime';
import { useApp } from './app-context';
import { Query, Pages, Tabs } from './screen-kit';
import { BusinessHandleField } from './business-handle';
import { GeoForm } from './geo-form';
import {
  NativeForm,
  text,
  integer,
  optionalText,
  type FormSpec,
  type FormValues,
} from './native-form';
import { Button, Card, Txt, styles, useAction } from './ui';
import { Avatar, RemoteImage } from './remote-media';
import { NativeBusinessCard } from './explore';
import { chooseMedia, uploadMedia } from './media';
import { useFeatureCopy, useMessages } from './locale';
import { BusinessReviews } from './review-pages';
import { ReportForm } from './safety-pages';
import * as campaigns from './reference-api/campaigns';
import { money } from './format';
import { sharePrivateDocument } from './private-document';

export function NativeOrganizationPage({
  slug,
  renderPost,
}: {
  slug: string;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  const { navigate } = useApp(),
    { busy, run } = useAction();
  const [section, setSection] = useState('posts'),
    [reporting, setReporting] = useState(false);
  return (
    <Query identity={`organization/${slug}`} load={() => orgs.fetchOrganization(slug)}>
      {(organization, refresh) => (
        <>
          <NativeBusinessCard organization={organization} navigate={navigate} />
          <Card>
            {organization.type === 'business' ? <Txt muted>@{organization.slug}</Txt> : null}
            <Txt>{organization.description}</Txt>
            <Txt muted>{organization.followerCount} takipçi</Txt>
            <Button
              title={organization.followedByViewer ? 'Takibi bırak' : 'Takip et'}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  if (organization.followedByViewer) await orgs.unfollowOrganization(slug);
                  else await orgs.followOrganization(slug);
                  refresh();
                })
              }
            />
            {organization.viewerCanManage ? (
              <Button
                secondary
                title="Kuruluşu yönet"
                onPress={() => navigate({ name: 'myOrganizations' })}
              />
            ) : null}
            <Button secondary title="Bildir" onPress={() => setReporting(!reporting)} />
            {reporting ? (
              <ReportForm
                targetType="organization_profile"
                targetPublicId={organization.publicId}
              />
            ) : null}
          </Card>
          <Tabs
            value={section}
            onChange={setSection}
            items={[
              { id: 'posts', label: 'Gönderiler' },
              { id: 'about', label: 'Hakkında' },
              { id: 'gallery', label: 'Galeri' },
              { id: 'announcements', label: 'Duyurular' },
              { id: 'menu', label: 'Menü' },
              { id: 'facilities', label: 'İmkanlar' },
              { id: 'reviews', label: 'Değerlendirmeler' },
              { id: 'campaigns', label: 'Kampanyalar' },
            ]}
          />
          {section === 'posts' ? (
            <Pages
              embedded
              identity={`organization-posts/${slug}`}
              load={async (cursor) => {
                const data = await orgs.fetchOrganizationPosts(slug, cursor);
                return { items: data.posts, nextCursor: data.nextCursor };
              }}
              itemKey={(post) => post.publicId}
              empty="Henüz bir paylaşım yok."
              render={renderPost}
            />
          ) : null}
          {section === 'about' ? (
            <Card>
              <Txt>{organization.addressText}</Txt>
              {organization.publicPhone ? (
                <Button
                  secondary
                  title={organization.publicPhone}
                  onPress={() => void Linking.openURL(`tel:${organization.publicPhone}`)}
                />
              ) : null}
              {organization.publicEmail ? (
                <Button
                  secondary
                  title={organization.publicEmail}
                  onPress={() => void Linking.openURL(`mailto:${organization.publicEmail}`)}
                />
              ) : null}
              {organization.websiteUrl ? (
                <Button
                  secondary
                  title="Web sitesi"
                  onPress={() => {
                    if (/^https?:\/\//i.test(organization.websiteUrl!))
                      void Linking.openURL(organization.websiteUrl!);
                  }}
                />
              ) : null}
              {organization.openingHours?.days.map((day) => (
                <Txt key={day.weekday}>
                  {
                    ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'][
                      day.weekday
                    ]
                  }
                  : {day.closed ? 'Kapalı' : `${day.open}–${day.close}`}
                </Txt>
              ))}
            </Card>
          ) : null}
          {section === 'gallery' ? <OrganizationGallery id={slug} /> : null}
          {section === 'announcements' ? <OrganizationAnnouncements id={slug} /> : null}
          {section === 'menu' ? <OrganizationMenu id={slug} /> : null}
          {section === 'facilities' ? (
            <>
              <OrganizationFacilities id={slug} />
              <OrganizationAmenities id={slug} />
            </>
          ) : null}
          {section === 'reviews' ? <BusinessReviews slug={slug} /> : null}
          {section === 'campaigns' ? (
            <Query
              embedded
              identity={`${slug}/campaigns`}
              load={() => campaigns.fetchCampaigns({ limit: 20, organizationSlug: slug })}
            >
              {(data) =>
                data.campaigns.length ? (
                  data.campaigns.map((campaign) => (
                    <Card key={campaign.publicId}>
                      {campaign.imageUrl ? (
                        <CampaignPoster compact uri={campaign.imageUrl} title={campaign.title} />
                      ) : null}
                      <Txt large>{campaign.title}</Txt>
                      <Txt>{campaign.benefitText}</Txt>
                      <Button
                        secondary
                        title="Kampanyayı incele"
                        onPress={() => navigate({ name: 'campaign', id: campaign.publicId })}
                      />
                    </Card>
                  ))
                ) : (
                  <Card>
                    <Txt muted>Aktif kampanya yok.</Txt>
                  </Card>
                )
              }
            </Query>
          ) : null}
        </>
      )}
    </Query>
  );
}

export function MyOrganizationsPage() {
  const { navigate } = useApp();
  return (
    <Pages
      identity="my-organizations"
      load={async (cursor) => {
        const data = await orgs.fetchMine({ limit: 20, cursor });
        return { items: data.organizations, nextCursor: data.nextCursor };
      }}
      itemKey={(organization) => organization.publicId}
      empty="Henüz bağlı bir kuruluşun yok."
      header={
        <>
          <Txt large>Kuruluşlarım</Txt>
          <Button
            title="Kuruluş başvurusu"
            onPress={() => navigate({ name: 'organizationApply' })}
          />
        </>
      }
      render={(organization) => (
        <Card>
          <Txt large>{organization.legalName}</Txt>
          <Txt muted>{organization.status}</Txt>
          <Button
            title="Kuruluşu yönet"
            onPress={() => navigate({ name: 'organizationManage', id: organization.publicId })}
          />
        </Card>
      )}
    />
  );
}
export function FollowingOrganizationsPage() {
  const { navigate } = useApp();
  return (
    <Pages
      identity="following-organizations"
      load={async (cursor) => {
        const data = await orgs.fetchFollowingOrganizations({ limit: 20, cursor });
        return { items: data.organizations, nextCursor: data.nextCursor };
      }}
      itemKey={(organization) => organization.publicId}
      empty="Henüz bir kuruluş takip etmiyorsun."
      header={<Txt large>Takip ettiklerim</Txt>}
      render={(organization) => (
        <NativeBusinessCard organization={organization} navigate={navigate} />
      )}
    />
  );
}
const profileFields: FormSpec[] = [
  { name: 'displayName', label: 'Görünen ad', maxLength: 160 },
  { name: 'description', label: 'Açıklama', kind: 'textarea', maxLength: 2000 },
  { name: 'addressText', label: 'Adres', kind: 'textarea', maxLength: 500 },
  { name: 'publicPhone', label: 'Telefon', kind: 'phone' },
  { name: 'publicEmail', label: 'E-posta', kind: 'email' },
  { name: 'websiteUrl', label: 'Web sitesi', kind: 'url' },
];
function profileInput(values: FormValues, nullable = false) {
  return {
    displayName: text(values, 'displayName'),
    provinceId: text(values, 'provinceId'),
    districtId: text(values, 'districtId'),
    ...Object.fromEntries(
      ['description', 'addressText', 'publicPhone', 'publicEmail', 'websiteUrl']
        .filter((key) => nullable || text(values, key))
        .map((key) => [key, nullable ? optionalText(values, key) : text(values, key)]),
    ),
  };
}
export function OrganizationApplyPage() {
  const t = useFeatureCopy('businessHandle');
  const [handleError, setHandleError] = useState('');
  const { user, navigate } = useApp();
  return (
    <GeoForm
      title="Kuruluş başvurusu"
      fields={[
        {
          name: 'type',
          label: 'Kuruluş türü',
          resets: ['mapLocation'],
          kind: 'select',
          options: [
            { id: 'business', name: 'İşletme' },
            { id: 'municipality', name: 'Belediye' },
            { id: 'university', name: 'Üniversite' },
            { id: 'institution', name: 'Kurum' },
          ],
        },
        { name: 'legalName', label: 'Resmî unvan', maxLength: 160 },
        {
          name: 'businessHandle',
          label: t.label,
          visible: (v) => v.type === 'business',
          render: ({ value, onChange, disabled }) => (
            <BusinessHandleField
              value={String(value ?? '')}
              onChange={(v) => {
                onChange(v);
                setHandleError('');
              }}
              error={handleError}
              disabled={disabled}
              application
            />
          ),
        },
        { name: 'taxNumber', label: 'Vergi numarası' },
        { name: 'registrationNumber', label: 'Sicil numarası' },
        ...profileFields,
        { ...locationField, visible: (v) => v.type === 'business' },
      ]}
      initial={{
        type: 'business',
        provinceId: user.location?.provinceId ?? '',
        districtId: user.location?.districtId ?? '',
      }}
      onSubmit={async (values) => {
        const business = text(values, 'type') === 'business';
        const handle = text(values, 'businessHandle');
        if (business && !values.mapLocation) {
          Alert.alert('Koordinatları girip müşteri girişini doğrula.');
          return;
        }
        const issue = business ? businessHandleIssue(handle) : null;
        if (issue) {
          setHandleError(t[issue]);
          return;
        }
        try {
          const result = await orgs.createOrganization(
            createOrganizationRequestSchema.parse({
              ...profileInput(values),
              type: text(values, 'type'),
              ...(business ? { businessHandle: handle, mapLocation: values.mapLocation } : {}),
              legalName: text(values, 'legalName'),
              ...(text(values, 'taxNumber') ? { taxNumber: text(values, 'taxNumber') } : {}),
              ...(text(values, 'registrationNumber')
                ? { registrationNumber: text(values, 'registrationNumber') }
                : {}),
            }),
          );
          navigate({ name: 'organizationManage', id: result.publicId });
        } catch (cause) {
          if (cause instanceof orgs.OrganizationsApiError && cause.code === 'USERNAME_TAKEN') {
            setHandleError(t.unavailable);
            return;
          }
          throw cause;
        }
      }}
    />
  );
}

export function OrganizationProfileEditor({
  organization,
  profile,
  onSaved,
}: {
  organization: OrganizationManage;
  profile?: OrganizationManage['profiles'][number];
  onSaved: () => void;
}) {
  return (
    <GeoForm
      embedded
      title={profile ? 'Profil bilgileri' : 'Şube ekle'}
      fields={
        !profile && organization.type === 'business'
          ? [...profileFields, locationField]
          : profileFields
      }
      initial={
        profile
          ? { ...profile, provinceId: profile.province.id, districtId: profile.district.id }
          : {}
      }
      onSubmit={async (values) => {
        if (!profile && organization.type === 'business' && !values.mapLocation) {
          Alert.alert('Koordinatları girip müşteri girişini doğrula.');
          return;
        }
        if (profile)
          await orgs.updateOrganizationProfile(
            organization.publicId,
            profile.publicId,
            updateOrganizationProfileRequestSchema.parse(profileInput(values, true)),
          );
        else
          await orgs.createOrganizationProfile(
            organization.publicId,
            createOrganizationProfileRequestSchema.parse({
              ...profileInput(values),
              mapLocation: values.mapLocation,
            }),
          );
        onSaved();
      }}
    />
  );
}

export function OrganizationManagePage({
  id,
  initialSection = 'general',
  renderPost,
  composer,
  sectionOnly = false,
}: {
  id: string;
  initialSection?: string;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
  composer: (organization: OrganizationManage, refresh: () => void) => React.ReactNode;
  sectionOnly?: boolean;
}) {
  const [section, setSection] = useState(initialSection),
    [profileId, setProfileId] = useState<string | null>(null);
  const { navigate } = useApp(),
    { busy, run } = useAction();
  return (
    <Query identity={`organization-manage/${id}`} load={() => orgs.fetchManage(id)}>
      {(organization, refresh) => {
        const profile =
          organization.profiles.find((p) => p.publicId === profileId) ?? organization.profiles[0];
        const canManage =
          profile?.viewerCanManage ||
          organization.profiles.some((p) => p.viewerRole === 'owner' || p.viewerRole === 'admin');
        return (
          <>
            <Txt large>{organization.legalName}</Txt>
            <Txt muted>{organization.status}</Txt>
            {organization.status !== 'active' && canManage ? (
              <Button
                secondary
                title={
                  organization.type === 'business'
                    ? 'Vergi levhasını kontrol et'
                    : 'Resmî yetki belgesini kontrol et'
                }
                onPress={() => setSection('documents')}
              />
            ) : null}
            {organization.rejectionReason ? (
              <Card>
                <Txt>{organization.rejectionReason}</Txt>
              </Card>
            ) : null}
            {organization.profiles.length > 1 ? (
              <Tabs
                value={profile?.publicId ?? ''}
                onChange={setProfileId}
                items={organization.profiles.map((p) => ({ id: p.publicId, label: p.displayName }))}
              />
            ) : null}
            {!sectionOnly ? (
              <Tabs
                value={section}
                onChange={setSection}
                items={[
                  { id: 'general', label: 'Genel' },
                  { id: 'profiles', label: 'Şubeler' },
                  { id: 'documents', label: 'Belgeler' },
                  { id: 'staff', label: 'Personel' },
                  { id: 'posts', label: 'Gönderiler' },
                  { id: 'announcements', label: 'Duyurular' },
                  { id: 'menu', label: 'Menü' },
                  { id: 'facilities', label: 'İmkanlar' },
                  { id: 'gallery', label: 'Galeri' },
                ]}
              />
            ) : null}
            {section === 'general' ? (
              <>
                <Card>
                  {profile ? (
                    <>
                      {organization.type === 'business' &&
                      profile.status === 'active' &&
                      ['owner', 'admin'].includes(profile.viewerRole ?? '') ? (
                        <Button
                          title="Canlı Harita • İşletme konumu ve ikon"
                          onPress={() => navigate({ name: 'mapPin', profile: profile.publicId })}
                        />
                      ) : null}
                      <Avatar uri={profile.logoUrl} name={profile.displayName} size={72} />
                      {profile.coverUrl ? (
                        <RemoteImage uri={profile.coverUrl} style={styles.image} />
                      ) : null}
                      <Button
                        secondary
                        title="Herkese açık profil"
                        onPress={() => navigate({ name: 'organization', slug: profile.slug })}
                      />
                    </>
                  ) : null}
                  {canManage ? (
                    <>
                      <Button
                        secondary
                        title="Logo değiştir"
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            const asset = await chooseMedia(false);
                            if (asset) {
                              await uploadMedia(
                                `/api/v1/organizations/${encodeURIComponent(id)}/logo`,
                                asset,
                                organizationManageResponseSchema.parse,
                              );
                              refresh();
                            }
                          })
                        }
                      />
                      <Button
                        secondary
                        title="Kapak değiştir"
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            const asset = await chooseMedia(false);
                            if (asset) {
                              await uploadMedia(
                                `/api/v1/organizations/${encodeURIComponent(id)}/cover${profile ? `?profilePublicId=${profile.publicId}` : ''}`,
                                asset,
                                (v) => v,
                              );
                              refresh();
                            }
                          })
                        }
                      />
                      {['draft', 'rejected', 'changes_requested'].includes(organization.status) ? (
                        <Button
                          title="Onaya gönder"
                          disabled={busy}
                          onPress={() =>
                            void run(async () => {
                              await orgs.submitOrganization(id);
                              refresh();
                            })
                          }
                        />
                      ) : null}
                    </>
                  ) : null}
                </Card>
                {canManage ? (
                  <>
                    <NativeForm
                      embedded
                      title="Resmî bilgiler"
                      fields={[
                        { name: 'legalName', label: 'Resmî unvan' },
                        { name: 'registrationNumber', label: 'Sicil numarası' },
                        { name: 'taxNumber', label: 'Vergi numarası' },
                      ]}
                      initial={{
                        legalName: organization.legalName,
                        registrationNumber: organization.registrationNumber ?? '',
                      }}
                      onSubmit={async (values) => {
                        await orgs.updateOrganization(
                          id,
                          updateOrganizationRequestSchema.parse({
                            legalName: text(values, 'legalName'),
                            ...(text(values, 'registrationNumber')
                              ? { registrationNumber: text(values, 'registrationNumber') }
                              : {}),
                            ...(text(values, 'taxNumber')
                              ? { taxNumber: text(values, 'taxNumber') }
                              : {}),
                          }),
                        );
                        refresh();
                      }}
                    />
                    {profile ? (
                      <>
                        <OrganizationProfileEditor
                          key={profile.publicId}
                          organization={organization}
                          profile={profile}
                          onSaved={refresh}
                        />
                        <OpeningHoursEditor
                          key={`hours-${profile.publicId}`}
                          id={id}
                          profile={profile}
                          refresh={refresh}
                        />
                      </>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : null}
            {section === 'profiles' ? (
              <>
                {organization.profiles.map((p) => (
                  <Card key={p.publicId}>
                    <Txt large>{p.displayName}</Txt>
                    <Txt muted>
                      {p.district.name} · {p.province.name}
                    </Txt>
                    {canManage ? (
                      <OrganizationProfileEditor
                        organization={organization}
                        profile={p}
                        onSaved={refresh}
                      />
                    ) : null}
                  </Card>
                ))}
                {canManage ? (
                  <OrganizationProfileEditor organization={organization} onSaved={refresh} />
                ) : null}
              </>
            ) : null}
            {section === 'documents' ? (
              <OrganizationDocuments id={id} canManage={canManage} />
            ) : null}
            {section === 'staff' ? <OrganizationStaff id={id} canManage={canManage} /> : null}
            {section === 'posts' ? (
              <>
                {canManage ? composer(organization, refresh) : null}
                <ManagedOrganizationPosts id={id} canManage={!!canManage} renderPost={renderPost} />
              </>
            ) : null}
            {section === 'announcements' ? <OrganizationAnnouncements id={id} managed /> : null}
            {section === 'menu' ? <OrganizationMenu id={id} managed /> : null}
            {section === 'facilities' ? (
              <>
                <OrganizationFacilities id={id} managed />
                <OrganizationAmenities id={id} managed />
              </>
            ) : null}
            {section === 'gallery' ? (
              <OrganizationGallery id={id} profileId={profile?.publicId} managed />
            ) : null}
          </>
        );
      }}
    </Query>
  );
}

function OpeningHoursEditor({
  id,
  profile,
  refresh,
}: {
  id: string;
  profile: OrganizationManage['profiles'][number];
  refresh: () => void;
}) {
  const days = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const initial = Object.fromEntries(
    days.flatMap((_, i) => {
      const current = profile.openingHours?.days.find((day) => day.weekday === i + 1);
      return [
        [`closed-${i}`, current?.closed ?? false],
        [`open-${i}`, current?.open ?? '09:00'],
        [`close-${i}`, current?.close ?? '18:00'],
      ];
    }),
  );
  return (
    <NativeForm
      embedded
      title="Çalışma saatleri"
      fields={days.flatMap((day, i) => [
        { name: `closed-${i}`, label: `${day} · Kapalı`, kind: 'check' as const },
        {
          name: `open-${i}`,
          label: `${day} · Açılış`,
          hint: 'HH:mm',
          visible: (v: FormValues) => !v[`closed-${i}`],
        },
        {
          name: `close-${i}`,
          label: `${day} · Kapanış`,
          hint: 'HH:mm',
          visible: (v: FormValues) => !v[`closed-${i}`],
        },
      ])}
      initial={initial}
      onSubmit={async (v) => {
        await orgs.updateOpeningHours(id, {
          days: days.map((_, i) => ({
            weekday: i + 1,
            closed: v[`closed-${i}`] === true,
            open: v[`closed-${i}`] ? null : text(v, `open-${i}`),
            close: v[`closed-${i}`] ? null : text(v, `close-${i}`),
          })),
        });
        refresh();
      }}
    />
  );
}

function OrganizationDocuments({ id, canManage }: { id: string; canManage: boolean }) {
  const { busy, run } = useAction();
  const [kind, setKind] = useState('tax_certificate');
  return (
    <Query
      embedded
      identity={`organization-documents/${id}`}
      load={() => orgs.fetchOrganizationDocuments(id)}
    >
      {(documents, refresh) => (
        <>
          {documents.map((document) => (
            <Card key={document.publicId}>
              <Txt>
                {
                  {
                    tax_certificate: 'Vergi levhası',
                    official_authorization: 'Resmî yetki belgesi',
                    registration_document: 'Kayıt belgesi',
                    other: 'Diğer',
                  }[document.documentType]
                }
              </Txt>
              <Txt muted>
                {document.status === 'accepted'
                  ? 'Kabul edildi'
                  : document.status === 'pending'
                    ? 'İncelemede'
                    : 'Düzeltme gerekli'}
              </Txt>
              <Txt>{document.rejectionReason}</Txt>
              <Txt muted>{Math.ceil(document.sizeBytes / 1024)} KB</Txt>
              <Button
                secondary
                title="Belgeyi aç"
                disabled={busy}
                onPress={() =>
                  void run(() =>
                    sharePrivateDocument(
                      `/api/v1/organizations/${encodeURIComponent(id)}/documents/${document.publicId}`,
                      document.mimeType,
                    ),
                  )
                }
              />
            </Card>
          ))}
          {canManage ? (
            <Card>
              <Tabs
                value={kind}
                onChange={setKind}
                items={[
                  { id: 'tax_certificate', label: 'Vergi levhası' },
                  { id: 'official_authorization', label: 'Yetki belgesi' },
                  { id: 'registration_document', label: 'Sicil belgesi' },
                  { id: 'other', label: 'Diğer' },
                ]}
              />
              <Button
                title="Belge yükle"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    const value = await DocumentPicker.getDocumentAsync({
                      type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
                      copyToCacheDirectory: true,
                    });
                    if (value.canceled) return;
                    const file = value.assets[0];
                    if (!file) return;
                    await uploadMedia(
                      `/api/v1/organizations/${encodeURIComponent(id)}/documents?documentType=${kind}`,
                      { uri: file.uri, mimeType: file.mimeType, fileName: file.name },
                      (v) => v,
                    );
                    refresh();
                  })
                }
              />
            </Card>
          ) : null}
        </>
      )}
    </Query>
  );
}
function OrganizationStaff({ id, canManage }: { id: string; canManage: boolean }) {
  const { busy, run } = useAction();
  return (
    <Query
      embedded
      identity={`organization-staff/${id}`}
      load={() => orgs.fetchOrganizationMembers(id)}
    >
      {(members, refresh) => (
        <>
          {members.map((member) => (
            <Card key={member.username}>
              <Txt>
                {member.firstName} {member.lastName}
              </Txt>
              <Txt muted>
                {member.role} · {member.status}
              </Txt>
              {canManage && member.role !== 'owner' ? (
                <>
                  <NativeForm
                    embedded
                    title="Yetki değiştir"
                    fields={[
                      {
                        name: 'role',
                        label: 'Rol',
                        kind: 'select',
                        options: [
                          { id: 'admin', name: 'Yönetici' },
                          { id: 'staff', name: 'Personel' },
                        ],
                      },
                    ]}
                    initial={{ role: member.role }}
                    onSubmit={async (v) => {
                      await orgs.changeOrganizationMemberRole(id, member.username, {
                        role: text(v, 'role') as 'admin' | 'staff',
                      });
                      refresh();
                    }}
                  />
                  <Button
                    secondary
                    title="Yetkiyi kaldır"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await orgs.revokeOrganizationMember(id, member.username);
                        refresh();
                      })
                    }
                  />
                </>
              ) : null}
            </Card>
          ))}
          {canManage ? (
            <NativeForm
              embedded
              title="Personel davet et"
              fields={[
                { name: 'email', label: 'E-posta', kind: 'email' },
                {
                  name: 'role',
                  label: 'Rol',
                  kind: 'select',
                  options: [
                    { id: 'admin', name: 'Yönetici' },
                    { id: 'staff', name: 'Personel' },
                  ],
                },
              ]}
              initial={{ role: 'staff' }}
              onSubmit={async (v) => {
                await orgs.inviteOrganizationMember(id, {
                  email: text(v, 'email'),
                  role: text(v, 'role') as 'admin' | 'staff',
                });
                refresh();
              }}
            />
          ) : null}
        </>
      )}
    </Query>
  );
}
export function OrganizationGallery({
  id,
  profileId,
  managed = false,
}: {
  id: string;
  profileId?: string;
  managed?: boolean;
}) {
  const { busy, run } = useAction();
  return (
    <Query
      embedded
      identity={`organization-gallery/${id}/${profileId}/${managed}`}
      load={() =>
        managed ? orgs.fetchManagedGallery(id, profileId) : orgs.fetchOrganizationGallery(id)
      }
    >
      {(images, refresh) => (
        <>
          {images.length ? (
            images.map((image) => (
              <Card key={image.publicId}>
                <RemoteImage
                  uri={image.imageUrl}
                  style={styles.image}
                  accessibilityLabel={image.altText ?? 'Galeri fotoğrafı'}
                />
                {managed ? (
                  <Button
                    secondary
                    title="Fotoğrafı kaldır"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await orgs.deleteOrganizationGalleryImage(id, image.publicId);
                        refresh();
                      })
                    }
                  />
                ) : null}
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted>Galeride henüz bir fotoğraf yok.</Txt>
            </Card>
          )}
          {managed ? (
            <Button
              secondary
              title="Fotoğraf ekle"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const asset = await chooseMedia(false);
                  if (asset) {
                    await uploadMedia(
                      `/api/v1/organizations/${encodeURIComponent(id)}/gallery${profileId ? `?profilePublicId=${profileId}` : ''}`,
                      asset,
                      (v) => v,
                    );
                    refresh();
                  }
                })
              }
            />
          ) : null}
        </>
      )}
    </Query>
  );
}
export function OrganizationFacilities({ id, managed = false }: { id: string; managed?: boolean }) {
  const t = useFeatureCopy('facilities');
  return (
    <Query
      embedded
      identity={`organization-facilities/${id}/${managed}`}
      load={() =>
        managed ? orgs.fetchManagedFacilities(id) : orgs.fetchOrganizationFacilities(id)
      }
    >
      {(facilities, refresh) =>
        managed ? (
          <NativeForm
            embedded
            title={t.title}
            lead={t.lead}
            fields={[
              { name: 'maxCapacity', label: t.capacity, kind: 'integer', hint: t.capacityHelp },
              {
                name: 'serviceType',
                label: t.serviceType,
                kind: 'select',
                options: [
                  { id: 'SELF_SERVICE', name: t.service.SELF_SERVICE },
                  { id: 'WAITER_SERVICE', name: t.service.WAITER_SERVICE },
                ],
              },
              ...(
                [
                  'hasInternet',
                  'smokingAllowed',
                  'hasKidsArea',
                  'hasAlcoholService',
                  'hasAirConditioning',
                  'hasMusic',
                ] as const
              ).map((name) => ({ name, label: t.fields[name].label, kind: 'check' as const })),
              {
                name: 'customFacilities',
                label: 'Diğer imkanlar',
                kind: 'textarea',
                hint: 'Her satıra bir imkan yaz.',
              },
            ]}
            initial={{ ...facilities, customFacilities: facilities.customFacilities.join('\n') }}
            onSubmit={async (values) => {
              await orgs.updateOrganizationFacilities(
                id,
                updateBusinessFacilitiesRequestSchema.parse({
                  maxCapacity: text(values, 'maxCapacity') ? integer(values, 'maxCapacity') : null,
                  serviceType: optionalText(values, 'serviceType'),
                  ...Object.fromEntries(
                    [
                      'hasInternet',
                      'smokingAllowed',
                      'hasKidsArea',
                      'hasAlcoholService',
                      'hasAirConditioning',
                      'hasMusic',
                    ].map((key) => [key, values[key] === true]),
                  ),
                  customFacilities: text(values, 'customFacilities')
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                }),
              );
              refresh();
            }}
          />
        ) : (
          <Card>
            <Txt large>{t.title}</Txt>
            {facilities.declared ? (
              <>
                {facilities.maxCapacity ? (
                  <Txt>
                    {t.capacityPublic}: {facilities.maxCapacity}
                  </Txt>
                ) : null}
                {facilities.serviceType ? <Txt>{t.service[facilities.serviceType]}</Txt> : null}
                {(
                  [
                    'hasInternet',
                    'smokingAllowed',
                    'hasKidsArea',
                    'hasAlcoholService',
                    'hasAirConditioning',
                    'hasMusic',
                  ] as const
                )
                  .filter((key) => facilities[key])
                  .map((key) => (
                    <Txt key={key}>{t.fields[key].publicLabel}</Txt>
                  ))}
                {facilities.customFacilities.map((item) => (
                  <Txt key={item}>{item}</Txt>
                ))}
              </>
            ) : (
              <Txt muted>{t.empty}</Txt>
            )}
          </Card>
        )
      }
    </Query>
  );
}

export function OrganizationMenu({ id, managed = false }: { id: string; managed?: boolean }) {
  const { busy, run } = useAction();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <Query
      embedded
      identity={`organization-menu/${id}/${managed}`}
      load={() => (managed ? orgs.fetchManagedMenu(id) : orgs.fetchOrganizationMenu(id))}
    >
      {(categories, refresh) => (
        <>
          {categories
            .filter((category) => managed || category.active)
            .map((category) => (
              <Card key={category.publicId}>
                <Txt large>{category.name}</Txt>
                {managed ? (
                  <View style={styles.row}>
                    <Button
                      secondary
                      title={category.active ? 'Kategoriyi gizle' : 'Kategoriyi göster'}
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await orgs.updateMenuCategory(id, category.publicId, {
                            active: !category.active,
                          });
                          refresh();
                        })
                      }
                    />
                    <Button
                      secondary
                      title="Kategoriyi düzenle"
                      onPress={() =>
                        setEditing(editing === category.publicId ? null : category.publicId)
                      }
                    />
                  </View>
                ) : null}
                {editing === category.publicId ? (
                  <NativeForm
                    embedded
                    title="Kategori"
                    fields={[
                      { name: 'name', label: 'Ad' },
                      { name: 'position', label: 'Sıra', kind: 'integer' },
                    ]}
                    initial={category}
                    onSubmit={async (v) => {
                      await orgs.updateMenuCategory(id, category.publicId, {
                        name: text(v, 'name'),
                        position: integer(v, 'position'),
                      });
                      refresh();
                    }}
                  />
                ) : null}
                {category.items
                  .filter((item) => managed || item.active)
                  .map((item) => (
                    <Card key={item.publicId}>
                      {item.imageUrl ? (
                        <RemoteImage uri={item.imageUrl} style={styles.image} />
                      ) : null}
                      <Txt>{item.name}</Txt>
                      <Txt muted>{item.description}</Txt>
                      <Txt>{money(item.priceKurus)}</Txt>
                      {managed ? (
                        <>
                          <Button
                            secondary
                            title="Ürünü düzenle"
                            onPress={() =>
                              setEditing(editing === item.publicId ? null : item.publicId)
                            }
                          />
                          <Button
                            secondary
                            title="Ürün fotoğrafı"
                            disabled={busy}
                            onPress={() =>
                              void run(async () => {
                                const asset = await chooseMedia(false);
                                if (asset) {
                                  await uploadMedia(
                                    `/api/v1/organizations/${encodeURIComponent(id)}/menu-items/${item.publicId}/image`,
                                    asset,
                                    (v) => v,
                                  );
                                  refresh();
                                }
                              })
                            }
                          />
                          <Button
                            secondary
                            title={item.active ? 'Ürünü gizle' : 'Ürünü göster'}
                            disabled={busy}
                            onPress={() =>
                              void run(async () => {
                                await orgs.updateMenuItem(id, item.publicId, {
                                  active: !item.active,
                                });
                                refresh();
                              })
                            }
                          />
                          {editing === item.publicId ? (
                            <MenuItemEditor id={id} item={item} onSaved={refresh} />
                          ) : null}
                        </>
                      ) : null}
                    </Card>
                  ))}
                {managed ? (
                  <MenuItemEditor id={id} categoryId={category.publicId} onSaved={refresh} />
                ) : null}
              </Card>
            ))}
          {!categories.length ? (
            <Card>
              <Txt muted>Menü henüz eklenmemiş.</Txt>
            </Card>
          ) : null}
          {managed ? (
            <NativeForm
              embedded
              title="Menü kategorisi ekle"
              fields={[{ name: 'name', label: 'Kategori adı', maxLength: 80 }]}
              onSubmit={async (v) => {
                await orgs.createMenuCategory(id, text(v, 'name'));
                refresh();
              }}
            />
          ) : null}
        </>
      )}
    </Query>
  );
}
function MenuItemEditor({
  id,
  categoryId,
  item,
  onSaved,
}: {
  id: string;
  categoryId?: string;
  item?: {
    publicId: string;
    name: string;
    description: string | null;
    priceKurus: number;
    position: number;
  };
  onSaved: () => void;
}) {
  return (
    <NativeForm
      embedded
      title={item ? 'Menü ürününü düzenle' : 'Menü ürünü ekle'}
      fields={[
        { name: 'name', label: 'Ad', maxLength: 120 },
        { name: 'description', label: 'Açıklama', kind: 'textarea', maxLength: 400 },
        { name: 'price', label: 'Fiyat (TL)', kind: 'money' },
        { name: 'position', label: 'Sıra', kind: 'integer' },
      ]}
      initial={{
        name: item?.name ?? '',
        description: item?.description ?? '',
        price: item
          ? `${BigInt(item.priceKurus) / 100n},${String(BigInt(item.priceKurus) % 100n).padStart(2, '0')}`
          : '',
        position: item?.position ?? 0,
      }}
      onSubmit={async (v) => {
        const normalized = text(v, 'price').replace(',', '.');
        const parts = normalized.split('.');
        if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error('Invalid price');
        const amount = BigInt(parts[0]!) * 100n + BigInt((parts[1] ?? '').padEnd(2, '0'));
        if (amount > 99999999n) throw new Error('Invalid price');
        const body = {
          name: text(v, 'name'),
          description: text(v, 'description'),
          priceKurus: Number(amount),
          position: integer(v, 'position'),
        };
        if (item) await orgs.updateMenuItem(id, item.publicId, body);
        else if (categoryId) await orgs.createMenuItem(id, categoryId, body);
        onSaved();
      }}
    />
  );
}

export function OrganizationAnnouncements({
  id,
  managed = false,
}: {
  id: string;
  managed?: boolean;
}) {
  const { busy, run } = useAction();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <Query
      embedded
      identity={`organization-announcements/${id}/${managed}`}
      load={() =>
        managed ? orgs.fetchManagedAnnouncements(id) : orgs.fetchOrganizationAnnouncements(id)
      }
    >
      {(announcements, refresh) => (
        <>
          {announcements.map((announcement) => (
            <Card key={announcement.publicId}>
              <Txt large>{announcement.title}</Txt>
              <Txt>{announcement.body}</Txt>
              {managed ? (
                <>
                  <Button
                    secondary
                    title="Düzenle"
                    onPress={() =>
                      setEditing(editing === announcement.publicId ? null : announcement.publicId)
                    }
                  />
                  {editing === announcement.publicId ? (
                    <NativeForm
                      embedded
                      title="Duyuruyu düzenle"
                      fields={[
                        { name: 'title', label: 'Başlık', maxLength: 120 },
                        { name: 'body', label: 'Duyuru', kind: 'textarea', maxLength: 4000 },
                      ]}
                      initial={announcement}
                      onSubmit={async (v) => {
                        await orgs.updateOrganizationAnnouncement(id, announcement.publicId, {
                          title: text(v, 'title'),
                          body: text(v, 'body'),
                        });
                        setEditing(null);
                        refresh();
                      }}
                    />
                  ) : null}
                  <View style={styles.row}>
                    <Button
                      title="Yayınla"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await orgs.publishOrganizationAnnouncement(id, announcement.publicId);
                          refresh();
                        })
                      }
                    />
                    <Button
                      secondary
                      title="Arşivle"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await orgs.archiveOrganizationAnnouncement(id, announcement.publicId);
                          refresh();
                        })
                      }
                    />
                  </View>
                </>
              ) : null}
            </Card>
          ))}
          {!announcements.length ? (
            <Card>
              <Txt muted>Henüz bir duyuru yok.</Txt>
            </Card>
          ) : null}
          {managed ? (
            <NativeForm
              embedded
              title="Duyuru oluştur"
              fields={[
                { name: 'title', label: 'Başlık', maxLength: 120 },
                { name: 'body', label: 'Duyuru', kind: 'textarea', maxLength: 4000 },
              ]}
              onSubmit={async (v) => {
                await orgs.createOrganizationAnnouncement(id, {
                  title: text(v, 'title'),
                  body: text(v, 'body'),
                });
                refresh();
              }}
            />
          ) : null}
        </>
      )}
    </Query>
  );
}
function ManagedOrganizationPosts({
  id,
  canManage,
  renderPost,
}: {
  id: string;
  canManage: boolean;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  return (
    <Pages
      embedded
      identity={`managed-posts/${id}`}
      load={async (cursor) => {
        const data = await orgs.fetchManagedOrganizationPosts(id, cursor);
        return { items: data.posts, nextCursor: data.nextCursor };
      }}
      itemKey={(post) => post.publicId}
      empty="Henüz bir paylaşım yok."
      render={(post, refresh) => (
        <ManagedPost
          id={id}
          post={post}
          canManage={canManage}
          refresh={refresh}
          renderPost={renderPost}
        />
      )}
    />
  );
}
function ManagedPost({
  id,
  post,
  canManage,
  refresh,
  renderPost,
}: {
  id: string;
  post: Post;
  canManage: boolean;
  refresh: () => void;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  const [editing, setEditing] = useState(false),
    { busy, run } = useAction();
  return (
    <View style={{ gap: 8 }}>
      {renderPost(post, refresh)}
      {canManage ? (
        <>
          <Button secondary title="Gönderiyi düzenle" onPress={() => setEditing(!editing)} />
          {editing ? (
            <NativeForm
              embedded
              title="Gönderiyi düzenle"
              fields={[{ name: 'body', label: 'Metin', kind: 'textarea', maxLength: 2000 }]}
              initial={{ body: post.body ?? '' }}
              onSubmit={async (v) => {
                await orgs.updateOrganizationPost(id, post.publicId, {
                  body: optionalText(v, 'body'),
                });
                setEditing(false);
                refresh();
              }}
            />
          ) : null}
          <BoostPost id={id} postId={post.publicId} />
          <Button
            secondary
            title="Gönderiyi sil"
            disabled={busy}
            onPress={() =>
              Alert.alert('Gönderiyi sil', 'Bu gönderi silinsin mi?', [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Sil',
                  style: 'destructive',
                  onPress: () =>
                    void run(async () => {
                      await orgs.deleteOrganizationPost(id, post.publicId);
                      refresh();
                    }),
                },
              ])
            }
          />
        </>
      ) : null}
    </View>
  );
}

function OrganizationAmenities({ id, managed = false }: { id: string; managed?: boolean }) {
  return (
    <Query
      embedded
      identity={`organization-amenities/${id}/${managed}`}
      load={() => (managed ? orgs.fetchManagedAmenities(id) : orgs.fetchOrganizationAmenities(id))}
    >
      {(amenities, refresh) =>
        managed ? (
          <NativeForm
            embedded
            title="İmkanlar"
            fields={amenities.map((item) => ({
              name: item.slug,
              label: item.nameKey,
              kind: 'check' as const,
            }))}
            initial={Object.fromEntries(amenities.map((item) => [item.slug, item.selected]))}
            onSubmit={async (v) => {
              await orgs.updateOrganizationAmenities(
                id,
                amenities.filter((item) => v[item.slug] === true).map((item) => item.slug),
              );
              refresh();
            }}
          />
        ) : (
          <Card>
            {amenities
              .filter((item) => item.selected !== false)
              .map((item) => (
                <Txt key={item.slug}>{item.nameKey}</Txt>
              ))}
          </Card>
        )
      }
    </Query>
  );
}

function BoostPost({ id, postId }: { id: string; postId: string }) {
  const [open, setOpen] = useState(false),
    [pack, setPack] = useState<BoostPackageType>('1_day');
  const t = useFeatureCopy('boost'),
    { busy, run } = useAction();
  return (
    <>
      <Button secondary title={t.trigger} onPress={() => setOpen(!open)} />
      {open ? (
        <Query
          embedded
          identity={`boost/${id}/${postId}`}
          load={() => orgs.fetchBoostStatus(id, postId)}
        >
          {(status, refresh) => (
            <Card>
              <Txt large>{t.title}</Txt>
              <Txt muted>{t.lead}</Txt>
              {status?.active && Date.parse(status.endsAt) > Date.now() ? (
                <>
                  <Txt>{t.active}</Txt>
                  <Txt>
                    {t.activeUntil} {new Date(status.endsAt).toLocaleString()}
                  </Txt>
                </>
              ) : (
                <>
                  <Tabs
                    value={pack}
                    onChange={setPack}
                    items={(['1_day', '7_days'] as const).map((key) => ({
                      id: key,
                      label: `${t.packages[key]} · ${BOOST_PACKAGES[key].credits} ${t.credits}`,
                    }))}
                  />
                  <Button
                    title={t.confirm}
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await orgs.boostOrganizationPost(id, postId, pack);
                        refresh();
                      })
                    }
                  />
                </>
              )}
              <Button secondary title={t.close} onPress={() => setOpen(false)} />
            </Card>
          )}
        </Query>
      ) : null}
    </>
  );
}
