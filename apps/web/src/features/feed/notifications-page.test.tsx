import { render, screen } from '@testing-library/react';
import type { Notification } from '@sosyospark/contracts';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { NotificationItem } from './notifications-page';

describe('NotificationItem system messages', () => {
  it.each([
    ['event.completed', true, '/#event-composer', 'Deneyimini bir etkinlik paylaşımıyla anlat!'],
    ['event.completed', false, '/etkinlikler/sehir-yuruyusu', 'katılımının doğrulanması gerekiyor'],
    ['event.cancelled', false, '/etkinlikler/sehir-yuruyusu', 'iptal edildi'],
  ] as const)(
    'renders %s and uses only verified attendance for a composer link',
    (action, canPost, href, text) => {
      const item: Notification = {
        publicId: '00000000-0000-4000-8000-000000000001',
        type: 'event_update',
        entityType: 'event',
        entityPublicId: '00000000-0000-4000-8000-000000000002',
        titleKey: 'notifications.event_completed.title',
        messageKey: 'notifications.event_completed.message',
        metadata: {
          action,
          canPost,
          eventTitle: 'Şehir yürüyüşü',
          eventSlug: 'sehir-yuruyusu',
          reason: action === 'event.cancelled' ? 'Hava koşulları' : null,
        },
        actor: null,
        readAt: null,
        createdAt: '2026-10-18T12:00:00.000Z',
      };
      render(
        <ul>
          <NotificationItem
            item={item}
            locale="tr"
            messages={getMessages('tr')}
            homeHref="/"
            onMarkRead={vi.fn()}
          />
        </ul>,
      );
      expect(screen.getByRole('link')).toHaveAttribute('href', href);
      expect(screen.getByRole('link')).toHaveTextContent(text);
      expect(screen.getByRole('link')).toHaveTextContent('Şehir yürüyüşü');
      if (action === 'event.cancelled')
        expect(screen.getByRole('link')).toHaveTextContent('Hava koşulları');
    },
  );
  it.each([
    [
      'organization_announcement',
      '/isletmeler/ada-kahve?tab=announcements#announcement-00000000-0000-4000-8000-000000000002',
      'duyuru',
    ],
    ['organization_campaign', '/kampanyalar/00000000-0000-4000-8000-000000000002', 'kampanya'],
  ] as const)(
    'links %s to the published content with its organization and title',
    (type, href, label) => {
      const item: Notification = {
        publicId: '00000000-0000-4000-8000-000000000001',
        type,
        entityType:
          type === 'organization_campaign' ? 'promo_campaign' : 'organization_announcement',
        entityPublicId: '00000000-0000-4000-8000-000000000002',
        titleKey: `notifications.${type}.title`,
        messageKey: `notifications.${type}.message`,
        metadata: {
          organizationSlug: 'ada-kahve',
          organizationName: 'Ada Kahve',
          title: 'Yeni sezon',
        },
        actor: null,
        readAt: null,
        createdAt: '2026-10-01T12:00:00.000Z',
      };
      render(
        <ul>
          <NotificationItem
            item={item}
            locale="tr"
            messages={getMessages('tr')}
            homeHref="/"
            onMarkRead={vi.fn()}
          />
        </ul>,
      );
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveTextContent(`Ada Kahve yeni bir ${label} yayınladı: Yeni sezon`);
    },
  );

  it('links passport awards to the passport without a system message entity', () => {
    const item: Notification = {
      publicId: '00000000-0000-4000-8000-000000000001',
      type: 'system_message',
      entityType: null,
      entityPublicId: null,
      titleKey: 'notifications.system_message.title',
      messageKey: 'notifications.system_message.message',
      metadata: {
        subject: 'Yeni Sosyal Pasaport damgası kazandın',
        body: 'İLK ADIM',
        ctaPath: '/pasaport',
      },
      actor: null,
      readAt: null,
      createdAt: '2026-09-11T10:00:00.000Z',
    };
    render(
      <ul>
        <NotificationItem
          item={item}
          locale="tr"
          messages={getMessages('tr')}
          homeHref="/"
          onMarkRead={vi.fn()}
        />
      </ul>,
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/pasaport');
    expect(screen.getByText(/Yeni Sosyal Pasaport damgası kazandın/)).toHaveTextContent('İLK ADIM');
  });
  it('uses the durable system message content and links to its detail page', () => {
    const item: Notification = {
      publicId: '00000000-0000-4000-8000-000000000001',
      type: 'system_message',
      entityType: 'system_message',
      entityPublicId: '00000000-0000-4000-8000-000000000002',
      titleKey: 'notifications.system_message.title',
      messageKey: 'notifications.system_message.message',
      metadata: {
        subject: "SosyoSpark'a hoş geldiniz",
        body: 'Hesabınız oluşturuldu.',
      },
      actor: null,
      readAt: null,
      createdAt: '2026-09-11T10:00:00.000Z',
    };

    render(
      <ul>
        <NotificationItem
          item={item}
          locale="tr"
          messages={getMessages('tr')}
          homeHref="/"
          onMarkRead={vi.fn()}
        />
      </ul>,
    );

    expect(screen.getByText(/SosyoSpark'a hoş geldiniz/)).toHaveTextContent(
      "SosyoSpark'a hoş geldiniz — Hesabınız oluşturuldu.",
    );
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/mesajlar/00000000-0000-4000-8000-000000000002',
    );
  });
});
