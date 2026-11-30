import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../../i18n';
import { LIcon } from '../../ui/LIcon';
import { Avatar } from '../../ui';
import { mentionStore, slashStore, type MentionItem, type SlashItem } from './extensions';
import { SLASH_GROUPS } from './slashItems';

function usePosition(rect: DOMRect | null, open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  useLayoutEffect(() => {
    if (!open || !rect || !ref.current) return;
    const h = ref.current.offsetHeight;
    const w = ref.current.offsetWidth;
    let top = rect.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - 6);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - w - 8));
    setPos({ left, top });
  }, [rect, open]);
  return { ref, pos };
}

export function SlashMenu() {
  const t = useT();
  const s = useSyncExternalStore(slashStore.subscribe, slashStore.get);
  const { ref, pos } = usePosition(s.rect, s.open);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
  }, [s.selected]);
  if (!s.open) return null;
  const items = s.items as SlashItem[];
  let idx = -1;
  return createPortal(
    <div ref={ref} className="slash-menu" style={{ left: pos.left, top: pos.top }} role="listbox" onMouseDown={(e) => e.preventDefault()}>
      <div className="slash-list" ref={listRef}>
        {!items.length && <div className="slash-empty">{t('slash.empty')}</div>}
        {SLASH_GROUPS.map((g) => {
          const group = items.filter((i) => i.group === g);
          if (!group.length) return null;
          return (
            <div key={g} className="slash-group">
              <div className="slash-group-title">{t(`slash.g.${g}`)}</div>
              {group.map((it) => {
                idx = items.indexOf(it);
                const i = idx;
                return (
                  <button key={it.id} type="button" role="option" aria-selected={s.selected === i} className={`slash-item ${s.selected === i ? 'is-selected' : ''} ${it.group === 'ai' ? 'is-ai' : ''}`}
                    onMouseEnter={() => slashStore.set({ selected: i })} onClick={() => s.command?.(it)}>
                    <span className="slash-icon"><LIcon name={it.icon} size={18} /></span>
                    <span className="slash-text">
                      <span className="slash-title">{it.label ?? t(`slash.${it.id}`)}</span>
                      <span className="slash-desc">{it.description ?? (it.label ? null : t(`slash.${it.id}.d`))}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="slash-foot">{t('slash.hint')}</div>
    </div>,
    document.body,
  );
}

export function MentionMenu() {
  const s = useSyncExternalStore(mentionStore.subscribe, mentionStore.get);
  const { ref, pos } = usePosition(s.rect, s.open);
  if (!s.open || !s.items.length) return null;
  const items = s.items as MentionItem[];
  return createPortal(
    <div ref={ref} className="slash-menu mention-menu" style={{ left: pos.left, top: pos.top }} role="listbox" onMouseDown={(e) => e.preventDefault()}>
      <div className="slash-list">
        {items.map((m, i) => (
          <button key={m.email} type="button" role="option" aria-selected={s.selected === i} className={`slash-item ${s.selected === i ? 'is-selected' : ''}`}
            onMouseEnter={() => mentionStore.set({ selected: i })} onClick={() => s.command?.(m)}>
            <Avatar name={m.name} email={m.email} size={28} />
            <span className="slash-text">
              <span className="slash-title">{m.name || m.email}</span>
              <span className="slash-desc">{m.email}</span>
            </span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
