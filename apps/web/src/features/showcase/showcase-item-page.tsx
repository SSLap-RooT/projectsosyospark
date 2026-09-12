'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ShowcaseItemDetail } from '@sosyospark/contracts';
import { IconShoppingBag } from '../../components/icons';
import { EmptyBlock, PageContainer, Panel, RowSkeleton } from '../../components/ui';
import { publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import type { Messages } from '../locale/messages';
import { fetchShowcaseItem } from './showcase-api';
import { ShowcaseDetailView } from './showcase-detail-view';

export function ShowcaseItemPage({
  locale,
  messages,
  username,
  publicId,
}: {
  locale: Locale;
  messages: Messages;
  username: string;
  publicId: string;
}) {
  const [item, setItem] = useState<ShowcaseItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetchShowcaseItem(publicId)
      .then((data) => {
        setItem(data);
        setNotFound(false);
      })
      .catch(() => {
        setNotFound(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [publicId]);

  if (loading) {
    return (
      <PageContainer>
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      </PageContainer>
    );
  }

  if (notFound || !item) {
    return (
      <PageContainer>
        <EmptyBlock
          icon={<IconShoppingBag size={28} />}
          title={messages.shell.notFoundTitle}
          description="İstenen vitrin ürünü bulunamadı veya yayından kaldırılmış."
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={publicUserPath(locale, username)}
            >
              Kullanıcı Profiline Dön
            </Link>
          }
        />
      </PageContainer>
    );
  }

  return <ShowcaseDetailView locale={locale} messages={messages} item={item} username={username} />;
}
