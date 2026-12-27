# Rule catalog

Generated from `src/rules.ts` by `npm run docs:rules`. Do not edit.

Categories: `normative` restates a requirement or recommendation for authors in a specification. `apg-guidance` is informative. `profile-option` is optional behavior your profile selected. `application-specific` comes from your adapter. `library-policy` is a choice made by this library.

## Modal dialog

### dialog.open

Opening action displays the dialog. The declared dialog element becomes visible after the opening action.

- Applies: Always.
- Prerequisites: The dialog is not visible beforehand.
- Accepted variations: Mounted on demand or always in the DOM; portaled or inline.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), About This Pattern

### dialog.role

Dialog role. The computed role is dialog or alertdialog.

- Applies: Always.
- Prerequisites: The dialog opened.
- Accepted variations: Native &lt;dialog> needs no role attribute.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), WAI-ARIA Roles, States, and Properties

### dialog.name

Accessible name. The computed accessible name is not empty.

- Applies: Always.
- Prerequisites: The dialog opened.
- Accepted variations: aria-labelledby or aria-label. A missing description is not reported.
- Source: `normative`, [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#dialog), dialog role, authors MUST provide an accessible name for a dialog

### dialog.modal

Modality is exposed. native profile: the element matches :modal. custom profile: :modal, aria-modal="true", or every background element inert or aria-hidden.

- Applies: Always.
- Prerequisites: The dialog opened.
- Accepted variations: showModal(), aria-modal, inert, and the legacy aria-hidden technique described by the APG.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), WAI-ARIA Roles, States, and Properties, including the note on legacy aria-hidden

### dialog.background-blocked

Background does not receive the pointer. A hit test at the center of each declared background element does not reach that element.

- Applies: The adapter declares background elements.
- Prerequisites: The dialog opened and the background elements are inside the viewport.
- Accepted variations: Backdrop, inert, top layer.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), About This Pattern (windows under a modal dialog are inert)

### dialog.initial-focus

Focus moves into the dialog. After opening, focus is on the declared initial target, or on the dialog or any element inside it when none is declared.

- Applies: Always.
- Prerequisites: The dialog opened.
- Accepted variations: First control, static heading, dialog container, or any declared target.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, note on focus placement

### dialog.tab-forward

Tab stays inside the dialog. Pressing Tab through every stop and past the last one never focuses an element outside the dialog, and comes back to the dialog.

- Applies: Always.
- Prerequisites: The dialog opened. Blocked when focus never comes back to the first declared stop.
- Accepted variations: tabBoundary "may-exit-to-browser" allows focus to leave the page content between the last and first stop.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, Tab

### dialog.tab-backward

Shift+Tab stays inside the dialog. Pressing Shift+Tab through every stop and past the first one never focuses an element outside the dialog, and comes back to the dialog.

- Applies: Always.
- Prerequisites: The dialog opened.
- Accepted variations: As for dialog.tab-forward.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, Shift + Tab

### dialog.tab-sequence

Tab order matches the reviewed sequence. Each Tab or Shift+Tab lands on the next element of the declared tabStops, wrapping at the ends.

- Applies: Always.
- Prerequisites: Focus stayed inside the dialog.
- Accepted variations: The sequence is whatever the adapter declares.
- Source: `application-specific`, [Adapter tabStops](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, Tab; the order itself is declared by the adapter

### dialog.escape

Escape closes the dialog. Pressing Escape hides or removes the dialog.

- Applies: Always.
- Prerequisites: Focus is inside the dialog.
- Accepted variations: Applications that block Escape on purpose exclude this rule with a reason.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, Escape

### dialog.close-control

Close control closes the dialog. Pressing Enter on the declared close control hides or removes the dialog.

- Applies: The adapter declares closeControl.
- Prerequisites: The dialog opened.
- Accepted variations: Any keyboard-operable control.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, note recommending a visible close button

### dialog.return-focus

Focus returns after closing. After closing, focus is on the declared return target, by default the trigger.

- Applies: Always.
- Prerequisites: The dialog closed.
- Accepted variations: returnFocus names a logical successor when the trigger is not the right target.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, note on focus when a dialog closes

### dialog.nested.active-layer

Nested dialog takes and keeps focus. Opening the nested dialog moves focus into it, and Tab and Shift+Tab stay inside it.

- Applies: The adapter declares nested.
- Prerequisites: The dialog opened.
- Accepted variations: The nested dialog may be a DOM descendant of its parent or portaled elsewhere.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), About This Pattern and Keyboard Interaction, applied to the topmost dialog

