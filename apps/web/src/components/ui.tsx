import { Avatar, DropdownMenu, Skeleton, Spinner, type DropdownMenuItem } from '@sosyospark/ui';
import Link from 'next/link';
import type { HTMLAttributes, ReactNode } from 'react';
import {
  IconAlert,
  IconInbox,
  IconLock,
  IconMore,
  IconRefresh,
  IconSearch,
  IconVerified,
} from './icons';

function cn(...classNames: Array<string | false | null | undefined>) {
  return classNames.filter(Boolean).join(' ');
}

/*
 * Shared SosyoSpark UI primitives.
 *
 * These wrap @sosyospark/ui with the product design language so no feature has
 * to invent its own panel, state or status treatment. Presentational only —
 * nothing here holds state, so both server and client components can use them.
 */

export type AvatarSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface UserAvatarProps {
  name: string;
  src?: string | null | undefined;
  size?: AvatarSize;
  href?: string;
  ring?: boolean;
  className?: string;
}

export function UserAvatar({
  name,
  src,
  size = 'md',
  href,
  ring = false,
  className,
}: UserAvatarProps) {
  const avatar = (
    <Avatar
      name={name}
      {...(src ? { src } : {})}
      className={cn(`ss-av-${size}`, ring ? 'ss-av-ring' : undefined, className)}
    />
  );
  if (!href) return avatar;
  return (
    <Link href={href} aria-label={name} className="ss-avatar-link">
      {avatar}
    </Link>
  );
}

export function PremiumMark({ label }: { label: string }) {
  return (
    <span className="ss-premium-mark" title={label} aria-label={label} role="img">
      <IconVerified size={16} />
    </span>
  );
}

/* ------------------------------------------------------------------ layout */

export function PageContainer({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn('ss-page', className)} {...props}>
      {children}
    </div>
  );
}

export interface PageHeaderProps {
  title: ReactNode;
  eyebrow?: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}

export function PageHeader({ title, eyebrow, lead, actions, back }: PageHeaderProps) {
  return (
    <header className="ss-head">
      <div className="ss-head__text">
        {back ? (
          <Link className="ss-head__back" href={back.href}>
            {back.label}
          </Link>
        ) : null}
        {eyebrow ? <span className="ss-head__eyebrow">{eyebrow}</span> : null}
        <h1 className="ss-head__title">{title}</h1>
        {lead ? <p className="ss-head__lead">{lead}</p> : null}
      </div>
      {actions ? <div className="ss-head__actions">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  children,
  className,
  padded = false,
  as: Component = 'section',
  ...props
}: HTMLAttributes<HTMLElement> & {
  children: ReactNode;
  padded?: boolean;
  as?: 'section' | 'div' | 'article' | 'aside';
}) {
  return (
    <Component
      className={cn('ss-panel', padded ? 'ss-panel--pad' : undefined, className)}
      {...props}
    >
      {children}
    </Component>
  );
}

export function PanelHead({
  title,
  description,
  actions,
  level = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="ss-panel__head">
      <div className="ss-panel__head-text">
        <Heading className="ss-panel__title">{title}</Heading>
        {description ? <p className="ss-panel__desc">{description}</p> : null}
      </div>
      {actions ? <div className="ss-btn-row">{actions}</div> : null}
    </div>
  );
}

export function PanelBody({
  children,
  tight = false,
  className,
}: {
  children: ReactNode;
  tight?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('ss-panel__body', tight ? 'ss-panel__body--tight' : undefined, className)}>
      {children}
    </div>
  );
}

export function PanelFoot({ children }: { children: ReactNode }) {
  return <div className="ss-panel__foot">{children}</div>;
}

/* ------------------------------------------------------------------ status */

export type StatusTone =
  'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'premium' | 'sponsored';

export function StatusTag({
  children,
  tone = 'neutral',
  icon,
  plain = false,
  outline = false,
  className,
}: {
  children: ReactNode;
  tone?: StatusTone;
  icon?: ReactNode;
  plain?: boolean;
  outline?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'ss-tag',
        tone !== 'neutral' ? `ss-tag--${tone}` : undefined,
        plain || icon ? 'ss-tag--plain' : undefined,
        outline ? 'ss-tag--outline' : undefined,
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ states */

export interface StateBlockProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  inline?: boolean;
  tone?: 'default' | 'error' | 'warning';
  className?: string;
}

export function StateBlock({
  title,
  description,
  icon,
  actions,
  inline = false,
  tone = 'default',
  className,
}: StateBlockProps) {
  return (
    <div
      className={cn(
        'ss-state',
        tone !== 'default' ? `ss-state--${tone}` : undefined,
        inline ? 'ss-state--inline' : undefined,
        className,
      )}
      role={tone === 'error' ? 'alert' : undefined}
    >
      {icon ? <span className="ss-state__icon">{icon}</span> : null}
      <p className="ss-state__title">{title}</p>
      {description ? <p className="ss-state__text">{description}</p> : null}
      {actions ? <div className="ss-state__actions">{actions}</div> : null}
    </div>
  );
}

export function EmptyBlock({
  icon,
  inline = true,
  ...props
}: Omit<StateBlockProps, 'tone'> & { icon?: ReactNode }) {
  return <StateBlock inline={inline} icon={icon ?? <IconInbox size={24} />} {...props} />;
}

export function SearchEmptyBlock(props: Omit<StateBlockProps, 'tone' | 'icon'>) {
  return <StateBlock icon={<IconSearch size={24} />} {...props} />;
}

export function ErrorBlock({
  icon,
  ...props
}: Omit<StateBlockProps, 'tone'> & { icon?: ReactNode }) {
  return <StateBlock tone="error" icon={icon ?? <IconAlert size={24} />} {...props} />;
}

export function ForbiddenBlock(props: Omit<StateBlockProps, 'tone' | 'icon'>) {
  return <StateBlock tone="warning" icon={<IconLock size={24} />} {...props} />;
}

export function LoadingBlock({ label, inline = true }: { label: string; inline?: boolean }) {
  return (
    <div className={cn('ss-state', inline ? 'ss-state--inline' : undefined)} aria-live="polite">
      <Spinner size="lg" label={label} />
      <p className="ss-state__text">{label}</p>
    </div>
  );
}

export function InlineAlert({
  children,
  tone = 'danger',
  icon,
}: {
  children: ReactNode;
  tone?: 'danger' | 'success' | 'info' | 'warning';
  icon?: ReactNode;
}) {
  return (
    <p
      className={cn('ss-inline-alert', tone !== 'danger' ? `ss-inline-alert--${tone}` : undefined)}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      {icon ?? <IconAlert size={18} />}
      <span>{children}</span>
    </p>
  );
}

export function Note({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="ss-note">
      {icon ?? <IconLock size={18} />}
      <div>{children}</div>
    </div>
  );
}

export function RetryButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="ss-button ss-button--secondary ss-button--sm"
      onClick={onClick}
    >
      <IconRefresh size={16} />
      {label}
    </button>
  );
}

