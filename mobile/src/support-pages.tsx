import React, { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import {
  contactTicketsResponseSchema,
  contactThreadSchema,
  contactRequestSchema,
  contactReplyInputSchema,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { useApp } from './app-context';
import { Query, Pages } from './screen-kit';
import { NativeForm, text } from './native-form';
import { Button, Card, Txt } from './ui';

export function SupportTicketsPage() {
  const { navigate } = useApp(),
    [creating, setCreating] = useState(false);
  return (
    <Pages
      identity={`support-tickets/${creating}`}
      load={async (cursor) => {
        const result = await api(
          `/api/v1/support/tickets?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          contactTicketsResponseSchema.parse,
        );
        return { items: result.tickets, nextCursor: result.nextCursor };
      }}
      itemKey={(ticket) => ticket.publicId}
      empty="Henüz bir destek talebin yok."
      header={
        <>
          <Txt large translateText>
            Destek taleplerim
          </Txt>
          <Txt muted>
            Bir işlem çalışmadıysa destek talebi oluştur. İçerik şikâyetleri için ilgili içerikten
            Bildir’i seç.
          </Txt>
          <Button
            secondary
            title="Şikâyetlerimi takip et"
            onPress={() => navigate({ name: 'myReports' })}
          />
          <Button
            secondary
            title="Hakkımdaki karara itiraz ediyorum"
            onPress={() => navigate({ name: 'myAppeals' })}
          />
          <Button title="Destek talebi oluştur" onPress={() => setCreating(!creating)} />
          {creating ? (
            <NativeForm
              embedded
              title="Yeni destek talebi"
              fields={[
                {
                  name: 'topic',
                  label: 'Talep türü',
                  kind: 'select',
                  options: [
                    { id: 'support', name: 'Destek' },
                    { id: 'advertising', name: 'Reklam' },
                    { id: 'rules', name: 'Kurallar' },
                    { id: 'other', name: 'Diğer' },
                  ],
                },
                { name: 'subject', label: 'Konu', maxLength: 180 },
                { name: 'body', label: 'Mesajın', kind: 'textarea', maxLength: 8000 },
              ]}
              initial={{ topic: 'support' }}
              onSubmit={async (values) => {
                const body = contactRequestSchema.parse({
                  topic: text(values, 'topic'),
                  subject: text(values, 'subject'),
                  body: text(values, 'body'),
                });
                const result = await api<{ publicId: string }>('/api/v1/support/contact', {
                  method: 'POST',
                  body,
                });
                setCreating(false);
                navigate({ name: 'supportTicket', id: result.publicId });
              }}
            />
          ) : null}
        </>
      }
      render={(ticket) => (
        <Card>
          <Txt large>{ticket.subject}</Txt>
          <Txt muted>{ticket.resolved ? 'Çözüldü' : 'Açık'}</Txt>
          <Txt>{ticket.body}</Txt>
          <Button
            secondary
            title="Talebi aç"
            onPress={() => navigate({ name: 'supportTicket', id: ticket.publicId })}
          />
        </Card>
      )}
    />
  );
}
export function SupportTicketPage({ id }: { id: string }) {
  const key = useRef(Crypto.randomUUID());
  return (
    <Query
      identity={`support-ticket/${id}`}
      load={() =>
        api(`/api/v1/support/tickets/${encodeURIComponent(id)}`, {}, contactThreadSchema.parse)
      }
    >
      {(thread, refresh) => (
        <>
          <Card>
            <Txt large>{thread.ticket.subject}</Txt>
            <Txt muted>
              Destek talebi ·{' '}
              {thread.ticket.resolved
                ? 'İşlem tamamlandı.'
                : thread.replies[thread.replies.length - 1]?.fromAdmin
                  ? 'Destek ekibi yanıtladı. Gerekiyorsa ek bilgi gönder.'
                  : 'Destek ekibinin yanıtı bekleniyor.'}
            </Txt>
            <Txt>{thread.ticket.body}</Txt>
          </Card>
          {thread.replies.map((reply) => (
            <Card key={reply.publicId}>
              <Txt muted>{reply.fromAdmin ? 'Destek ekibi' : 'Sen'}</Txt>
              <Txt>{reply.body}</Txt>
            </Card>
          ))}
          <NativeForm
            embedded
            resetAfterSave
            title="Yanıt yaz"
            fields={[{ name: 'body', label: 'Mesajın', kind: 'textarea', maxLength: 8000 }]}
            submitLabel="Gönder"
            onSubmit={async (values) => {
              const body = contactReplyInputSchema.parse({
                body: text(values, 'body'),
                idempotencyKey: key.current,
              });
              await api(`/api/v1/support/tickets/${encodeURIComponent(id)}/replies`, {
                method: 'POST',
                body,
              });
              key.current = Crypto.randomUUID();
              refresh();
            }}
          />
        </>
      )}
    </Query>
  );
}
