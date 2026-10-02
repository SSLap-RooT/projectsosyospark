'use client';

import { Drawer } from '@sosyospark/ui';
import {
  cloneElement,
  isValidElement,
  useCallback,
  useRef,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { IconChevronRight } from './icons';
import { EmptyBlock, ErrorBlock, LoadingBlock, RetryButton } from './ui';

/*
 * Yönetim listelerinde bir kaydın ayrıntısını yandan açılan panelde gösterir.
 * Liste yerinde kalır; karar düğmeleri panelin altbilgisine sabitlenir.
 */

export type DetailTriggerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
};

/**
 * Satırın tamamını ayrıntı tetikleyicisi yapar. ARIA bağlarını
 * (`aria-haspopup`, `aria-expanded`, `aria-controls`) Radix'in `Trigger`
 * bileşeni kurar; bu yüzden düğme `DetailDrawer`'ın `trigger` prop'u olarak
 * verilmelidir.
 */
export function DetailTrigger({ ref, className, children, ...props }: DetailTriggerProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={className ? `adm-row-trigger ${className}` : 'adm-row-trigger'}
      {...props}
    >
      <div className="adm-row-trigger__body">{children}</div>
      <span className="adm-row-trigger__chevron" aria-hidden="true">
        <IconChevronRight size={18} />
      </span>
    </button>
  );
}

export interface DetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `DetailTrigger`; Radix ARIA bağlarını ve odak dönüşünü buradan kurar. */
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Karar düğmeleri; panelin altında sabit durur. */
  footer?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  empty?: boolean;
  emptyTitle?: string;
  /** Geniş ekranda daha fazla alan gerektiren kayıtlar için. */
  wide?: boolean;
  closeLabel?: string;
  children?: ReactNode;
}

export function DetailDrawer({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  footer,
  loading = false,
  loadingLabel = '',
  error = null,
  onRetry,
  retryLabel,
  empty = false,
  emptyTitle = '',
  wide = false,
  closeLabel,
  children,
}: DetailDrawerProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const handleCloseAutoFocus = useCallback((event: Event) => {
    // Radix odağı tetikleyiciye döndürür. Karar verilen satır listeden
    // düşürüldüyse tetikleyici artık yoktur ve odak gövdeye kaçardı; bu
    // durumda içerik bölgesine dönülür.
    if (triggerRef.current?.isConnected) return;
    event.preventDefault();
    document.getElementById('admin-main')?.focus();
  }, []);

  // Radix tetikleyicinin DOM düğümünü kendi odak dönüşü için saklar; biz de
  // aynı düğümü "hâlâ bağlı mı" kontrolü için referanslıyoruz.
  const triggerNode =
    isValidElement(trigger) && trigger.type === DetailTrigger
      ? cloneElement(trigger as ReactElement<DetailTriggerProps>, { ref: triggerRef })
      : trigger;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      side="right"
      title={title}
      {...(description ? { description } : {})}
      {...(triggerNode ? { trigger: triggerNode } : {})}
      {...(closeLabel ? { closeLabel } : {})}
      className={wide ? 'ss-drawer--detail ss-drawer--wide' : 'ss-drawer--detail'}
      onCloseAutoFocus={handleCloseAutoFocus}
    >
      <div className="adm-detail__scroll">
        {error ? (
          <ErrorBlock
            title={error}
            {...(onRetry && retryLabel
              ? { actions: <RetryButton label={retryLabel} onClick={onRetry} /> }
              : {})}
          />
        ) : loading ? (
          <LoadingBlock label={loadingLabel} inline={false} />
        ) : empty ? (
          <EmptyBlock inline={false} title={emptyTitle} />
        ) : (
          children
        )}
      </div>
      {footer ? <div className="adm-detail__foot">{footer}</div> : null}
    </Drawer>
  );
}