/* ----------------------------------------------------------------- listing */

export function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn('ss-rows', className)}>{children}</ul>;
}

export function Metric({
  label,
  value,
  hint,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="ss-metric">
      <span className="ss-metric__label">{label}</span>
      <span className="ss-metric__value">{value}</span>
      {hint ? <span className="ss-metric__hint">{hint}</span> : null}
    </div>
  );
}

export function MetricRow({ children }: { children: ReactNode }) {
  return <div className="ss-metrics">{children}</div>;
}

export function DescriptionList({ children }: { children: ReactNode }) {
  return <dl className="ss-dl">{children}</dl>;
}

export function DescriptionItem({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function TableWrap({
  children,
  stack = true,
  caption,
}: {
  children: ReactNode;
  stack?: boolean;
  caption?: string;
}) {
  return (
    <div className="ss-table-wrap">
      <table className={cn('ss-table', stack ? 'ss-table--stack' : undefined)}>
        {caption ? <caption className="ss-sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------- tabs */

export interface TabLink {
  href: string;
  label: ReactNode;
  count?: number;
  active?: boolean;
}

export function TabNav({ items, label }: { items: TabLink[]; label: string }) {
  return (
    <nav className="ss-tabnav" aria-label={label}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn('ss-tabnav__item', item.active ? 'is-active' : undefined)}
          aria-current={item.active ? 'page' : undefined}
        >
          {item.label}
          {item.count ? <span className="ss-tabnav__count">{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function TabStrip({
  items,
  label,
}: {
  items: {
    id: string;
    label: ReactNode;
    icon?: ReactNode;
    count?: number;
    active?: boolean;
    onSelect: () => void;
  }[];
  label: string;
}) {
  return (
    <nav className="ss-tabnav" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={cn('ss-tabnav__item', item.active ? 'is-active' : undefined)}
          aria-pressed={item.active}
          onClick={item.onSelect}
        >
          {item.icon ? <span className="ss-tabnav__icon">{item.icon}</span> : null}
          {item.label}
          {item.count ? <span className="ss-tabnav__count">{item.count}</span> : null}
        </button>
      ))}
    </nav>
  );
}

export function ChipLinks({ items, label }: { items: TabLink[]; label: string }) {
  return (
    <nav className="ss-chips" aria-label={label}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn('ss-chip', item.active ? 'is-active' : undefined)}
          aria-current={item.active ? 'page' : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------- menus */

export function ActionMenu({
  items,
  label,
  align = 'end',
}: {
  items: DropdownMenuItem[];
  label: string;
  align?: 'start' | 'center' | 'end';
}) {
  return (
    <DropdownMenu
      align={align}
      aria-label={label}
      trigger={
        <button type="button" className="ss-ibtn" aria-label={label}>
          <IconMore size={20} />
        </button>
      }
      items={items}
    />
  );
}

/* --------------------------------------------------------------- skeletons */

export function PostSkeleton() {
  return (
    <div className="post-skeleton">
      <div className="post-skeleton__head">
        <Skeleton width="2.75rem" height="2.75rem" radius="999px" />
        <div style={{ flex: 1, display: 'grid', gap: '0.375rem' }}>
          <Skeleton width="40%" height="0.75rem" />
          <Skeleton width="25%" height="0.625rem" />
        </div>
      </div>
      <Skeleton height="0.75rem" />
      <Skeleton width="80%" height="0.75rem" />
      <Skeleton height="10rem" radius="0.625rem" />
    </div>
  );
}

export function RowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="ss-panel__body" style={{ display: 'grid', gap: '0.875rem' }}>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minWidth: 0 }}
        >
          <Skeleton width="2.75rem" height="2.75rem" radius="999px" />
          <div style={{ flex: 1, display: 'grid', gap: '0.375rem' }}>
            <Skeleton width="45%" height="0.75rem" />
            <Skeleton width="30%" height="0.625rem" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="ss-cards">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="ec">
          <Skeleton height="5.5rem" radius="0" />
          <div style={{ display: 'grid', gap: '0.5rem', padding: '1rem' }}>
            <Skeleton width="60%" height="0.875rem" />
            <Skeleton width="90%" height="0.75rem" />
            <Skeleton width="40%" height="0.75rem" />
          </div>
        </div>
      ))}
    </div>
  );
}
