import type { Locator, Page } from '@playwright/test';
import { defineContract } from '../engine.js';
import type { ScenarioContext, ScenarioSpec } from '../engine.js';
import { AdapterError, UnsupportedError } from '../errors.js';
import { checkName, checkRole, currentFocus, focusRelativeTo, requireOne, requireTopFrame, visibility, watchForPageExit } from '../observe.js';
import type { Observation } from '../observe.js';
import type { RuleId } from '../rules.js';
import type { Contract, ContractOptions } from '../types.js';

export interface DialogProfile {
  /** `native`: a `<dialog>` opened with `showModal()`, checked through `:modal`. `custom`: anything else. */
  implementation: 'native' | 'custom';
  /**
   * What happens at the ends of the tab sequence. `wrap`: focus goes straight to the other end, as the APG describes.
   * `may-exit-to-browser`: focus may leave the page content before coming back, as with `showModal()` or an inert background.
   * Defaults to `may-exit-to-browser` for `native` and `wrap` for `custom`.
   */
  tabBoundary?: 'wrap' | 'may-exit-to-browser';
}

interface DialogLayer {
  /** The control that opens the dialog. It must be focusable, and it is the default return target. */
  trigger: Locator;
  /** The element with the dialog role. It must match exactly one element while the dialog is open. */
  dialog: Locator;
  /** Every tab stop inside the dialog, in order, as reviewed by a person. At least one. */
  tabStops: readonly Locator[];
  /** Where focus goes on opening. Omit to accept the dialog or anything inside it. */
  initialFocus?: Locator;
  /** Where focus goes after closing. Defaults to `trigger`. */
  returnFocus?: Locator;
  /** A keyboard-operable control that closes the dialog. */
  closeControl?: Locator;
  /**
   * Opens the dialog. Defaults to focusing `trigger` and pressing Enter.
   * It must only open the dialog: do not move focus or wait for the result here.
   */
  open?: () => Promise<void>;
}

export interface DialogAdapter extends DialogLayer {
  page: Page;
  /** Loads the component in its initial, closed state. Called once at the start of every scenario. */
  prepare: () => Promise<void>;
  /** Elements outside the dialog that must not receive the pointer while it is open. */
  background?: readonly Locator[];
  /** A dialog opened from inside this one. */
  nested?: DialogLayer;
}

export interface DialogContractOptions extends ContractOptions {
  profile: DialogProfile;
}

type Boundary = NonNullable<DialogProfile['tabBoundary']>;

const NESTED_RULES: readonly RuleId[] = ['dialog.nested.active-layer', 'dialog.nested.dismiss-topmost', 'dialog.nested.return-focus', 'dialog.nested.parent-recovery'];

async function isShown(layer: DialogLayer, label: string): Promise<Observation> {
  const state = await visibility(layer.dialog, label);
  return { ok: state === 'visible', observed: `${label} is ${state}` };
}

async function isClosed(layer: DialogLayer, label: string): Promise<Observation> {
  const state = await visibility(layer.dialog, label);
  return { ok: state !== 'visible', observed: `${label} is ${state}` };
}

async function focusIsInside(layer: DialogLayer, label: string): Promise<Observation> {
  const focus = await focusRelativeTo(layer.dialog, label);
  return { ok: focus.isInsideTarget, observed: `focus is on ${focus.description}` };
}

async function focusIsOn(target: Locator, label: string): Promise<Observation> {
  // The target can be missing, for example when it was removed. That is an observation, not a setup problem.
  if ((await target.count()) === 0) {
    const focus = await currentFocus(target.page());
    return { ok: false, observed: `${label} is not in the document; focus is on ${focus.description}` };
  }
  const focus = await focusRelativeTo(target, label);
  return { ok: focus.isTarget, observed: `focus is on ${focus.description}` };
}

