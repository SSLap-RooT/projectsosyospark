import type { Event, Group } from '@sosyospark/contracts';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminResourceManagement } from './admin-resource-management';
import {
  errorResponse,
  event,
  group,
  nextId,
  now,
  publicId,
  response,
} from './admin-test-fixtures';

// Keep the actual API helpers, contracts, status badges and confirmation dialog.
const network = vi.fn<typeof fetch>();
vi.mock('../survey/survey-api', () => ({
  fetchMemberInterests: async () => [
    {
      publicId: '22222222-2222-4222-8222-222222222222',
      slug: 'walking',
      name: 'Walking',
      categoryPublicId: '11111111-1111-4111-8111-111111111111',
      categoryName: 'Outdoors',
      selected: false,
      mandatory: false,
    },
  ],
}));
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
  vi.spyOn(Date, 'now').mockReturnValue(now.getTime());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const label = (item: Group | Event) => ('title' in item ? item.title : item.name);

/**
 * Listeyi yükler ve kaydın ayrıntı panelini açar.
 *
 * Ayrıntı, liste yanıtındaki kaydın tamamından çizilir; bu yüzden açılış
 * yalnızca tek bir ağ isteği (liste) harcar.
 */
async function openResource(item: Group | Event = group) {
  const kind = 'title' in item ? 'events' : 'groups';
  network.mockResolvedValueOnce(response({ [kind]: [item], nextCursor: null }));
  render(<AdminResourceManagement kind={kind === 'events' ? 'events' : 'groups'} locale="en" />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: `Open details: ${label(item)}` }));
  await screen.findByRole('dialog', { name: label(item) });
  return user;
}

