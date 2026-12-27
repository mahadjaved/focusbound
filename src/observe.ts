import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { AdapterError, UnsupportedError } from './errors.js';

/** What currently has focus, relative to one element. Read-only. */
export interface FocusState {
  /** `document`: no page element has focus (body, or the browser UI). `frame`: focus is inside an iframe the library cannot see into. */
  kind: 'element' | 'document' | 'frame';
  description: string;
  isTarget: boolean;
  isInsideTarget: boolean;
}

/** Resolves a locator to exactly one element, or explains why it cannot. */
export async function requireOne(locator: Locator, label: string): Promise<void> {
  const count = await locator.count();
  if (count === 0) throw new AdapterError('observation', `${label}: no element matches ${String(locator)}.`);
  if (count > 1) throw new AdapterError('observation', `${label}: ${String(locator)} matches ${count} elements; it must match exactly one.`);
}

/**
 * Runs in the page. An element with an empty box still shows its content when a descendant is painted,
 * for example a dialog whose only child is fixed-position. Playwright calls such an element hidden.
 * Content clipped by an empty box stays hidden, as in a panel collapsed to no height.
 */
function showsDescendant(elements: Element[]): boolean {
  const isEmpty = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return width === 0 || height === 0;
  };
  const pending = elements.map((element) => ({ element, clipped: false }));
  for (let entry = pending.pop(); entry; entry = pending.pop()) {
    const { element } = entry;
    const clipped = entry.clipped || (isEmpty(element) && getComputedStyle(element).overflow !== 'visible');
    const assigned = element instanceof HTMLSlotElement ? element.assignedElements() : [];
    for (const child of assigned.length ? assigned : (element.shadowRoot ?? element).children) {
      const escapes = !clipped || getComputedStyle(child).position === 'fixed';
      if (escapes && !isEmpty(child) && child.checkVisibility({ visibilityProperty: true })) return true;
      pending.push({ element: child, clipped: !escapes });
    }
  }
  return false;
}

export async function visibility(locator: Locator, label: string): Promise<'visible' | 'hidden' | 'absent'> {
  const count = await locator.count();
  if (count === 0) return 'absent';
  if (count > 1) await requireOne(locator, label);
  if (await locator.isVisible()) return 'visible';
  // evaluateAll does not wait, so an element removed since count() is simply not visible.
  return (await locator.evaluateAll(showsDescendant)) ? 'visible' : 'hidden';
}

export async function requireTopFrame(locator: Locator, label: string): Promise<void> {
  if (await locator.evaluate((element) => element.ownerDocument.defaultView !== window.top)) {
    throw new UnsupportedError(`${label} is inside a frame. Open the framed document directly instead.`);
  }
}

/** Runs in the page, so it must stay self-contained. With no element it only describes the focus. */
function inspectFocus(target: Element | null): FocusState {
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  if (!active || active === document.body || active === document.documentElement) {
    return { kind: 'document', description: 'no page element (document or browser UI)', isTarget: false, isInsideTarget: false };
  }
  // Walks the flat tree, so slotted content counts as inside the element that renders it.
  let inside = false;
  for (let node: Node | null = active; node && !inside; ) {
    inside = node === target;
    node = (node as Element).assignedSlot ?? node.parentNode ?? (node instanceof ShadowRoot ? node.host : null);
  }
  const role = active.getAttribute('role');
  const isControl = /^(A|BUTTON|H[1-6]|SUMMARY)$/.test(active.tagName) || role === 'tab' || role === 'button';
  const text = (active.getAttribute('aria-label') ?? (isControl ? (active.textContent ?? '') : '')).replace(/\s+/g, ' ').trim().slice(0, 40);
  const description = [active.tagName.toLowerCase(), active.id && `#${active.id}`, role && `[role=${role}]`, text && ` "${text}"`].filter(Boolean).join('');
  return { kind: /^I?FRAME$/.test(active.tagName) ? 'frame' : 'element', description, isTarget: active === target, isInsideTarget: inside };
}

export async function focusRelativeTo(locator: Locator, label: string): Promise<FocusState> {
  await requireOne(locator, label);
  return locator.evaluate(inspectFocus);
}

export function currentFocus(page: Page): Promise<FocusState> {
  return page.evaluate(inspectFocus, null);
}

/**
 * Waits for two animation frames, so work queued by the last event can take effect.
 * The bound covers pages whose clock is mocked or whose frames are throttled.
 */
export async function settle(page: Page): Promise<void> {
  const frames = page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  let timer: NodeJS.Timeout | undefined;
  const bound = new Promise<void>((resolve) => (timer = setTimeout(resolve, 250)));
  try {
    await Promise.race([frames, bound]);
  } finally {
    clearTimeout(timer);
    frames.catch(() => undefined);
  }
}

/**
 * Notices when focus leaves the page for the browser UI, by listening for blur on the window.
 * document.activeElement is not enough: Firefox can hand focus straight back to the element that had it.
 */
export async function watchForPageExit(page: Page): Promise<{ happened: () => Promise<boolean>; dispose: () => Promise<void> }> {
  const handle = await page.evaluateHandle(() => {
    const controller = new AbortController();
    const state = { left: false, stop: () => controller.abort() };
    window.addEventListener('blur', (event) => (state.left ||= event.target === window), { capture: true, signal: controller.signal });
    return state;
  });
  return {
    happened: () => handle.evaluate((state) => state.left),
    dispose: async () => {
      await handle.evaluate((state) => state.stop());
      await handle.dispose();
    },
  };
}

export interface Observation {
  ok: boolean;
  observed: string;
}

/**
 * Observes until the condition holds and still holds after the page settles, or the timeout passes.
 * Returns the last observation either way.
 */
export async function eventually(page: Page, timeout: number, observe: () => Promise<Observation>): Promise<Observation> {
  const deadline = Date.now() + timeout;
  for (;;) {
    let last = await observe();
    if (last.ok) {
      await settle(page);
      last = await observe();
      if (last.ok) return last;
    }
    if (Date.now() >= deadline) return last;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function actualOf(error: unknown): string | undefined {
  const result = (error as { matcherResult?: { actual?: unknown } } | null)?.matcherResult;
  return result && typeof result.actual === 'string' ? result.actual : undefined;
}

/** Computed role, using Playwright's own role computation. */
export async function checkRole(locator: Locator, label: string, roles: readonly Parameters<ReturnType<typeof expect<Locator>>['toHaveRole']>[0][], timeout: number): Promise<Observation> {
  await requireOne(locator, label);
  let actual: string | undefined;
  for (const role of roles) {
    try {
      await expect(locator).toHaveRole(role, { timeout: Math.max(1, timeout / roles.length) });
      return { ok: true, observed: `${label} has role ${role}` };
    } catch (error) {
      actual = actualOf(error);
      if (actual === undefined) throw error;
    }
  }
  return { ok: false, observed: `${label} has role ${actual || '(none)'}` };
}

/** Computed accessible name, using Playwright's own name computation. */
export async function checkName(locator: Locator, label: string, timeout: number): Promise<Observation> {
  await requireOne(locator, label);
  try {
    await expect(locator).toHaveAccessibleName(/\S/, { timeout });
    return { ok: true, observed: `${label} has an accessible name` };
  } catch (error) {
    if (actualOf(error) === undefined) throw error;
    return { ok: false, observed: `${label} has an empty accessible name` };
  }
}
