import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Query, Pages } from '../../src/screen-kit';
import { NativeForm } from '../../src/native-form';
import { AppContext } from '../../src/app-context';
import { ThemeProvider, Txt } from '../../src/ui';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
const provider = (child: React.ReactNode, revision = 0) => (
  <ThemeProvider>
    <AppContext.Provider value={{ revision } as React.ContextType<typeof AppContext>}>
      {child}
    </AppContext.Provider>
  </ThemeProvider>
);

test('a notification refresh keeps an unsent form mounted and preserves its contents', async () => {
  let release: (value: { title: string }) => void = () => {};
  const load = jest
    .fn()
    .mockResolvedValueOnce({ title: 'First' })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
  const child = (
    <Query identity="conversation/one" load={load}>
      {(data) => (
        <NativeForm
          embedded
          title={data.title}
          fields={[{ name: 'body', label: 'Mesajın' }]}
          onSubmit={async () => {}}
        />
      )}
    </Query>
  );
  const view = await render(provider(child));
  await waitFor(() => expect(screen.getByLabelText('Mesajın')).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByLabelText('Mesajın'), 'Henüz gönderilmedi');
  await view.rerender(provider(child, 1));
  expect(screen.getByDisplayValue('Henüz gönderilmedi')).toBeOnTheScreen();
  await act(async () => release({ title: 'Updated' }));
  expect(screen.getByDisplayValue('Henüz gönderilmedi')).toBeOnTheScreen();
  expect(screen.getByText('Updated')).toBeOnTheScreen();
});
test('an identity change hides old private data immediately and a forbidden response cannot reveal it', async () => {
  let deny: (error: unknown) => void = () => {};
  const load = jest
    .fn()
    .mockResolvedValueOnce('PRIVATE A')
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          deny = reject;
        }),
    );
  const view = await render(
    provider(
      <Query identity="A" load={load}>
        {(data) => <Txt>{data}</Txt>}
      </Query>,
    ),
  );
  await waitFor(() => expect(screen.getByText('PRIVATE A')).toBeOnTheScreen());
  await view.rerender(
    provider(
      <Query identity="B" load={load}>
        {(data) => <Txt>{data}</Txt>}
      </Query>,
    ),
  );
  expect(screen.queryByText('PRIVATE A')).toBeNull();
  await act(async () => deny({ status: 403, code: 'FORBIDDEN' }));
  expect(screen.queryByText('PRIVATE A')).toBeNull();
  expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeOnTheScreen();
});
test('paginated list refresh keeps inline drafts and appends older pages without duplicates', async () => {
  const load = jest.fn(async (cursor?: string) =>
    cursor
      ? { items: [{ id: 'one' }, { id: 'two' }], nextCursor: null }
      : { items: [{ id: 'one' }], nextCursor: 'older' },
  );
  const child = (
    <Pages
      identity="posts"
      load={load}
      itemKey={(item) => item.id}
      empty="Empty"
      render={(item) => (
        <NativeForm
          embedded
          title={item.id}
          fields={[{ name: 'body', label: `Yorum ${item.id}` }]}
          onSubmit={async () => {}}
        />
      )}
    />
  );
  const view = await render(provider(child));
  await waitFor(() => expect(screen.getByLabelText('Yorum one')).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByLabelText('Yorum one'), 'Draft');
  await fireEvent.press(screen.getByRole('button', { name: 'Daha fazla yükle' }));
  await waitFor(() => expect(screen.getByLabelText('Yorum two')).toBeOnTheScreen());
  expect(screen.getAllByText('one')).toHaveLength(1);
  await view.rerender(provider(child, 1));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(4));
  expect(screen.getByLabelText('Yorum two')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Draft')).toBeOnTheScreen();
});
test('a successful reply clears only the submitted form when requested', async () => {
  const save = jest.fn(async () => {});
  await render(
    provider(
      <NativeForm
        title="Reply"
        resetAfterSave
        fields={[{ name: 'body', label: 'Body' }]}
        onSubmit={save}
      />,
    ),
  );
  await fireEvent.changeText(screen.getByLabelText('Body'), 'Reply body');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(save).toHaveBeenCalledWith({ body: 'Reply body' }));
  await waitFor(() => expect(screen.getByLabelText('Body')).toHaveDisplayValue(''));
});
test('server-locked fields remain disabled while other fields can be edited', async () => {
  await render(
    provider(
      <NativeForm
        title="Event"
        fields={[
          { name: 'capacity', label: 'Kapasite', disabled: true },
          { name: 'title', label: 'Başlık' },
        ]}
        initial={{ capacity: '4' }}
        onSubmit={async () => {}}
      />,
    ),
  );
  expect(screen.getByLabelText('Kapasite').props.editable).toBe(false);
  expect(screen.getByLabelText('Başlık').props.editable).toBe(true);
});
