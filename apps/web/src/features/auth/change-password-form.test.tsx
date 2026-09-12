import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages, type Locale } from '../locale';
import { changePassword } from './api';
import { ChangePasswordForm } from './change-password-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock('./api', () => ({
  changePassword: vi.fn(),
  logout: vi.fn(),
  AuthApiError: class AuthApiError extends Error {
    code: string;
    fieldErrors?: Record<string, string[]>;
    constructor(opts: { code: string; message: string; fieldErrors?: Record<string, string[]> }) {
      super(opts.message);
      this.code = opts.code;
      if (opts.fieldErrors) {
        this.fieldErrors = opts.fieldErrors;
      }
    }
  },
}));

const changePasswordMock = vi.mocked(changePassword);

async function fillChangePasswordForm(locale: Locale, newPassword: string) {
  const messages = getMessages(locale);
  const user = userEvent.setup();

  await user.type(
    screen.getByLabelText(new RegExp(messages.security.currentPasswordLabel, 'i')),
    'CurrentPass12',
  );
  await user.type(
    screen.getByLabelText(new RegExp(messages.security.newPasswordLabel, 'i')),
    newPassword,
  );
  await user.click(screen.getByRole('button', { name: messages.security.submit }));
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    changePasswordMock.mockReset();
  });

  it.each([
    ['tr', 'Şifre en az 10 karakter olmalı.'],
    ['en', 'Password must be at least 10 characters.'],
    ['de', 'Das Passwort muss mindestens 10 Zeichen lang sein.'],
  ] satisfies Array<[Locale, string]>)(
    'does not call the API for a weak new password and shows %s field message',
    async (locale, expectedMessage) => {
      const messages = getMessages(locale);
      render(<ChangePasswordForm locale={locale} messages={messages} />);

      await fillChangePasswordForm(locale, 'Short1234');

      expect(changePasswordMock).not.toHaveBeenCalled();
      expect(await screen.findByText(expectedMessage)).toBeInTheDocument();
      expect(document.querySelector('.auth-form__error')).not.toBeInTheDocument();
    },
  );

  it('submits valid new passwords', async () => {
    changePasswordMock.mockResolvedValue(undefined);
    const messages = getMessages('en');
    render(<ChangePasswordForm locale="en" messages={messages} />);

    await fillChangePasswordForm('en', 'NewValidPass99');

    await waitFor(() => expect(changePasswordMock).toHaveBeenCalledTimes(1));
    expect(changePasswordMock).toHaveBeenCalledWith({
      currentPassword: 'CurrentPass12',
      newPassword: 'NewValidPass99',
    });
  });
});
