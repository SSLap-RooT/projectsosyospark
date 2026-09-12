'use client';

import {
  BUSINESS_MAX_CAPACITY_MAX,
  type OrganizationAnnouncement,
  type OrganizationGalleryImage,
  type OrganizationManage,
  type OrganizationMenuCategory,
  type Post,
  type BusinessFacilities,
  type BusinessServiceType,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatMoney } from '../../components/format';
import { IconArrowDown, IconArrowUp, IconImage, IconPlus, IconTrash } from '../../components/icons';
import {
  ActionMenu,
  EmptyBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { fetchClientSession } from '../auth/client-session';
import { PostCard } from '../feed/post-card';
import { PostComposer } from '../feed/post-composer';
import { getMessages, type Locale } from '../locale';
import {
  archiveOrganizationAnnouncement,
  createMenuCategory,
  createMenuItem,
  createOrganizationAnnouncement,
  createOrganizationPost,
  deleteOrganizationGalleryImage,
  deleteOrganizationPost,
  fetchManagedAnnouncements,
  fetchManagedFacilities,
  fetchManagedGallery,
  fetchManagedMenu,
  fetchManage,
  fetchOrganizationPosts,
  publishOrganizationAnnouncement,
  updateMenuCategory,
  updateMenuItem,
  updateOpeningHours,
  updateOrganizationFacilities,
  updateOrganizationAnnouncement,
  updateOrganizationProfile,
  uploadOrganizationCover,
  uploadOrganizationGalleryImage,
  uploadOrganizationLogo,
  uploadOrganizationPostMedia,
} from '../organizations/organizations-api';
import { operatorPublicProfilePath } from './operator-routes';
import {
  BUSINESS_FACILITY_BOOLEAN_KEYS,
  businessFacilitiesCopy,
  emptyFacilities,
} from '../organizations/business-facilities';

const weekdayLabels: Record<Locale, string[]> = {
  tr: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  de: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
};

function parsePriceKurus(raw: string): number {
  const lira = raw.replace(',', '.').replace(/[^\d.]/g, '');
  const [whole = '0', fraction = '00'] = lira.split('.');
  return Number(whole) * 100 + Number(fraction.slice(0, 2).padEnd(2, '0'));
}

function optionalUrl(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function BusinessProfilePage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const [item, setItem] = useState<OrganizationManage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setItem(await fetchManage(publicId));
    } catch {
      setError(locale === 'en' ? 'Profile could not be loaded.' : 'Profil yüklenemedi.');
    }
  }, [locale, publicId]);

  useEffect(() => {
    void load();
  }, [load]);

  const profile = item?.profiles[0];

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || busy) return;
    const data = new FormData(event.currentTarget);
    const website = optionalUrl(String(data.get('websiteUrl') ?? ''));
    const email = String(data.get('publicEmail') ?? '').trim();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setItem(
        await updateOrganizationProfile(publicId, profile.publicId, {
          displayName: String(data.get('displayName') ?? ''),
          description: String(data.get('description') ?? '') || undefined,
          addressText: String(data.get('addressText') ?? '') || undefined,
          publicPhone: String(data.get('publicPhone') ?? '') || undefined,
          ...(email ? { publicEmail: email } : {}),
          ...(website ? { websiteUrl: website } : {}),
        }),
      );
      setNotice(locale === 'en' ? 'Profile saved.' : 'Profil kaydedildi.');
    } catch {
      setError(locale === 'en' ? 'Profile could not be saved.' : 'Profil kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function saveHours(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
      const closedField = form.elements.namedItem(`closed-${weekday}`);
      const openField = form.elements.namedItem(`open-${weekday}`);
      const closeField = form.elements.namedItem(`close-${weekday}`);
      const closed = closedField instanceof HTMLInputElement && closedField.checked;
      const open =
        openField instanceof HTMLInputElement && openField.value ? openField.value : null;
      const close =
        closeField instanceof HTMLInputElement && closeField.value ? closeField.value : null;
      return { weekday, closed, open: closed ? null : open, close: closed ? null : close };
    });
    setBusy(true);
    setError(null);
    try {
      setItem(await updateOpeningHours(publicId, { days }));
      setNotice(locale === 'en' ? 'Hours saved.' : 'Çalışma saatleri kaydedildi.');
    } catch {
      setError(locale === 'en' ? 'Hours could not be saved.' : 'Saatler kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  if (!item || !profile) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      </div>
    );
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{locale === 'en' ? 'Public profile' : 'Profil'}</h1>
          <p className="ss-head__lead">
            {locale === 'en'
              ? 'These details appear on your public business page.'
              : 'Bu bilgiler işletmenin herkese açık sayfasında görünür.'}
          </p>
        </div>
        <Link
          className="ss-button ss-button--secondary ss-button--sm"
          href={operatorPublicProfilePath(locale, profile.slug)}
        >
          {locale === 'en' ? 'View public page' : 'Herkese açık sayfa'}
        </Link>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      <Panel>
        <PanelHead title={locale === 'en' ? 'Business identity' : 'İşletme kimliği'} />
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void saveProfile(event)}>
            <label className="ss-label">
              {locale === 'en' ? 'Business name' : 'İşletme adı'}
              <input name="displayName" required minLength={2} defaultValue={profile.displayName} />
            </label>
            <label className="ss-label">
              {locale === 'en' ? 'About' : 'Hakkında'}
              <textarea
                name="description"
                rows={4}
                maxLength={2000}
                defaultValue={profile.description ?? ''}
              />
            </label>
            <label className="ss-label">
              {locale === 'en' ? 'Address' : 'Adres'}
              <input name="addressText" defaultValue={profile.addressText ?? ''} />
            </label>
            <div className="ss-form__grid">
              <label className="ss-label">
                {locale === 'en' ? 'Phone' : 'Telefon'}
                <input name="publicPhone" defaultValue={profile.publicPhone ?? ''} />
              </label>
              <label className="ss-label">
                {locale === 'en' ? 'Email' : 'E-posta'}
                <input name="publicEmail" type="email" defaultValue={profile.publicEmail ?? ''} />
              </label>
            </div>
            <label className="ss-label">
              {locale === 'en' ? 'Website' : 'Web sitesi'}
              <input name="websiteUrl" defaultValue={profile.websiteUrl ?? ''} />
            </label>
            <p className="ss-head__lead">
              {profile.district.name} · {profile.province.name}
            </p>
            <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
              {locale === 'en' ? 'Save profile' : 'Profili kaydet'}
            </button>
          </form>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHead title={locale === 'en' ? 'Logo and cover' : 'Logo ve kapak'} />
        <PanelBody>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              const logo = new FormData(event.currentTarget).get('logo');
              if (logo instanceof File && logo.size > 0) {
                setBusy(true);
                void uploadOrganizationLogo(publicId, logo)
                  .then(() => {
                    setNotice(locale === 'en' ? 'Logo updated.' : 'Logo güncellendi.');
                    return load();
                  })
                  .catch(() =>
                    setError(locale === 'en' ? 'Logo upload failed.' : 'Logo yüklenemedi.'),
                  )
                  .finally(() => setBusy(false));
              }
            }}
          >
            <label className="ss-label">
              Logo
              <input name="logo" type="file" accept="image/jpeg,image/png,image/webp" />
            </label>
            <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
              {locale === 'en' ? 'Upload logo' : 'Logoyu yükle'}
            </button>
          </form>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              const cover = new FormData(event.currentTarget).get('cover');
              if (cover instanceof File && cover.size > 0) {
                setBusy(true);
                void uploadOrganizationCover(publicId, cover)
                  .then((next) => {
                    setItem(next);
                    setNotice(locale === 'en' ? 'Cover updated.' : 'Kapak güncellendi.');
                  })
                  .catch(() =>
                    setError(locale === 'en' ? 'Cover upload failed.' : 'Kapak yüklenemedi.'),
                  )
                  .finally(() => setBusy(false));
              }
            }}
          >
            <label className="ss-label">
              {locale === 'en' ? 'Cover' : 'Kapak görseli'}
              <input name="cover" type="file" accept="image/jpeg,image/png,image/webp" />
            </label>
            <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
              {locale === 'en' ? 'Upload cover' : 'Kapağı yükle'}
            </button>
          </form>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHead title={locale === 'en' ? 'Opening hours' : 'Çalışma saatleri'} />
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void saveHours(event)}>
            {weekdayLabels[locale].map((label, index) => {
              const weekday = index + 1;
              const current = profile.openingHours?.days.find((day) => day.weekday === weekday);
              return (
                <div key={weekday} className="biz-hours-row">
                  <span>{label}</span>
                  <label className="ss-label">
                    <input
                      type="checkbox"
                      name={`closed-${weekday}`}
                      defaultChecked={current?.closed ?? false}
                    />{' '}
                    {locale === 'en' ? 'Closed' : 'Kapalı'}
                  </label>
                  <input
                    type="time"
                    name={`open-${weekday}`}
                    defaultValue={current?.open ?? '09:00'}
                  />
                  <input
                    type="time"
                    name={`close-${weekday}`}
                    defaultValue={current?.close ?? '18:00'}
                  />
                </div>
              );
            })}
            <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
              {locale === 'en' ? 'Save hours' : 'Saatleri kaydet'}
            </button>
          </form>
        </PanelBody>
      </Panel>
    </div>
  );
}

