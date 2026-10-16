'use client';

import type { Interest, InterestCategory } from '@sosyospark/contracts';
import { Dialog } from '@sosyospark/ui';
import { useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';
import {
  EmptyBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import type { Locale } from '../locale';
import { createAdminInterest, deleteAdminInterest, patchAdminInterest } from './survey-api';
import {
  interestCopy,
  interestError,
  interestInUse,
  surveyInternalSlug,
} from './admin-interests-copy';
import styles from './admin-interests.module.css';

export function AdminInterestsPanel({
  locale,
  items,
  categories,
  canManageMandatory = false,
  onChange,
}: {
  locale: Locale;
  items: Interest[] | null;
  categories: InterestCategory[] | null;
  canManageMandatory?: boolean;
  onChange: (items: Interest[]) => void;
}) {
  const t = interestCopy[locale];
  const [editor, setEditor] = useState<Interest | 'new' | null>(null);
  const [action, setAction] = useState<{ kind: 'delete' | 'deactivate'; item: Interest } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const searchInput = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const visible = items?.filter((item) =>
    item.name.toLocaleLowerCase(locale).includes(search.toLocaleLowerCase(locale)),
  );

  function restoreFocus(event: Event) {
    event.preventDefault();
    if (trigger.current?.isConnected) trigger.current.focus();
    else searchInput.current?.focus();
  }

  function close() {
    if (pending.current) return;
    setEditor(null);
    setAction(null);
    setError(null);
  }

  async function run(task: () => Promise<{ interests: Interest[] }>, message: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await task();
      onChange(result.interests);
      setEditor(null);
      setAction(null);
      setNotice(message);
    } catch (caught) {
      setError(interestError(locale, caught));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function open(target: HTMLElement) {
    trigger.current = target;
    setError(null);
    setNotice(null);
  }

  return (
    <Panel aria-label={t.title}>
      <PanelHead title={t.records} description={t.lead} />
      <PanelBody>
        <div className={styles.toolbar}>
          <label className="ss-label">
            {t.search}
            <input
              ref={searchInput}
              className="ss-control"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="ss-button ss-button--primary"
            disabled={busy || items === null || !categories?.length}
            onClick={(e) => {
              open(e.currentTarget);
              setEditor('new');
            }}
          >
            {t.add}
          </button>
        </div>
        {categories?.length === 0 ? <p className={styles.meta}>{t.noCategory}</p> : null}
        {items ? (
          <p className={styles.meta}>
            {items.length} {t.count}
          </p>
        ) : null}
        {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
        {error && !editor && !action ? <InlineAlert>{error}</InlineAlert> : null}
      </PanelBody>
      {items === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : items.length === 0 ? (
        <EmptyBlock title={t.empty} description={t.emptyHelp} />
      ) : visible?.length === 0 ? (
        <EmptyBlock title={t.noResults} />
      ) : (
        <ul className={styles.list}>
          {visible?.map((item) => (
            <li key={item.publicId} className={styles.row}>
              <div>
                <strong>{item.name}</strong>{' '}
                <StatusTag tone={item.active ? 'success' : 'neutral'}>
                  {item.active ? t.active : t.inactive}
                </StatusTag>
                <p className={styles.meta}>
                  {t.category}:{' '}
                  {categories?.find((category) => category.publicId === item.categoryPublicId)
                    ?.name ?? '—'}{' '}
                  · {t.position}: {item.position}
                </p>
                <p className={styles.meta}>
                  {item.usage ? (interestInUse(item) ? t.used : t.unused) : t.unknown}
                </p>
                {interestInUse(item) ? <p className={styles.meta}>{t.inUse}</p> : null}
              </div>
              <div className={styles.actions}>
                {canManageMandatory ? (
                  <label className="ss-button ss-button--ghost">
                    <input
                      type="checkbox"
                      checked={item.mandatory}
                      aria-label={`${locale === 'tr' ? 'Herkes için zorunlu' : locale === 'de' ? 'Pflicht für alle' : 'Required for everyone'}: ${item.name}`}
                      disabled={
                        busy ||
                        !item.active ||
                        !categories?.some(
                          (category) =>
                            category.publicId === item.categoryPublicId && category.active,
                        )
                      }
                      onChange={() =>
                        void run(
                          () => patchAdminInterest(item.publicId, { mandatory: !item.mandatory }),
                          t.statusSaved,
                        )
                      }
                    />
                    {locale === 'tr'
                      ? 'Herkes için zorunlu'
                      : locale === 'de'
                        ? 'Pflicht für alle'
                        : 'Required for everyone'}
                  </label>
                ) : item.mandatory ? (
                  <StatusTag>
                    {locale === 'tr' ? 'Zorunlu' : locale === 'de' ? 'Pflicht' : 'Required'}
                  </StatusTag>
                ) : null}
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={busy || (item.mandatory && !canManageMandatory)}
                  aria-label={`${t.edit}: ${item.name}`}
                  onClick={(e) => {
                    open(e.currentTarget);
                    setEditor(item);
                  }}
                >
                  {t.edit}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost"
                  disabled={busy || item.mandatory}
                  aria-label={`${item.active ? t.deactivate : t.activate}: ${item.name}`}
                  onClick={(e) => {
                    open(e.currentTarget);
                    if (item.active) setAction({ kind: 'deactivate', item });
                    else
                      void run(
                        () => patchAdminInterest(item.publicId, { active: true }),
                        t.statusSaved,
                      );
                  }}
                >
                  {item.active ? t.deactivate : t.activate}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost"
                  disabled={busy || item.mandatory || interestInUse(item)}
                  aria-label={`${t.remove}: ${item.name}`}
                  onClick={(e) => {
                    open(e.currentTarget);
                    setAction({ kind: 'delete', item });
                  }}
                >
                  {t.remove}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={editor !== null}
        onCloseAutoFocus={restoreFocus}
        onOpenChange={(value) => {
          if (!value) close();
        }}
        title={editor === 'new' ? t.add : t.editTitle}
        description={t.editHelp}
        closeLabel={t.close}
      >
        {editor ? (
          <InterestEditor
            key={editor === 'new' ? 'new' : editor.publicId}
            locale={locale}
            item={editor === 'new' ? null : editor}
            categories={categories ?? []}
            busy={busy}
            error={error}
            onCancel={close}
            onSave={(name, position, categoryPublicId) =>
              run(
                () =>
                  editor === 'new'
                    ? createAdminInterest({
                        name,
                        position,
                        categoryPublicId,
                        slug: surveyInternalSlug(name),
                      })
                    : patchAdminInterest(editor.publicId, { name, position }),
                t.saved,
              )
            }
          />
        ) : null}
      </Dialog>
      <ConfirmDialog
        open={action !== null}
        onCloseAutoFocus={restoreFocus}
        onOpenChange={(value) => {
          if (!value) close();
        }}
        title={action?.kind === 'delete' ? t.deleteTitle : t.deactivateTitle}
        description={`${action?.item.name ?? ''} — ${action?.kind === 'delete' ? t.deleteHelp : t.deactivateHelp}`}
        confirmLabel={action?.kind === 'delete' ? t.confirmDelete : t.deactivate}
        cancelLabel={t.cancel}
        closeLabel={t.close}
        danger={action?.kind === 'delete'}
        pending={busy}
        error={error}
        onConfirm={() =>
          action
            ? run(
                () =>
                  action.kind === 'delete'
                    ? deleteAdminInterest(action.item.publicId)
                    : patchAdminInterest(action.item.publicId, { active: false }),
                action.kind === 'delete' ? t.deleted : t.statusSaved,
              )
            : undefined
        }
      />
    </Panel>
  );
}

function InterestEditor({
  locale,
  item,
  categories,
  busy,
  error,
  onCancel,
  onSave,
}: {
  locale: Locale;
  item: Interest | null;
  categories: InterestCategory[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (name: string, position: number, categoryPublicId: string) => Promise<void>;
}) {
  const t = interestCopy[locale];
  const [validation, setValidation] = useState<string | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const position = Number(data.get('position'));
    const category = item?.categoryPublicId ?? String(data.get('category') ?? '');
    let field = '';
    let message = '';
    if (name.length < 2 || name.length > 120) {
      field = 'name';
      message = t.invalidName;
    } else if (
      data.get('position') === '' ||
      !Number.isInteger(position) ||
      position < 0 ||
      position > 10_000
    ) {
      field = 'position';
      message = t.invalidPosition;
    } else if (!categories.some((c) => c.publicId === category)) {
      field = 'category';
      message = t.invalidCategory;
    }
    setValidation(message || null);
    if (message) {
      const element = form.elements.namedItem(field);
      if (element instanceof HTMLElement) element.focus();
      return;
    }
    void onSave(name, position, category);
  }
  return (
    <form className="ss-form ss-form--wide" noValidate onSubmit={submit}>
      <label className="ss-label">
        {t.name}
        <input
          name="name"
          defaultValue={item?.name ?? ''}
          required
          minLength={2}
          maxLength={120}
          placeholder={t.placeholder}
          disabled={busy}
        />
      </label>
      {item ? (
        <p className={styles.meta}>
          {t.category}: {categories.find((c) => c.publicId === item.categoryPublicId)?.name}
        </p>
      ) : (
        <label className="ss-label">
          {t.category}
          <select name="category" required disabled={busy}>
            {categories.map((category) => (
              <option key={category.publicId} value={category.publicId}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="ss-label">
        {t.position}
        <input
          name="position"
          type="number"
          min={0}
          max={10000}
          step={1}
          required
          defaultValue={item?.position ?? 0}
          disabled={busy}
        />
      </label>
      {validation || error ? <InlineAlert>{validation || error}</InlineAlert> : null}
      <div className={styles.actions}>
        <button
          type="button"
          className="ss-button ss-button--ghost"
          disabled={busy}
          onClick={onCancel}
        >
          {t.cancel}
        </button>
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          {busy ? t.busy : t.save}
        </button>
      </div>
    </form>
  );
}
