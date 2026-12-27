// Writes docs/rules.md from the built rule catalog. With --check, fails when the file is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { rules } from '../dist/index.js';

const path = new URL('../docs/rules.md', import.meta.url);
const escape = (text) => text.replaceAll('|', '\\|').replaceAll('<', '&lt;');
const lines = [
  '# Rule catalog',
  '',
  'Generated from `src/rules.ts` by `npm run docs:rules`. Do not edit.',
  '',
  'Categories: `normative` restates a requirement or recommendation for authors in a specification. `apg-guidance` is informative. `profile-option` is optional behavior your profile selected. `application-specific` comes from your adapter. `library-policy` is a choice made by this library.',
];
for (const contract of ['dialog', 'tabs']) {
  lines.push('', `## ${contract === 'dialog' ? 'Modal dialog' : 'Tabs'}`);
  for (const rule of rules.filter((candidate) => candidate.contract === contract)) {
    lines.push(
      '',
      `### ${rule.id}`,
      '',
      `${rule.title}. ${escape(rule.expected)}`,
      '',
      `- Applies: ${escape(rule.applicability)}`,
      `- Prerequisites: ${escape(rule.prerequisites)}`,
      `- Accepted variations: ${escape(rule.variations)}`,
      `- Source: \`${rule.source.category}\`, [${rule.source.title}](${rule.source.url}), ${escape(rule.source.section)}`,
    );
  }
}
const text = `${lines.join('\n')}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== text) {
    console.error('docs/rules.md is out of date. Run npm run docs:rules.');
    process.exit(1);
  }
} else {
  writeFileSync(path, text);
}