### dialog.nested.dismiss-topmost

Dismissal closes only the nested dialog. Dismissing the nested dialog hides it and leaves the parent dialog visible.

- Applies: The adapter declares nested.
- Prerequisites: Focus is inside the nested dialog.
- Accepted variations: Escape, or the nested close control when dialog.escape is excluded.
- Source: `library-policy`, [Derived from the APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, Escape ("Closes the dialog"), read as the active dialog only

### dialog.nested.return-focus

Focus returns to the parent dialog. After the nested dialog closes, focus is on its declared return target, by default the nested trigger.

- Applies: The adapter declares nested.
- Prerequisites: Only the nested dialog closed.
- Accepted variations: nested.returnFocus names a different target.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, note on focus when a dialog closes

### dialog.nested.parent-recovery

Parent dialog still contains focus. After the nested dialog closes, Tab and Shift+Tab from the ends of the parent dialog stay inside it.

- Applies: The adapter declares nested.
- Prerequisites: Only the nested dialog closed.
- Accepted variations: As for dialog.tab-forward.
- Source: `apg-guidance`, [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), Keyboard Interaction, applied to the parent once it is active again

## Tabs

### tabs.roles

Tab roles. The declared elements compute to tablist, tab and tabpanel.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: Only the active panel is checked.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), WAI-ARIA Roles, States, and Properties

### tabs.containment

Tabs belong to the tab list. Each declared tab is inside, or owned by, the declared tab list, and that element computes to tablist.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: DOM descendants, slotted tabs, and aria-owns.
- Source: `normative`, [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#tab), tab role, authors MUST ensure elements with role tab are contained in, or owned by, an element with the role tablist

### tabs.tablist-name

Tab list has an accessible name. The computed accessible name of the tab list is not empty.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: aria-labelledby or aria-label.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), WAI-ARIA Roles, States, and Properties

### tabs.tab-name

Tabs have accessible names. The computed accessible name of every declared tab is not empty.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: Name from content or author.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), About This Pattern (a tab serves as a label for its panel)

### tabs.orientation

Orientation is exposed. aria-orientation is "vertical" for the vertical profile, and absent or "horizontal" for the horizontal profile.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: Horizontal is the default and needs no attribute.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), WAI-ARIA Roles, States, and Properties

### tabs.relationship

Active tab and panel are associated. When each enabled tab is active, aria-controls on the tab or aria-labelledby on the panel links the two, and neither one points to a different tab or panel of the set instead.

