import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { rules } from '../../src/index.js';

test('every rule has a defect that the detector tests expect it to report', () => {
  const specs = ['dialog', 'tabs'].map((name) => readFileSync(new URL(`../detector/${name}.spec.ts`, import.meta.url), 'utf8')).join('');
  expect(rules.filter((rule) => !specs.includes(`/${rule.id} fail'`)).map((rule) => rule.id)).toEqual([]);
});
