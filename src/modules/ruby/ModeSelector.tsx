import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, ChevronDown, ListChecks, MessageCircle, Target } from 'lucide-react';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';
import { rubyModes, type RubyMode } from './ruby';

const icons = { general: MessageCircle, mentor: BookOpen, plan: ListChecks, practice: Target };
const nativePopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

export default function ModeSelector({ value, onChange, disabled = false, popupClassName = '' }: {
  value: RubyMode; onChange: (mode: RubyMode) => void; disabled?: boolean; popupClassName?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', time: 0 });
  const selected = rubyModes.indexOf(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  if (disabled && open) setOpen(false);
  const expanded = () => nativePopover ? !!popup.current?.matches(':popover-open') : open;

  const position = useCallback(() => {
    if (!trigger.current || !popup.current) return;
    const panel = popup.current, bounds = trigger.current.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = (viewport?.offsetLeft ?? 0) + 12, top = (viewport?.offsetTop ?? 0) + 8;
    const right = left + (viewport?.width ?? innerWidth) - 24;
    const bottom = top + (viewport?.height ?? innerHeight) - 16;
    panel.style.width = `${Math.min(280, right - left)}px`;
    const above = Math.max(0, bounds.top - top - 8), below = Math.max(0, bottom - bounds.bottom - 8);
    const up = above >= Math.min(panel.scrollHeight, 260) || above >= below;
    const available = Math.min(360, up ? above : below);
    panel.style.maxHeight = `${available}px`;
    const height = Math.min(panel.scrollHeight, available);
    panel.style.left = `${Math.max(left, Math.min(bounds.left, right - panel.offsetWidth))}px`;
    panel.style.top = `${Math.max(top, Math.min(up ? bounds.top - height - 8 : bounds.bottom + 8, bottom - height))}px`;
    panel.style.transformOrigin = up ? 'bottom left' : 'top left';
  }, []);

  const close = useCallback((restoreFocus = false) => {
    if (nativePopover) popup.current?.hidePopover();
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }, []);
  const show = (index = selected) => {
    setActive(index);
    if (nativePopover) popup.current?.showPopover();
    setOpen(true);
    position();
  };
  const choose = (index: number) => { onChange(rubyModes[index]); close(true); };
  useBackLayer(open, () => close(true), 200);
  useEffect(() => { if (disabled && nativePopover) popup.current?.hidePopover(); }, [disabled]);
  useLayoutEffect(() => {
    if (!open) return;
    position();
    const resize = new ResizeObserver(position);
    resize.observe(trigger.current!);
    resize.observe(popup.current!);
    const outside = (event: PointerEvent) => {
      if (!nativePopover && event.target instanceof Node && !trigger.current?.contains(event.target) && !popup.current?.contains(event.target)) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    return () => {
      resize.disconnect();
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
    };
  }, [open, position, close]);
  useEffect(() => {
    if (!open) return;
    const list = popup.current!, option = document.getElementById(`${id}-option-${active}`);
    if (!option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
  }, [active, id, open]);

  const keydown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const visible = expanded();
    if (event.key === 'Escape' && visible) { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key === 'Tab') { if (visible) close(); return; }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? rubyModes.length - 1 : !visible ? selected : (active + (event.key === 'ArrowDown' ? 1 : -1) + rubyModes.length) % rubyModes.length;
      if (visible) setActive(next); else show(next);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault(); if (visible) choose(active); else show();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = performance.now();
      typed.current = { text: (now - typed.current.time < 700 ? typed.current.text : '') + event.key.toLocaleLowerCase(), time: now };
      const match = rubyModes.findIndex(mode => t(`ruby.mode.${mode}`).toLocaleLowerCase().startsWith(typed.current.text));
      if (match >= 0) { event.preventDefault(); if (visible) setActive(match); else show(match); }
    }
  };

  return <>
    <span id={`${id}-label`} className="sr-only">{t('ruby.chooseMode')}</span>
    <button ref={trigger} type="button" role="combobox" className="ruddy-mode-trigger" disabled={disabled}
      aria-labelledby={`${id}-label ${id}-value`} aria-expanded={open} aria-haspopup="listbox" aria-controls={`${id}-list`}
      aria-activedescendant={open ? `${id}-option-${active}` : undefined} title={t(`ruby.description.${value}`)}
      onKeyDown={keydown} onClick={() => expanded() ? close() : show()}>
      <span id={`${id}-value`}>{t(`ruby.mode.${value}`)}</span><ChevronDown size={13} aria-hidden="true" />
    </button>
    {typeof document !== 'undefined' && createPortal(<div ref={popup} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} className={`ruddy-mode-popup ${popupClassName}`}
      popover={nativePopover ? 'auto' : undefined} hidden={!nativePopover && !open} data-open={open || undefined}
      onBeforeToggle={event => setOpen(event.newState === 'open')} onMouseDown={event => event.preventDefault()}>
      {rubyModes.map((mode, index) => {
        const ModeIcon = icons[mode];
        return <div key={mode} id={`${id}-option-${index}`} role="option" aria-selected={mode === value} aria-labelledby={`${id}-name-${index}`} aria-describedby={`${id}-description-${index}`}
          className="ruddy-mode-option" data-active={active === index || undefined} onPointerMove={() => setActive(index)} onClick={() => choose(index)}>
          <span className="ruddy-mode-icon"><ModeIcon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
          <span className="ruddy-mode-copy"><strong id={`${id}-name-${index}`}>{t(`ruby.mode.${mode}`)}</strong><small id={`${id}-description-${index}`}>{t(`ruby.description.${mode}`)}</small></span>
          <span className="ruddy-mode-check" aria-hidden="true">{mode === value && <Check size={15} strokeWidth={2} />}</span>
        </div>;
      })}
    </div>, document.body)}
  </>;
}
