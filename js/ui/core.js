// The whole rendering model, in one place.
//
// - Screens and sheets are functions that return HTML built with the
//   `html` tag, which escapes every interpolated value unless it is
//   wrapped in `raw()` (or is itself `html`). Never build markup by
//   string concatenation.
// - Events: one delegated listener per event type. Markup names a
//   handler with `onClick('name', ...args)`; handlers are registered with
//   `on('name', fn)` and receive `(event, element, ...args)`.
// - `render()` redraws the app from the state (batched to one frame).
//   Focus, caret and scroll positions survive the redraw.
// - Islands: a canvas that animates (globe, graph) is created once and
//   moved across redraws instead of rebuilt — see `island()`.

class Html {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

export function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function raw(text) {
  return new Html(String(text));
}

function piece(value) {
  if (value == null || value === false || value === true) return '';
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(piece).join('');
  return esc(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) out += piece(values[i]) + strings[i + 1];
  return new Html(out);
}

/** Joins class names, dropping falsy ones: cls('a', on && 'b'). */
export function cls(...names) {
  return names.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------- events

const handlers = new Map();

export function on(name, fn) {
  if (handlers.has(name)) throw new Error(`Handler ${name} registered twice`);
  handlers.set(name, fn);
}

/** Calls a registered handler directly — for components that report a change to their owner. */
export function invoke(name, event, el, ...args) {
  const fn = handlers.get(name);
  if (!fn) throw new Error(`No handler named ${name}`);
  return fn(event, el, ...args);
}

function binding(type, name, args) {
  return raw(`data-${type}="${esc(name)}"${args.length ? ` data-${type}-args="${esc(JSON.stringify(args))}"` : ''}`);
}

export const onClick = (name, ...args) => binding('click', name, args);
export const onInput = (name, ...args) => binding('input', name, args);
export const onChange = (name, ...args) => binding('change', name, args);
export const onSubmit = (name, ...args) => binding('submit', name, args);
export const onKeydown = (name, ...args) => binding('keydown', name, args);

function dispatch(type, event) {
  const el = event.target instanceof Element ? event.target.closest(`[data-${type}]`) : null;
  if (!el) return;
  const name = el.getAttribute(`data-${type}`);
  const fn = handlers.get(name);
  if (!fn) {
    console.error(`No handler named ${name}`);
    return;
  }
  if (type === 'submit') event.preventDefault();
  const args = JSON.parse(el.getAttribute(`data-${type}-args`) ?? '[]');
  try {
    const result = fn(event, el, ...args);
    if (result && typeof result.catch === 'function') result.catch(reportError);
  } catch (error) {
    reportError(error);
  }
}

let errorReporter = (error) => console.error(error);
export function setErrorReporter(fn) {
  errorReporter = fn;
}
function reportError(error) {
  errorReporter(error);
}

export function listen(root) {
  for (const type of ['click', 'input', 'change', 'submit', 'keydown']) {
    root.addEventListener(type, (event) => dispatch(type, event));
  }
}

// ---------------------------------------------------------------- islands

const islandTypes = new Map();
const liveIslands = new Map(); // key -> { type, el, props }
let pendingIslands = new Map(); // key -> { type, props } for the render in progress

/**
 * Registers a long-lived widget: `create(props)` returns its element,
 * `update(el, props)` refreshes it, `destroy(el)` stops its timers.
 */
export function defineIsland(type, spec) {
  islandTypes.set(type, spec);
}

/** Placeholder for an island; the same `key` keeps the same element across redraws. */
export function island(type, key, props, className = '') {
  pendingIslands.set(key, { type, props });
  return html`<div data-island="${key}" class="${className}"></div>`;
}

function mountIslands(root) {
  const used = new Set();
  for (const slot of root.querySelectorAll('[data-island]')) {
    const key = slot.getAttribute('data-island');
    const wanted = pendingIslands.get(key);
    if (!wanted) continue;
    const spec = islandTypes.get(wanted.type);
    let live = liveIslands.get(key);
    if (live && live.type !== wanted.type) {
      islandTypes.get(live.type).destroy?.(live.el);
      live = undefined;
    }
    if (!live) {
      live = { type: wanted.type, el: spec.create(wanted.props) };
      liveIslands.set(key, live);
    }
    slot.append(live.el);
    spec.update?.(live.el, wanted.props);
    used.add(key);
  }
  for (const [key, live] of liveIslands) {
    if (!used.has(key)) {
      islandTypes.get(live.type).destroy?.(live.el);
      liveIslands.delete(key);
    }
  }
  pendingIslands = new Map();
}

// ---------------------------------------------------------------- render

let rootEl = null;
let view = () => '';
let scheduled = false;
const afterRenderHooks = [];
let drawer = () => renderNow();

/** Lets the app wrap every redraw (main.js puts the crash screen around it). */
export function setDrawer(fn) {
  drawer = fn;
}

export function setRoot(el, fn) {
  rootEl = el;
  view = fn;
}

/** Runs once after the next redraw — focus a field, scroll something into view. */
export function afterRender(fn) {
  afterRenderHooks.push(fn);
}

export function render() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    drawer();
  });
}

function keyOf(el) {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const name = el.getAttribute?.('data-key');
  return name ? `[data-key="${CSS.escape(name)}"]` : null;
}

export function renderNow() {
  if (!rootEl) return;
  // Keep what the user was doing: focused field, caret, scroll positions.
  const active = document.activeElement;
  const focusKey = keyOf(active);
  const selection =
    active && 'selectionStart' in active && active.selectionStart != null
      ? [active.selectionStart, active.selectionEnd]
      : null;
  const scrolls = [...rootEl.querySelectorAll('[data-scroll-key]')].map((el) => [
    el.getAttribute('data-scroll-key'),
    el.scrollTop,
    el.scrollLeft,
  ]);
  const pageScroll = window.scrollY;

  // Islands are parked outside the tree so innerHTML doesn't destroy them.
  for (const live of liveIslands.values()) live.el.remove();
  pendingIslands = new Map();
  rootEl.innerHTML = String(view());
  mountIslands(rootEl);

  for (const [key, top, left] of scrolls) {
    const el = rootEl.querySelector(`[data-scroll-key="${CSS.escape(key)}"]`);
    if (el) {
      el.scrollTop = top;
      el.scrollLeft = left;
    }
  }
  if (Math.abs(window.scrollY - pageScroll) > 1) window.scrollTo(0, pageScroll);
  if (focusKey) {
    const el = rootEl.querySelector(focusKey);
    if (el && el !== document.activeElement) {
      el.focus({ preventScroll: true });
      if (selection && 'setSelectionRange' in el) {
        try {
          el.setSelectionRange(selection[0], selection[1]);
        } catch {
          // Not every input type supports a selection (date, number).
        }
      }
    }
  }
  const hooks = afterRenderHooks.splice(0);
  for (const fn of hooks) fn(rootEl);
}
