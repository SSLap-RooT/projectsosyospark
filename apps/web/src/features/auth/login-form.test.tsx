import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { LoginForm } from './login-form';
import { AuthApiError, login } from './api';

const replace = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
}));

vi.mock('./api', () => ({
  login: vi.fn(),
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

describe('LoginForm', () => {
  beforeEach(() => {
    replace.mockReset();
    refresh.mockReset();
    vi.mocked(login).mockReset();
  });

  it('links to the forgot-password flow', () => {
    render(<LoginForm locale="tr" messages={getMessages('tr')} returnUrl="" />);
    expect(screen.getByRole('link', { name: 'Şifremi unuttum?' })).toHaveAttribute(
      'href',
      '/sifremi-unuttum',
    );
  });

  it.each(['EMAIL_INVALID', 'INVALID_STRING'])(
    'localizes email validation code %s',
    async (code) => {
      const messages = getMessages('tr');
      vi.mocked(login).mockRejectedValue(
        new AuthApiError({
          code: 'VALIDATION_FAILED',
          message: 'Validation failed',
          status: 400,
          fieldErrors: { email: [code] },
        }),
      );
      render(<LoginForm locale="tr" messages={messages} returnUrl="" />);
      const user = userEvent.setup();
      await user.type(screen.getByRole('textbox', { name: messages.auth.emailLabel }), 'invalid');
      await user.type(
        screen.getByLabelText(new RegExp(messages.auth.passwordLabel, 'i'), { selector: 'input' }),
        'Password123',
      );
      await user.click(screen.getByRole('button', { name: messages.auth.loginSubmit }));
      expect(await screen.findByText(messages.auth.errorEmailInvalid)).toBeInTheDocument();
      expect(screen.queryByText(code)).not.toBeInTheDocument();
    },
  );

  it('renders email/password fields and submit control', async () => {
    const messages = getMessages('en');
    render(<LoginForm locale="en" messages={messages} returnUrl="/en/onboarding/location" />);

    expect(
      screen.getByRole('textbox', { name: new RegExp(messages.auth.emailLabel, 'i') }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(new RegExp(messages.auth.passwordLabel, 'i'), { selector: 'input' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.auth.loginSubmit })).toBeInTheDocument();
    expect(screen.queryByText(/Google|Apple/)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: messages.auth.showPassword }));
    expect(
      screen.getByLabelText(new RegExp(messages.auth.passwordLabel, 'i'), { selector: 'input' }),
    ).toHaveAttribute('type', 'text');
  });
});
