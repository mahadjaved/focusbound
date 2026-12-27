# FocusBound

**Behavior contracts for accessible components, run in Playwright.**

FocusBound checks what a keyboard user depends on: that focus moves into a dialog, stays there, and comes back; that arrow keys move between tabs; that roles, names and states follow along. It presses real keys in real browsers, inside the [Playwright Test](https://playwright.dev/) setup you already have.

You describe your component once, with a small typed adapter. FocusBound runs the contract and tells you, for every finding:

- **what it did**, as numbered steps
- **what it expected and what it saw**
- **where the expectation comes from**: a WAI-ARIA requirement, ARIA Authoring Practices guidance, an option you chose, your own declaration, or a FocusBound policy

| Contract | Covers |
| --- | --- |
| **Modal dialogs** | Identity, modality, initial focus, Tab containment and order, Escape, close control, focus return, nested dialogs |
| **Tabs** | Roles, associations and states, entering and leaving, arrow keys, automatic and manual activation, and optional Home/End, deletion and disabled tabs |

> **Status: release candidate for a first public preview.** It is not on npm yet, and the API may change before 1.0. The project is called FocusBound; the package is currently named `a11y-behavior`, and that is the name you install and import.

## Quickstart

You need Node 22.12 or later and `@playwright/test` 1.63 or later.

```sh
npm install --save-dev ./a11y-behavior-0.1.0-rc.1.tgz @playwright/test
npx playwright install chromium
```

```ts
// tests/settings-dialog.spec.ts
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
```

```sh
npx playwright test
```

In your project, `prepare` usually calls `page.goto()` or your own mounting fixture. The loop is yours, so custom fixtures, tags, annotations and `test.describe` work as usual, and failures point at your file.

A failure reads like this:

```
BehaviorContractError: cli-dialog, dialog/escape: fail

  fail  dialog.escape
    expected  Pressing Escape hides or removes the dialog.
    observed  the dialog is visible
    source    apg-guidance: APG Dialog (Modal) Pattern, Keyboard Interaction, Escape
              https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/

  steps
    1. setup: prepare the component
    2. setup: focus trigger of the dialog
    3. interaction: press Enter
    4. interaction: press Escape
```

## Tabs

```ts
const accountTabs = defineTabsContract({
  component: 'account-tabs',
  profile: { activation: 'automatic', homeEnd: true },
});

for (const scenario of accountTabs.scenarios) {
  test(scenario.title, async ({ page }, testInfo) => {
    await scenario.run(testInfo, {
      page,
      prepare: async () => {
        await page.goto('/account');
      },
      before: page.getByRole('link', { name: 'Account home' }),
      tablist: page.getByRole('tablist', { name: 'Account' }),
      tabs: ['Profile', 'Billing', 'Members'].map((name) => ({
        tab: page.getByRole('tab', { name }),
        panel: page.getByRole('tabpanel', { name, includeHidden: true }),
      })),
    });
  });
}
```

## Reports

Every FocusBound scenario attaches its findings to the Playwright report as JSON. To collect a whole run, add the reporter:

```ts
// playwright.config.ts
reporter: [['list'], ['a11y-behavior/reporter', { outputDir: 'a11y-behavior-report' }]],
```

It writes `report.json` and `report.md` locally, and it fails a run in which no applicable rule was evaluated.

## What a pass means

A pass means the listed behaviors were observed in the listed browsers, for the states your adapter reached. It does not mean WCAG conformance, and it does not show what a screen reader announces.

Every rule carries one of five labels, so guidance is never presented as a requirement:

| Label | Meaning |
| --- | --- |
| `normative` | WAI-ARIA 1.2 asks this of authors. The section text says whether it is a MUST or a SHOULD. |
| `apg-guidance` | The ARIA Authoring Practices Guide recommends it. The guide is informative. |
| `profile-option` | Optional behavior that your profile selected. |
| `application-specific` | Something your adapter or profile declared, such as the order of tab stops. |
| `library-policy` | A decision FocusBound made where no source covers the case. |

Most rules are `apg-guidance`. Five are `normative`.

## More

- [Adapter and API reference](docs/api.md)
- [Rule catalog](docs/rules.md)
- [Compatibility and limitations](docs/compatibility.md)
- [Contributing](CONTRIBUTING.md)

## Related projects

- [AFixt/apg-playwright](https://github.com/AFixt/apg-playwright) has Playwright specs for most APG patterns, written against one component library. It is a good reference; FocusBound is a library you point at your own components.
- [Guidepup for Playwright](https://github.com/guidepup/guidepup-playwright) drives real screen readers, which FocusBound does not.
- [ARIA-AT automation harness](https://github.com/w3c/aria-at-automation-harness) runs the W3C's assistive technology test plans.

No code from these projects is used in FocusBound.

## License

MIT
