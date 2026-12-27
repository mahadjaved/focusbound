// Packs the library, installs the tarball in a project outside this repository, and compiles and runs that project.
// Usage: node scripts/verify-package.mjs [--playwright <version>]
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { devDependencies, exports: exportMap } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const flag = process.argv.indexOf('--playwright');
const playwright = flag > 0 ? process.argv[flag + 1] : devDependencies['@playwright/test'];

const run = (command, args, cwd, options = {}) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });
const assert = (condition, message) => {
  if (!condition) throw new Error(`Package check failed: ${message}`);
};

const quickstart = readFileSync(join(root, 'consumer/tests/quickstart.spec.ts'), 'utf8').trim();
assert(readFileSync(join(root, 'README.md'), 'utf8').includes(quickstart), 'the README quickstart differs from consumer/tests/quickstart.spec.ts');

const directory = mkdtempSync(join(tmpdir(), 'a11y-behavior-consumer-'));
try {
  const [packed] = JSON.parse(run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', directory], root));
  const files = packed.files.map((file) => file.path);
  const unexpected = files.filter((file) => !/^(dist\/.+\.(js|d\.ts)|docs\/.+\.md|package\.json|README\.md|CHANGELOG\.md|LICENSE)$/.test(file));
  assert(!unexpected.length, `unexpected files: ${unexpected.join(', ')}`);
  for (const entry of Object.values(exportMap)) {
    for (const target of typeof entry === 'string' ? [entry] : Object.values(entry)) assert(files.includes(target.slice(2)), `${target} is exported but not packed`);
  }
  console.log(`${packed.filename}: ${files.length} files, ${packed.size} bytes`);

  cpSync(join(root, 'consumer'), directory, { recursive: true });
  const install = [join(directory, packed.filename), `@playwright/test@${playwright}`, `typescript@${devDependencies.typescript}`, `@types/node@${devDependencies['@types/node']}`];
  run('npm', ['install', '--no-audit', '--no-fund', '--save-dev', ...install], directory);

  const tree = JSON.parse(run('npm', ['ls', 'playwright-core', '--all', '--json'], directory));
  const versions = new Set();
  const collect = (node) => {
    for (const [name, child] of Object.entries(node.dependencies ?? {})) {
      if (name === 'playwright-core') versions.add(child.version);
      collect(child);
    }
  };
  collect(tree);
  assert(versions.size === 1, `expected one Playwright runtime, found ${[...versions].join(', ')}`);

  let deepImport = 'resolved';
  try {
    run(process.execPath, ['--input-type=module', '-e', "await import('a11y-behavior/dist/engine.js')"], directory, { stdio: 'pipe' });
  } catch (error) {
    deepImport = String(error.stderr);
  }
  assert(deepImport.includes('ERR_PACKAGE_PATH_NOT_EXPORTED'), 'internal modules can be imported');

  run('npx', ['tsc', '-p', 'tsconfig.json'], directory, { stdio: 'inherit' });
  console.log('consumer compiles');
  run('npx', ['playwright', 'test'], directory, { stdio: 'inherit' });
  console.log(`package verified with @playwright/test ${playwright}`);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
