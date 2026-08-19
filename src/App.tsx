import { useState } from 'react';
import { BottomTabBar, type Tab } from './components/BottomTabBar';
import { NavProvider, useNav } from './lib/nav';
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

export default function App() {
  const [tab, setTab] = useState<Tab>('map');

  return (
    <NavProvider>
      <div className="mx-auto min-h-screen max-w-lg">
        <main
          className="px-3 pb-24"
          style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)' }}
        >
          {tab === 'today' && <TodayScreen />}
          {tab === 'people' && <ContactsScreen />}
          {tab === 'map' && <MapScreen />}
          {tab === 'network' && <NetworkScreen />}
          {tab === 'review' && <ReviewScreen />}
        </main>
        <BottomTabBar tab={tab} onChange={setTab} />
        <Overlays />
      </div>
    </NavProvider>
  );
}
