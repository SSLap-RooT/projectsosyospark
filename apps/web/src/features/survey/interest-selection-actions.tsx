import type { Messages } from '../locale';
import styles from './interest-onboarding.module.css';

export function InterestSelectionActions({
  ids,
  count,
  onChange,
  labels,
  disabled = false,
}: {
  ids: string[];
  count: number;
  onChange: (selection: Set<string>) => void;
  labels: Messages['profile'];
  disabled?: boolean;
}) {
  if (!ids.length) return null;
  const all = count === ids.length;
  return (
    <div className={styles.bulk}>
      <button
        type="button"
        className="ss-button ss-button--secondary"
        disabled={disabled || all}
        onClick={() => onChange(new Set(ids))}
      >
        {all ? labels.allInterestsSelected : labels.selectAllInterests}
      </button>
      {count > 0 ? (
        <button
          type="button"
          className="ss-button ss-button--ghost"
          disabled={disabled}
          onClick={() => onChange(new Set())}
        >
          {labels.clearInterests}
        </button>
      ) : null}
    </div>
  );
}