export function BusinessPostsPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const messages = getMessages(locale);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ displayName: string; avatarUrl: string | null } | null>(
    null,
  );
  const [mediaLimit, setMediaLimit] = useState(4);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [manage, session] = await Promise.all([fetchManage(publicId), fetchClientSession()]);
      const nextSlug = manage.profiles[0]?.slug ?? null;
      setSlug(nextSlug);
      if (session.authenticated) {
        setViewer({
          displayName: manage.profiles[0]?.displayName ?? session.user.profile.displayName,
          avatarUrl: session.user.profile.avatarUrl,
        });
        setMediaLimit(session.user.premium.postMediaLimit);
      }
      setPosts(nextSlug ? await fetchOrganizationPosts(nextSlug) : []);
    } catch {
      setError(locale === 'en' ? 'Posts could not be loaded.' : 'Gönderiler yüklenemedi.');
      setPosts([]);
    }
  }, [locale, publicId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{locale === 'en' ? 'Posts' : 'Gönderiler'}</h1>
          <p className="ss-head__lead">
            {locale === 'en'
              ? 'Share updates that appear on your public business profile.'
              : 'İşletmenizin herkese açık profilinde yayınlanacak gönderiler oluşturun.'}
          </p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {viewer ? (
        <div className="biz-composer">
          <PostComposer
            messages={messages}
            viewer={viewer}
            mediaLimit={mediaLimit}
            showAudience={false}
            allowPoll={false}
            placeholder={
              locale === 'en'
                ? 'What would you like to tell customers today?'
                : 'Bugün müşterilerinize ne anlatmak istiyorsunuz?'
            }
            submitLabel={locale === 'en' ? 'Publish' : 'Yayınla'}
            uploadMedia={(file) => uploadOrganizationPostMedia(publicId, file)}
            onSubmit={async (input) => {
              await createOrganizationPost(publicId, {
                body: input.body ?? '',
                scope: 'district',
                mediaTokens: input.mediaTokens,
              });
              await load();
            }}
          />
        </div>
      ) : null}
      {posts === null ? (
        <RowSkeleton count={3} />
      ) : posts.length === 0 ? (
        <EmptyBlock
          title={locale === 'en' ? 'No posts yet.' : 'Henüz gönderi yok.'}
          description={
            locale === 'en'
              ? 'Publish an update to appear on your public profile.'
              : 'Herkese açık profilde görünecek bir gönderi yayınlayın.'
          }
        />
      ) : (
        <div className="ss-stack">
          {posts.map((post) => (
            <div key={post.publicId} className="biz-post">
              <div className="biz-post__menu">
                <ActionMenu
                  label={locale === 'en' ? 'Post actions' : 'Gönderi işlemleri'}
                  items={[
                    {
                      key: 'remove',
                      label: locale === 'en' ? 'Remove' : 'Kaldır',
                      danger: true,
                      onSelect: () => {
                        void deleteOrganizationPost(publicId, post.publicId)
                          .then(() =>
                            setPosts(
                              (current) =>
                                current?.filter((item) => item.publicId !== post.publicId) ?? [],
                            ),
                          )
                          .catch(() =>
                            setError(
                              locale === 'en'
                                ? 'Post could not be removed.'
                                : 'Gönderi silinemedi.',
                            ),
                          );
                      },
                    },
                  ]}
                />
              </div>
              <PostCard
                post={post}
                messages={messages}
                locale={locale}
                allowRepost={false}
                interactive={false}
              />
            </div>
          ))}
        </div>
      )}
      {slug ? (
        <Note>
          <Link href={operatorPublicProfilePath(locale, slug)}>
            {locale === 'en' ? 'View on public profile' : 'Herkese açık profilde gör'}
          </Link>
        </Note>
      ) : null}
    </div>
  );
}

