import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminApiError,
  decideEvent,
  decideGroup,
  fetchAdminEvent,
  fetchAdminEvents,
  fetchAdminGroup,
  fetchAdminGroups,
  fetchPendingEvents,
  fetchPendingGroups,
  removeAdminGroup,
  updateAdminEvent,
  updateAdminGroup,
} from './admin-api';
import { errorResponse, event, group, nextId, publicId, response } from './admin-test-fixtures';

const network = vi.fn<typeof fetch>();
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
});
afterEach(() => vi.unstubAllGlobals());

describe('admin resource API helpers', () => {
  it('requests scoped lists with validated filters, pagination and no browser caching', async () => {
    network.mockResolvedValueOnce(response({ groups: [group], nextCursor: nextId }));
    expect(await fetchAdminGroups({ status: 'active', cursor: publicId, limit: 10 })).toEqual({
      groups: [group],
      nextCursor: nextId,
    });
    const [path, init] = network.mock.calls[0]!;
    const url = new URL(String(path));
    expect(url.pathname).toBe('/api/v1/admin/groups');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: 'active',
      cursor: publicId,
      limit: '10',
    });
    expect(init).toMatchObject({ cache: 'no-store', credentials: 'include' });

    network.mockResolvedValueOnce(response({ events: [event], nextCursor: null }));
    expect(await fetchAdminEvents({ status: 'published' })).toEqual({
      events: [event],
      nextCursor: null,
    });
    const eventsUrl = new URL(String(network.mock.calls[1]![0]));
    expect(eventsUrl.pathname).toBe('/api/v1/admin/events');
    expect(Object.fromEntries(eventsUrl.searchParams)).toEqual({
      status: 'published',
      limit: '20',
    });
    expect(network.mock.calls[1]![1]).toMatchObject({ cache: 'no-store', credentials: 'include' });
  });

  it('uses public IDs for authenticated, uncached details', async () => {
    network.mockResolvedValueOnce(response({ group })).mockResolvedValueOnce(response({ event }));
    expect(await fetchAdminGroup(publicId)).toEqual(group);
    expect(await fetchAdminEvent(publicId)).toEqual(event);
    for (const [index, kind] of ['groups', 'events'].entries()) {
      expect(network.mock.calls[index]).toEqual([
        `/api/v1/admin/${kind}/${publicId}`,
        expect.objectContaining({ credentials: 'include', cache: 'no-store' }),
      ]);
    }
  });

  it('PATCHes only validated content fields and parses returned resources', async () => {
    network.mockResolvedValueOnce(response({ group })).mockResolvedValueOnce(response({ event }));
    expect(await updateAdminGroup(publicId, { name: '  Walkers  ' })).toEqual(group);
    expect(await updateAdminEvent(publicId, { title: '  Park walk  ', summary: null })).toEqual(
      event,
    );
    expect(network.mock.calls[0]).toEqual([
      `/api/v1/admin/groups/${publicId}`,
      expect.objectContaining({
        method: 'PATCH',
        credentials: 'include',
        body: JSON.stringify({ name: 'Walkers' }),
      }),
    ]);
    expect(network.mock.calls[1]).toEqual([
      `/api/v1/admin/events/${publicId}`,
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ title: 'Park walk', summary: null }),
      }),
    ]);
  });

  it('rejects invalid updates, cursors and blank archival reasons before making requests', async () => {
    await expect(updateAdminGroup(publicId, {})).rejects.toThrow();
    await expect(updateAdminEvent(publicId, { title: 'x' })).rejects.toThrow();
    await expect(fetchAdminGroups({ limit: 31 })).rejects.toThrow();
    await expect(fetchAdminEvents({ cursor: 'invalid' })).rejects.toThrow();
    await expect(removeAdminGroup(publicId, ' \n ')).rejects.toThrow();
    expect(network).not.toHaveBeenCalled();
  });

  it('archives groups with a trimmed reason and cancels events on the dedicated endpoint', async () => {
    network.mockResolvedValueOnce(response({ group: { ...group, status: 'archived' } }));
    expect(await removeAdminGroup(publicId, '  Reviewed  ')).toHaveProperty('status', 'archived');
    expect(network.mock.calls[0]).toEqual([
      `/api/v1/admin/groups/${publicId}`,
      expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ reason: 'Reviewed' }) }),
    ]);
    network.mockResolvedValueOnce(response({ event: { ...event, status: 'cancelled' } }));
    expect(await decideEvent(publicId, 'cancel', 'Weather')).toHaveProperty('status', 'cancelled');
    expect(network.mock.calls[1]).toEqual([
      `/api/v1/admin/events/${publicId}/cancel`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ reason: 'Weather' }) }),
    ]);
  });

  it('preserves pending queues and their approval endpoints', async () => {
    network
      .mockResolvedValueOnce(response({ groups: [group], nextCursor: null }))
      .mockResolvedValueOnce(response({ events: [event], nextCursor: null }))
      .mockResolvedValueOnce(response({ group }))
      .mockResolvedValueOnce(response({ event }));
    expect(await fetchPendingGroups()).toEqual({ items: [group], nextCursor: null });
    expect(await fetchPendingEvents()).toEqual({ items: [event], nextCursor: null });
    await decideGroup(publicId, 'approve');
    await decideEvent(publicId, 'request-changes', 'Add details');
    expect(
      network.mock.calls.map(([path]) => new URL(String(path), window.location.origin).pathname),
    ).toEqual([
      '/api/v1/admin/groups/pending',
      '/api/v1/admin/events/pending',
      `/api/v1/admin/groups/${publicId}/approve`,
      `/api/v1/admin/events/${publicId}/request-changes`,
    ]);
    expect(network.mock.calls[2]![1]).toMatchObject({ method: 'POST', body: '{}' });
    expect(network.mock.calls[3]![1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ reason: 'Add details' }),
    });
  });

  it('retains structured API error status and code', async () => {
    network.mockResolvedValueOnce(errorResponse(403));
    const result = fetchAdminGroup(publicId);
    await expect(result).rejects.toBeInstanceOf(AdminApiError);
    await expect(result).rejects.toMatchObject({ status: 403, code: 'ADMIN_FORBIDDEN' });
  });

  it('handles non-JSON errors without exposing the response body', async () => {
    network.mockResolvedValueOnce(new Response('upstream diagnostic', { status: 502 }));
    await expect(fetchAdminEvents()).rejects.toMatchObject({
      status: 502,
      code: 'UNKNOWN',
      message: 'Request failed',
    });
  });

  it('rejects malformed successful responses rather than treating them as saved', async () => {
    network.mockResolvedValueOnce(response({ group: { publicId } }));
    await expect(updateAdminGroup(publicId, { name: 'Walkers' })).rejects.toThrow();
    network.mockResolvedValueOnce(response({ events: [], nextCursor: 123 }));
    await expect(fetchAdminEvents()).rejects.toThrow();
  });
});
