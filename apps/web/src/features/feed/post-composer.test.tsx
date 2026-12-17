import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { PostComposer } from './post-composer';

it('limits only the chosen personal post to friends and resets the next draft', async () => {
  const submit = vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  render(
    <PostComposer
      locale="tr"
      viewer={{ displayName: 'Ada', avatarUrl: null }}
      messages={getMessages('tr')}
      mediaLimit={4}
      submitLabel="Gönderiyi paylaş"
      placeholder="Gönderi metni"
      onSubmit={submit}
    />,
  );
  const box = screen.getByRole('checkbox', { name: 'Sadece arkadaşlarım' });
  expect(box).not.toBeChecked();
  await user.type(screen.getByLabelText('Gönderi metni'), 'Bugün görüşelim');
  await user.click(box);
  await user.click(screen.getByRole('button', { name: 'Gönderiyi paylaş' }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'friends' })),
  );
  expect(box).not.toBeChecked();
});
