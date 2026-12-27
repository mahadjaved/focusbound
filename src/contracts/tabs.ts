import type { ElementHandle, Locator, Page } from '@playwright/test';
import { defineContract } from '../engine.js';
import type { ScenarioContext, ScenarioSpec } from '../engine.js';
import { AdapterError, UnsupportedError } from '../errors.js';
import { checkName, checkRole, currentFocus, focusRelativeTo, requireOne, requireTopFrame, visibility } from '../observe.js';
import type { Observation } from '../observe.js';
import type { Contract, ContractOptions, RuleSource } from '../types.js';

export interface TabsProfile {
  /** `automatic`: focusing a tab with an arrow key activates it. `manual`: Enter or Space does. */
  activation: 'automatic' | 'manual';
  /** Default `horizontal`. */
  orientation?: 'horizontal' | 'vertical';
  /** Default `ltr`. With `rtl`, ArrowLeft moves to the next tab. Horizontal tabs only. */
  direction?: 'ltr' | 'rtl';
  /** Home and End move to the first and last tab. Default false. */
  homeEnd?: boolean;
  /** Delete removes the focused tab. Default false. */
  deletion?: boolean;
  /** Whether arrow keys pass over disabled tabs or focus them. Required when the adapter marks a tab as disabled. */
  disabledTabs?: 'skip' | 'focusable';
}

export interface TabEntry {
  tab: Locator;
  /** May be absent from the DOM while its tab is inactive. */
  panel: Locator;
  /** Where Tab goes from this tab. Defaults to `panel`. Set it when the panel itself is not focusable. */
  exit?: Locator;
  disabled?: boolean;
}

export interface TabsAdapter {
  page: Page;
  /** Loads the component in its initial state. Called once at the start of every scenario. */
  prepare: () => Promise<void>;
  tablist: Locator;
  /** In DOM order. Locators must keep matching the same tab when another one is deleted, so do not use positions. */
  tabs: readonly TabEntry[];
  /** The focusable element right before the tab list in the tab sequence. */
  before: Locator;
  /** Index of the tab that is active after `prepare()`. Default 0. */
  initial?: number;
}

export interface TabsContractOptions extends ContractOptions {
  profile: TabsProfile;
}

const nameOf = (adapter: TabsAdapter, entry: TabEntry) => `tab ${adapter.tabs.indexOf(entry) + 1}`;

async function focusIsOn(target: Locator, label: string): Promise<Observation> {
  if ((await target.count()) === 0) {
    const focus = await currentFocus(target.page());
    return { ok: false, observed: `${label} is not in the document; focus is on ${focus.description}` };
  }
  const focus = await focusRelativeTo(target, label);
  return { ok: focus.isTarget, observed: `${focus.isTarget ? '' : `expected ${label}; `}focus is on ${focus.description}` };
}

/** aria-selected is "true" on the active tab and "false" on the others. */
async function selectionIs(adapter: TabsAdapter, active: TabEntry): Promise<Observation> {
  const states: string[] = [];
  let ok = true;
  for (const entry of adapter.tabs) {
    await requireOne(entry.tab, nameOf(adapter, entry));
    const value = await entry.tab.evaluate((element) => element.getAttribute('aria-selected'));
    ok &&= value === String(entry === active);
    states.push(`${nameOf(adapter, entry)} ${value ?? 'has no aria-selected'}`);
  }
  return { ok, observed: `aria-selected: ${states.join(', ')}` };
}

async function isSelected(adapter: TabsAdapter, entry: TabEntry): Promise<boolean> {
  await requireOne(entry.tab, nameOf(adapter, entry));
  return entry.tab.evaluate((element) => element.getAttribute('aria-selected') === 'true');
}

/** The tab is selected and its panel is shown. Other tabs and panels are judged by the states scenario. */
async function isActive(adapter: TabsAdapter, entry: TabEntry): Promise<Observation> {
  const selected = await isSelected(adapter, entry);
  const panel = await visibility(entry.panel, `panel of ${nameOf(adapter, entry)}`);
  return { ok: selected && panel === 'visible', observed: `${nameOf(adapter, entry)} is ${selected ? '' : 'not '}selected and its panel is ${panel}` };
}

