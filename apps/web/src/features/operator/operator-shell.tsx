import { redirect } from 'next/navigation';
import { requireAccountKind } from '../auth/require-auth';
import { getMessages, type Locale } from '../locale';
import { OperatorFrame } from './operator-frame';
import { OperatorSectionView } from './operator-section';
import {
  isOperatorSectionAllowed,
  isUuidExtra,
  operatorPanelRoot,
  operatorSectionPath,
  operatorSettingsPath,
  parseOperatorRoute,
  parseOperatorSettingsSection,
  type OperatorKind,
} from './operator-routes';

export async function OperatorShell({
  locale,
  kind,
  segments,
}: {
  locale: Locale;
  kind: OperatorKind;
  segments?: string[] | undefined;
}) {
  const route = parseOperatorRoute(segments);
  const returnPath = operatorPanelRoot(locale, kind);
  const user = await requireAccountKind(locale, returnPath, kind);
  if (!route || !isOperatorSectionAllowed(kind, route.section)) {
    redirect(returnPath);
  }

  if (route.section === 'settings') {
    const settingsSection = parseOperatorSettingsSection(locale, route.extra);
    if (route.extra.length === 0 || !settingsSection) {
      redirect(operatorSettingsPath(locale, kind, settingsSection ?? 'general'));
    }
  }

  if (route.section === 'messages' && route.extra.length > 0 && !isUuidExtra(route.extra)) {
    redirect(operatorSectionPath(locale, kind, 'messages'));
  }

  const messages = getMessages(locale);

  return (
    <OperatorFrame
      locale={locale}
      messages={messages}
      kind={kind}
      section={route.section}
      user={user}
    >
      <OperatorSectionView
        locale={locale}
        kind={kind}
        section={route.section}
        extra={route.extra}
        user={user}
      />
    </OperatorFrame>
  );
}
