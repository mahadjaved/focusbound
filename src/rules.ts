import type { ContractKind, Rule, RuleSource, SourceCategory } from './types.js';

const DIALOG_APG = 'https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/';
const TABS_APG = 'https://www.w3.org/WAI/ARIA/apg/patterns/tabs/';
const KEYBOARD_APG = 'https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/';
const ARIA = 'https://www.w3.org/TR/wai-aria-1.2/';

const source = (category: SourceCategory, title: string, url: string, section: string): RuleSource => ({ category, title, url, section });
const dialogApg = (section: string) => source('apg-guidance', 'APG Dialog (Modal) Pattern', DIALOG_APG, section);
const tabsApg = (section: string, category: SourceCategory = 'apg-guidance') => source(category, 'APG Tabs Pattern', TABS_APG, section);
const aria = (anchor: string, section: string) => source('normative', 'WAI-ARIA 1.2', `${ARIA}#${anchor}`, section);

const NONE = 'None.';
const ALWAYS = 'Always.';
const OPEN = 'The dialog opened.';

type Definition = Omit<Rule, 'id' | 'contract'>;

const dialogRules = {
  'dialog.open': {
    title: 'Opening action displays the dialog',
    expected: 'The declared dialog element becomes visible after the opening action.',
    applicability: ALWAYS,
    prerequisites: 'The dialog is not visible beforehand.',
    variations: 'Mounted on demand or always in the DOM; portaled or inline.',
    source: dialogApg('About This Pattern'),
  },
  'dialog.role': {
    title: 'Dialog role',
    expected: 'The computed role is dialog or alertdialog.',
    applicability: ALWAYS,
    prerequisites: OPEN,
    variations: 'Native <dialog> needs no role attribute.',
    source: dialogApg('WAI-ARIA Roles, States, and Properties'),
  },
  'dialog.name': {
    title: 'Accessible name',
    expected: 'The computed accessible name is not empty.',
    applicability: ALWAYS,
    prerequisites: OPEN,
    variations: 'aria-labelledby or aria-label. A missing description is not reported.',
    source: aria('dialog', 'dialog role, authors MUST provide an accessible name for a dialog'),
  },
  'dialog.modal': {
    title: 'Modality is exposed',
    expected:
      'native profile: the element matches :modal. custom profile: :modal, aria-modal="true", or every background element inert or aria-hidden.',
    applicability: ALWAYS,
    prerequisites: OPEN,
    variations: 'showModal(), aria-modal, inert, and the legacy aria-hidden technique described by the APG.',
    source: dialogApg('WAI-ARIA Roles, States, and Properties, including the note on legacy aria-hidden'),
  },
  'dialog.background-blocked': {
    title: 'Background does not receive the pointer',
    expected: 'A hit test at the center of each declared background element does not reach that element.',
    applicability: 'The adapter declares background elements.',
    prerequisites: 'The dialog opened and the background elements are inside the viewport.',
    variations: 'Backdrop, inert, top layer.',
    source: dialogApg('About This Pattern (windows under a modal dialog are inert)'),
  },
  'dialog.initial-focus': {
    title: 'Focus moves into the dialog',
    expected: 'After opening, focus is on the declared initial target, or on the dialog or any element inside it when none is declared.',
    applicability: ALWAYS,
    prerequisites: OPEN,
    variations: 'First control, static heading, dialog container, or any declared target.',
    // WAI-ARIA 1.2 has a matching SHOULD, but this rule also holds the component to the exact target the adapter declares.
    source: dialogApg('Keyboard Interaction, note on focus placement'),
  },
  'dialog.tab-forward': {
    title: 'Tab stays inside the dialog',
    expected: 'Pressing Tab through every stop and past the last one never focuses an element outside the dialog, and comes back to the dialog.',
    applicability: ALWAYS,
    prerequisites: 'The dialog opened. Blocked when focus never comes back to the first declared stop.',
    variations: 'tabBoundary "may-exit-to-browser" allows focus to leave the page content between the last and first stop.',
    source: dialogApg('Keyboard Interaction, Tab'),
  },
  'dialog.tab-backward': {
    title: 'Shift+Tab stays inside the dialog',
    expected: 'Pressing Shift+Tab through every stop and past the first one never focuses an element outside the dialog, and comes back to the dialog.',
    applicability: ALWAYS,
    prerequisites: OPEN,
    variations: 'As for dialog.tab-forward.',
    source: dialogApg('Keyboard Interaction, Shift + Tab'),
  },
  'dialog.tab-sequence': {
    title: 'Tab order matches the reviewed sequence',
    expected: 'Each Tab or Shift+Tab lands on the next element of the declared tabStops, wrapping at the ends.',
    applicability: ALWAYS,
    prerequisites: 'Focus stayed inside the dialog.',
    variations: 'The sequence is whatever the adapter declares.',
    source: source('application-specific', 'Adapter tabStops', DIALOG_APG, 'Keyboard Interaction, Tab; the order itself is declared by the adapter'),
  },
  'dialog.escape': {
    title: 'Escape closes the dialog',
    expected: 'Pressing Escape hides or removes the dialog.',
    applicability: ALWAYS,
    prerequisites: 'Focus is inside the dialog.',
    variations: 'Applications that block Escape on purpose exclude this rule with a reason.',
    source: dialogApg('Keyboard Interaction, Escape'),
  },
  'dialog.close-control': {
    title: 'Close control closes the dialog',
    expected: 'Pressing Enter on the declared close control hides or removes the dialog.',
    applicability: 'The adapter declares closeControl.',
    prerequisites: OPEN,
    variations: 'Any keyboard-operable control.',
    source: dialogApg('Keyboard Interaction, note recommending a visible close button'),
  },
  'dialog.return-focus': {
    title: 'Focus returns after closing',
    expected: 'After closing, focus is on the declared return target, by default the trigger.',
    applicability: ALWAYS,
    prerequisites: 'The dialog closed.',
    variations: 'returnFocus names a logical successor when the trigger is not the right target.',
    source: dialogApg('Keyboard Interaction, note on focus when a dialog closes'),
  },
  'dialog.nested.active-layer': {
    title: 'Nested dialog takes and keeps focus',
    expected: 'Opening the nested dialog moves focus into it, and Tab and Shift+Tab stay inside it.',
    applicability: 'The adapter declares nested.',
    prerequisites: OPEN,
    variations: 'The nested dialog may be a DOM descendant of its parent or portaled elsewhere.',
    source: dialogApg('About This Pattern and Keyboard Interaction, applied to the topmost dialog'),
  },
  'dialog.nested.dismiss-topmost': {
    title: 'Dismissal closes only the nested dialog',
    expected: 'Dismissing the nested dialog hides it and leaves the parent dialog visible.',
    applicability: 'The adapter declares nested.',
    prerequisites: 'Focus is inside the nested dialog.',
    variations: 'Escape, or the nested close control when dialog.escape is excluded.',
    source: source('library-policy', 'Derived from the APG Dialog (Modal) Pattern', DIALOG_APG, 'Keyboard Interaction, Escape ("Closes the dialog"), read as the active dialog only'),
  },
  'dialog.nested.return-focus': {
    title: 'Focus returns to the parent dialog',
    expected: 'After the nested dialog closes, focus is on its declared return target, by default the nested trigger.',
    applicability: 'The adapter declares nested.',
    prerequisites: 'Only the nested dialog closed.',
    variations: 'nested.returnFocus names a different target.',
    source: dialogApg('Keyboard Interaction, note on focus when a dialog closes'),
  },
  'dialog.nested.parent-recovery': {
    title: 'Parent dialog still contains focus',
    expected: 'After the nested dialog closes, Tab and Shift+Tab from the ends of the parent dialog stay inside it.',
    applicability: 'The adapter declares nested.',
    prerequisites: 'Only the nested dialog closed.',
    variations: 'As for dialog.tab-forward.',
    source: dialogApg('Keyboard Interaction, applied to the parent once it is active again'),
  },
} satisfies Record<string, Definition>;

