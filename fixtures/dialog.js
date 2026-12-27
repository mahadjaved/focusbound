// Original dialog implementation. Faults are injected only through ?defect=.
const query = new URLSearchParams(location.search);
const defect = query.get('defect');
const variant = query.get('variant');
const app = document.getElementById('app');
const stack = [];

function activeWithin(root) {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return root.contains(active) ? active : null;
}

function build({ id, title, body, nested }) {
  const element = document.createElement('div');
  element.id = id;
  element.className = 'dialog';
  if (defect !== 'no-role') element.setAttribute('role', 'dialog');
  if (defect !== 'not-modal' && variant !== 'legacy-aria-hidden') element.setAttribute('aria-modal', 'true');
  if (defect !== 'no-name') element.setAttribute('aria-labelledby', `${id}-title`);
  if (variant === 'described') element.setAttribute('aria-describedby', `${id}-body`);
  element.innerHTML = `
    <h2 id="${id}-title">${title}</h2>
    <p id="${id}-body">${body}</p>
    <label>Name <input id="${id}-name" /></label>
    ${nested ? `<button id="${id}-nested">Discard changes</button>` : ''}
    <button id="${id}-close">Close</button>`;
  if (variant === 'zero-size-root') {
    // The element with the role has no box of its own; only its fixed-position child is painted.
    element.className = '';
    element.style.cssText = 'position:static;padding:0;border:0';
    const content = document.createElement('div');
    content.className = 'dialog';
    content.append(...element.childNodes);
    element.append(content);
  }
  return element;
}

function open({ id, title, body, nested, invoker }) {
  const element = build({ id, title, body, nested });
  const backdrop = document.createElement('div');
  backdrop.className = defect === 'click-through' ? 'backdrop click-through' : 'backdrop';

  let mount = document.body;
  if (variant === 'shadow') {
    const host = document.createElement('div');
    host.id = `${id}-host`;
    document.body.append(host);
    mount = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = '.dialog{position:fixed;inset:20% 25% auto;background:white;z-index:2}.backdrop{position:fixed;inset:0;z-index:1}';
    mount.append(style);
  }
  if (defect === 'stays-hidden') element.hidden = true;
  mount.append(backdrop, element);
  if (variant === 'legacy-aria-hidden') app.setAttribute('aria-hidden', 'true');
  if (variant === 'inert-background') {
    app.inert = true;
    if (stack.length) stack[stack.length - 1].element.inert = true;
  }

  if (defect === 'wrong-order') element.querySelector(`#${id}-nested`)?.before(element.querySelector(`#${id}-close`));

  const stops = [...element.querySelectorAll('input, button')];
  const first = stops[0];
  const last = stops[stops.length - 1];

  const layer = { id, element, backdrop, mount, invoker, nested };
  stack.push(layer);

  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && defect !== 'no-escape') {
      event.stopPropagation();
      close(layer);
      if (defect === 'escape-closes-all') while (stack.length) close(stack[stack.length - 1]);
      return;
    }
    if (event.key !== 'Tab' || variant === 'inert-background') return;
    if (defect === 'nested-breaks-parent-trap' && layer.trapLost) return;
    if (defect === 'nested-not-contained' && id === 'confirm') return;
    const active = activeWithin(element);
    if (event.shiftKey && defect !== 'no-backward-trap' && (active === first || active?.tagName === 'H2' || active === element)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && defect !== 'no-forward-trap' && active === last) {
      event.preventDefault();
      if (defect !== 'stuck-at-end') first.focus();
    }
  });

  element.querySelector(`#${id}-close`).addEventListener('click', () => {
    if (defect !== 'close-does-nothing') close(layer);
  });
  element.querySelector(`#${id}-nested`)?.addEventListener('click', (event) => {
    open({ id: 'confirm', title: 'Discard changes?', body: 'Your edits will be lost.', nested: false, invoker: event.currentTarget });
  });

  const moveFocus = () => {
    if (defect === 'no-initial-focus') return;
    if (variant === 'static-initial-focus') {
      const heading = element.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus();
    } else if (variant === 'container-initial-focus') {
      element.tabIndex = -1;
      element.focus();
    } else {
      stops[0].focus();
    }
  };
  if (variant === 'delayed') setTimeout(moveFocus, 150);
  else moveFocus();
  if (defect === 'focus-stolen') setTimeout(() => document.getElementById('open').focus(), 0);
}

function close(layer) {
  if (!stack.includes(layer)) return;
  stack.splice(stack.indexOf(layer), 1);
  layer.element.remove();
  layer.backdrop.remove();
  if (variant === 'shadow') layer.mount.host.remove();
  if (!stack.length) {
    app.removeAttribute('aria-hidden');
    app.inert = false;
  }
  if (stack.length) {
    stack[stack.length - 1].trapLost = true;
    stack[stack.length - 1].element.inert = false;
  }
  if (defect === 'no-return-focus' && layer.id === 'profile') return;
  if (defect === 'nested-wrong-return' && layer.id === 'confirm') {
    // Focus lands in the right layer but on the wrong element.
    stack[0].element.querySelector('input').focus();
    return;
  }
  const target = variant === 'successor-return' && layer.id === 'profile' ? document.getElementById('next-step') : layer.invoker;
  if (variant === 'delayed') setTimeout(() => target.focus(), 150);
  else target.focus();
}

document.getElementById('open').addEventListener('click', (event) => {
  open({ id: 'profile', title: 'Edit profile', body: 'Update your public details.', nested: true, invoker: event.currentTarget });
});
