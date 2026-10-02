import type { Messages } from '../features/locale';
import { StatusTag, type StatusTone } from './ui';

const TONES: Record<string, StatusTone> = {
  active: 'success',
  published: 'success',
  approved: 'success',
  accepted: 'success',
  confirmed: 'success',
  checked_in: 'success',
  awarded: 'success',
  selected: 'success',
  open: 'success',
  running: 'success',
  draft: 'neutral',
  archived: 'neutral',
  closed: 'neutral',
  completed: 'info',
  finished: 'info',
  scheduled: 'info',
  submitted: 'info',
  pending: 'warning',
  pending_approval: 'warning',
  changes_requested: 'warning',
  payment_pending: 'warning',
  waitlisted: 'warning',
  paused: 'warning',
  reviewing: 'info',
  resolved: 'success',
  dismissed: 'neutral',
  rejected: 'danger',
  suspended: 'danger',
  banned: 'danger',
  cancelled: 'danger',
  cancelled_by_organizer: 'danger',
  cancelled_by_admin: 'danger',
  cancelled_by_participant: 'danger',
  payment_defaulted: 'danger',
  disqualified: 'danger',
  revoked: 'danger',
  failed: 'danger',
  unused: 'info',
  redeemed: 'success',
  expired: 'neutral',
  withdrawn: 'neutral',
  not_selected: 'neutral',
  superseded: 'neutral',
  removed: 'neutral',
  left: 'neutral',
  deleted: 'neutral',
  hidden: 'neutral',
  winner_selected: 'info',
  disabled: 'danger',
  succeeded: 'success',
  posted: 'success',
  reversed: 'neutral',
  created: 'info',
  provisional: 'warning',
  replaced: 'neutral',
  not_required: 'neutral',
  authorized: 'info',
  paid: 'success',
  refund_pending: 'warning',
  refunded: 'neutral',
};

/**
 * Single place that turns a backend status code into a human, coloured label so
 * no page shows raw enum values.
 */
export function StatusBadge({
  status,
  messages,
  outline = false,
}: {
  status: string;
  messages: Messages;
  outline?: boolean;
}) {
  return (
    <StatusTag tone={TONES[status] ?? 'neutral'} outline={outline}>
      {messages.states[status] ?? status.replace(/_/g, ' ')}
    </StatusTag>
  );
}

export function statusTone(status: string): StatusTone {
  return TONES[status] ?? 'neutral';
}
