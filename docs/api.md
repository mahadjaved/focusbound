# Adapter and API reference

## Defining a contract

`defineDialogContract(options)` and `defineTabsContract(options)` return `{ kind, component, scenarios }`.

| Option | Default | Meaning |
| --- | --- | --- |
| `component` | required | Stable identifier used in titles and reports. |
| `profile` | required | Which supported behavior the component implements. See below. |
| `exclude` | none | `{ rule, reason }[]`. The rule is not evaluated, and it stays in the report with your reason. |
| `timeout` | `2000` | Upper bound in milliseconds for each awaited expectation. |
| `screenshotOnFailure` | `false` | Attach a screenshot when a scenario does not pass. |

An unknown rule, an empty reason, or exclusions that remove every rule throw while your test file loads.

Each scenario has an `id`, a `title`, its `rules`, and two methods:

- `run(testInfo, adapter)` is for tests. It attaches the report, throws `BehaviorContractError` unless every applicable rule passed, and skips the test when none applies.
- `evaluate(adapter)` returns the report and does not throw for findings. Use it for your own processing.

Run each scenario in its own test, so it gets a fresh page.

## Adapter responsibilities

The adapter says where things are and how to reach the starting state. It must not help the component.

- `prepare` loads the component in its initial state. It runs once at the start of every scenario.
- `open` only triggers opening. Do not move focus, wait, or patch attributes in it, because that would hide the defect the contract looks for. The library cannot detect a callback that does this, so review callbacks like test code.
- Every locator must match exactly one element when it is used. An ambiguous locator is reported as `error`.

## Dialog

Profile:

| Field | Values | Meaning |
| --- | --- | --- |
| `implementation` | `native`, `custom` | `native` requires the element to match `:modal`. |
| `tabBoundary` | `wrap`, `may-exit-to-browser` | What happens past the last tab stop. Defaults to `may-exit-to-browser` for `native` and `wrap` for `custom`. Choose `may-exit-to-browser` for a custom dialog that relies on an inert background instead of a focus trap. |

Adapter:

| Field | Required | Meaning |
| --- | --- | --- |
| `page`, `prepare` | yes | |
| `trigger` | yes | Focusable control that opens the dialog, and the default return target. |
| `dialog` | yes | The element with the dialog role. Portals need nothing special. |
| `tabStops` | yes | Every tab stop inside the dialog, in the order you reviewed. The library does not guess what is tabbable. |
| `initialFocus` | no | Exact target on opening. Without it, the dialog or anything inside it is accepted. |
| `returnFocus` | no | Target after closing. Default `trigger`. |
| `closeControl` | no | Enables `dialog.close-control`. |
| `open` | no | Replaces focusing the trigger and pressing Enter. |
| `background` | no | Outside elements that must not receive the pointer. Enables `dialog.background-blocked`. Use locators that do not depend on roles, because a role locator stops matching an `aria-hidden` element. |
| `nested` | no | A second layer with the same fields from `trigger` to `open`. Enables the nested scenario. |

## Tabs

Profile:

| Field | Default | Meaning |
| --- | --- | --- |
| `activation` | required | `automatic` or `manual`. |
| `orientation` | `horizontal` | `vertical` uses ArrowUp and ArrowDown. |
| `direction` | `ltr` | `rtl` makes ArrowLeft the next key. The APG does not define this, so findings are labeled `library-policy`. |
| `homeEnd` | `false` | Home and End are optional in the APG and only checked when declared. |
| `deletion` | `false` | Same for Delete. |
| `disabledTabs` | none | `skip` or `focusable`. Required when a tab is marked `disabled`. |

Adapter:

| Field | Required | Meaning |
| --- | --- | --- |
| `page`, `prepare` | yes | |
| `tablist` | yes | |
| `before` | yes | The focusable element right before the tab list. |
| `tabs` | yes | `{ tab, panel, exit?, disabled? }[]` in DOM order. `exit` is where Tab goes from that tab, by default its panel. With deletion, do not locate tabs by position. Tabs that share one panel element use the same `panel` locator. |
| `initial` | no | Index of the initially active tab. Default 0. |

## Outcomes

| Outcome | Meaning | Playwright result of `run` |
| --- | --- | --- |
| `pass` | The assertion ran and held. | passed |
| `fail` | The behavior was observed to violate the contract. | failed |
| `unsupported` | The library cannot measure this here. | failed |
| `blocked` | An earlier prerequisite did not hold, so the rule was not evaluated. | failed |
| `error` | Setup, adapter or infrastructure failure. Not evidence about the component. | failed |
| `not-applicable` | Ruled out by the profile, an undeclared capability or `exclude`. | skipped when it covers the whole scenario |

The most severe finding decides the outcome of a scenario, in the order error, fail, unsupported, blocked, pass, not-applicable. In a finding, `applicability.status` tells `profile` from `excluded`.

If a dialog locator matches nothing after the opening action, the outcome is `error`: a dialog that never mounted and a wrong locator look the same.

`dialog.tab-forward`, `dialog.tab-backward` and the nested rules are `blocked` when focus stays inside but never comes back to the first declared stop, for example because Tab is dead on one control. Nothing was observed past the end, so they do not pass.

## Report format

`ScenarioReport` is versioned with `schemaVersion`. Everything that differs between two identical runs is under `volatile`; the rest can be compared directly, although observed text can differ between browsers. Element descriptions contain the tag, id, role and up to 40 characters of a label. Input values are never read.

`aggregateReports(reports)` combines reports into one of four verdicts, and `renderMarkdown(aggregate)` renders the result with values escaped.

| Verdict | Meaning | Reporter |
| --- | --- | --- |
| `verified` | Something passed, nothing went wrong, every planned scenario reported. | |
| `incomplete` | As above, but some planned scenarios never reported, for example with `--grep`. | fails with `requireComplete: true` |
| `not-verified` | No applicable rule was evaluated. | fails unless `allowEmpty: true` |
| `failed` | At least one fail, error, unsupported or blocked. | fails |

With retries, the reporter keeps the last attempt and says how many scenarios needed one.

If you use `test.fail()` for a known gap, Playwright passes the test but the reporter still fails the run. Use `exclude` with a reason instead.