/** Performs the opening action and waits for the result without touching focus. */
async function open(context: ScenarioContext, layer: DialogLayer, label: string): Promise<Observation> {
  if ((await visibility(layer.dialog, label)) === 'visible') throw new AdapterError('setup', `${label} is already visible before the opening action.`);
  if (layer.open) {
    await context.act(`open ${label} with the adapter's open()`, layer.open);
  } else {
    await requireOne(layer.trigger, `trigger of ${label}`);
    await requireTopFrame(layer.trigger, `trigger of ${label}`);
    await context.setupFocus(layer.trigger, `trigger of ${label}`);
    await context.press('Enter');
  }
  const shown = await context.eventually(() => isShown(layer, label));
  if (!shown.ok && (await layer.dialog.count()) === 0) {
    throw new AdapterError('observation', `After the opening action no element matches ${String(layer.dialog)}. Either the dialog did not open or the locator is wrong.`);
  }
  if (shown.ok) await requireTopFrame(layer.dialog, label);
  return shown;
}

async function start(context: ScenarioContext, adapter: DialogAdapter): Promise<Observation> {
  for (const layer of [adapter, adapter.nested]) {
    if (layer?.tabStops.length === 0) throw new AdapterError('configuration', 'tabStops must list at least one element.');
  }
  await context.setup('prepare the component', adapter.prepare);
  return open(context, adapter, 'the dialog');
}

async function startOpen(context: ScenarioContext, adapter: DialogAdapter): Promise<void> {
  context.require(await start(context, adapter), 'The dialog did not open.');
  // Lets a late initial focus land before setup moves focus elsewhere. Whether it lands is judged by the initial-focus scenario.
  await context.eventually(() => focusIsInside(adapter, 'the dialog'));
}

interface Walk {
  contained: Observation;
  sequence: Observation;
  /** Whether focus went past the end and was seen coming back. Without that, `contained` says nothing about the boundary. */
  crossed: Observation;
}

/** Extra presses allowed for focus to come back from the browser UI. Firefox and WebKit were observed to need two. */
const MAX_TRANSIT = 4;

/** Extra presses used to reach the boundary once the declared order turned out to be wrong, for example because tabStops omits a stop. */
const MAX_UNDECLARED = 20;

/**
 * Starts on one end of the tab sequence and presses Tab (or Shift+Tab) until focus has gone past the other end and come back.
 * That takes one press per stop when the declared order is right. When it is not, the order is reported once and the walk
 * goes on to the real boundary, because containment has to be judged there. `stops` is in the order the key should visit.
 */
