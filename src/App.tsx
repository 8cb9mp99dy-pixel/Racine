import { useEffect, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { Logo } from './components/Logo';
import { BottomTabBar, type Tab } from './components/BottomTabBar';
import { SideNav } from './components/SideNav';
import { NavProvider, useNav } from './lib/nav';
import { useContacts } from './lib/hooks';
import { TodayScreen } from './features/today/TodayScreen';
import { ContactsScreen } from './features/contacts/ContactsScreen';
import { ContactDetail } from './features/contacts/ContactDetail';
import { ContactForm } from './features/contacts/ContactForm';
import { QuickCapture } from './features/contacts/QuickCapture';
import { LogInteraction } from './features/contacts/LogInteraction';
import { PrepareMeeting } from './features/contacts/PrepareMeeting';
import { MapScreen } from './features/map/MapScreen';
import { NetworkScreen } from './features/network/NetworkScreen';
import { ReviewScreen } from './features/review/ReviewScreen';

function Overlays() {
  const { overlays } = useNav();
  return (
    <>
      {overlays.map((overlay, index) => {
        switch (overlay.kind) {
          case 'contact':
            return <ContactDetail key={index} id={overlay.id} />;
          case 'edit-contact':
            return <ContactForm key={index} id={overlay.id} />;
          case 'capture':
            return <QuickCapture key={index} />;
          case 'log':
            return <LogInteraction key={index} contactId={overlay.contactId} />;
          case 'prepare':
            return <PrepareMeeting key={index} id={overlay.id} />;
        }
      })}
    </>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>('map');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const contacts = useContacts();
  const { push } = useNav();

  // ⌘K / Ctrl+K opens the palette from anywhere, even over an open sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-screen lg:flex">
      <SideNav
        tab={tab}
        onChange={setTab}
        onAdd={() => push({ kind: 'capture' })}
        onSearch={() => setPaletteOpen(true)}
        count={contacts.length}
      />

      {/* One column on phones, the whole window on a desktop. */}
      <main
        className="mx-auto w-full max-w-lg px-3 pb-24 lg:mx-0 lg:max-w-none lg:flex-1 lg:px-10 lg:pb-12 lg:pt-9"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)' }}
      >
        {/* The sidebar carries the logo on a desktop. */}
        <div className="mb-3 flex justify-center lg:hidden">
          <Logo size={44} title="Racine" />
        </div>

        <div className="mx-auto w-full lg:max-w-6xl">
          {tab === 'today' && <TodayScreen />}
          {tab === 'people' && <ContactsScreen />}
          {tab === 'map' && <MapScreen />}
          {tab === 'network' && <NetworkScreen />}
          {tab === 'review' && <ReviewScreen />}
        </div>
      </main>

      <BottomTabBar tab={tab} onChange={setTab} />
      <Overlays />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setTab}
      />
    </div>
  );
}

export default function App() {
  return (
    <NavProvider>
      <Shell />
    </NavProvider>
  );
}
