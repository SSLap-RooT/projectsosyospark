import type { OrganizationGalleryImage } from '@sosyospark/contracts';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as organizationsApi from '../organizations/organizations-api';
import {
  fetchManagedGallery,
  uploadOrganizationGalleryImage,
} from '../organizations/organizations-api';
import { BusinessGalleryPage } from './business-pages';

vi.mock('../organizations/organizations-api', async (original) => ({
  ...(await original<typeof organizationsApi>()),
  fetchManagedGallery: vi.fn(),
  uploadOrganizationGalleryImage: vi.fn(),
}));
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchManagedGallery).mockResolvedValue([]);
});

describe('business gallery upload feedback', () => {
  it('retains the form across the awaited upload and reports success', async () => {
    let finish!: (images: OrganizationGalleryImage[]) => void;
    vi.mocked(uploadOrganizationGalleryImage).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<BusinessGalleryPage locale="tr" publicId="00000000-0000-4000-8000-000000000001" />);
    await screen.findByText('Henüz fotoğraf yok.');
    const input = screen.getByLabelText(/Fotoğraf ekle/);
    await user.upload(input, new File(['png'], 'galeri.png', { type: 'image/png' }));
    expect((input as HTMLInputElement).files?.[0]?.name).toBe('galeri.png');
    // Required-file validity is covered in the real browser; jsdom does not see the mocked FileList.
    fireEvent.submit((input as HTMLInputElement).form!);
    expect(screen.getByRole('button', { name: 'Yükle' })).toBeDisabled();
    await act(async () =>
      finish([
        {
          publicId: '00000000-0000-4000-8000-000000000002',
          imageUrl: '/photo.webp',
          altText: 'Galeri',
          position: 0,
        },
      ]),
    );
    expect(await screen.findByText('Fotoğraf yüklendi ve galerinize eklendi.')).toBeInTheDocument();
    expect(screen.queryByText('Yükleme başarısız.')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Galeri' })).toHaveAttribute('src', '/photo.webp');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Yükle' })).toBeEnabled());
  });
});
