// Original tabs implementation. Faults are injected only through ?defect=.
const query = new URLSearchParams(location.search);
const defect = query.get('defect');
const variant = query.get('variant');
const activation = query.get('activation') ?? 'automatic';
const orientation = query.get('orientation') ?? 'horizontal';
const rtl = query.get('dir') === 'rtl';
const homeEnd = query.has('homeEnd');
const deletion = query.has('deletion');
const disabledMode = query.get('disabled'); // 'skip' | 'focusable'
const disabledLabel = query.get('disabledTab') ?? 'Billing';

const root = document.getElementById('root');
if (rtl) root.dir = 'rtl';
let items = ['Overview', 'Billing', 'Members'].map((label) => ({ label, id: label.toLowerCase(), disabled: Boolean(disabledMode) && label === disabledLabel }));
let selected = items[0].id;

const list = document.createElement('div');
list.id = 'list';
if (defect !== 'no-tablist-role') list.setAttribute('role', 'tablist');
if (defect !== 'no-tablist-name') list.setAttribute('aria-label', 'Account sections');
if (orientation === 'vertical' && defect !== 'no-orientation') list.setAttribute('aria-orientation', 'vertical');
// variant=slotted: the tab list lives in a shadow root and the tabs are slotted into it from the light DOM.
if (variant === 'slotted') {
  root.attachShadow({ mode: 'open' }).append(list, document.createElement('slot'));
  list.append(Object.assign(document.createElement('slot'), { name: 'tab' }));
} else {
  root.append(list);
}

for (const item of items) {
  item.tab = document.createElement('div');
  item.tab.id = `tab-${item.id}`;
  item.tab.setAttribute('role', 'tab');
  item.tab.textContent = defect === 'no-tab-name' ? '' : item.label;
  if (item.disabled) item.tab.setAttribute('aria-disabled', 'true');
  item.panel = variant === 'shared-panel' && items[0].panel ? items[0].panel : document.createElement('div');
  item.panel.id = `panel-${item.id}`;
  if (defect !== 'no-panel-role') item.panel.setAttribute('role', 'tabpanel');
  item.panel.innerHTML = variant === 'focusable-content' ? `<button>${item.label} action</button>` : `<p>${item.label} content</p>`;
  if (variant !== 'focusable-content') item.panel.tabIndex = 0;
  if (variant === 'reflected-association') {
    item.tab.ariaControlsElements = [item.panel];
  } else if (variant === 'panel-named-by-heading') {
    item.tab.setAttribute('aria-controls', item.panel.id);
    item.panel.innerHTML = `<h2 id="heading-${item.id}">${item.label} details</h2>`;
    item.panel.setAttribute('aria-labelledby', `heading-${item.id}`);
  } else if (defect !== 'no-association') {
    if (variant !== 'labelledby-only') item.tab.setAttribute('aria-controls', item.panel.id);
    if (variant !== 'controls-only') item.panel.setAttribute('aria-labelledby', item.tab.id);
  }
  item.tab.addEventListener('click', () => {
    if (item.disabled) return;
    select(item);
    item.tab.focus();
  });
  item.tab.addEventListener('keydown', (event) => onKey(event, item));
  if (variant === 'slotted') {
    item.tab.slot = 'tab';
    root.append(item.tab);
  } else if (defect === 'tab-outside-list' && item === items.at(-1)) {
    list.after(item.tab);
  } else {
    list.append(item.tab);
  }
  if (variant !== 'unmounted-panels') root.append(item.panel);
}
if (defect === 'crossed-controls') {
  items[0].tab.setAttribute('aria-controls', items[1].panel.id);
}

function render() {
  for (const item of items) {
    const active = item.id === selected;
    if (defect !== 'stale-selected' || !list.dataset.ready) item.tab.setAttribute('aria-selected', String(active));
    if (defect === 'enters-first-tab') item.tab.tabIndex = item === items[0] ? 0 : -1;
    else item.tab.tabIndex = active || defect === 'all-tabs-tabbable' ? 0 : -1;
    if (defect === 'stale-panel' && list.dataset.ready) continue;
    if (variant === 'shared-panel') {
      if (active) {
        item.panel.innerHTML = `<p>${item.label} content</p>`;
        item.panel.setAttribute('aria-labelledby', item.tab.id);
      }
    } else if (variant === 'unmounted-panels') {
      if (active) root.append(item.panel);
      else item.panel.remove();
    } else {
      if (variant === 'collapsed-panels') item.panel.style.cssText = active ? '' : 'height:0;overflow:hidden';
      else item.panel.hidden = !active && defect !== 'all-panels-visible';
    }
  }
  list.dataset.ready = 'true';
}

function select(item) {
  selected = item.id;
  render();
}

function moveTo(item) {
  if (!item) return;
  item.tab.focus();
  const follow = activation === 'automatic' ? defect !== 'arrow-does-not-activate' : defect === 'arrow-activates';
  if (follow && (!item.disabled || defect === 'disabled-activates')) select(item);
}

function reachable() {
  return items.filter((item) => !item.disabled || disabledMode === 'focusable' || defect === 'disabled-not-skipped');
}

function onKey(event, item) {
  const order = reachable();
  const index = order.indexOf(item);
  const horizontalNext = rtl && defect !== 'rtl-ignored' ? 'ArrowLeft' : 'ArrowRight';
  const horizontalPrevious = horizontalNext === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
  const next = orientation === 'vertical' ? 'ArrowDown' : horizontalNext;
  const previous = orientation === 'vertical' ? 'ArrowUp' : horizontalPrevious;
  const wrap = (position) => (defect === 'no-wrap' ? order[position] : order[(position + order.length) % order.length]);

  if (event.key === next || (defect === 'cross-axis' && event.key === 'ArrowDown')) {
    if (defect !== 'arrow-next-dead') moveTo(wrap(index + 1));
  } else if (event.key === previous) {
    moveTo(defect === 'previous-goes-first' ? order[0] : wrap(index - 1));
  } else if (event.key === 'Home' && homeEnd) {
    moveTo(defect === 'home-dead' ? item : order[0]);
  } else if (event.key === 'End' && homeEnd) {
    moveTo(defect === 'end-dead' ? item : order.at(-1));
  } else if (event.key === 'Enter' && defect !== 'enter-dead') {
    if (!item.disabled || defect === 'disabled-activates') select(item);
  } else if (event.key === ' ' && defect !== 'space-dead') {
    if (!item.disabled || defect === 'disabled-activates') select(item);
  } else if (event.key === 'Delete' && deletion) {
    remove(item);
  } else {
    return;
  }
  event.preventDefault();
}

function remove(item) {
  if (defect === 'delete-dead') return;
  const position = reachable().indexOf(item);
  items = items.filter((candidate) => candidate !== item);
  item.tab.remove();
  if (variant !== 'shared-panel') item.panel.remove();
  const target = reachable()[position] ?? reachable()[position - 1];
  if (!target) return;
  selected = (target.disabled ? items.find((candidate) => !candidate.disabled) : target)?.id;
  render();
  if (defect !== 'delete-loses-focus') target.tab.focus();
}

render();
