import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useBackLayer } from '@/lib/useBackLayer';

const nativePopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

export default function SettingsSelect<Value extends string>({ label, value, options, onChange, disabled = false }: {
  label: string; value: Value; options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void; disabled?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', time: 0 });
  const selected = Math.max(0, options.findIndex(option => option.value === value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  if (disabled && open) setOpen(false);
  const expanded = () => nativePopover ? !!popup.current?.matches(':popover-open') : open;

  const position = useCallback(() => {
    if (!nativePopover || !trigger.current || !popup.current) return;
    const bounds = trigger.current.getBoundingClientRect();
    const viewport = window.visualViewport;
    const leftEdge = (viewport?.offsetLeft ?? 0) + 8;
    const topEdge = (viewport?.offsetTop ?? 0) + 8;
    const rightEdge = leftEdge + (viewport?.width ?? window.innerWidth) - 16;
    const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 16;
    const element = popup.current;
    element.style.width = `${Math.min(bounds.width, rightEdge - leftEdge)}px`;
    element.style.maxHeight = '280px';
    const height = Math.min(element.scrollHeight, 280);
    const below = bottomEdge - bounds.bottom - 6;
    const above = bounds.top - topEdge - 6;
    const down = below >= height || below >= above;
    const available = Math.max(0, down ? below : above);
    const visibleHeight = Math.min(height, available, bottomEdge - topEdge);
    element.style.maxHeight = `${Math.max(0, Math.min(280, available, bottomEdge - topEdge))}px`;
    element.style.left = `${Math.max(leftEdge, Math.min(bounds.left, rightEdge - element.offsetWidth))}px`;
    element.style.top = `${Math.max(topEdge, Math.min(down ? bounds.bottom + 6 : bounds.top - visibleHeight - 6, bottomEdge - visibleHeight))}px`;
  }, []);

  const close = () => {
    if (nativePopover) popup.current?.hidePopover();
    setOpen(false);
  };
  const show = (index = selected) => {
    setActive(index);
    if (nativePopover) popup.current?.showPopover();
    position();
    setOpen(true);
  };
  const choose = (index: number) => {
    if (disabled) return;
    onChange(options[index].value);
    close();
    trigger.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!disabled) return;
    if (nativePopover) popup.current?.hidePopover();
  }, [disabled]);
  useBackLayer(open, close, 200);
  useEffect(() => {
    if (!open) return;
    // Keep the popup anchored while its drawer finishes opening, then only
    // reposition on viewport/scroll/size changes. It stays inside the dialog DOM.
    let frame = 0;
    const until = performance.now() + 260;
    const settle = () => { position(); if (performance.now() < until) frame = requestAnimationFrame(settle); };
    frame = requestAnimationFrame(settle);
    const resize = new ResizeObserver(position);
    resize.observe(trigger.current!);
    const outside = (event: PointerEvent) => {
      if (!nativePopover && event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    return () => {
      cancelAnimationFrame(frame); resize.disconnect();
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
    };
  }, [open, position]);
  useEffect(() => {
    const list = popup.current;
    const option = document.getElementById(`${id}-option-${active}`);
    if (!open || !list || !option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
  }, [active, id, open]);

  const keydown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const visible = expanded();
    if (event.key === 'Escape' && visible) { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (event.key === 'Tab') { if (visible) close(); return; }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : !visible ? selected : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      if (visible) setActive(next); else show(next);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault(); if (visible) choose(active); else show();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = performance.now();
      typed.current = { text: (now - typed.current.time < 700 ? typed.current.text : '') + event.key.toLocaleLowerCase(), time: now };
      const match = options.findIndex(option => option.label.toLocaleLowerCase().startsWith(typed.current.text));
      if (match >= 0) { event.preventDefault(); if (visible) setActive(match); else show(match); }
    }
  };
  return <div ref={root} className="settings-select">
    <label id={`${id}-label`} htmlFor={`${id}-trigger`}>{label}</label>
    <button ref={trigger} id={`${id}-trigger`} type="button" role="combobox" className="settings-select-trigger" disabled={disabled}
      aria-labelledby={`${id}-label ${id}-value`} aria-controls={`${id}-list`} aria-expanded={open} aria-haspopup="listbox"
      aria-activedescendant={open ? `${id}-option-${active}` : undefined} onKeyDown={keydown} onClick={() => expanded() ? close() : show()}>
      <span id={`${id}-value`}>{options[selected].label}</span><ChevronDown size={16} aria-hidden="true" />
    </button>
    <div ref={popup} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} className="settings-select-popup"
      popover={nativePopover ? 'auto' : undefined} hidden={!nativePopover && !open} data-fallback={!nativePopover || undefined}
      onBeforeToggle={event => setOpen(event.newState === 'open')} onMouseDown={event => event.preventDefault()}>
      {options.map((option, index) => <div key={option.value} id={`${id}-option-${index}`} role="option" aria-selected={value === option.value}
        className={`settings-select-option ${active === index ? 'is-active' : ''}`} onPointerMove={() => setActive(index)} onClick={() => choose(index)}>
        <span>{option.label}</span>{value === option.value && <Check size={16} aria-hidden="true" />}
      </div>)}
    </div>
  </div>;
}
