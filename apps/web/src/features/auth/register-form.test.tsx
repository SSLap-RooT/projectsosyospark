import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages, type Locale } from '../locale';
import { AuthApiError, register } from './api';
import { RegisterForm } from './register-form';
import { authDiscoveryCopy } from './auth-discovery-copy';

const replace = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
}));

vi.mock('./api', () => ({
  register: vi.fn(),
  AuthApiError: class AuthApiError extends Error {
    code: string;
    fieldErrors?: Record<string, string[]>;
    constructor(opts: {
      code: string;
      message: string;
      status?: number;
      fieldErrors?: Record<string, string[]>;
    }) {
      super(opts.message);
      this.code = opts.code;
      if (opts.fieldErrors) {
        this.fieldErrors = opts.fieldErrors;
      }
    }
  },
}));

const registerMock = vi.mocked(register);

async function fillRegisterForm(locale: Locale, password: string, username = 'ada_lovelace') {
  const messages = getMessages(locale);
  const user = userEvent.setup();

  await user.type(
    screen.getByRole('textbox', { name: new RegExp(messages.auth.emailLabel, 'i') }),
    'ada@example.com',
  );
  await user.type(
    screen.getByLabelText(new RegExp(messages.auth.passwordLabel, 'i'), { selector: 'input' }),
    password,
  );
  await user.type(
    screen.getByRole('textbox', { name: new RegExp(messages.auth.usernameLabel, 'i') }),
    username,
  );
  await user.type(requiredInput('phone'), '0555 111 22 33');
  await user.click(screen.getByRole('button', { name: authDiscoveryCopy[locale].next }));
  if (!screen.queryByRole('group', { name: authDiscoveryCopy[locale].about })) return;
  await user.type(requiredInput('firstName'), 'Ada');
  await user.type(requiredInput('lastName'), 'Lovelace');
  await user.type(
    screen.getByLabelText(new RegExp(messages.auth.birthDateLabel, 'i')),
    '1990-12-10',
  );
  await user.click(
    screen.getByRole('checkbox', { name: new RegExp(messages.auth.termsLink, 'i') }),
  );
  await user.click(
    screen.getByRole('checkbox', { name: new RegExp(messages.auth.privacyLink, 'i') }),
  );
  await user.click(screen.getByRole('button', { name: messages.auth.registerSubmit }));
}

function requiredInput(name: string): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!input) {
    throw new Error(`Missing input ${name}`);
  }
  return input;
}

describe('RegisterForm', () => {
  beforeEach(() => {
    registerMock.mockReset();
    replace.mockReset();
    refresh.mockReset();
  });

  it.each([
    ['tr', 'Şifre en az 10 karakter olmalı.'],
    ['en', 'Password must be at least 10 characters.'],
    ['de', 'Das Passwort muss mindestens 10 Zeichen lang sein.'],
  ] satisfies Array<[Locale, string]>)(
    'does not call the API for a 9-character password and shows %s field message',
    async (locale, expectedMessage) => {
      const messages = getMessages(locale);
      render(<RegisterForm locale={locale} messages={messages} />);

      await fillRegisterForm(locale, 'Short1234');

      expect(registerMock).not.toHaveBeenCalled();
      expect(await screen.findByText(expectedMessage)).toBeInTheDocument();
      expect(document.querySelector('.auth-form__error')).not.toBeInTheDocument();
    },
  );

  it('submits valid passwords', async () => {
    registerMock.mockResolvedValue({
      ok: true,
      verificationRequired: true,
    });
    const messages = getMessages('en');
    render(<RegisterForm locale="en" messages={messages} />);

    await fillRegisterForm('en', 'ValidPass12');

    await waitFor(() => expect(registerMock).toHaveBeenCalledTimes(1));
    expect(registerMock).toHaveBeenCalledWith(
      expect.objectContaining({
        password: 'ValidPass12',
        phone: '+905551112233',
        termsAccepted: true,
        privacyAccepted: true,
        // Doğrulama e-postası bağlantısı arayüz diline göre üretilir.
        locale: 'en',
      }),
    );
  });

  it('keeps values across steps, waits for both consents and never submits the first step', async () => {
    const messages = getMessages('tr');
    const t = authDiscoveryCopy.tr;
    const user = userEvent.setup();
    render(<RegisterForm locale="tr" messages={messages} />);
    await user.type(requiredInput('email'), 'ada@example.com');
    await user.type(requiredInput('phone'), '0555 111 22 33');
    await user.type(requiredInput('password'), 'ValidPass12');
    await user.type(requiredInput('username'), 'ada_lovelace');
    await user.click(screen.getByRole('button', { name: t.next }));
    expect(registerMock).not.toHaveBeenCalled();
    expect(requiredInput('firstName')).toHaveFocus();
    await user.type(requiredInput('firstName'), 'Ada');
    await user.type(requiredInput('lastName'), 'Lovelace');
    await user.type(requiredInput('birthDate'), '1990-12-10');
    await user.click(screen.getByRole('button', { name: t.back }));
    expect(requiredInput('email')).toHaveValue('ada@example.com');
    expect(requiredInput('password')).toHaveValue('ValidPass12');
    await user.click(screen.getByRole('button', { name: t.next }));
    expect(requiredInput('firstName')).toHaveValue('Ada');
    await user.click(
      screen.getByRole('checkbox', { name: new RegExp(messages.auth.termsLink, 'i') }),
    );
    await user.click(screen.getByRole('button', { name: messages.auth.registerSubmit }));
    expect(registerMock).not.toHaveBeenCalled();
    expect(await screen.findByText(messages.auth.errorConsentRequired)).toBeInTheDocument();
    registerMock.mockResolvedValue({ ok: true, verificationRequired: true });
    await user.click(
      screen.getByRole('checkbox', { name: new RegExp(messages.auth.privacyLink, 'i') }),
    );
    await user.click(screen.getByRole('button', { name: messages.auth.registerSubmit }));
    await waitFor(() => expect(registerMock).toHaveBeenCalledTimes(1));
  });

  it('shows a human underage message instead of the raw UNDERAGE code', async () => {
    const messages = getMessages('tr');
    registerMock.mockRejectedValue(
      new AuthApiError({
        code: 'UNDERAGE',
        message: 'Validation failed',
        status: 400,
        fieldErrors: { birthDate: ['UNDERAGE'] },
      }),
    );
    render(<RegisterForm locale="tr" messages={messages} />);
    await fillRegisterForm('tr', 'ValidPass12');
    expect(await screen.findByText(messages.auth.errorUnderage)).toBeInTheDocument();
    expect(screen.queryByText('UNDERAGE')).not.toBeInTheDocument();
  });

  it('rejects a reserved username locally with a safe Turkish message', async () => {
    const messages = getMessages('tr');
    render(<RegisterForm locale="tr" messages={messages} />);

    await fillRegisterForm('tr', 'ValidPass12', 'ADMIN');

    expect(registerMock).not.toHaveBeenCalled();
    expect(await screen.findByText(messages.auth.errorUsernameReserved)).toBeInTheDocument();
  });
});
