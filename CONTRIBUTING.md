# Contributing

## Setup

```sh
npm ci
npx playwright install --with-deps
```

| Command | What it runs |
| --- | --- |
| `npm run lint`, `npm run typecheck` | ESLint, TypeScript |
| `npm run test:unit` | Aggregation, applicability, serialization |
| `npm run test:chromium` | Detector and integration tests in Chromium |
| `npm run test:browser` | The same in Chromium, Firefox and WebKit |
| `npm run test:cli` | Exit codes, skips and the reporter, through a child Playwright run |
| `npm run test:package` | Packs the library and runs it from a project outside the repository |
| `npm run check` | All of the above |

If you cannot download browsers, the matching `mcr.microsoft.com/playwright` image has all three.

## Add a rule

1. **Source.** Add the rule to `src/rules.ts` with its source, section, applicability and supported variations. Use `normative` only when a specification asks it of authors with MUST or SHOULD in a normative section, and quote that keyword in the section. An APG page is never normative. If no source covers it, use `library-policy` or `application-specific` and say so.
2. **Fixtures.** In `fixtures/`, make sure a conforming case exists. Add a `defect` that breaks only this behavior, and a `variant` for each legitimate alternative. Fixtures must not import anything from `src/`.
3. **Tests first.** In `tests/detector/`, list the exact findings the defect should produce. The tests compare the complete set, so extra findings fail too. Watch the test fail.
4. **Implement** the check in `src/contracts/`. Observe before doing anything that could correct the outcome. Use `context.setup` for reaching a state and `context.press` for the behavior under test. Never dispatch synthetic events or change the component's attributes.
5. **Regenerate** `docs/rules.md` with `npm run docs:rules`, and include the failure message in your pull request.

Rule ids are stable. If the meaning changes, add a new id.

## Add a regression case

For a false positive, add a `variant` that reproduces the component and expect no findings. For a missed defect, add a `defect` and expect the rule. Fix the library after the test fails.

## Add a contract or an example

A contract is a module in `src/contracts/` that exports a `define…Contract` function built on `defineContract`. There is no plugin API. An example lives in `examples/`, uses the real package from npm as a development dependency, and has a spec in `tests/integration/`.

## Release check

1. `npm run check` on a clean checkout.
2. Update `CHANGELOG.md`, the version and `docs/compatibility.md`.
3. `npm pack --dry-run` and read the file list.
4. Publishing is a separate decision for the maintainer.
