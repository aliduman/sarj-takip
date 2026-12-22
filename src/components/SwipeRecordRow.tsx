import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '../icons';
import {
  clampSwipeOffset,
  lockSwipeAxis,
  shouldSnapSwipeOpen,
  swipeRestOffset,
} from '../lib/swipe-actions.mjs';

type SwipeRecordRowProps = {
  recordId: string;
  enabled: boolean;
  openId: string | null;
  onOpenChange: (id: string | null) => void;
  onEdit: () => void;
  onDelete: () => void;
  children: ReactNode;
  className?: string;
};

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SwipeRecordRow({
  recordId,
  enabled,
  openId,
  onOpenChange,
  onEdit,
  onDelete,
  children,
  className = '',
}: SwipeRecordRowProps) {
  const open = enabled && openId === recordId;
  const [offset, setOffset] = useState(() => swipeRestOffset(open));
  const [dragging, setDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuUp, setMenuUp] = useState(false);
  const offsetRef = useRef(offset);
  const start = useRef<{ x: number; y: number; offset: number; axis: 'x' | 'y' | null } | null>(null);
  const suppressClick = useRef(false);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  function applyOffset(next: number) {
    offsetRef.current = next;
    setOffset(next);
  }

  useEffect(() => {
    if (dragging) return;
    applyOffset(swipeRestOffset(open));
  }, [open, dragging]);

  useLayoutEffect(() => {
    if (!menuOpen || !menuRef.current) {
      setMenuUp(false);
      return;
    }
    const rect = menuRef.current.getBoundingClientRect();
    setMenuUp(rect.bottom + 108 > window.innerHeight);
  }, [menuOpen]);

  useEffect(() => {
    if (!open && !menuOpen) return;
    function onDocPointer(event: Event) {
      const target = event.target as Node | null;
      if (rowRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onOpenChange(null);
      setMenuOpen(false);
    }
    function onScroll() {
      onOpenChange(null);
      setMenuOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onOpenChange(null);
        setMenuOpen(false);
      }
    }
    document.addEventListener('pointerdown', onDocPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onDocPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, menuOpen, onOpenChange]);

  if (!enabled) {
    return <div className={className}>{children}</div>;
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    suppressClick.current = false;
    if (target.closest('.swipe-menu, .swipe-more, .swipe-actions')) return;
    start.current = {
      x: event.clientX,
      y: event.clientY,
      offset: open ? swipeRestOffset(true) : 0,
      axis: null,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = start.current;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.axis) {
      drag.axis = lockSwipeAxis(dx, dy);
      if (!drag.axis) return;
      if (drag.axis === 'y') {
        start.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
      onOpenChange(recordId);
    }
    if (drag.axis !== 'x') return;
    event.preventDefault();
    suppressClick.current = true;
    applyOffset(clampSwipeOffset(drag.offset, dx));
  }

  function finishDrag() {
    const drag = start.current;
    start.current = null;
    setDragging(false);
    if (!drag || drag.axis !== 'x') return;
    const nextOpen = shouldSnapSwipeOpen(offsetRef.current);
    applyOffset(swipeRestOffset(nextOpen));
    onOpenChange(nextOpen ? recordId : null);
  }

  const motion = dragging || prefersReducedMotion() ? 'none' : 'transform var(--dur-fast) var(--ease-standard)';

  return (
    <div
      ref={rowRef}
      className={`swipe-row${open ? ' open' : ''}${dragging ? ' dragging' : ''}${menuOpen ? ' menu-open' : ''}${className ? ` ${className}` : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        const target = event.target as HTMLElement;
        if (target.closest('.swipe-actions, .swipe-menu, .swipe-more')) {
          suppressClick.current = false;
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        suppressClick.current = false;
      }}
    >
      <div className="swipe-actions" aria-hidden={!open}>
        <button
          type="button"
          className="swipe-action edit"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            onOpenChange(null);
            onEdit();
          }}
        >
          Düzenle
        </button>
        <button
          type="button"
          className="swipe-action delete"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            onOpenChange(null);
            onDelete();
          }}
        >
          Sil
        </button>
      </div>
      <div className="swipe-front" style={{ transform: `translateX(${offset}px)`, transition: motion }}>
        <div className="swipe-body">{children}</div>
        <div className="swipe-more-wrap" ref={menuRef}>
          <button
            type="button"
            className="iconbtn plain swipe-more"
            aria-label="Şarj kaydı işlemleri"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(event) => {
              event.stopPropagation();
              setMenuOpen((value) => !value);
              onOpenChange(null);
            }}
          >
            <Icon name="more" />
          </button>
          {menuOpen ? (
            <div className={`swipe-menu${menuUp ? ' up' : ''}`} role="menu" aria-label="Şarj kaydı işlemleri">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit();
                }}
              >
                Düzenle
              </button>
              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete();
                }}
              >
                Sil
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
