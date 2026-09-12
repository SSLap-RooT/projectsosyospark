import type { ReactNode } from 'react';
import { requireAuth } from '../auth/require-auth';
import type { Locale, Messages } from '../locale';
import { AuthenticatedAppShell } from './authenticated-app-shell';
import { OperatorFrame } from '../operator/operator-frame';
import type { ShellNavKey } from './shell-nav';

/**
 * Public pages that members browse in AppShell, while business/institution
 * accounts keep their management chrome instead of the personal member shell.
 */
export async function AccountPageShell({
  locale,
  messages,
  returnPath,
  active,
  children,
}: {
  locale: Locale;
  messages: Messages;
  returnPath: string;
  active: ShellNavKey;
  children: ReactNode;
}) {
  const user = await requireAuth(locale, returnPath);
  if (user.accountKind === 'business' || user.accountKind === 'institution') {
    return (
      <OperatorFrame
        locale={locale}
        messages={messages}
        kind={user.accountKind}
        section={null}
        user={user}
      >
        {children}
      </OperatorFrame>
    );
  }

  return (
    <AuthenticatedAppShell
      locale={locale}
      messages={messages}
      returnPath={returnPath}
      active={active}
      user={user}
    >
      {children}
    </AuthenticatedAppShell>
  );
}
