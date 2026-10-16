import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tenEventsBadge } from '../admin/admin-badges.test-fixtures';
import { getMessages } from '../locale';
import { ProfileBadgeRow } from './profile-badges';

afterEach(() => vi.restoreAllMocks());

function renderBadge() {
  return render(
    <ProfileBadgeRow
      locale="tr"
      messages={getMessages('tr')}
      badges={[{ ...tenEventsBadge, source: 'automatic', earnedAt: '2026-10-01T00:00:00.000Z' }]}
    />,
  );
}

describe('profile badge tooltip', () => {
  it('stays open after the focus and click sequence of the first mobile tap', () => {
    renderBadge();
    const button = screen.getByRole('button');
    fireEvent.focus(button);
    fireEvent.click(button);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('flips above a bottom-edge badge and clamps to the viewport on resize', () => {
    const { innerWidth, innerHeight } = window;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.tagName === 'BUTTON'
        ? ({
            top: innerHeight - 44,
            bottom: innerHeight - 8,
            left: innerWidth - 44,
            width: 36,
          } as DOMRect)
        : ({ width: 256, height: 120 } as DOMRect);
    });
    renderBadge();
    fireEvent.mouseEnter(screen.getByRole('button'));
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveStyle({ top: `${innerHeight - 172}px`, left: `${innerWidth - 264}px` });
    fireEvent.resize(window);
    expect(tip).toHaveStyle({ top: `${innerHeight - 172}px` });
  });
});
