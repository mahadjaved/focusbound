# Compatibility and limitations

## Versions

| | Verified | Declared |
| --- | --- | --- |
| Node | 22.24.0 and 26.15.1 | `>=22.12` |
| `@playwright/test` | 1.63.0 (packed consumer, Chromium) and 1.66.1 (everything) | `>=1.63.0 <2` |

The package is ESM. CommonJS test files work through Node's `require()` of ES modules.

## Browsers

The matrix comes from full local runs of the test suite on 2026-12-27.

| | Chromium 161 | Firefox 162 | WebKit 27.2 |
| --- | --- | --- | --- |
| Custom dialog and its variations | supported | supported | supported |
| Native `<dialog>` | supported | supported | supported |
| Nested dialogs | supported | supported | supported |
| Tabs, all profiles | supported | supported | supported |
| Radix Dialog 1.3.8 and Tabs 1.2.8 example | supported | supported | supported |
| Reporter and exit codes | supported | not run | not run |
| Packed consumer | supported | not run | not run |

"Supported" means the passing, defective and variation cases all gave the expected findings. No combination is known to fail.

These are Playwright's builds on Linux, headless. Branded Chrome, Edge and Safari, macOS, Windows and headed mode have not been run. On macOS, Safari's own setting decides whether Tab reaches buttons and links, so results there can differ.

## Browser differences the contract allows

A native modal dialog does not have to wrap Tab. Past the last stop, focus was observed to go:

| | Path from the last stop back to the first |
| --- | --- |
| Chromium | browser UI, first stop |
| Firefox | browser UI, the `<dialog>` element, first stop |
| WebKit | browser UI, the `<dialog>` element, first stop |

Firefox can also return focus to the stop it just left, and going backward it can come back at the first stop instead of the last. With `may-exit-to-browser`, both are accepted once focus has left the page, because the browser decides this and not the component. Reaching an element outside the dialog is always a failure.

## What is not covered

- **Screen readers.** Roles and names come from Playwright's own computation, not from a platform accessibility API.
- **Undeclared tab stops.** The order is compared with your `tabStops`. A stop you forgot shows up as a sequence failure; a control that should be tabbable and is missing from both the page and your list does not.
- **Background interaction.** `dialog.background-blocked` is a hit test at the center of the elements you declare. It does not click, scroll, or try programmatic focus, and it also passes when the dialog simply covers the element.
- **Late changes.** "Nothing happened" checks, such as manual activation and ArrowDown on horizontal tabs, look once after two animation frames. A change that arrives later is missed.
- **Brief focus moves.** Focus that leaves and is pulled back before the page settles is not reported.
- **States not reached.** Only the state after `prepare` and the steps in the report are exercised.
- **Popup menus on tabs** (Shift+F10) and **multi-selectable tab lists**.

## Boundaries

| | Support |
| --- | --- |
| Portals | Supported, tested |
| Open shadow DOM | Supported for dialogs, tested. Tabs inside shadow roots are not tested. |
| Closed shadow roots | Not supported. Focus is only visible as focus on the host. |
| Component inside a frame | Reported as `unsupported`. Open the framed page directly. |
| Frame as a tab stop in a dialog | Reported as `unsupported` for the Tab scenarios. |
| `aria-activedescendant` tab lists | Reported as `unsupported`. |
| Animation and delayed focus | Waits up to `timeout`. Tested with a 150 ms delay on opening and closing. |
| Remounting | Locators are resolved again for every observation. Unmounted inactive panels are tested; other remounting is not. |
