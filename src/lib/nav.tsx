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
  openContact: (id: string) => void;
};

const NavContext = createContext<NavValue | null>(null);

export function NavProvider(props: { children: ReactNode }) {
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const push = useCallback((overlay: Overlay) => setOverlays((s) => [...s, overlay]), []);
  const pop = useCallback(() => setOverlays((s) => s.slice(0, -1)), []);
  const openContact = useCallback((id: string) => push({ kind: 'contact', id }), [push]);
  return (
    <NavContext.Provider value={{ overlays, push, pop, openContact }}>
      {props.children}
    </NavContext.Provider>
  );
}

export function useNav(): NavValue {
  const value = useContext(NavContext);
  if (!value) throw new Error('useNav outside NavProvider');
  return value;
}