/** Whether both tabs use the same panel element, whose content changes with the active tab. */
async function sharePanel(a: TabEntry, b: TabEntry): Promise<boolean> {
  const [first] = await a.panel.elementHandles();
  const [second] = await b.panel.elementHandles();
  return Boolean(first && second && (await first.evaluate((element, other) => element === other, second)));
}

async function panelsMatch(adapter: TabsAdapter, active: TabEntry): Promise<Observation> {
  const states: string[] = [];
  let ok = true;
  for (const entry of adapter.tabs) {
    const state = await visibility(entry.panel, `panel of ${nameOf(adapter, entry)}`);
    const shared = entry !== active && state === 'visible' && (await sharePanel(entry, active));
    ok &&= shared || (state === 'visible') === (entry === active);
    states.push(`${nameOf(adapter, entry)} ${shared ? 'shares that panel' : state}`);
  }
  return { ok, observed: `with ${nameOf(adapter, active)} active, panels are: ${states.join(', ')}` };
}

/**
 * WAI-ARIA asks for either reference, so one correct reference is enough and the other may point to something else,
 * such as a heading that names the panel. Pointing to a different tab or panel of the same set is a wrong association.
 */
async function association(adapter: TabsAdapter, entry: TabEntry): Promise<Observation> {
  const label = nameOf(adapter, entry);
  if ((await entry.panel.count()) === 0) return { ok: false, observed: `the panel of ${label} is not in the document while ${label} is active` };
  await requireOne(entry.panel, `panel of ${label}`);
  const panel = await entry.panel.elementHandle();
  const others = adapter.tabs.filter((other) => other !== entry);
  const handles = async (locators: Locator[]) => (await Promise.all(locators.map((locator) => locator.elementHandles()))).flat() as ElementHandle<Element>[];
  const links = await entry.tab.evaluate(
    (tab, { target, otherTabs, otherPanels }) => {
      const check = (from: Element, attribute: string, reflected: readonly Element[] | null, to: Element | null, wrong: Element[]) => {
        const root = from.getRootNode() as Document | ShadowRoot;
        const ids = (from.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean);
        const referenced = [...ids.map((id) => root.getElementById(id)), ...(reflected ?? [])];
        if (!referenced.length) return 'missing';
        if (referenced.some((element) => element === to)) return 'correct';
        return referenced.some((element) => element && wrong.includes(element)) ? 'wrong' : 'something else';
      };
      return {
        controls: check(tab, 'aria-controls', tab.ariaControlsElements, target, otherPanels),
        labelledby: target ? check(target, 'aria-labelledby', target.ariaLabelledByElements, tab, otherTabs) : 'missing',
      };
    },
    { target: panel, otherTabs: await handles(others.map((other) => other.tab)), otherPanels: await handles(others.map((other) => other.panel)) },
  );
  await panel?.dispose();
  const values = Object.values(links);
  return { ok: values.includes('correct') && !values.includes('wrong'), observed: `${label}: aria-controls is ${links.controls}, aria-labelledby on its panel is ${links.labelledby}` };
}

async function containment(adapter: TabsAdapter): Promise<Observation> {
  for (const entry of adapter.tabs) {
    const contained = await adapter.tablist.evaluate(
      (list, tab) => {
        if (!tab) return false;
        for (let node: Node | null = tab; node; node = (node as Element).assignedSlot ?? node.parentNode ?? (node instanceof ShadowRoot ? node.host : null)) if (node === list) return true;
        return (list.getAttribute('aria-owns') ?? '').split(/\s+/).some((id) => id !== '' && (list.getRootNode() as Document | ShadowRoot).getElementById(id)?.contains(tab));
      },
      await entry.tab.elementHandle(),
    );
    if (!contained) return { ok: false, observed: `${nameOf(adapter, entry)} is neither inside nor owned by the tab list` };
  }
  return { ok: true, observed: 'every tab is inside or owned by the tab list' };
}

