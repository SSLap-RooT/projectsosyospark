'use client';

import type { PublicPassportResponse } from '@sosyospark/contracts';
import { PageContainer, PageHeader } from '../../components/ui';
import { ShellFrame } from '../shell/shell-frame';
import { getMessages } from '../locale';
import { PassportBook } from './passport-book';

export function PublicPassportPage({ data }: { data: PublicPassportResponse }) {
  return (
    <ShellFrame
      messages={getMessages('tr')}
      locale="tr"
      provinceLabel=""
      districtLabel=""
      homeHref="/"
      active="profile"
      mobileActive="profile"
      rail={false}
    >
      <PageContainer>
        <PageHeader
          title="SosyoSpark Sosyal Pasaportu"
          lead="Resmi belge değildir. Sahibinin izniyle paylaşılmıştır."
        />
        <PassportBook profile={data.profile} badges={data.badges} attendance={data.attendance} />
      </PageContainer>
    </ShellFrame>
  );
}
