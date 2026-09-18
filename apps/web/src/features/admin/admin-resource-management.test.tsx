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
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
  vi.spyOn(Date, 'now').mockReturnValue(now.getTime());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openResource(item: Group | Event = group) {
  const isEvent = 'title' in item;
  network
    .mockResolvedValueOnce(response({ [isEvent ? 'events' : 'groups']: [item], nextCursor: null }))
    .mockResolvedValueOnce(response({ [isEvent ? 'event' : 'group']: item }));
  render(<AdminResourceManagement kind={isEvent ? 'events' : 'groups'} locale="en" />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Details / edit' }));
  await screen.findByRole('region', { name: 'Details / edit' });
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
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Second group')).toBeInTheDocument();
    expect(screen.getByText(group.name)).toBeInTheDocument();
    expect(new URL(String(network.mock.calls[1]![0])).searchParams.get('cursor')).toBe(publicId);
    network.mockResolvedValueOnce(response({ groups: [], nextCursor: null }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'archived');
    expect(await screen.findByText('No records found.')).toBeInTheDocument();
    expect(screen.queryByText(group.name)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(Object.fromEntries(new URL(String(network.mock.calls[2]![0])).searchParams)).toEqual({
      limit: '20',
      status: 'archived',
    });
  });

  it.each(['groups', 'events'] as const)(
    'edits %s content without requiring resource ownership',
    async (kind) => {
      const item = kind === 'groups' ? group : event;
      const user = await openResource(item);
      const name = screen.getByRole('textbox', { name: 'Name / title' });
      expect(name).toBeEnabled();
      await user.clear(name);
      await user.type(name, '  Updated walk  ');
      if (kind === 'events') {
        await user.clear(screen.getByRole('textbox', { name: 'Summary' }));
        await user.type(screen.getByRole('textbox', { name: 'Agenda' }), 'Meet at the gate');
      }
      const updated =
        kind === 'groups'
          ? { ...group, name: 'Updated walk' }
          : { ...event, title: 'Updated walk', summary: null, agendaText: 'Meet at the gate' };
      network
        .mockResolvedValueOnce(response({ [kind === 'groups' ? 'group' : 'event']: updated }))
        .mockResolvedValueOnce(response({ [kind]: [updated], nextCursor: null }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      expect(network.mock.calls[2]![0]).toBe(`/api/v1/admin/${kind}/${publicId}`);
      expect(network.mock.calls[2]![1]?.method).toBe('PATCH');
      expect(JSON.parse(String(network.mock.calls[2]![1]?.body))).toEqual({
        description: item.description,
        categorySlug: item.category.slug,
        ...(kind === 'groups'
          ? { name: 'Updated walk' }
          : {
              title: 'Updated walk',
              summary: null,
              agendaText: 'Meet at the gate',
              participantNotes: null,
            }),
      });
      expect(await screen.findByText('Updated walk')).toBeInTheDocument();
    },
  );

  it.each(['groups', 'events'] as const)(
    'requires a trimmed reason before destructive %s actions',
    async (kind) => {
      const user = await openResource(kind === 'groups' ? group : event);
      const action = kind === 'groups' ? 'Remove group (archive)' : 'Cancel event';
      await user.click(screen.getByRole('button', { name: action }));
      let dialog = within(screen.getByRole('dialog', { name: action }));
      expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
      await user.type(dialog.getByRole('textbox', { name: 'Reason' }), '   ');
      expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
      expect(network).toHaveBeenCalledTimes(2);
      await user.click(dialog.getByRole('button', { name: 'Back' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: action }));
      dialog = within(screen.getByRole('dialog', { name: action }));
      expect(dialog.getByRole('textbox', { name: 'Reason' })).toHaveValue('');
      await user.type(dialog.getByRole('textbox', { name: 'Reason' }), '  Weather  ');
      const updated =
        kind === 'groups' ? { ...group, status: 'archived' } : { ...event, status: 'cancelled' };
      network
        .mockResolvedValueOnce(response({ [kind === 'groups' ? 'group' : 'event']: updated }))
        .mockResolvedValueOnce(response({ [kind]: [updated], nextCursor: null }));
      await user.click(dialog.getByRole('button', { name: 'Confirm' }));
      expect(await screen.findByText('This record is read-only.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(network.mock.calls[2]).toEqual([
        `/api/v1/admin/${kind}/${publicId}${kind === 'events' ? '/cancel' : ''}`,
        expect.objectContaining({
          method: kind === 'groups' ? 'DELETE' : 'POST',
          body: JSON.stringify({ reason: 'Weather' }),
        }),
      ]);
    },
  );

  it.each(['archived', 'suspended'] as const)('keeps %s groups read-only', async (status) => {
    const user = await openResource({ ...group, status });
    expect(screen.getByText('This record is read-only.')).toBeInTheDocument();
    for (const textbox of screen.getAllByRole('textbox')) expect(textbox).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      screen.queryByRole('button', { name: 'Remove group (archive)' }),
    ).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(2);
  });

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
    expect(screen.queryByRole('button', { name: 'Cancel event' })).not.toBeInTheDocument();
    if (['completed', 'cancelled', 'suspended'].includes(status)) {
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    } else {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    }
  });

  it.each([-1, 0, 1])('enforces the event end boundary at offset %i ms', async (offset) => {
    vi.mocked(Date.now).mockReturnValue(new Date(event.endsAt).getTime() + offset);
    await openResource(event);
    const save = screen.getByRole('button', { name: 'Save' });
    if (offset < 0) {
      expect(save).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Cancel event' })).toBeEnabled();
    } else {
      expect(save).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Cancel event' })).not.toBeInTheDocument();
      fireEvent.submit(save.closest('form')!);
      expect(network).toHaveBeenCalledTimes(2);
    }
  });

  it.each([
    ['tr', 'Onay bekliyor'],
    ['en', 'Pending approval'],
    ['de', 'Wartet auf Freigabe'],
  ] as const)('translates status labels in %s', async (locale, label) => {
    network.mockResolvedValueOnce(
      response({ groups: [{ ...group, status: 'pending_approval' }], nextCursor: null }),
    );
    render(<AdminResourceManagement kind="groups" locale={locale} />);
    const list = await screen.findByRole('list');
    expect(await within(list).findByText(label)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: label })).toHaveValue('pending_approval');
    expect(screen.queryByText('pending_approval')).not.toBeInTheDocument();
  });

  it.each([403, 500])('shows a safe list error for HTTP %i and supports retry', async (status) => {
    network.mockResolvedValueOnce(errorResponse(status));
    render(<AdminResourceManagement kind="groups" locale="en" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      status === 403 ? 'You cannot manage this resource.' : 'Action could not be completed.',
    );
    expect(screen.queryByText('Internal diagnostic')).not.toBeInTheDocument();
    network.mockResolvedValueOnce(response({ groups: [group], nextCursor: null }));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(group.name)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not open an editable detail when the API denies access', async () => {
    network
      .mockResolvedValueOnce(response({ events: [event], nextCursor: null }))
      .mockResolvedValueOnce(errorResponse(403));
    render(<AdminResourceManagement kind="events" locale="en" />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Details / edit' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot manage this resource.');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('retains the entered reason after a failed cancellation and permits retry', async () => {
    const user = await openResource(event);
    await user.click(screen.getByRole('button', { name: 'Cancel event' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Cancel event' }));
    await user.type(dialog.getByRole('textbox', { name: 'Reason' }), 'Weather');
    network.mockResolvedValueOnce(errorResponse(500));
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Action could not be completed.');
    expect(dialog.getByRole('textbox', { name: 'Reason' })).toHaveValue('Weather');
    expect(dialog.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    expect(screen.queryByText('Changes saved.')).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(3);
    network
      .mockResolvedValueOnce(response({ event: { ...event, status: 'cancelled' } }))
      .mockResolvedValueOnce(
        response({ events: [{ ...event, status: 'cancelled' }], nextCursor: null }),
      );
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
  });

  it('retains edits and does not report success when saving fails', async () => {
    const user = await openResource(group);
    const name = screen.getByRole('textbox', { name: 'Name / title' });
    await user.clear(name);
    await user.type(name, 'Unsaved changes');
    network.mockRejectedValueOnce(new TypeError('Network unavailable'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Action could not be completed.');
    expect(name).toHaveValue('Unsaved changes');
    expect(screen.queryByText('Changes saved.')).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(3);
  });
});