- Applies: Always.
- Prerequisites: Each tab can be activated by clicking it.
- Accepted variations: Either direction is enough, by id or by element reflection. The panel may be named by something else, such as a heading. Inactive panels may be absent from the DOM.
- Source: `normative`, [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#tabpanel), tabpanel role, authors SHOULD associate a tabpanel element with its tab, by either aria-controls or aria-labelledby

### tabs.selected-state

Selected state follows the active tab. aria-selected is "true" on the active tab and "false" on every other tab.

- Applies: Always.
- Prerequisites: Each tab can be activated by clicking it.
- Accepted variations: None.
- Source: `normative`, [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#tab), tab role, authors SHOULD ensure that a selected tab has aria-selected set to true and inactive tabs have it set to false

### tabs.panel-visibility

Only the active panel is shown. The panel of the active tab is visible and every other panel is hidden or absent.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: hidden attribute, CSS, unmounting, or one panel element shared by the tabs.
- Source: `normative`, [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#tab), tab role, authors SHOULD ensure the active tabpanel is perceivable and SHOULD hide the others in a single-selectable tablist

### tabs.enter

Tab key enters on the active tab. Tab from the declared preceding element focuses the active tab, including after a different tab was activated.

- Applies: Always.
- Prerequisites: None.
- Accepted variations: Roving tabindex.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Tab

### tabs.leave

Tab key leaves the tab list. From the active tab, Tab focuses the declared exit target, by default the active panel, and Shift+Tab focuses the preceding element.

- Applies: Always.
- Prerequisites: A tab can be focused.
- Accepted variations: exit names the first focusable element of a panel that is not itself focusable.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Tab, and the note on tabindex="0" for panels

### tabs.arrow-next

Next arrow moves to the next tab. The next key moves focus to each following tab in order.

- Applies: At least two reachable tabs.
- Prerequisites: A tab can be focused.
- Accepted variations: ArrowRight; ArrowDown when vertical; ArrowLeft in the rtl profile, where findings are labeled library-policy because the APG does not define it.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Right Arrow and Down Arrow

### tabs.arrow-previous

Previous arrow moves to the previous tab. The previous key moves focus to each preceding tab in order.

- Applies: At least two reachable tabs.
- Prerequisites: A tab can be focused.
- Accepted variations: ArrowLeft; ArrowUp when vertical; ArrowRight in the rtl profile.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Left Arrow and Up Arrow

### tabs.wrap

Arrow keys wrap. The next key on the last tab focuses the first tab, and the previous key on the first tab focuses the last tab.

- Applies: At least two reachable tabs.
- Prerequisites: A tab can be focused.
- Accepted variations: None.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Left Arrow and Right Arrow

### tabs.cross-axis

Horizontal tabs ignore Up and Down. ArrowDown and ArrowUp do not move focus.

- Applies: Horizontal orientation. The APG does not address Left and Right for vertical tabs.
- Prerequisites: A tab can be focused.
- Accepted variations: None.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, note on horizontal tab lists

### tabs.auto-activation

Focus activates the tab. Moving focus with an arrow key selects the newly focused tab and shows its panel.

- Applies: activation "automatic".
- Prerequisites: Arrow keys move focus.
- Accepted variations: None.
- Source: `profile-option`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, optional activation on arrow keys

### tabs.manual-hold

Focus alone does not activate the tab. Moving focus with an arrow key leaves the selected tab and visible panel unchanged.

- Applies: activation "manual".
- Prerequisites: Arrow keys move focus.
- Accepted variations: None.
- Source: `profile-option`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, optional activation on arrow keys

### tabs.enter-activates

Enter activates the focused tab. Pressing Enter selects the focused tab and shows its panel.

- Applies: activation "manual".
- Prerequisites: Arrow keys move focus without activating.
- Accepted variations: None.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Space or Enter

### tabs.space-activates

Space activates the focused tab. Pressing Space selects the focused tab and shows its panel.

- Applies: activation "manual".
- Prerequisites: Arrow keys move focus without activating.
- Accepted variations: None.
- Source: `apg-guidance`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Space or Enter

### tabs.home

Home moves to the first tab. Pressing Home focuses the first reachable tab.

- Applies: homeEnd is true.
- Prerequisites: A tab can be focused.
- Accepted variations: None.
- Source: `profile-option`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Home (Optional)

### tabs.end

End moves to the last tab. Pressing End focuses the last reachable tab.

- Applies: homeEnd is true.
- Prerequisites: A tab can be focused.
- Accepted variations: None.
- Source: `profile-option`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, End (Optional)

### tabs.disabled

Disabled tabs follow the declared policy. disabledTabs "skip": arrow keys pass over disabled tabs. "focusable": disabled tabs take focus. Neither ever activates one.

- Applies: The adapter marks at least one tab as disabled.
- Prerequisites: A tab can be focused.
- Accepted variations: Both policies.
- Source: `application-specific`, [APG Developing a Keyboard Interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/), Focusability of disabled controls; the choice is declared by the profile

### tabs.delete-next

Delete moves to the following tab. Pressing Delete on a tab removes it and its panel and focuses the tab that followed it.

- Applies: deletion is true.
- Prerequisites: A tab can be focused.
- Accepted variations: Activation of the newly focused tab is not checked. With disabledTabs "skip", disabled tabs do not count as neighbors.
- Source: `profile-option`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Delete (Optional)

### tabs.delete-last

Deleting the last tab moves to the preceding one. Pressing Delete on the last tab removes it and its panel and focuses the tab that preceded it.

- Applies: deletion is true and the last reachable tab is enabled.
- Prerequisites: A tab can be focused.
- Accepted variations: As for tabs.delete-next.
- Source: `profile-option`, [APG Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), Keyboard Interaction, Delete (Optional)