export function BusinessAnnouncementsPage({
  locale,
  publicId,
}: {
  locale: Locale;
  publicId: string;
}) {
  const [items, setItems] = useState<OrganizationAnnouncement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchManagedAnnouncements(publicId));
    } catch {
      setError(locale === 'en' ? 'Announcements could not be loaded.' : 'Duyurular yüklenemedi.');
      setItems([]);
    }
  }, [locale, publicId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch {
      setError(locale === 'en' ? 'Action could not be completed.' : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{locale === 'en' ? 'Announcements' : 'Duyurular'}</h1>
          <p className="ss-head__lead">
            {locale === 'en'
              ? 'Published notes appear on your public profile.'
              : 'Yayınlanan duyurular herkese açık profilde görünür.'}
          </p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <Panel>
        <PanelHead title={locale === 'en' ? 'New announcement' : 'Yeni duyuru'} />
        <PanelBody>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              void run(async () => {
                await createOrganizationAnnouncement(publicId, {
                  title: String(data.get('title') ?? ''),
                  body: String(data.get('body') ?? ''),
                });
                form.reset();
              });
            }}
          >
            <label className="ss-label">
              {locale === 'en' ? 'Title' : 'Başlık'}
              <input name="title" required minLength={3} maxLength={120} />
            </label>
            <label className="ss-label">
              {locale === 'en' ? 'Text' : 'Metin'}
              <textarea name="body" required minLength={3} maxLength={4000} rows={4} />
            </label>
            <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
              {locale === 'en' ? 'Create' : 'Oluştur'}
            </button>
          </form>
        </PanelBody>
      </Panel>
      {items === null ? (
        <RowSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyBlock title={locale === 'en' ? 'No announcements yet.' : 'Henüz duyuru yok.'} />
      ) : (
        <Panel>
          <ul className="ss-rows">
            {items.map((item) => (
              <li key={item.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">{item.title}</span>
                    <span className="ss-row__meta">{item.body}</span>
                  </div>
                  <div className="ss-row__aside">
                    <StatusTag>
                      {item.status === 'published'
                        ? locale === 'en'
                          ? 'Published'
                          : 'Yayında'
                        : item.status === 'archived'
                          ? locale === 'en'
                            ? 'Archived'
                            : 'Arşiv'
                          : locale === 'en'
                            ? 'Draft'
                            : 'Taslak'}
                    </StatusTag>
                    {item.status !== 'archived' ? (
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={busy}
                        onClick={() => setEditingId(item.publicId)}
                      >
                        {locale === 'en' ? 'Edit' : 'Düzenle'}
                      </button>
                    ) : null}
                    {item.status !== 'published' && item.status !== 'archived' ? (
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={busy}
                        onClick={() =>
                          void run(() => publishOrganizationAnnouncement(publicId, item.publicId))
                        }
                      >
                        {locale === 'en' ? 'Publish' : 'Yayınla'}
                      </button>
                    ) : null}
                    {item.status !== 'archived' ? (
                      <button
                        type="button"
                        className="ss-button ss-button--secondary ss-button--sm"
                        disabled={busy}
                        onClick={() =>
                          void run(() => archiveOrganizationAnnouncement(publicId, item.publicId))
                        }
                      >
                        {locale === 'en' ? 'Archive' : 'Arşivle'}
                      </button>
                    ) : null}
                  </div>
                </div>
                {editingId === item.publicId ? (
                  <form
                    className="ss-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      void run(async () => {
                        await updateOrganizationAnnouncement(publicId, item.publicId, {
                          title: String(data.get('title') ?? ''),
                          body: String(data.get('body') ?? ''),
                        });
                        setEditingId(null);
                      });
                    }}
                  >
                    <input
                      name="title"
                      required
                      minLength={3}
                      maxLength={120}
                      defaultValue={item.title}
                    />
                    <textarea
                      name="body"
                      required
                      minLength={3}
                      maxLength={4000}
                      rows={3}
                      defaultValue={item.body}
                    />
                    <div className="ss-btn-row">
                      <button
                        type="submit"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={busy}
                      >
                        {locale === 'en' ? 'Save' : 'Kaydet'}
                      </button>
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        onClick={() => setEditingId(null)}
                      >
                        {locale === 'en' ? 'Cancel' : 'Vazgeç'}
                      </button>
                    </div>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function BusinessMenuPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const [categories, setCategories] = useState<OrganizationMenuCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openItemForm, setOpenItemForm] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCategories(await fetchManagedMenu(publicId));
    } catch {
      setError(locale === 'en' ? 'Menu could not be loaded.' : 'Menü yüklenemedi.');
      setCategories([]);
    }
  }, [locale, publicId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<OrganizationMenuCategory[]>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setCategories(await action());
    } catch {
      setError(locale === 'en' ? 'Action could not be completed.' : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{locale === 'en' ? 'Menu' : 'Menü'}</h1>
          <p className="ss-head__lead">
            {locale === 'en'
              ? 'Group products into categories. Customers see this on your public page.'
              : 'Ürünleri kategorilere ayırın. Müşteriler bunu herkese açık sayfada görür.'}
          </p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <form
        className="ss-form biz-menu-add"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          void run(() =>
            createMenuCategory(publicId, String(new FormData(form).get('name') ?? '')),
          ).then(() => form.reset());
        }}
      >
        <label className="ss-label">
          {locale === 'en' ? 'New category' : 'Yeni kategori'}
          <input
            name="name"
            required
            maxLength={80}
            placeholder={locale === 'en' ? 'Coffees' : 'Kahveler'}
          />
        </label>
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          <IconPlus size={16} />
          {locale === 'en' ? 'Add category' : 'Kategori ekle'}
        </button>
      </form>
      {categories === null ? (
        <RowSkeleton count={3} />
      ) : categories.length === 0 ? (
        <EmptyBlock title={locale === 'en' ? 'No categories yet.' : 'Henüz kategori yok.'} />
      ) : (
        <div className="biz-menu">
          {categories.map((category, index) => (
            <section key={category.publicId} className="biz-menu__category">
              <header className="biz-menu__head">
                <div>
                  <h2>{category.name}</h2>
                  <StatusTag>
                    {category.active
                      ? locale === 'en'
                        ? 'Active'
                        : 'Aktif'
                      : locale === 'en'
                        ? 'Hidden'
                        : 'Pasif'}
                  </StatusTag>
                </div>
                <div className="ss-btn-row">
                  <button
                    type="button"
                    className="ss-button ss-button--ghost ss-button--sm"
                    disabled={busy || index === 0}
                    onClick={() =>
                      void run(() =>
                        updateMenuCategory(publicId, category.publicId, {
                          position: Math.max(0, category.position - 1),
                        }),
                      )
                    }
                  >
                    <IconArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="ss-button ss-button--ghost ss-button--sm"
                    disabled={busy || index === categories.length - 1}
                    onClick={() =>
                      void run(() =>
                        updateMenuCategory(publicId, category.publicId, {
                          position: category.position + 1,
                        }),
                      )
                    }
                  >
                    <IconArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        updateMenuCategory(publicId, category.publicId, {
                          active: !category.active,
                        }),
                      )
                    }
                  >
                    {category.active
                      ? locale === 'en'
                        ? 'Hide'
                        : 'Pasife al'
                      : locale === 'en'
                        ? 'Show'
                        : 'Aktifleştir'}
                  </button>
                </div>
              </header>
              <ul className="biz-menu__items">
                {category.items.map((item) => (
                  <li key={item.publicId} className="biz-menu__item">
                    <div>
                      <strong>{item.name}</strong>
                      {item.description ? <span>{item.description}</span> : null}
                    </div>
                    <div className="biz-menu__price">
                      <strong>{formatMoney(String(item.priceKurus), locale)}</strong>
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            updateMenuItem(publicId, item.publicId, { active: !item.active }),
                          )
                        }
                      >
                        {item.active
                          ? locale === 'en'
                            ? 'Hide'
                            : 'Gizle'
                          : locale === 'en'
                            ? 'Show'
                            : 'Göster'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {openItemForm === category.publicId ? (
                <form
                  className="ss-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const description = String(data.get('description') ?? '').trim();
                    void run(() =>
                      createMenuItem(publicId, category.publicId, {
                        name: String(data.get('name') ?? ''),
                        ...(description ? { description } : {}),
                        priceKurus: parsePriceKurus(String(data.get('price') ?? '0')),
                      }),
                    ).then(() => setOpenItemForm(null));
                  }}
                >
                  <input
                    name="name"
                    required
                    maxLength={120}
                    placeholder={locale === 'en' ? 'Item name' : 'Ürün adı'}
                  />
                  <input
                    name="description"
                    maxLength={400}
                    placeholder={locale === 'en' ? 'Description' : 'Açıklama'}
                  />
                  <input name="price" inputMode="decimal" required placeholder="0,00" />
                  <div className="ss-btn-row">
                    <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                      {locale === 'en' ? 'Save item' : 'Ürünü kaydet'}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost"
                      onClick={() => setOpenItemForm(null)}
                    >
                      {locale === 'en' ? 'Cancel' : 'Vazgeç'}
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  className="ss-button ss-button--secondary ss-button--sm"
                  onClick={() => setOpenItemForm(category.publicId)}
                >
                  <IconPlus size={16} />
                  {locale === 'en' ? 'Add item' : 'Ürün ekle'}
                </button>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function BusinessFacilitiesPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const t = businessFacilitiesCopy[locale];
  const [facilities, setFacilities] = useState<BusinessFacilities | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setFacilities(await fetchManagedFacilities(publicId));
    } catch {
      setError(t.loadError);
      setFacilities(emptyFacilities());
    }
  }, [publicId, t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  function update<K extends keyof BusinessFacilities>(key: K, value: BusinessFacilities[K]) {
    setFacilities((current) => (current ? { ...current, [key]: value } : current));
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {facilities === null ? (
        <RowSkeleton count={4} />
      ) : (
        <Panel>
          <PanelBody>
            <form
              className="ss-form biz-facilities-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (
                  facilities.maxCapacity != null &&
                  (facilities.maxCapacity < 1 || facilities.maxCapacity > BUSINESS_MAX_CAPACITY_MAX)
                ) {
                  setError(t.saveError);
                  return;
                }
                setBusy(true);
                setError(null);
                void updateOrganizationFacilities(publicId, {
                  maxCapacity: facilities.maxCapacity,
                  hasInternet: facilities.hasInternet,
                  serviceType: facilities.serviceType,
                  smokingAllowed: facilities.smokingAllowed,
                  hasKidsArea: facilities.hasKidsArea,
                  hasAlcoholService: facilities.hasAlcoholService,
                  hasAirConditioning: facilities.hasAirConditioning,
                  hasMusic: facilities.hasMusic,
                })
                  .then((next) => setFacilities(next))
                  .catch(() => setError(t.saveError))
                  .finally(() => setBusy(false));
              }}
            >
              <label className="ss-label">
                {t.capacity}
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={BUSINESS_MAX_CAPACITY_MAX}
                  step={1}
                  value={facilities.maxCapacity ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value.trim();
                    if (raw === '') {
                      update('maxCapacity', null);
                      return;
                    }
                    const next = Number.parseInt(raw, 10);
                    update('maxCapacity', Number.isFinite(next) ? next : null);
                  }}
                />
              </label>
              <p className="ss-form__note">{t.capacityHelp}</p>

              <fieldset className="ss-fieldset">
                <legend>{t.serviceType}</legend>
                <div className="ss-radio-row">
                  {(['SELF_SERVICE', 'WAITER_SERVICE'] as const).map(
                    (value: BusinessServiceType) => (
                      <label key={value} className="ss-radio">
                        <input
                          type="radio"
                          name="serviceType"
                          value={value}
                          checked={facilities.serviceType === value}
                          onChange={() => update('serviceType', value)}
                        />
                        {t.service[value]}
                      </label>
                    ),
                  )}
                </div>
              </fieldset>

              <fieldset className="ss-fieldset">
                <legend>{t.otherFeatures}</legend>
                <div className="biz-facility-toggles">
                  {BUSINESS_FACILITY_BOOLEAN_KEYS.map((key) => (
                    <label key={key} className="ss-toggle-row">
                      <span className="ss-toggle-row__text">{t.fields[key].label}</span>
                      <input
                        type="checkbox"
                        className="ss-switch"
                        checked={facilities[key]}
                        onChange={(event) => update(key, event.target.checked)}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>

              <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                {t.save}
              </button>
            </form>
          </PanelBody>
        </Panel>
      )}
    </div>
  );
}

export function BusinessGalleryPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const [images, setImages] = useState<OrganizationGalleryImage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setImages(await fetchManagedGallery(publicId));
    } catch {
      setError(locale === 'en' ? 'Gallery could not be loaded.' : 'Galeri yüklenemedi.');
      setImages([]);
    }
  }, [locale, publicId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{locale === 'en' ? 'Gallery' : 'Galeri'}</h1>
          <p className="ss-head__lead">
            {locale === 'en'
              ? 'Photos appear on the public Gallery tab.'
              : 'Fotoğraflar herkese açık Galeri sekmesinde görünür.'}
          </p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <form
        className="ss-form"
        onSubmit={(event) => {
          event.preventDefault();
          const file = new FormData(event.currentTarget).get('image');
          if (!(file instanceof File) || file.size === 0) return;
          setBusy(true);
          void uploadOrganizationGalleryImage(publicId, file)
            .then((next) => {
              setImages(next);
              event.currentTarget.reset();
            })
            .catch(() => setError(locale === 'en' ? 'Upload failed.' : 'Yükleme başarısız.'))
            .finally(() => setBusy(false));
        }}
      >
        <label className="ss-label">
          <IconImage size={16} /> {locale === 'en' ? 'Add photo' : 'Fotoğraf ekle'}
          <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required />
        </label>
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          {locale === 'en' ? 'Upload' : 'Yükle'}
        </button>
      </form>
      {images === null ? (
        <RowSkeleton count={3} />
      ) : images.length === 0 ? (
        <EmptyBlock title={locale === 'en' ? 'No photos yet.' : 'Henüz fotoğraf yok.'} />
      ) : (
        <div className="biz-gallery">
          {images.map((image) => (
            <figure key={image.publicId} className="biz-gallery__item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.imageUrl} alt={image.altText ?? ''} />
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--sm"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void deleteOrganizationGalleryImage(publicId, image.publicId)
                    .then(setImages)
                    .catch(() =>
                      setError(
                        locale === 'en' ? 'Photo could not be removed.' : 'Fotoğraf silinemedi.',
                      ),
                    )
                    .finally(() => setBusy(false));
                }}
              >
                <IconTrash size={16} />
                {locale === 'en' ? 'Remove' : 'Sil'}
              </button>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
