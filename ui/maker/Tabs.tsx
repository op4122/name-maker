import { type KeyboardEvent, type ReactNode } from 'react';
import type { Design, Product, TextItem } from '../../core/design.ts';
import type { UploadedFont } from '../../core/fonts/own.ts';
import { fontById } from '../../core/fonts/catalog.ts';
import type { Preview } from '../../worker/protocol.ts';
import { useWords } from '../words/language.tsx';
import { fontStyle } from './fontFace.ts';

export const TABS = ['name', 'product', 'font', 'color', 'backing', 'download'] as const;
export type Tab = (typeof TABS)[number];

const PRODUCT: Record<Product['kind'], ReactNode> = {
  plain: <><rect x="3" y="6" width="18" height="12" rx="5" /><path d="M7.5 12h9" /></>,
  keychain: <><circle cx="12" cy="6.5" r="3" /><rect x="4" y="11.5" width="16" height="8" rx="4" /></>,
  stand: <><path d="M3 20h18" /><path d="M6 16.5V9a6 6 0 0 1 12 0v7.5z" /></>,
};

/** Each tab is drawn from the design itself, so it also says what is chosen there now. */
function Icon({ tab, design, item, preview }: { tab: Tab; design: Design; item: TextItem; preview: Preview | null }) {
  switch (tab) {
    case 'name':
      return <svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" /></svg>;
    case 'product':
      return <svg viewBox="0 0 24 24">{PRODUCT[design.product.kind]}</svg>;
    case 'font': {
      const font = [...design.fonts].find((f) => f.id === item.fontId) as UploadedFont | undefined;
      const arabic = /\p{Script=Arabic}/u.test(item.text) || item.text.trim() === '';
      return <b style={fontStyle(fontById(item.fontId) ?? font ?? { id: item.fontId, name: '' })}>{arabic ? 'أب' : 'Aa'}</b>;
    }
    case 'color': {
      const used = [...new Set(preview?.summary.colors.map((c) => c.color) ?? [item.color])].slice(0, 3);
      return <span className="spools">{used.map((c) => <i key={c} style={{ background: c }} />)}</span>;
    }
    case 'backing':
      return (
        <svg viewBox="0 0 24 24">
          <path d="m3 14 9 5.5 9-5.5-9-5z" style={design.hold === 'backing' ? { fill: design.backing.color } : { strokeDasharray: '2.5 3' }} />
          <path d="m5.5 8.5 6.5 4 6.5-4-6.5-4z" style={{ fill: item.color }} />
        </svg>
      );
    case 'download':
      return <svg viewBox="0 0 24 24"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14" /></svg>;
  }
}

export function Tabs({ chosen, design, item, preview, onChoose }: { chosen: Tab; design: Design; item: TextItem; preview: Preview | null; onChoose: (tab: Tab) => void }) {
  const w = useWords();
  const problems = preview?.warnings.length ?? 0;
  const serious = preview?.warnings.some((x) => x.level === 'error') ?? false;
  const move = (e: KeyboardEvent): void => {
    const rtl = document.documentElement.dir === 'rtl';
    const by = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
    const at = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : by ? (TABS.indexOf(chosen) + by + TABS.length) % TABS.length : null;
    if (at === null) return;
    e.preventDefault();
    onChoose(TABS[at]!);
    document.getElementById(`tab-${TABS[at]}`)?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={w.steps} onKeyDown={move}>
      {TABS.map((tab) => (
        <button key={tab} type="button" role="tab" id={`tab-${tab}`} aria-selected={tab === chosen} aria-controls={`panel-${tab}`} tabIndex={tab === chosen ? 0 : -1} onClick={() => onChoose(tab)}>
          <span className="tab-icon" aria-hidden="true">
            <Icon tab={tab} design={design} item={item} preview={preview} />
            {tab === 'download' && problems > 0 && <span className={serious ? 'badge serious' : 'badge'}>{problems}</span>}
          </span>
          {w.tabs[tab]}
        </button>
      ))}
    </div>
  );
}

/** Stays on the page while hidden, so a filter or an open section is still there on return. */
export function TabPanel({ tab, chosen, children }: { tab: Tab; chosen: Tab; children: ReactNode }) {
  return (
    <div className="panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} hidden={tab !== chosen}>
      {children}
    </div>
  );
}
