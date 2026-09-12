'use client';

import { useId, useState } from 'react';
import { IconInfo } from '../../components/icons';
import type { Locale } from '../locale';
import { CHAT_RULES } from './chat-safety';

export function ChatRulesHint({ locale }: { locale: Locale }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rules = CHAT_RULES[locale];

  return (
    <div className="chat-rules">
      <button
        type="button"
        className="chat-rules__btn"
        aria-expanded={open}
        aria-controls={id}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
      >
        <IconInfo size={16} />
        {rules.title}
      </button>
      {open ? (
        <div id={id} className="chat-rules__panel" role="note">
          <ul>
            {rules.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