const ENTERED = 'A tab can be focused.';

const tabsRules = {
  'tabs.roles': {
    title: 'Tab roles',
    expected: 'The declared elements compute to tablist, tab and tabpanel.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'Only the active panel is checked.',
    source: tabsApg('WAI-ARIA Roles, States, and Properties'),
  },
  'tabs.containment': {
    title: 'Tabs belong to the tab list',
    expected: 'Each declared tab is inside, or owned by, the declared tab list, and that element computes to tablist.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'DOM descendants, slotted tabs, and aria-owns.',
    source: aria('tab', 'tab role, authors MUST ensure elements with role tab are contained in, or owned by, an element with the role tablist'),
  },
  'tabs.tablist-name': {
    title: 'Tab list has an accessible name',
    expected: 'The computed accessible name of the tab list is not empty.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'aria-labelledby or aria-label.',
    source: tabsApg('WAI-ARIA Roles, States, and Properties'),
  },
  'tabs.tab-name': {
    title: 'Tabs have accessible names',
    expected: 'The computed accessible name of every declared tab is not empty.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'Name from content or author.',
    source: tabsApg('About This Pattern (a tab serves as a label for its panel)'),
  },
  'tabs.orientation': {
    title: 'Orientation is exposed',
    expected: 'aria-orientation is "vertical" for the vertical profile, and absent or "horizontal" for the horizontal profile.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'Horizontal is the default and needs no attribute.',
    source: tabsApg('WAI-ARIA Roles, States, and Properties'),
  },
  'tabs.relationship': {
    title: 'Active tab and panel are associated',
    expected:
      'When each enabled tab is active, aria-controls on the tab or aria-labelledby on the panel links the two, and neither one points to a different tab or panel of the set instead.',
    applicability: ALWAYS,
    prerequisites: 'Each tab can be activated by clicking it.',
    variations: 'Either direction is enough, by id or by element reflection. The panel may be named by something else, such as a heading. Inactive panels may be absent from the DOM.',
    source: aria('tabpanel', 'tabpanel role, authors SHOULD associate a tabpanel element with its tab, by either aria-controls or aria-labelledby'),
  },
  'tabs.selected-state': {
    title: 'Selected state follows the active tab',
    expected: 'aria-selected is "true" on the active tab and "false" on every other tab.',
    applicability: ALWAYS,
    prerequisites: 'Each tab can be activated by clicking it.',
    variations: NONE,
    source: aria('tab', 'tab role, authors SHOULD ensure that a selected tab has aria-selected set to true and inactive tabs have it set to false'),
  },
  'tabs.panel-visibility': {
    title: 'Only the active panel is shown',
    expected: 'The panel of the active tab is visible and every other panel is hidden or absent.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'hidden attribute, CSS, unmounting, or one panel element shared by the tabs.',
    source: aria('tab', 'tab role, authors SHOULD ensure the active tabpanel is perceivable and SHOULD hide the others in a single-selectable tablist'),
  },
  'tabs.enter': {
    title: 'Tab key enters on the active tab',
    expected: 'Tab from the declared preceding element focuses the active tab, including after a different tab was activated.',
    applicability: ALWAYS,
    prerequisites: NONE,
    variations: 'Roving tabindex.',
    source: tabsApg('Keyboard Interaction, Tab'),
  },
  'tabs.leave': {
    title: 'Tab key leaves the tab list',
    expected: 'From the active tab, Tab focuses the declared exit target, by default the active panel, and Shift+Tab focuses the preceding element.',
    applicability: ALWAYS,
    prerequisites: ENTERED,
    variations: 'exit names the first focusable element of a panel that is not itself focusable.',
    source: tabsApg('Keyboard Interaction, Tab, and the note on tabindex="0" for panels'),
  },
  'tabs.arrow-next': {
    title: 'Next arrow moves to the next tab',
    expected: 'The next key moves focus to each following tab in order.',
    applicability: 'At least two reachable tabs.',
    prerequisites: ENTERED,
    variations: 'ArrowRight; ArrowDown when vertical; ArrowLeft in the rtl profile, where findings are labeled library-policy because the APG does not define it.',
    source: tabsApg('Keyboard Interaction, Right Arrow and Down Arrow'),
  },
  'tabs.arrow-previous': {
    title: 'Previous arrow moves to the previous tab',
    expected: 'The previous key moves focus to each preceding tab in order.',
    applicability: 'At least two reachable tabs.',
    prerequisites: ENTERED,
    variations: 'ArrowLeft; ArrowUp when vertical; ArrowRight in the rtl profile.',
    source: tabsApg('Keyboard Interaction, Left Arrow and Up Arrow'),
  },
  'tabs.wrap': {
    title: 'Arrow keys wrap',
    expected: 'The next key on the last tab focuses the first tab, and the previous key on the first tab focuses the last tab.',
    applicability: 'At least two reachable tabs.',
    prerequisites: ENTERED,
    variations: NONE,
    source: tabsApg('Keyboard Interaction, Left Arrow and Right Arrow'),
  },
  'tabs.cross-axis': {
    title: 'Horizontal tabs ignore Up and Down',
    expected: 'ArrowDown and ArrowUp do not move focus.',
    applicability: 'Horizontal orientation. The APG does not address Left and Right for vertical tabs.',
    prerequisites: ENTERED,
    variations: NONE,
    source: tabsApg('Keyboard Interaction, note on horizontal tab lists'),
  },
  'tabs.auto-activation': {
    title: 'Focus activates the tab',
    expected: 'Moving focus with an arrow key selects the newly focused tab and shows its panel.',
    applicability: 'activation "automatic".',
    prerequisites: 'Arrow keys move focus.',
    variations: NONE,
    source: tabsApg('Keyboard Interaction, optional activation on arrow keys', 'profile-option'),
  },
  'tabs.manual-hold': {
    title: 'Focus alone does not activate the tab',
    expected: 'Moving focus with an arrow key leaves the selected tab and visible panel unchanged.',
    applicability: 'activation "manual".',
    prerequisites: 'Arrow keys move focus.',
    variations: NONE,
    source: tabsApg('Keyboard Interaction, optional activation on arrow keys', 'profile-option'),
  },
  'tabs.enter-activates': {
    title: 'Enter activates the focused tab',
    expected: 'Pressing Enter selects the focused tab and shows its panel.',
    applicability: 'activation "manual".',
    prerequisites: 'Arrow keys move focus without activating.',
    variations: NONE,
    source: tabsApg('Keyboard Interaction, Space or Enter'),
  },
  'tabs.space-activates': {
    title: 'Space activates the focused tab',
    expected: 'Pressing Space selects the focused tab and shows its panel.',
    applicability: 'activation "manual".',
    prerequisites: 'Arrow keys move focus without activating.',
    variations: NONE,
    source: tabsApg('Keyboard Interaction, Space or Enter'),
  },
  'tabs.home': {
    title: 'Home moves to the first tab',
    expected: 'Pressing Home focuses the first reachable tab.',
    applicability: 'homeEnd is true.',
    prerequisites: ENTERED,
    variations: NONE,
    source: tabsApg('Keyboard Interaction, Home (Optional)', 'profile-option'),
  },
  'tabs.end': {
    title: 'End moves to the last tab',
    expected: 'Pressing End focuses the last reachable tab.',
    applicability: 'homeEnd is true.',
    prerequisites: ENTERED,
    variations: NONE,
    source: tabsApg('Keyboard Interaction, End (Optional)', 'profile-option'),
  },
  'tabs.disabled': {
    title: 'Disabled tabs follow the declared policy',
    expected: 'disabledTabs "skip": arrow keys pass over disabled tabs. "focusable": disabled tabs take focus. Neither ever activates one.',
    applicability: 'The adapter marks at least one tab as disabled.',
    prerequisites: ENTERED,
    variations: 'Both policies.',
    source: source('application-specific', 'APG Developing a Keyboard Interface', KEYBOARD_APG, 'Focusability of disabled controls; the choice is declared by the profile'),
  },
  'tabs.delete-next': {
    title: 'Delete moves to the following tab',
    expected: 'Pressing Delete on a tab removes it and its panel and focuses the tab that followed it.',
    applicability: 'deletion is true.',
    prerequisites: ENTERED,
    variations: 'Activation of the newly focused tab is not checked. With disabledTabs "skip", disabled tabs do not count as neighbors.',
    source: tabsApg('Keyboard Interaction, Delete (Optional)', 'profile-option'),
  },
  'tabs.delete-last': {
    title: 'Deleting the last tab moves to the preceding one',
    expected: 'Pressing Delete on the last tab removes it and its panel and focuses the tab that preceded it.',
    applicability: 'deletion is true and the last reachable tab is enabled.',
    prerequisites: ENTERED,
    variations: 'As for tabs.delete-next.',
    source: tabsApg('Keyboard Interaction, Delete (Optional)', 'profile-option'),
  },
} satisfies Record<string, Definition>;

export type DialogRuleId = keyof typeof dialogRules;
export type TabsRuleId = keyof typeof tabsRules;
export type RuleId = DialogRuleId | TabsRuleId;

function list(contract: ContractKind, definitions: Record<string, Definition>): Rule[] {
  return Object.entries(definitions).map(([id, definition]) => ({ id: id as RuleId, contract, ...definition }));
}

/** The rule catalog. Ids are stable: a rule whose meaning changes gets a new id. */
export const rules: readonly Rule[] = [...list('dialog', dialogRules), ...list('tabs', tabsRules)];

const byId = new Map(rules.map((rule) => [rule.id, rule]));

export function getRule(id: RuleId): Rule {
  const rule = byId.get(id);
  if (!rule) throw new Error(`Unknown rule "${id}".`);
  return rule;
}
