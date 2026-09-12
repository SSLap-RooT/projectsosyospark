import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages, type Locale } from '../locale';
import { changePassword, requestPasswordChangeCode } from './api';
import { ChangePasswordForm } from './change-password-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock('./api', () => ({
  changePassword: vi.fn(),
  requestPasswordChangeCode: vi.fn(),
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
const requestPasswordChangeCodeMock = vi.mocked(requestPasswordChangeCode);

const passwordChangeLabels = {
  tr: {
    sendCode: 'E-postama Onay Kodu Gönder',
    code: 'Onay Kodu',
    confirmation: 'Yeni Şifre Tekrar',
    submit: 'Şifremi Değiştir',
  },
  en: {
    sendCode: 'Send a code to my email',
    code: 'Verification code',
    confirmation: 'Confirm new password',
    submit: 'Change my password',
  },
  de: {
    sendCode: 'Code an meine E-Mail senden',
    code: 'Bestätigungscode',
    confirmation: 'Neues Passwort wiederholen',
    submit: 'Passwort ändern',
  },
};

async function fillChangePasswordForm(locale: Locale, newPassword: string) {
  const messages = getMessages(locale);
  const user = userEvent.setup();
  const labels = passwordChangeLabels[locale];

  expect(
    screen.queryByLabelText(`${messages.security.currentPasswordLabel} *`),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: labels.sendCode }));
  expect(requestPasswordChangeCodeMock).toHaveBeenCalledTimes(1);
  const codeInput = await screen.findByRole('textbox', { name: labels.code });
  expect(screen.getByRole('button', { name: labels.submit })).toBeDisabled();
  await user.type(codeInput, '123456');

  await user.type(
    screen.getByLabelText(`${messages.security.currentPasswordLabel} *`),
    'CurrentPass12',
  );
  await user.type(screen.getByLabelText(`${messages.security.newPasswordLabel} *`), newPassword);
  await user.type(screen.getByLabelText(`${labels.confirmation} *`), newPassword);
  await user.click(screen.getByRole('button', { name: labels.submit }));
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    changePasswordMock.mockReset();
    requestPasswordChangeCodeMock.mockReset();
    requestPasswordChangeCodeMock.mockResolvedValue({ ok: true, maskedEmail: 'u***@example.com' });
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
      code: '123456',
      currentPassword: 'CurrentPass12',
      newPassword: 'NewValidPass99',
      newPasswordConfirmation: 'NewValidPass99',
    });
  });
});
