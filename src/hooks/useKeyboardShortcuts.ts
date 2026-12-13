import { useEffect } from 'react';

interface ShortcutHandlers {
  onToggleMic?: () => void;
  onPlayNormal?: () => void;
  onPlaySlow?: () => void;
  onOpenTest?: () => void;
  disabled?: boolean;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  useEffect(() => {
    if (handlers.disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handlers.onToggleMic?.();
      } else if (e.key === 'r' || e.key === 'R') {
        handlers.onPlayNormal?.();
      } else if (e.key === 's' || e.key === 'S') {
        handlers.onPlaySlow?.();
      } else if (e.key === 't' || e.key === 'T') {
        handlers.onOpenTest?.();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlers]);
}
