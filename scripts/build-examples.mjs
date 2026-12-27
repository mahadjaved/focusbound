// Bundles the Radix example from its installed packages.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../examples/radix/', import.meta.url));
await build({
  entryPoints: [`${dir}app.tsx`],
  outfile: `${dir}build/app.js`,
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});