describe('admin resource management through the real API helpers', () => {
  it('lists, paginates and resets the cursor when filtering groups', async () => {
    network.mockResolvedValueOnce(response({ groups: [group], nextCursor: publicId }));
    render(<AdminResourceManagement kind="groups" locale="en" />);
    const user = userEvent.setup();
    expect(await screen.findByText(group.name)).toBeInTheDocument();
    network.mockResolvedValueOnce(
      response({
        groups: [{ ...group, publicId: nextId, name: 'Second group' }],
        nextCursor: null,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Second group')).toBeInTheDocument();
    expect(screen.getByText(group.name)).toBeInTheDocument();
    expect(new URL(String(network.mock.calls[1]![0])).searchParams.get('cursor')).toBe(publicId);
    network.mockResolvedValueOnce(response({ groups: [], nextCursor: null }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'archived');
    expect(await screen.findByText('No records found.')).toBeInTheDocument();
    expect(screen.queryByText(group.name)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    expect(Object.fromEntries(new URL(String(network.mock.calls[2]![0])).searchParams)).toEqual({
      limit: '20',
      status: 'archived',
    });
  });

  it('renders the full record in the drawer without a second request', async () => {
    await openResource(event);
    const dialog = within(screen.getByRole('dialog', { name: event.title }));
    expect(dialog.getByText(event.description, { selector: 'p' })).toBeInTheDocument();
    expect(dialog.getByText(event.organizer.displayName)).toBeInTheDocument();
    expect(dialog.getByText('Local park')).toBeInTheDocument();
    expect(dialog.getByText('4 / 20')).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Open page' })).toHaveAttribute(
      'href',
      '/en/events/community-walk',
    );
    // Yalnızca liste çağrısı yapıldı; ayrıntı için ek istek yok.
    expect(network).toHaveBeenCalledTimes(1);
  });

  it.each(['groups', 'events'] as const)(
    'edits %s content without requiring resource ownership',
    async (kind) => {
      const item = kind === 'groups' ? group : event;
      const user = await openResource(item);
      const dialog = within(screen.getByRole('dialog', { name: label(item) }));
      const name = dialog.getByRole('textbox', { name: 'Name / title' });
      expect(name).toBeEnabled();
      await user.clear(name);
      await user.type(name, '  Updated walk  ');
      if (kind === 'events') {
        await user.clear(dialog.getByRole('textbox', { name: 'Summary' }));
        await user.type(dialog.getByRole('textbox', { name: 'Agenda' }), 'Meet at the gate');
      }
      const updated =
        kind === 'groups'
          ? { ...group, name: 'Updated walk' }
          : { ...event, title: 'Updated walk', summary: null, agendaText: 'Meet at the gate' };
      network
        .mockResolvedValueOnce(response({ [kind === 'groups' ? 'group' : 'event']: updated }))
        .mockResolvedValueOnce(response({ [kind]: [updated], nextCursor: null }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
      expect(network.mock.calls[1]![0]).toBe(`/api/v1/admin/${kind}/${publicId}`);
      expect(network.mock.calls[1]![1]?.method).toBe('PATCH');
      expect(JSON.parse(String(network.mock.calls[1]![1]?.body))).toEqual({
        description: item.description,
        ...(kind === 'groups'
          ? {
              name: 'Updated walk',
              interestCategoryPublicId: group.interestCategoryPublicId,
              interestPublicIds: group.interests!.map((interest) => interest.publicId),
              newsInterestPublicId: null,
            }
          : {
              categorySlug: item.category.slug,
              title: 'Updated walk',
              summary: null,
              agendaText: 'Meet at the gate',
              participantNotes: null,
            }),
      });
      // Liste sunucudan tazelenir; satır ve panel yeni adı gösterir.
      await waitFor(() =>
        expect(screen.getAllByText('Updated walk').length).toBeGreaterThanOrEqual(1),
      );
      const refresh = new URL(String(network.mock.calls[2]![0]));
      expect(refresh.pathname).toBe(`/api/v1/admin/${kind}`);
      expect(refresh.searchParams.get('limit')).toBe('20');
    },
  );

  it.each(['groups', 'events'] as const)(
    'requires a trimmed reason before destructive %s actions',
    async (kind) => {
      const item = kind === 'groups' ? group : event;
      const user = await openResource(item);
      const action = kind === 'groups' ? 'Remove group (archive)' : 'Cancel event';
      await user.click(
        within(screen.getByRole('dialog', { name: label(item) })).getByRole('button', {
          name: action,
        }),
      );
      let dialog = within(screen.getByRole('dialog', { name: action }));
      expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
      await user.type(dialog.getByRole('textbox', { name: 'Reason' }), '   ');
      expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
      expect(network).toHaveBeenCalledTimes(1);
      await user.click(dialog.getByRole('button', { name: 'Back' }));
      expect(screen.queryByRole('dialog', { name: action })).not.toBeInTheDocument();
      await user.click(
        within(screen.getByRole('dialog', { name: label(item) })).getByRole('button', {
          name: action,
        }),
      );
      dialog = within(screen.getByRole('dialog', { name: action }));
      expect(dialog.getByRole('textbox', { name: 'Reason' })).toHaveValue('');
      await user.type(dialog.getByRole('textbox', { name: 'Reason' }), '  Weather  ');
      const updated =
        kind === 'groups' ? { ...group, status: 'archived' } : { ...event, status: 'cancelled' };
      network.mockResolvedValueOnce(response({ [kind === 'groups' ? 'group' : 'event']: updated }));
      await user.click(dialog.getByRole('button', { name: 'Confirm' }));
      expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
      // İşlenen kayıt listeden düşer ve panel kapanır; liste yeniden çekilmez.
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: label(item) })).not.toBeInTheDocument(),
      );
      expect(screen.queryByText(label(item))).not.toBeInTheDocument();
      expect(network).toHaveBeenCalledTimes(2);
      expect(network.mock.calls[1]).toEqual([
        `/api/v1/admin/${kind}/${publicId}${kind === 'events' ? '/cancel' : ''}`,
        expect.objectContaining({
          method: kind === 'groups' ? 'DELETE' : 'POST',
          body: JSON.stringify({ reason: 'Weather' }),
        }),
      ]);
    },
  );

  it.each(['archived', 'suspended'] as const)('keeps %s groups read-only', async (status) => {
    await openResource({ ...group, status });
    const dialog = within(screen.getByRole('dialog', { name: group.name }));
    expect(
      dialog.getByText(
        status === 'archived'
          ? 'Archived group content cannot be edited. You can reactivate the group.'
          : 'This record is read-only; its status cannot be changed.',
      ),
    ).toBeInTheDocument();
    for (const textbox of dialog.getAllByRole('textbox')) expect(textbox).toBeDisabled();
    expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(
      dialog.queryByRole('button', { name: 'Remove group (archive)' }),
    ).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'reactivates an archived group with a reason and respects the archived filter (%s)',
    async (filtered) => {
      const archived = { ...group, status: 'archived' as const };
      const user = await openResource(archived);
      if (filtered) {
        await user.click(
          within(screen.getByRole('dialog', { name: group.name })).getByRole('button', {
            name: 'Close',
          }),
        );
        network.mockResolvedValueOnce(response({ groups: [archived], nextCursor: null }));
        await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'archived');
        await user.click(
          await screen.findByRole('button', { name: `Open details: ${group.name}` }),
        );
      }
      await user.click(
        within(screen.getByRole('dialog', { name: group.name })).getByRole('button', {
          name: 'Reactivate group',
        }),
      );
      const confirmation = within(screen.getByRole('dialog', { name: 'Reactivate group' }));
      expect(confirmation.getByRole('button', { name: 'Confirm' })).toBeDisabled();
      await user.type(
        confirmation.getByRole('textbox', { name: 'Reason' }),
        '  Review completed  ',
      );
      network.mockResolvedValueOnce(response({ group: { ...group, status: 'active' } }));
      await user.click(confirmation.getByRole('button', { name: 'Confirm' }));
      expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
      expect(network.mock.calls.at(-1)).toEqual([
        `/api/v1/admin/groups/${publicId}/reactivate`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ reason: 'Review completed' }),
        }),
      ]);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      if (filtered) expect(screen.queryByText(group.name)).not.toBeInTheDocument();
      else expect(screen.getByText(group.name)).toBeInTheDocument();
    },
  );

  it.each([
    'draft',
    'pending_approval',
    'rejected',
    'changes_requested',
    'completed',
    'cancelled',
    'suspended',
  ] as const)('does not offer cancellation for %s events', async (status) => {
    await openResource({ ...event, status });
    const dialog = within(screen.getByRole('dialog', { name: event.title }));
    expect(dialog.queryByRole('button', { name: 'Cancel event' })).not.toBeInTheDocument();
    if (['completed', 'cancelled', 'suspended'].includes(status)) {
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    } else {
      expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
    }
  });

  it.each([-1, 0, 1])('enforces the event end boundary at offset %i ms', async (offset) => {
    vi.mocked(Date.now).mockReturnValue(new Date(event.endsAt).getTime() + offset);
    await openResource(event);
    const dialog = within(screen.getByRole('dialog', { name: event.title }));
    const save = dialog.getByRole('button', { name: 'Save' });
    if (offset < 0) {
      expect(save).toBeEnabled();
      expect(dialog.getByRole('button', { name: 'Cancel event' })).toBeEnabled();
    } else {
      expect(save).toBeDisabled();
      expect(dialog.queryByRole('button', { name: 'Cancel event' })).not.toBeInTheDocument();
      fireEvent.submit(document.getElementById('admin-resource-events')!);
      expect(network).toHaveBeenCalledTimes(1);
    }
  });

  it.each([
    ['tr', 'Onay bekliyor'],
    ['en', 'Pending approval'],
    ['de', 'Wartet auf Freigabe'],
  ] as const)('translates status labels in %s', async (locale, text) => {
    network.mockResolvedValueOnce(
      response({ groups: [{ ...group, status: 'pending_approval' }], nextCursor: null }),
    );
    render(<AdminResourceManagement kind="groups" locale={locale} />);
    const list = await screen.findByRole('list');
    expect(await within(list).findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: text })).toHaveValue('pending_approval');
    expect(screen.queryByText('pending_approval')).not.toBeInTheDocument();
  });

  it('never renders the raw category key', async () => {
    network.mockResolvedValueOnce(
      response({
        groups: [{ ...group, category: { slug: 'unknown', nameKey: 'groups.categories.unknown' } }],
        nextCursor: null,
      }),
    );
    render(<AdminResourceManagement kind="groups" locale="en" />);
    expect(await screen.findByText('Unknown')).toBeInTheDocument();
    expect(screen.queryByText('groups.categories.unknown')).not.toBeInTheDocument();
  });

  it('hides the whole page when the list is forbidden', async () => {
    network.mockResolvedValueOnce(errorResponse(403));
    render(<AdminResourceManagement kind="groups" locale="en" />);
    expect(await screen.findByText('You do not have access')).toBeInTheDocument();
    expect(screen.queryByText('Internal diagnostic')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument();
  });

  it('shows a safe list error for HTTP 500 and supports retry', async () => {
    network.mockResolvedValueOnce(errorResponse(500));
    render(<AdminResourceManagement kind="groups" locale="en" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Action could not be completed.');
    expect(screen.queryByText('Internal diagnostic')).not.toBeInTheDocument();
    network.mockResolvedValueOnce(response({ groups: [group], nextCursor: null }));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(group.name)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the drawer open and reports a forbidden save', async () => {
    const user = await openResource(event);
    const dialog = within(screen.getByRole('dialog', { name: event.title }));
    network.mockResolvedValueOnce(errorResponse(403));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('You cannot manage this resource.');
    expect(screen.queryByText('Changes saved.')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: event.title })).toBeInTheDocument();
  });

  it('retains the entered reason after a failed cancellation and permits retry', async () => {
    const user = await openResource(event);
    await user.click(
      within(screen.getByRole('dialog', { name: event.title })).getByRole('button', {
        name: 'Cancel event',
      }),
    );
    const dialog = within(screen.getByRole('dialog', { name: 'Cancel event' }));
    await user.type(dialog.getByRole('textbox', { name: 'Reason' }), 'Weather');
    network.mockResolvedValueOnce(errorResponse(500));
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Action could not be completed.');
    expect(dialog.getByRole('textbox', { name: 'Reason' })).toHaveValue('Weather');
    expect(dialog.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    expect(screen.queryByText('Changes saved.')).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(2);
    network.mockResolvedValueOnce(response({ event: { ...event, status: 'cancelled' } }));
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
  });

  it('retains edits and does not report success when saving fails', async () => {
    const user = await openResource(group);
    const dialog = within(screen.getByRole('dialog', { name: group.name }));
    const name = dialog.getByRole('textbox', { name: 'Name / title' });
    await user.clear(name);
    await user.type(name, 'Unsaved changes');
    network.mockRejectedValueOnce(new TypeError('Network unavailable'));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Action could not be completed.');
    expect(name).toHaveValue('Unsaved changes');
    expect(screen.queryByText('Changes saved.')).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(2);
  });
});
