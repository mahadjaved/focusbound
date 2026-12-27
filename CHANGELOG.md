# Changelog

## 0.1.0-rc.1 (unreleased)

Not published to npm.

- Modal dialog contract: 16 rules in 7 scenarios, including nested dialogs.
- Tabs contract: 23 rules in 10 scenarios, for automatic and manual activation, both orientations, right-to-left, Home and End, disabled tabs and deletion.
- `focusbound/reporter`, which collects findings into `report.json` and `report.md`.

Corrected after a pre-release audit of every rule against WAI-ARIA 1.2, ARIA in HTML, the HTML Standard and the APG:

- **Sources.** Tab containment is now its own rule, `tabs.containment` (WAI-ARIA MUST). `tabs.roles` keeps the role checks and is labeled `apg-guidance`, because WAI-ARIA does not require authors to use the `tabpanel` role. Normative sections now say MUST or SHOULD. `tabs.relationship` cites the `tabpanel` role, where the text is. Arrow-key findings in the `rtl` profile are labeled `library-policy`.
- **Fewer false positives.** No longer reported: a dialog whose own box is empty but whose content is painted; tabs slotted into a tab list in a shadow root; background elements slotted into an inert subtree; a panel named by its own heading while `aria-controls` is correct; associations made through `ariaControlsElements` or `ariaLabelledByElements`; one panel element shared by all tabs; deletion next to a disabled tab that arrow keys skip; and, in dialogs where Tab may reach the browser UI, leaving early because a declared stop is not tabbable, which is now only an order finding.
- **Fewer missed defects.** When `tabStops` does not match the real order, the Tab walk goes on to the real end, so a missing focus trap is still found. If focus never comes back to the first stop, containment is `blocked` instead of passing. Tabs placed outside the tab list have a detector test.
- Multi-selectable tab lists are `unsupported` instead of being judged by single-selection rules.
- `tabs.delete-last` does not apply when the last reachable tab is disabled.
- The package is named `focusbound`. It was `a11y-behavior` during development and was never published under that name.
