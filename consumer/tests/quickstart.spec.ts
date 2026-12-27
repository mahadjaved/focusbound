import { test } from '@playwright/test';
import { defineDialogContract } from 'a11y-behavior';

const settingsDialog = defineDialogContract({
  component: 'settings-dialog',
  profile: { implementation: 'native' },
});

for (const scenario of settingsDialog.scenarios) {
  test(scenario.title, async ({ page }, testInfo) => {
    await scenario.run(testInfo, {
      page,
      prepare: () =>
        page.setContent(`
          <button onclick="settings.showModal()">Settings</button>
          <dialog id="settings" aria-labelledby="title">
            <h2 id="title">Settings</h2>
            <label>Name <input></label>
            <button onclick="settings.close()">Close</button>
          </dialog>`),
      trigger: page.getByRole('button', { name: 'Settings' }),
      dialog: page.getByRole('dialog', { name: 'Settings' }),
      tabStops: [page.getByLabel('Name'), page.getByRole('button', { name: 'Close' })],
      closeControl: page.getByRole('button', { name: 'Close' }),
    });
  });
}
