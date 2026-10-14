'use client';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OrganizationsApiError,
  boostOrganizationPost,
  fetchBoostStatus,
} from '../organizations/organizations-api';
import { BoostPostDialog } from './boost-post-dialog';

vi.mock('../organizations/organizations-api', () => {
  class OrganizationsApiError extends Error {
    code: string;
    status: number;
    constructor(code: string, message: string, status: number) {
      super(message);
      this.name = 'OrganizationsApiError';
      this.code = code;
      this.status = status;
    }
  }
  return {
    OrganizationsApiError,
    fetchBoostStatus: vi.fn(),
    boostOrganizationPost: vi.fn(),
  };
});

const orgId = '00000000-0000-4000-8000-000000000001';
const postId = '10000000-0000-4000-8000-000000000001';

const activeBoost = {
  packageType: '7_days',
  participationCost: 50,
  startsAt: '2026-10-13T12:00:00.000+00:00',
  endsAt: '2026-10-20T12:00:00.000+00:00',
  active: true,
} as const;

beforeEach(() => {
  vi.resetAllMocks();
});

describe('BoostPostDialog', () => {
  it('boosts with the selected package and reports success', async () => {
    vi.mocked(fetchBoostStatus).mockResolvedValue(null);
    vi.mocked(boostOrganizationPost).mockResolvedValue({
      packageType: '7_days',
      participationCost: 50,
      startsAt: '2026-10-13T12:00:00.000+00:00',
      endsAt: '2026-10-20T12:00:00.000+00:00',
      active: true,
    });
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <BoostPostDialog locale="tr" publicId={orgId} postPublicId={postId} onClose={onClose} />,
    );
    await screen.findByText('1 gün — 10 katılım hakkı');
    await user.click(screen.getByText('1 hafta — 50 katılım hakkı'));
    await user.click(screen.getByRole('button', { name: 'Öne çıkar' }));
    expect(boostOrganizationPost).toHaveBeenCalledWith(orgId, postId, '7_days');
    expect(
      await screen.findByText(/^Bu gönderi şu anda öne çıkarılmış durumda\. Bitiş: /),
    ).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('shows the active boost without a confirm button', async () => {
    vi.mocked(fetchBoostStatus).mockResolvedValue({ ...activeBoost });
    const user = userEvent.setup();
    render(
      <BoostPostDialog locale="tr" publicId={orgId} postPublicId={postId} onClose={vi.fn()} />,
    );
    expect(
      await screen.findByText(/^Bu gönderi şu anda öne çıkarılmış durumda\. Bitiş: /),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Öne çıkar' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
  });

  it('surfaces an insufficient-credits error without closing', async () => {
    vi.mocked(fetchBoostStatus).mockResolvedValue(null);
    vi.mocked(boostOrganizationPost).mockRejectedValue(
      new OrganizationsApiError('PARTICIPATION_CREDITS_INSUFFICIENT', 'No credits', 402),
    );
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <BoostPostDialog locale="tr" publicId={orgId} postPublicId={postId} onClose={onClose} />,
    );
    await screen.findByText('1 gün — 10 katılım hakkı');
    await user.click(screen.getByRole('button', { name: 'Öne çıkar' }));
    expect(await screen.findByText('Katılım hakkı bakiyeniz yetersiz.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
