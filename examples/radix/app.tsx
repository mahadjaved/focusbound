import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { createRoot } from 'react-dom/client';

const activationMode = new URLSearchParams(location.search).get('activation') === 'manual' ? 'manual' : 'automatic';

function App() {
  return (
    <>
      <Dialog.Root>
        <Dialog.Trigger>Share document</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay style={{ position: 'fixed', inset: 0, background: 'rgb(0 0 0 / 40%)' }} />
          <Dialog.Content style={{ position: 'fixed', inset: '20% 25% auto', background: 'white' }}>
            <Dialog.Title>Share document</Dialog.Title>
            <Dialog.Description>Invite someone by email.</Dialog.Description>
            <label>
              Email <input type="email" />
            </label>
            <Dialog.Close>Done</Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <button>Before tabs</button>
      <Tabs.Root defaultValue="files" activationMode={activationMode}>
        <Tabs.List aria-label="Workspace">
          <Tabs.Trigger value="files">Files</Tabs.Trigger>
          <Tabs.Trigger value="activity">Activity</Tabs.Trigger>
          <Tabs.Trigger value="settings">Settings</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="files">Files content</Tabs.Content>
        <Tabs.Content value="activity">Activity content</Tabs.Content>
        <Tabs.Content value="settings">Settings content</Tabs.Content>
      </Tabs.Root>
    </>
  );
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root');
createRoot(container).render(<App />);
