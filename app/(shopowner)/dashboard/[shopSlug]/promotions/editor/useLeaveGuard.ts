'use client';

// While there are unsaved changes: links inside the dashboard ask first (onLeave gets the link),
// and closing or reloading the tab shows the browser's own warning. The browser's Back button is
// not covered (Next.js has no way to stop it).
import { useEffect } from "react";

export function useLeaveGuard(dirty: boolean, onLeave: (href: string) => void) {
  useEffect(() => {
    if (!dirty) return;

    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      onLeave(link.pathname + link.search + link.hash);
    };

    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true); // before Next's Link handles it
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, onLeave]);
}
