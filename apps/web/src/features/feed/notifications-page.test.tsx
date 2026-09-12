import { render, screen } from '@testing-library/react';
import type { Notification } from '@sosyospark/contracts';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { NotificationItem } from './notifications-page';

describe('NotificationItem system messages', () => {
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
