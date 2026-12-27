import type { Page } from '@playwright/test';
import type { DialogAdapter, TabsAdapter } from '../../src/index.js';

export function customDialog(page: Page, query = '', overrides: Partial<DialogAdapter> = {}): DialogAdapter {
  return {
    page,
    prepare: async () => {
      await page.goto(`/fixtures/dialog.html?${query}`);
    },
    trigger: page.locator('#open'),
    dialog: page.locator('#profile'),
    tabStops: [page.locator('#profile-name'), page.locator('#profile-nested'), page.locator('#profile-close')],
    closeControl: page.locator('#profile-close'),
    background: [page.locator('#background-action')],
    nested: {
      trigger: page.locator('#profile-nested'),
      dialog: page.locator('#confirm'),
      tabStops: [page.locator('#confirm-name'), page.locator('#confirm-close')],
    },
    ...overrides,
  };
}

export function nativeDialog(page: Page, query = '', overrides: Partial<DialogAdapter> = {}): DialogAdapter {
  return {
    page,
    prepare: async () => {
      await page.goto(`/examples/native/index.html?${query}`);
    },
    trigger: page.getByRole('button', { name: 'Delete project' }),
    dialog: page.getByRole('dialog', { name: 'Delete project?' }),
    initialFocus: page.getByRole('button', { name: 'Cancel' }),
    tabStops: [page.getByRole('button', { name: 'Cancel' }), page.getByRole('button', { name: 'View details' })],
    closeControl: page.getByRole('button', { name: 'Cancel' }),
    background: [page.locator('#other')],
    nested: {
      trigger: page.getByRole('button', { name: 'View details' }),
      dialog: page.getByRole('dialog', { name: 'Project details' }),
      tabStops: [page.getByRole('button', { name: 'Close details' })],
    },
    ...overrides,
  };
}

export function tabs(page: Page, query = '', overrides: Partial<TabsAdapter> = {}): TabsAdapter {
  return {
    page,
    prepare: async () => {
      await page.goto(`/fixtures/tabs.html?${query}`);
    },
    tablist: page.locator('#root > div').first(),
    before: page.locator('#before'),
    tabs: ['overview', 'billing', 'members'].map((id) => ({ tab: page.locator(`#tab-${id}`), panel: page.locator(`#panel-${id}`) })),
    ...overrides,
  };
}