/** The APG names Left and Right Arrow without covering right-to-left tab lists, so mirroring them is this library's decision. */
const RTL_POLICY: RuleSource = {
  category: 'library-policy',
  title: 'Derived from the APG Tabs Pattern',
  url: 'https://www.w3.org/WAI/ARIA/apg/patterns/tabs/',
  section: 'Keyboard Interaction, Left Arrow and Right Arrow, mirrored for the rtl profile; the APG does not define right-to-left tab lists',
};

function scenarios(profile: TabsProfile): ScenarioSpec<TabsAdapter>[] {
  const { activation, orientation = 'horizontal', direction = 'ltr', homeEnd = false, deletion = false, disabledTabs } = profile;
  const [previousKey, nextKey] =
    orientation === 'vertical' ? (['ArrowUp', 'ArrowDown'] as const) : direction === 'rtl' ? (['ArrowRight', 'ArrowLeft'] as const) : (['ArrowLeft', 'ArrowRight'] as const);

  const enabled = (adapter: TabsAdapter) => adapter.tabs.filter((entry) => !entry.disabled);
  /** The tabs arrow keys should visit. */
  const reachable = (adapter: TabsAdapter) => (disabledTabs === 'focusable' ? adapter.tabs : enabled(adapter));
  const tooFew = (adapter: TabsAdapter) => (reachable(adapter).length < 2 ? 'Fewer than two reachable tabs.' : undefined);
  const initialOf = (adapter: TabsAdapter) => adapter.tabs[adapter.initial ?? 0] as TabEntry;

  async function start(context: ScenarioContext, adapter: TabsAdapter): Promise<void> {
    const initial = adapter.tabs[adapter.initial ?? 0];
    if (!initial) throw new AdapterError('configuration', 'tabs must not be empty and initial must be a valid index.');
    if (initial.disabled) throw new AdapterError('configuration', 'The initial tab is marked as disabled.');
    if (!disabledTabs && adapter.tabs.some((entry) => entry.disabled)) {
      throw new AdapterError('configuration', 'The adapter marks a tab as disabled, so the profile must set disabledTabs to "skip" or "focusable".');
    }
    await context.setup('prepare the component', adapter.prepare);
    // Prepared components may render late, for example after client-side hydration.
    await context.eventually(async () => {
      const state = await visibility(adapter.tablist, 'the tab list');
      return { ok: state === 'visible', observed: state };
    });
    await requireOne(adapter.tablist, 'the tab list');
    await requireTopFrame(adapter.tablist, 'the tab list');
    for (const entry of adapter.tabs) await requireOne(entry.tab, nameOf(adapter, entry));
    const environment = await adapter.tablist.evaluate((element) => ({ activeDescendant: element.hasAttribute('aria-activedescendant'), multiple: element.getAttribute('aria-multiselectable') === 'true', direction: getComputedStyle(element).direction }));
    if (environment.activeDescendant) throw new UnsupportedError('The tab list uses aria-activedescendant. Only tabs that receive DOM focus are supported.');
    if (environment.multiple) throw new UnsupportedError('The tab list has aria-multiselectable="true". Only single-selectable tab lists are supported.');
    if (orientation === 'horizontal' && environment.direction !== direction) {
      throw new AdapterError('setup', `The profile says direction "${direction}" but the tab list renders "${environment.direction}".`);
    }
  }

  /** Puts the component in the state it has when a user is on this tab. A click, because it is a real activation. */
  async function place(context: ScenarioContext, adapter: TabsAdapter, entry: TabEntry): Promise<void> {
    const label = nameOf(adapter, entry);
    if (!entry.disabled) await context.setup(`click ${label}`, () => entry.tab.click({ timeout: context.timeout }));
    await context.setupFocus(entry.tab, label);
  }

  const pressExpecting = async (context: ScenarioContext, adapter: TabsAdapter, key: string, entry: TabEntry): Promise<Observation> => {
    await context.press(key);
    const { ok, observed } = await context.eventually(() => focusIsOn(entry.tab, nameOf(adapter, entry)));
    return { ok, observed: `after ${key}: ${observed}` };
  };

  /** Two enabled tabs where the next key moves from the first to the second. */
  function step(adapter: TabsAdapter): readonly [TabEntry, TabEntry] | undefined {
    const order = reachable(adapter);
    for (const [index, from] of order.entries()) {
      const to = order[(index + 1) % order.length];
      if (to && to !== from && !from.disabled && !to.disabled) return [from, to];
    }
    return undefined;
  }

  function deleteScenario(id: 'delete-next' | 'delete-last'): ScenarioSpec<TabsAdapter> {
    const rule = `tabs.${id}` as const;
    return {
      id,
      title: id === 'delete-next' ? 'Delete removes a tab and focuses the following one' : 'Delete on the last tab focuses the preceding one',
      rules: [rule],
      notApplicable: (_rule, adapter) => {
        if (!deletion) return 'The profile does not declare deletion.';
        if (enabled(adapter).length < 2) return 'Fewer than two enabled tabs.';
        return id === 'delete-last' && reachable(adapter).at(-1)?.disabled ? 'The last reachable tab is disabled.' : undefined;
      },
      async run(context, adapter) {
        await start(context, adapter);
        // Focus can only move to a tab the arrow keys can reach, so skipped disabled tabs do not count as neighbors.
        const order = reachable(adapter);
        const target = (id === 'delete-next' ? enabled(adapter)[0] : order.at(-1)) as TabEntry;
        const position = order.indexOf(target);
        const successor = (order[position + 1] ?? order[position - 1]) as TabEntry;
        await place(context, adapter, target);
        const shared = await sharePanel(target, successor);
        await context.press('Delete');
        const label = nameOf(adapter, target);
        const outcome = await context.eventually(async () => {
          const remaining = (await target.tab.count()) + (shared ? 0 : await target.panel.count());
          if (remaining) return { ok: false, observed: `${label} or its panel is still in the document` };
          return focusIsOn(successor.tab, nameOf(adapter, successor));
        });
        context.record(rule, outcome);
      },
    };
  }

  return [
    {
      id: 'structure',
      title: 'exposes tab roles, names and orientation',
      rules: ['tabs.roles', 'tabs.containment', 'tabs.tablist-name', 'tabs.tab-name', 'tabs.orientation'],
      async run(context, adapter) {
        await start(context, adapter);
        const { timeout } = context;
        if (context.applies('tabs.roles')) {
          context.record('tabs.roles', await checkRole(adapter.tablist, 'the tab list', ['tablist'], timeout));
          for (const entry of adapter.tabs) context.record('tabs.roles', await checkRole(entry.tab, nameOf(adapter, entry), ['tab'], timeout));
          const initial = initialOf(adapter);
          context.record('tabs.roles', await checkRole(initial.panel, `panel of ${nameOf(adapter, initial)}`, ['tabpanel'], timeout));
        }
        if (context.applies('tabs.containment')) {
          context.record('tabs.containment', await containment(adapter));
          context.record('tabs.containment', await checkRole(adapter.tablist, 'the tab list', ['tablist'], timeout));
        }
        if (context.applies('tabs.tablist-name')) context.record('tabs.tablist-name', await checkName(adapter.tablist, 'the tab list', timeout));
        if (context.applies('tabs.tab-name')) {
          for (const entry of adapter.tabs) context.record('tabs.tab-name', await checkName(entry.tab, nameOf(adapter, entry), timeout));
        }
        const value = await adapter.tablist.evaluate((element) => element.getAttribute('aria-orientation'));
        context.record('tabs.orientation', {
          ok: orientation === 'vertical' ? value === 'vertical' : value === null || value === 'horizontal',
          observed: value === null ? 'no aria-orientation' : `aria-orientation="${value}"`,
        });
      },
    },
    {
      id: 'states',
      title: 'keeps selection, panels and associations in step with the active tab',
      rules: ['tabs.relationship', 'tabs.selected-state', 'tabs.panel-visibility'],
      async run(context, adapter) {
        await start(context, adapter);
        for (const entry of enabled(adapter)) {
          await context.setup(`click ${nameOf(adapter, entry)}`, () => entry.tab.click({ timeout: context.timeout }));
          if (context.applies('tabs.selected-state')) context.record('tabs.selected-state', await context.eventually(() => selectionIs(adapter, entry)));
          if (context.applies('tabs.panel-visibility')) context.record('tabs.panel-visibility', await context.eventually(() => panelsMatch(adapter, entry)));
          if (context.applies('tabs.relationship')) context.record('tabs.relationship', await context.eventually(() => association(adapter, entry)));
        }
      },
    },
    {
      id: 'enter-leave',
      title: 'is one stop in the tab sequence, on the active tab',
      rules: ['tabs.enter', 'tabs.leave'],
      async run(context, adapter) {
        await start(context, adapter);
        const initial = initialOf(adapter);
        const other = enabled(adapter).find((entry) => entry !== initial);

        const enter = async (entry: TabEntry) => {
          await context.setupFocus(adapter.before, 'the element before the tab list');
          context.record('tabs.enter', await pressExpecting(context, adapter, 'Tab', entry));
        };
        await enter(initial);

        await context.setupFocus(initial.tab, nameOf(adapter, initial));
        await context.press('Tab');
        const forward = await context.eventually(() => focusIsOn(initial.exit ?? initial.panel, 'the exit target'));
        context.record('tabs.leave', { ok: forward.ok, observed: `after Tab: ${forward.observed}` });
        await context.setupFocus(initial.tab, nameOf(adapter, initial));
        await context.press('Shift+Tab');
        const backward = await context.eventually(() => focusIsOn(adapter.before, 'the element before the tab list'));
        context.record('tabs.leave', { ok: backward.ok, observed: `after Shift+Tab: ${backward.observed}` });

        // Entering on the initial tab cannot tell "the active tab" from "the first tab".
        if (other) {
          await place(context, adapter, other);
          await enter(other);
        }
      },
    },
    {
      id: 'arrows',
      title: 'moves between tabs with arrow keys',
      rules: ['tabs.arrow-next', 'tabs.arrow-previous', 'tabs.wrap'],
      notApplicable: (_rule, adapter) => tooFew(adapter),
      ...(direction === 'rtl' && { source: RTL_POLICY }),
      async run(context, adapter) {
        await start(context, adapter);
        const order = reachable(adapter);
        const reversed = [...order].reverse();
        for (const [key, rule, path] of [
          [nextKey, 'tabs.arrow-next', order],
          [previousKey, 'tabs.arrow-previous', reversed],
        ] as const) {
          await place(context, adapter, path[0] as TabEntry);
          for (const entry of path.slice(1)) {
            if (!context.record(rule, await pressExpecting(context, adapter, key, entry))) break;
          }
          // Placed again, so a wrong step above cannot affect the wrap check.
          await place(context, adapter, path.at(-1) as TabEntry);
          context.record('tabs.wrap', await pressExpecting(context, adapter, key, path[0] as TabEntry));
        }
      },
    },
    {
      id: 'cross-axis',
      title: 'leaves Up and Down to the page',
      rules: ['tabs.cross-axis'],
      notApplicable: () => (orientation === 'vertical' ? 'The profile is vertical.' : undefined),
      async run(context, adapter) {
        await start(context, adapter);
        const initial = initialOf(adapter);
        await place(context, adapter, initial);
        for (const key of ['ArrowDown', 'ArrowUp']) {
          await context.press(key);
          const { ok, observed } = await context.stillHolds(() => focusIsOn(initial.tab, nameOf(adapter, initial)));
          if (!context.record('tabs.cross-axis', { ok, observed: `after ${key}: ${observed}` })) return;
        }
      },
    },
    {
      id: 'activation',
      title: activation === 'automatic' ? 'activates a tab when it receives focus' : 'activates a tab only with Enter or Space',
      rules: ['tabs.auto-activation', 'tabs.manual-hold', 'tabs.enter-activates', 'tabs.space-activates'],
      notApplicable: (rule, adapter) => {
        if ((rule === 'tabs.auto-activation') !== (activation === 'automatic')) return `The profile uses ${activation} activation.`;
        return step(adapter) ? undefined : 'No two enabled tabs are neighbors.';
      },
      async run(context, adapter) {
        await start(context, adapter);
        const [from, to] = step(adapter) as readonly [TabEntry, TabEntry];
        const move = async () => {
          await place(context, adapter, from);
          context.require(await context.eventually(() => isActive(adapter, from)), 'The starting tab did not become active.');
          context.require(await pressExpecting(context, adapter, nextKey, to), 'The arrow key did not move focus to the next tab.');
        };
        if (activation === 'automatic') {
          await move();
          context.record('tabs.auto-activation', await context.eventually(() => isActive(adapter, to)));
          return;
        }
        for (const [key, rule] of [
          ['Enter', 'tabs.enter-activates'],
          [' ', 'tabs.space-activates'],
        ] as const) {
          await move();
          const held = await context.stillHolds(async () => {
            const origin = await isActive(adapter, from);
            const moved = await isSelected(adapter, to);
            return { ok: origin.ok && !moved, observed: `${origin.observed}; ${nameOf(adapter, to)} is ${moved ? '' : 'not '}selected` };
          });
          context.record('tabs.manual-hold', held);
          context.require(held, 'Moving focus already changed the active tab.');
          await context.press(key);
          context.record(rule, await context.eventually(() => isActive(adapter, to)));
        }
      },
    },
    {
      id: 'home-end',
      title: 'moves to the first and last tab with Home and End',
      rules: ['tabs.home', 'tabs.end'],
      notApplicable: (_rule, adapter) => (homeEnd ? tooFew(adapter) : 'The profile does not declare homeEnd.'),
      async run(context, adapter) {
        await start(context, adapter);
        const order = reachable(adapter);
        const first = order[0] as TabEntry;
        const last = order.at(-1) as TabEntry;
        await place(context, adapter, last);
        context.record('tabs.home', await pressExpecting(context, adapter, 'Home', first));
        await place(context, adapter, first);
        context.record('tabs.end', await pressExpecting(context, adapter, 'End', last));
      },
    },
    {
      id: 'disabled',
      title: 'handles disabled tabs as declared',
      rules: ['tabs.disabled'],
      notApplicable: (_rule, adapter) => (adapter.tabs.some((entry) => entry.disabled) ? tooFew(adapter) : 'The adapter does not mark any tab as disabled.'),
      async run(context, adapter) {
        await start(context, adapter);
        const { tabs } = adapter;
        for (const [index, disabled] of tabs.entries()) {
          if (!disabled.disabled) continue;
          // Walks to the disabled tab with the keyboard from the closest enabled tab before it.
          const rotated = [...tabs.slice(index), ...tabs.slice(0, index)];
          const distance = [...rotated].reverse().findIndex((entry) => !entry.disabled);
          const origin = rotated[rotated.length - 1 - distance] as TabEntry;
          await place(context, adapter, origin);
          const label = nameOf(adapter, disabled);
          const notActivated = async (after: string) => {
            const selected = await isSelected(adapter, disabled);
            return { ok: !selected, observed: `after ${after}: ${label} is ${selected ? '' : 'not '}selected` };
          };
          if (disabledTabs === 'skip') {
            const following = rotated.find((entry) => !entry.disabled) as TabEntry;
            if (!context.record('tabs.disabled', await pressExpecting(context, adapter, nextKey, following))) return;
            context.record('tabs.disabled', await context.stillHolds(() => notActivated(nextKey)));
            continue;
          }
          for (const entry of rotated.slice(rotated.length - distance).concat(disabled)) {
            if (!context.record('tabs.disabled', await pressExpecting(context, adapter, nextKey, entry))) return;
          }
          if (!context.record('tabs.disabled', await context.stillHolds(() => notActivated(nextKey)))) return;
          for (const key of ['Enter', ' ']) {
            await context.press(key);
            if (!context.record('tabs.disabled', await context.stillHolds(() => notActivated(key === ' ' ? 'Space' : key)))) return;
          }
        }
      },
    },
    deleteScenario('delete-next'),
    deleteScenario('delete-last'),
  ];
}

/** Defines the tabs contract for one component. */
export function defineTabsContract(options: TabsContractOptions): Contract<TabsAdapter> {
  const { profile } = options;
  if (profile.orientation === 'vertical' && profile.direction === 'rtl') throw new TypeError('direction only applies to horizontal tabs.');
  return defineContract('tabs', options, { ...profile }, scenarios(profile));
}
