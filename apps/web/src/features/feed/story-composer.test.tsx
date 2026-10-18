import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { StoryComposer } from './story-composer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('story draft', () => {
  it.each(['image/png', 'video/mp4'])(
    'previews %s and publishes a caption of at most 50 characters',
    async (type) => {
      const revoke = vi.fn();
      vi.stubGlobal('URL', {
        createObjectURL: () => 'blob:story-preview',
        revokeObjectURL: revoke,
      });
      const publish = vi.fn().mockResolvedValue(undefined);
      const { unmount } = render(
        <StoryComposer
          file={new File(['media'], 'story', { type })}
          locale="tr"
          messages={getMessages('tr')}
          pending={false}
          error={null}
          onClose={vi.fn()}
          onPublish={publish}
        />,
      );
      expect(
        screen.getByRole('dialog').querySelector(type.startsWith('video') ? 'video' : 'img'),
      ).toHaveAttribute('src', 'blob:story-preview');
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('maxlength', '50');
      fireEvent.change(input, { target: { value: 'x'.repeat(50) } });
      expect(screen.getByText('50/50')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Hikâyeyi paylaş' }));
      await waitFor(() => expect(publish).toHaveBeenCalledWith('x'.repeat(50)));
      unmount();
      expect(revoke).toHaveBeenCalledWith('blob:story-preview');
    },
  );
});