async function walk(context: ScenarioContext, layer: DialogLayer, label: string, key: 'Tab' | 'Shift+Tab', stops: readonly Locator[], boundary: Boundary): Promise<Walk> {
  let sequence: Observation = { ok: true, observed: `${key} followed the declared order` };
  const first = stops[0] as Locator;
  const last = stops[stops.length - 1] as Locator;
  const mayExit = boundary === 'may-exit-to-browser';
  const notCrossed = (press: number): Observation => ({ ok: false, observed: `after press ${press} of ${key}, focus had not come back to the first declared stop` });
  await context.setupFocus(first, `the ${key === 'Tab' ? 'first' : 'last'} tab stop of ${label}`);

  const limit = stops.length + MAX_UNDECLARED;
  for (let press = 1; press <= limit; press += 1) {
    const expected = stops[press % stops.length] as Locator;
    const exit = await watchForPageExit(context.page);
    let reentered = false;
    let exited = false;
    const at = `after press ${press} of ${key}`;

    // Until the order is known to be wrong, wait for the expected stop. After that only containment matters.
    const arrived = async () => (sequence.ok ? focusIsOn(expected, 'the next tab stop') : focusIsInside(layer, label));
    const look = async () => {
      const focus = await focusRelativeTo(layer.dialog, label);
      const left = await exit.happened();
      return { focus, left, landed: await arrived() };
    };

    await context.press(key);
    if (mayExit && (press === stops.length || !sequence.ok)) {
      // Between the ends, engines may pass through the browser UI and the <dialog> element itself.
      // Once focus has left the page, the browser decides at which end it comes back, so either end is accepted.
      const observe = async () => {
        const { focus, left, landed } = await look();
        exited ||= left || focus.kind === 'document';
        const atAnEnd = landed.ok || (exited && ((await focusIsOn(last, 'the last stop')).ok || (await focusIsOn(first, 'the other end')).ok));
        return { atAnEnd, paused: focus.kind === 'document' || (focus.isTarget && !atAnEnd) };
      };
      let state = await observe();
      for (let extra = 0; extra <= MAX_TRANSIT; extra += 1) {
        await context.eventually(async () => {
          state = await observe();
          return { ok: state.atAnEnd || state.paused, observed: '' };
        });
        if (!state.paused || extra === MAX_TRANSIT) break;
        await context.press(key);
      }
      reentered = state.atAnEnd;
    } else if (stops.length === 1 && sequence.ok) {
      // The only stop is both start and target, so being on it proves nothing until the page has settled.
      await context.stillHolds(arrived);
    } else {
      await context.eventually(arrived);
    }

    const { focus, left, landed } = await look();
    await exit.dispose();
    if (focus.kind === 'frame') throw new UnsupportedError(`${key} moved focus into a frame (${focus.description}). Tab stops inside frames cannot be observed.`);
    // Focus can reach the browser UI before the declared last stop when a declared stop is not in the tab sequence.
    // Where that is allowed it is an order finding, and the next press shows whether focus comes back to the dialog.
    const early = mayExit && press < stops.length && focus.kind === 'document';
    if (!early) {
      if (focus.kind === 'document' || (left && !mayExit)) return { contained: { ok: false, observed: `${at}, focus left the page content` }, sequence, crossed: notCrossed(press) };
      if (!focus.isInsideTarget) return { contained: { ok: false, observed: `${at}, focus is on ${focus.description}` }, sequence, crossed: notCrossed(press) };
    }
    if (sequence.ok && !landed.ok && !reentered) sequence = { ok: false, observed: `${at}, focus is on ${focus.description} instead of ${String(expected)}` };

    if (press < stops.length && sequence.ok) continue;
    if ((sequence.ok && press === stops.length) || (exited && !early) || (await focusIsOn(first, 'the first declared stop')).ok) {
      return {
        contained: { ok: true, observed: `${key} through ${sequence.ok ? stops.length : 'the'} stops and past the end stayed inside ${label}` },
        sequence,
        crossed: { ok: true, observed: `${key} went past the end and came back` },
      };
    }
  }
  return { contained: { ok: true, observed: `${key} stayed inside ${label} for ${limit} presses` }, sequence, crossed: notCrossed(limit) };
}

const NOT_CROSSED = 'The end of the tab sequence was never crossed, so containment there was not observed.';

function tabScenario(direction: 'forward' | 'backward', boundary: Boundary): ScenarioSpec<DialogAdapter> {
  const key = direction === 'forward' ? 'Tab' : 'Shift+Tab';
  const rule = `dialog.tab-${direction}` as const;
  return {
    id: `tab-${direction}`,
    title: `${key} stays inside the dialog and follows the declared order`,
    rules: [rule, 'dialog.tab-sequence'],
    async run(context, adapter) {
      await startOpen(context, adapter);
      const stops = direction === 'forward' ? adapter.tabStops : [...adapter.tabStops].reverse();
      const { contained, sequence, crossed } = await walk(context, adapter, 'the dialog', key, stops, boundary);
      context.record(rule, contained);
      if (!sequence.ok) context.record('dialog.tab-sequence', sequence);
      context.require(contained, 'Focus left the dialog.');
      if (!crossed.ok) context.block(rule, `${NOT_CROSSED} Observed: ${crossed.observed}.`);
      context.record('dialog.tab-sequence', sequence);
    },
  };
}

