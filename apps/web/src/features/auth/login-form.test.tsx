import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { LoginForm } from './login-form';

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
  });

  it('links to the forgot-password flow', () => {
    render(<LoginForm locale="tr" messages={getMessages('tr')} returnUrl="" />);
    expect(screen.getByRole('link', { name: 'Şifremi unuttum?' })).toHaveAttribute(
      'href',
      '/sifremi-unuttum',
    );
  });

  it('renders email/password fields and submit control', async () => {
    const messages = getMessages('en');
    render(<LoginForm locale="en" messages={messages} returnUrl="/en/onboarding/location" />);

    expect(
      screen.getByRole('textbox', { name: new RegExp(messages.auth.emailLabel, 'i') }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(messages.auth.passwordLabel, 'i'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.auth.loginSubmit })).toBeInTheDocument();
    expect(screen.getByText(messages.auth.socialComingSoon)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: messages.auth.showPassword }));
    expect(screen.getByLabelText(new RegExp(messages.auth.passwordLabel, 'i'))).toHaveAttribute(
      'type',
      'text',
    );
  });
});
