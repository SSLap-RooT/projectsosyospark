import { useState, type FormEvent } from 'react';
import {
  adminAuctionQuerySchema,
  auctionStatusSchema,
  type AdminAuctionQuery,
} from '@sosyospark/contracts/auctions';
import { Panel, PanelBody, InlineAlert } from '../../components/ui';
import { statusOptions } from '../admin/admin-filter-bar';
import { getMessages, type Locale } from '../locale';
import { text } from './auction-shared';
import { adminAuctionCopy } from './admin-auction-copy';

export function AdminAuctionFilters({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (query: Partial<AdminAuctionQuery>) => void;
}) {
  const t = text[locale];
  const c = adminAuctionCopy[locale];
  const [error, setError] = useState(false);
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: Record<string, string> = {};
    for (const [key, value] of data)
      if (typeof value === 'string' && value.trim()) values[key] = value.trim();
    for (const key of ['startsFrom', 'startsTo']) {
      if (!values[key]) continue;
      const date = new Date(values[key]);
      if (!Number.isFinite(date.getTime())) {
        setError(true);
        return;
      }
      values[key] = date.toISOString();
    }
    const parsed = adminAuctionQuerySchema.safeParse(values);
    setError(!parsed.success);
    if (parsed.success) onChange(parsed.data);
  }
  return (
    <Panel>
      <PanelBody>
        <form
          className="ss-form"
          aria-label={c.filters}
          onSubmit={apply}
          onReset={() => {
            setError(false);
            onChange({});
          }}
        >
          <div className="adm-filter-grid">
            <label className="ss-label">
              {c.search}
              <input name="search" type="search" maxLength={160} />
            </label>
            <label className="ss-label">
              {t.filterStatus}
              <select name="status">
                {statusOptions(
                  auctionStatusSchema.options,
                  getMessages(locale),
                  t.allStatuses,
                  t.unknownStatus,
                ).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="ss-label">
              {c.location}
              <input name="location" maxLength={160} />
            </label>
            <label className="ss-label">
              {t.scope}
              <select name="scope">
                <option value="">{c.all}</option>
                <option value="province">{t.province}</option>
                <option value="district">{t.district}</option>
              </select>
            </label>
            <label className="ss-label">
              {c.from}
              <input name="startsFrom" type="datetime-local" />
            </label>
            <label className="ss-label">
              {c.to}
              <input name="startsTo" type="datetime-local" />
            </label>
            <label className="ss-label">
              {c.minimum}
              <input name="minCapacity" type="number" min={1} max={1000000} step={1} />
            </label>
            <label className="ss-label">
              {c.maximum}
              <input name="maxCapacity" type="number" min={1} max={1000000} step={1} />
            </label>
            <label className="ss-label">
              {c.model}
              <select name="financialModel">
                <option value="">{c.all}</option>
                <option value="participation_credits">{c.credits}</option>
                <option value="legacy_money">{c.money}</option>
              </select>
            </label>
          </div>
          {error ? (
            <InlineAlert>
              {t.fixErrors} {t.invalidDates} {t.capacityRange}
            </InlineAlert>
          ) : null}
          <div className="ss-btn-row">
            <button className="ss-button ss-button--primary" type="submit">
              {c.apply}
            </button>
            <button className="ss-button ss-button--secondary" type="reset">
              {t.clearFilter}
            </button>
          </div>
        </form>
      </PanelBody>
    </Panel>
  );
}