async function modality(adapter: DialogAdapter, implementation: DialogProfile['implementation']): Promise<Observation> {
  const state = await adapter.dialog.evaluate((element) => ({ native: element.matches(':modal'), aria: element.getAttribute('aria-modal') === 'true' }));
  if (state.native) return { ok: true, observed: 'the dialog matches :modal' };
  if (implementation === 'native') return { ok: false, observed: 'the dialog is open but does not match :modal, so showModal() was not used' };
  if (state.aria) return { ok: true, observed: 'the dialog has aria-modal="true"' };
  const outside = [adapter.trigger, ...(adapter.background ?? [])];
  const exposed: string[] = [];
  let inspected = 0;
  for (const element of outside) {
    // A role-based locator stops matching once its element is aria-hidden, so no match proves nothing either way.
    if ((await element.count()) === 0) continue;
    inspected += 1;
    const hidden = await element.evaluate((node) => {
      for (let current: Node | null = node; current; current = (current as Element).assignedSlot ?? current.parentNode ?? (current instanceof ShadowRoot ? current.host : null)) {
        if (current instanceof HTMLElement && (current.inert || current.getAttribute('aria-hidden') === 'true')) return true;
      }
      return false;
    });
    if (!hidden) exposed.push(String(element));
  }
  if (!inspected) return { ok: false, observed: 'no :modal and no aria-modal="true"; no background element could be inspected. Declare background with locators that do not depend on roles' };
  return exposed.length
    ? { ok: false, observed: `no :modal, no aria-modal="true", and these background elements are neither inert nor aria-hidden: ${exposed.join(', ')}` }
    : { ok: true, observed: 'every declared background element is inert or aria-hidden' };
}

async function pointerIsBlocked(target: Locator): Promise<Observation> {
  await requireOne(target, 'background element');
  const hit = await target.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (!box.width || !box.height || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'offscreen';
    const root = element.getRootNode() as Document | ShadowRoot;
    const top = root.elementFromPoint(x, y);
    return top && element.contains(top) ? 'reached' : 'blocked';
  });
  if (hit === 'offscreen') throw new AdapterError('observation', `Background element ${String(target)} has no visible center inside the viewport.`);
  return { ok: hit === 'blocked', observed: `the pointer ${hit === 'blocked' ? 'does not reach' : 'reaches'} ${String(target)}` };
}

function dismissScenario(id: 'escape' | 'close-control', title: string): ScenarioSpec<DialogAdapter> {
  const rule = `dialog.${id}` as const;
  return {
    id,
    title,
    rules: [rule, 'dialog.return-focus'],
    primary: rule,
    notApplicable: (candidate, adapter) => (candidate === 'dialog.close-control' && !adapter.closeControl ? 'The adapter does not declare closeControl.' : undefined),
    async run(context, adapter) {
      await startOpen(context, adapter);
      if (id === 'escape') {
        context.require(await context.eventually(() => focusIsInside(adapter, 'the dialog')), 'Escape is only meaningful with focus inside the dialog.');
        await context.press('Escape');
      } else {
        await context.setupFocus(adapter.closeControl as Locator, 'the close control');
        await context.press('Enter');
      }
      const closed = await context.eventually(() => isClosed(adapter, 'the dialog'));
      context.record(rule, closed);
      context.require(closed, 'The dialog did not close.');
      context.record('dialog.return-focus', await context.eventually(() => focusIsOn(adapter.returnFocus ?? adapter.trigger, 'the return target')));
    },
  };
}

