import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export type Overlay =
  | { kind: 'contact'; id: string }
  | { kind: 'edit-contact'; id?: string }
  | { kind: 'capture' }
  | { kind: 'log'; contactId: string }
  | { kind: 'prepare'; id: string };

type NavValue = {
  overlays: Overlay[];
  push: (overlay: Overlay) => void;
  pop: () => void;
  /** Swaps the top overlay for another one in a single update. */
  replace: (overlay: Overlay) => void;
  openContact: (id: string) => void;
};

const NavContext = createContext<NavValue | null>(null);

export function NavProvider(props: { children: ReactNode }) {
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const push = useCallback((overlay: Overlay) => setOverlays((s) => [...s, overlay]), []);
  const pop = useCallback(() => setOverlays((s) => s.slice(0, -1)), []);
  // A pop followed by a push would leave both sheets mounted for a frame —
  // and, when the pop is queued from an async handler, sometimes for good.
  const replace = useCallback(
    (overlay: Overlay) => setOverlays((s) => [...s.slice(0, -1), overlay]),
    [],
  );
  const openContact = useCallback((id: string) => push({ kind: 'contact', id }), [push]);
  return (
    <NavContext.Provider value={{ overlays, push, pop, replace, openContact }}>
      {props.children}
    </NavContext.Provider>
  );
}

export function useNav(): NavValue {
  const value = useContext(NavContext);
  if (!value) throw new Error('useNav outside NavProvider');
  return value;
}