function nestedScenario(boundary: Boundary): ScenarioSpec<DialogAdapter> {
  return {
    id: 'nested',
    title: 'a nested dialog is the active layer and hands focus back',
    rules: NESTED_RULES,
    primary: 'dialog.nested.active-layer',
    notApplicable: (_rule, adapter) => (adapter.nested ? undefined : 'The adapter does not declare a nested dialog.'),
    async run(context, adapter) {
      const nested = adapter.nested as DialogLayer;
      const parentStops = adapter.tabStops;
      await startOpen(context, adapter);
      const opened = await open(context, nested, 'the nested dialog');
      if (!opened.ok) context.record('dialog.nested.active-layer', opened);
      context.require(opened, 'The nested dialog did not open.');

      const target = nested.initialFocus;
      const entered = await context.eventually(() => (target ? focusIsOn(target, 'the initial target') : focusIsInside(nested, 'the nested dialog')));
      context.record('dialog.nested.active-layer', entered);
      context.require(entered, 'Focus did not move into the nested dialog.');
      for (const key of ['Tab', 'Shift+Tab'] as const) {
        const stops = key === 'Tab' ? nested.tabStops : [...nested.tabStops].reverse();
        const { contained, crossed } = await walk(context, nested, 'the nested dialog', key, stops, boundary);
        context.record('dialog.nested.active-layer', contained);
        context.require(contained, 'Focus left the nested dialog.');
        if (!crossed.ok) context.block('dialog.nested.active-layer', `${NOT_CROSSED} Observed: ${crossed.observed}.`);
        context.require(crossed, NOT_CROSSED);
      }

      if (context.excluded.has('dialog.escape')) {
        if (!nested.closeControl) throw new AdapterError('configuration', 'dialog.escape is excluded, so nested.closeControl is needed to dismiss the nested dialog.');
        await context.setupFocus(nested.closeControl, 'the nested close control');
        await context.press('Enter');
      } else {
        await context.press('Escape');
      }
      const dismissed = await context.eventually(async () => {
        const closed = await isClosed(nested, 'the nested dialog');
        const parent = await isShown(adapter, 'the parent dialog');
        return { ok: closed.ok && parent.ok, observed: `${closed.observed} and ${parent.observed}` };
      });
      context.record('dialog.nested.dismiss-topmost', dismissed);
      context.require(dismissed, 'Dismissal did not close only the nested dialog.');
      context.record('dialog.nested.return-focus', await context.eventually(() => focusIsOn(nested.returnFocus ?? nested.trigger, 'the nested return target')));

      for (const key of ['Tab', 'Shift+Tab'] as const) {
        const stops = key === 'Tab' ? parentStops : [...parentStops].reverse();
        const { contained, crossed } = await walk(context, adapter, 'the parent dialog', key, stops, boundary);
        if (!context.record('dialog.nested.parent-recovery', contained)) return;
        if (!crossed.ok) {
          context.block('dialog.nested.parent-recovery', `${NOT_CROSSED} Observed: ${crossed.observed}.`);
          return;
        }
      }
    },
  };
}

function scenarios(profile: DialogProfile): ScenarioSpec<DialogAdapter>[] {
  const boundary = profile.tabBoundary ?? (profile.implementation === 'native' ? 'may-exit-to-browser' : 'wrap');
  return [
    {
      id: 'opening',
      title: 'opens as an identified modal dialog',
      rules: ['dialog.open', 'dialog.role', 'dialog.name', 'dialog.modal', 'dialog.background-blocked'],
      notApplicable: (rule, adapter) => (rule === 'dialog.background-blocked' && !adapter.background?.length ? 'The adapter does not declare background elements.' : undefined),
      async run(context, adapter) {
        const opened = await start(context, adapter);
        context.record('dialog.open', opened);
        context.require(opened, 'The dialog did not open.');
        if (context.applies('dialog.role')) context.record('dialog.role', await checkRole(adapter.dialog, 'the dialog', ['dialog', 'alertdialog'], context.timeout));
        if (context.applies('dialog.name')) context.record('dialog.name', await checkName(adapter.dialog, 'the dialog', context.timeout));
        if (context.applies('dialog.modal')) context.record('dialog.modal', await context.eventually(() => modality(adapter, profile.implementation)));
        if (context.applies('dialog.background-blocked')) {
          for (const target of adapter.background ?? []) context.record('dialog.background-blocked', await context.eventually(() => pointerIsBlocked(target)));
        }
      },
    },
    {
      id: 'initial-focus',
      title: 'moves focus into the dialog',
      rules: ['dialog.initial-focus'],
      async run(context, adapter) {
        context.require(await start(context, adapter), 'The dialog did not open.');
        const target = adapter.initialFocus;
        context.record('dialog.initial-focus', await context.eventually(() => (target ? focusIsOn(target, 'the initial target') : focusIsInside(adapter, 'the dialog'))));
      },
    },
    tabScenario('forward', boundary),
    tabScenario('backward', boundary),
    dismissScenario('escape', 'closes with Escape and returns focus'),
    dismissScenario('close-control', 'closes with its close control and returns focus'),
    nestedScenario(boundary),
  ];
}

/** Defines the modal dialog contract for one component. */
export function defineDialogContract(options: DialogContractOptions): Contract<DialogAdapter> {
  const { profile } = options;
  return defineContract('dialog', options, { ...profile }, scenarios(profile));
}
