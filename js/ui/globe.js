// The globe as an island (port of GlobeCanvas.tsx): its canvas, rotation,
// zoom, drag and idle spin live on the element and survive app redraws.
// Place it with GlobeCanvas({ key, ...props }); props:
//   mode: 'globe' | 'flat', view: 'pins' | 'heat',
//   points: [{ lat, lng, count, key, label? }], selectedKey,
//   select: ['handler', ...args]  — called with the tapped key (or null),
//   height?, fill?, pick?: { lat, lng } | null,
//   cover?: true — fill the slot at every size (the full-screen home globe),
//   inset?: { top, right, bottom, left } | (w, h, desktop) => that — px
//     hidden under floating panels:
//     the sphere is centred in what is left, the buttons sit at its corner,
//   pickTo?: ['handler', ...args] — tapping reports { lat, lng } instead.
// d3-geo and topojson-client are vendored globals (window.d3, window.topojson).

import { isDark } from '../lib/theme.js';
import { cls, defineIsland, html, invoke, island } from './core.js';
import { Icon } from './components.js';

let worldPromise = null;
/** FeatureCollection of the countries once loaded; the globe draws without land until then. */
let world = null;
let graticule = null;
/** Every mounted globe, so the world map arriving redraws them all. */
const liveGlobes = new Set();

function loadWorld() {
  if (!worldPromise) {
    worldPromise = fetch(new URL('../../assets/data/countries-110m.json', import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error('Could not load the world map');
        return response.json();
      })
      .then((topology) => {
        world = window.topojson.feature(topology, topology.objects.countries);
        for (const g of liveGlobes) requestDraw(g);
        return world;
      });
    worldPromise.catch((error) => console.error(error));
  }
  return worldPromise;
}

/**
 * Radius of the drawn sphere. Clamped: a pane still being laid out can
 * measure zero, and canvas throws on a negative radius — which used to take
 * the whole app down with it.
 */
function sphereRadius(w, h, zoom) {
  return Math.max(1, (Math.min(w, h) / 2 - 6) * zoom);
}

const LIGHT = {
  ocean: 'rgba(0,0,0,0)',
  land: '#f0efec',
  landEdge: '#d8d7d2',
  graticule: 'rgba(0,0,0,0.045)',
  limb: 'rgba(0,0,0,0.16)',
  pin: '#1a1a1a',
  pinRing: '#ffffff',
  pinSelected: '#b8503f',
  labelBg: 'rgba(23,23,23,0.9)',
  labelInk: '#ffffff',
};

const DARK = {
  ocean: 'rgba(0,0,0,0)',
  land: '#222225',
  landEdge: '#35353a',
  graticule: 'rgba(255,255,255,0.05)',
  limb: 'rgba(255,255,255,0.16)',
  pin: '#eeeeec',
  pinRing: '#0c0c0d',
  pinSelected: '#db7a6f',
  labelBg: 'rgba(238,238,236,0.92)',
  labelInk: '#111111',
};

// Cool -> warm ramp for the density view, sampled by normalized intensity.
const HEAT_RAMP = [
  [82, 122, 178],
  [96, 168, 150],
  [206, 178, 92],
  [196, 120, 66],
  [176, 62, 54],
];

function heatColor(t) {
  const scaled = Math.min(0.999, Math.max(0, t)) * (HEAT_RAMP.length - 1);
  const i = Math.floor(scaled);
  const f = scaled - i;
  const a = HEAT_RAMP[i];
  const b = HEAT_RAMP[Math.min(i + 1, HEAT_RAMP.length - 1)];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

function GlobeButton(action, label, children) {
  return html`<button type="button" data-globe="${action}" aria-label="${label}" class="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface/80 text-[11px] font-medium text-muted backdrop-blur">${children}</button>`;
}

/**
 * The home screen's centrepiece: a drag-to-rotate orthographic globe (or a
 * pannable flat map) drawn straight onto the page background — no card, no
 * chrome. `view` switches between individual pins and a density heatmap.
 */
export function GlobeCanvas({ key, ...props }) {
  // With `fill`, the island's slot takes the pane's height too, so the
  // wrapper's lg:h-full resolves against the pane.
  return island('globe', key, props, wrapperHeight(props));
}

function wrapperHeight(props) {
  return props.cover ? 'h-full' : props.fill ? 'lg:h-full' : '';
}

/** px hidden under floating panels; `inset` may be a function of (w, h, desktop). */
function insetOf(g) {
  const inset = g.props.inset;
  if (typeof inset !== 'function') return inset ?? null;
  // A function may measure the page: once per redraw or resize, not every frame of the spin.
  g.insetCache ??= inset(g.size.w, g.size.h, window.innerWidth >= 1024) ?? null;
  return g.insetCache;
}

/** The part of the canvas not under a floating panel: where the sphere is centred. */
function frameOf(g) {
  const { w, h } = g.size;
  const inset = insetOf(g) ?? {};
  const top = inset.top ?? 0;
  const left = inset.left ?? 0;
  const fw = Math.max(48, w - left - (inset.right ?? 0));
  const fh = Math.max(48, h - top - (inset.bottom ?? 0));
  return { cx: left + fw / 2, cy: top + fh / 2, w: fw, h: fh };
}

const globes = new WeakMap(); // element -> globe state

function projectionOf(g) {
  const { cx, cy, w, h } = frameOf(g);
  const { rotation, zoom } = g;
  if (g.props.mode === 'globe') {
    return window.d3
      .geoOrthographic()
      .translate([cx, cy])
      .scale(sphereRadius(w, h, zoom))
      .rotate([rotation[0], rotation[1]])
      .clipAngle(90);
  }
  return window.d3
    .geoNaturalEarth1()
    .translate([cx + rotation[0] * 2 * zoom, cy + rotation[1] * 2 * zoom])
    .scale(Math.max(1, (w / 6.1) * zoom));
}

function requestDraw(g) {
  if (g.drawRaf) return;
  g.drawRaf = requestAnimationFrame(() => {
    g.drawRaf = 0;
    draw(g);
  });
}

function resize(g) {
  const el = g.el;
  // A container mid-layout reports 0; keep the last good size instead.
  if (el.clientWidth <= 0) return;
  const desktop = window.innerWidth >= 1024;
  let next;
  if (g.props.cover && el.clientHeight > 0) {
    next = { w: el.clientWidth, h: el.clientHeight };
  } else if (g.props.fill && desktop && el.clientHeight > 0) {
    // The pane already has the right height; just occupy it.
    next = { w: el.clientWidth, h: el.clientHeight };
  } else {
    next = {
      w: el.clientWidth,
      h: g.props.height ?? Math.min(el.clientWidth, Math.max(280, window.innerHeight * 0.46)),
    };
  }
  if (next.w === g.size.w && next.h === g.size.h) return;
  g.size = next;
  g.insetCache = undefined;
  requestDraw(g);
}

// Idle spin: a slow drift that makes the globe feel alive; any touch stops
// it so it never fights the user.
function syncSpin(g) {
  const want = g.spinning && g.props.mode === 'globe' && g.alive;
  if (want && !g.raf) {
    let last = performance.now();
    const step = (now) => {
      const dt = now - last;
      last = now;
      if (document.visibilityState === 'visible') {
        g.rotation = [g.rotation[0] + Math.min(dt, 50) * 0.0035, g.rotation[1]];
        draw(g);
      }
      g.raf = requestAnimationFrame(step);
    };
    g.raf = requestAnimationFrame(step);
  } else if (!want && g.raf) {
    cancelAnimationFrame(g.raf);
    g.raf = 0;
  }
}

function syncButtons(g) {
  const box = g.el.querySelector('[data-globe="buttons"]');
  const inset = insetOf(g);
  // Under floating panels the buttons move to the free area's bottom corner.
  box.style.top = inset ? 'auto' : '';
  box.style.right = inset ? `${(inset.right ?? 0) + 14}px` : '';
  box.style.bottom = inset ? `${(inset.bottom ?? 0) + 14}px` : '';
  for (const b of box.children) b.classList.toggle('glass', Boolean(inset));
  const spin = g.el.querySelector('[data-globe="spin"]');
  // Not `hidden`: the button's own `flex` class would override it.
  spin.style.display = g.props.mode === 'globe' ? '' : 'none';
  spin.setAttribute('aria-label', g.spinning ? 'Pause rotation' : 'Resume rotation');
  spin.innerHTML = String(Icon(g.spinning ? 'pause' : 'play', { size: 12, strokeWidth: 2 }));
}

function draw(g) {
  const { canvas, size, props, rotation, zoom } = g;
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = `${size.w}px`;
  canvas.style.height = `${size.h}px`;
  canvas.width = size.w * dpr;
  canvas.height = size.h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (size.w < 24 || size.h < 24) return;
  ctx.save();
  ctx.scale(dpr, dpr);

  const projection = projectionOf(g);
  const palette = isDark() ? DARK : LIGHT;
  const path = window.d3.geoPath(projection, ctx);
  const frame = frameOf(g);
  const { cx, cy } = frame;
  const radius = sphereRadius(frame.w, frame.h, zoom);
  if (!graticule) graticule = window.d3.geoGraticule10();

  ctx.clearRect(0, 0, size.w, size.h);

  // Ocean stays the page background — only a hairline marks the limb.
  ctx.beginPath();
  path({ type: 'Sphere' });
  ctx.fillStyle = palette.ocean;
  ctx.fill();

  ctx.beginPath();
  path(graticule);
  ctx.strokeStyle = palette.graticule;
  ctx.lineWidth = 0.5;
  ctx.stroke();

  if (world) {
    ctx.beginPath();
    for (const f of world.features) path(f);
    ctx.fillStyle = palette.land;
    ctx.fill();
    ctx.strokeStyle = palette.landEdge;
    ctx.lineWidth = 0.55;
    ctx.stroke();
  }

  if (props.mode === 'globe') {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = palette.limb;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  const center = props.mode === 'globe' ? [-rotation[0], -rotation[1]] : [0, 0];
  const visible = props.points.filter(
    (p) => props.mode !== 'globe' || window.d3.geoDistance([p.lng, p.lat], center) <= Math.PI / 2,
  );

  if (props.view === 'heat') {
    drawHeat(ctx, visible, projection, size, props.mode === 'globe' ? { cx, cy, radius } : null);
  }

  for (const point of visible) {
    const xy = projection([point.lng, point.lat]);
    if (!xy) continue;
    const selected = props.selectedKey === point.key;
    if (props.view === 'heat' && !selected) continue;

    // Pins scale with the drawn globe, so they read the same on a phone
    // and on a 700px desktop sphere.
    // One person is a small dot; a crowd grows slowly (by the square root).
    const unit = Math.sqrt(Math.max(1, Math.min(frame.w, frame.h) / 340));
    const r = Math.min((2.3 + Math.sqrt(point.count - 1) * 1.5) * unit, 14);
    ctx.beginPath();
    ctx.arc(xy[0], xy[1], r + 1.1 * unit, 0, Math.PI * 2);
    ctx.fillStyle = palette.pinRing;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
    ctx.fillStyle = selected ? palette.pinSelected : palette.pin;
    ctx.fill();

    if (point.count > 1 && r >= 6.5) {
      ctx.fillStyle = palette.pinRing;
      ctx.font = `600 ${Math.round(r * 1.05)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(point.count), xy[0], xy[1] + 0.5);
    }

    if (selected && point.label) {
      const fontSize = Math.round(11 * Math.min(unit, 1.5));
      ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const boxHeight = fontSize + 8;
      const width = ctx.measureText(point.label).width + 14;
      const top = xy[1] - r - boxHeight - 7;
      roundRect(ctx, xy[0] - width / 2, top, width, boxHeight, boxHeight / 2);
      ctx.fillStyle = palette.labelBg;
      ctx.fill();
      ctx.fillStyle = palette.labelInk;
      ctx.fillText(point.label, xy[0], top + boxHeight / 2);
    }
  }

  // The point being placed by hand: a ring and crosshair, so it never
  // looks like one of the saved pins.
  if (props.pick) {
    const behind =
      props.mode === 'globe' && window.d3.geoDistance([props.pick.lng, props.pick.lat], center) > Math.PI / 2;
    const xy = behind ? null : projection([props.pick.lng, props.pick.lat]);
    if (xy) {
      const unit = Math.max(1, Math.min(frame.w, frame.h) / 340);
      const r = 9 * unit;
      ctx.strokeStyle = palette.pinSelected;
      ctx.lineWidth = 2 * unit;
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(xy[0] - r * 1.7, xy[1]);
      ctx.lineTo(xy[0] - r * 0.4, xy[1]);
      ctx.moveTo(xy[0] + r * 0.4, xy[1]);
      ctx.lineTo(xy[0] + r * 1.7, xy[1]);
      ctx.moveTo(xy[0], xy[1] - r * 1.7);
      ctx.lineTo(xy[0], xy[1] - r * 0.4);
      ctx.moveTo(xy[0], xy[1] + r * 0.4);
      ctx.lineTo(xy[0], xy[1] + r * 1.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], 2 * unit, 0, Math.PI * 2);
      ctx.fillStyle = palette.pinSelected;
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Turns the globe so a chosen place faces the viewer (picked from a list, it may be on the far side). */
function flyTo(g, point) {
  if (!point || g.props.mode !== 'globe') return;
  const from = g.rotation;
  // The short way round in longitude.
  let dx = (-point.lng - from[0]) % 360;
  if (dx > 180) dx -= 360;
  if (dx < -180) dx += 360;
  const to = [from[0] + dx, Math.max(-60, Math.min(60, -point.lat))];
  g.spinning = false;
  syncButtons(g);
  syncSpin(g);
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 650);
    const e = 1 - Math.pow(1 - t, 3);
    g.rotation = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
    draw(g);
    if (t < 1 && g.alive && !g.drag) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Calls the owner's handler named in props (['name', ...args]) with `value` last. */
function report(g, binding, value) {
  if (!binding) return;
  const [name, ...args] = binding;
  try {
    const result = invoke(name, null, g.el, ...args, value);
    if (result && typeof result.catch === 'function') result.catch((error) => console.error(error));
  } catch (error) {
    console.error(error);
  }
}

function pointerPos(g, e) {
  const rect = g.canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function onPointerDown(g, e) {
  e.target.setPointerCapture(e.pointerId);
  g.spinning = false;
  syncButtons(g);
  syncSpin(g);
  const { x, y } = pointerPos(g, e);
  g.drag = { x, y, moved: false };
}

function onPointerMove(g, e) {
  if (!g.drag || g.pinch != null) return;
  const { x, y } = pointerPos(g, e);
  const dx = x - g.drag.x;
  const dy = y - g.drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 2) g.drag.moved = true;
  g.drag = { x, y, moved: g.drag.moved };
  const [rx, ry] = g.rotation;
  if (g.props.mode === 'globe') {
    const speed = 0.38 / g.zoom;
    g.rotation = [rx + dx * speed, Math.max(-85, Math.min(85, ry - dy * speed))];
  } else {
    g.rotation = [rx + dx / (2 * g.zoom), ry + dy / (2 * g.zoom)];
  }
  requestDraw(g);
}

function onPointerUp(g, e) {
  const wasDrag = g.drag?.moved;
  g.drag = null;
  if (wasDrag) return;
  const { x, y } = pointerPos(g, e);
  const { props, zoom, rotation } = g;
  const projection = projectionOf(g);

  if (props.pickTo) {
    // Outside the disc there is no globe to place a point on.
    if (props.mode === 'globe') {
      const frame = frameOf(g);
      const radius = sphereRadius(frame.w, frame.h, zoom);
      if (Math.hypot(x - frame.cx, y - frame.cy) > radius) return;
    }
    const inverted = projection.invert?.([x, y]);
    if (
      inverted &&
      Number.isFinite(inverted[0]) &&
      Number.isFinite(inverted[1]) &&
      Math.abs(inverted[1]) <= 90 &&
      Math.abs(inverted[0]) <= 180
    ) {
      report(g, props.pickTo, { lat: inverted[1], lng: inverted[0] });
    }
    return;
  }

  const center = props.mode === 'globe' ? [-rotation[0], -rotation[1]] : [0, 0];
  const frame = frameOf(g);
  let best = null;
  for (const point of props.points) {
    if (props.mode === 'globe' && window.d3.geoDistance([point.lng, point.lat], center) > Math.PI / 2) continue;
    const xy = projection([point.lng, point.lat]);
    if (!xy) continue;
    const dist = Math.hypot(xy[0] - x, xy[1] - y);
    const hit = 24 * Math.max(1, Math.min(frame.w, frame.h) / 340);
    if (dist < hit && (!best || dist < best.dist)) best = { key: point.key, dist };
  }
  report(g, props.select, best?.key ?? null);
}

/** Watches the wrapper plus the slot and pane around it — both are rebuilt on every redraw. */
function observeAround(g) {
  const slot = g.el.parentElement;
  const pane = slot?.parentElement ?? null;
  const wanted = [slot, pane].filter(Boolean);
  if (wanted.length === g.observed.length && wanted.every((el, i) => el === g.observed[i])) return;
  for (const el of g.observed) g.observer.unobserve(el);
  for (const el of wanted) g.observer.observe(el);
  g.observed = wanted;
}

defineIsland('globe', {
  create(props) {
    // With `fill`, this wrapper takes the pane's height so measuring it
    // gives the space available rather than the canvas's own last size.
    const el = document.createElement('div');
    el.className = cls('relative w-full', wrapperHeight(props));
    el.innerHTML = String(html`<canvas style="width: 360px; height: 360px; touch-action: none"></canvas>
      <div data-globe="buttons" class="absolute right-0 top-0 flex flex-col gap-1.5">
        ${GlobeButton('zoom-in', 'Zoom in', '+')}
        ${GlobeButton('zoom-out', 'Zoom out', '−')}
        ${GlobeButton('spin', 'Pause rotation', '')}
      </div>`);
    const g = {
      el,
      canvas: el.querySelector('canvas'),
      props,
      size: { w: 360, h: 360 },
      rotation: [-8, -22],
      zoom: 1,
      pinch: null,
      spinning: true,
      drag: null,
      raf: 0,
      drawRaf: 0,
      alive: true,
      observed: [],
      observer: null,
      abort: new AbortController(),
    };
    globes.set(el, g);
    liveGlobes.add(g);

    const { signal } = g.abort;
    g.observer = new ResizeObserver(() => resize(g));
    // The pane is what actually changes height when the window does; watching
    // both means a missed notification on either still resizes the globe.
    g.observer.observe(el);
    window.addEventListener('resize', () => resize(g), { signal });

    // Trackpad scroll and pinch (Safari reports a pinch as a wheel with ctrlKey).
    g.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        g.zoom = Math.max(0.7, Math.min(8, g.zoom * Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0018))));
        requestDraw(g);
      },
      { signal, passive: false },
    );
    // Two-finger pinch on iPhone/iPad (WebKit gesture events).
    g.canvas.addEventListener(
      'gesturestart',
      (e) => {
        e.preventDefault();
        g.pinch = g.zoom;
        g.drag = null;
      },
      { signal },
    );
    g.canvas.addEventListener(
      'gesturechange',
      (e) => {
        e.preventDefault();
        if (g.pinch == null) return;
        g.zoom = Math.max(0.7, Math.min(8, g.pinch * e.scale));
        requestDraw(g);
      },
      { signal },
    );
    g.canvas.addEventListener('gestureend', () => (g.pinch = null), { signal });
    g.canvas.addEventListener('pointerdown', (e) => onPointerDown(g, e), { signal });
    g.canvas.addEventListener('pointermove', (e) => onPointerMove(g, e), { signal });
    g.canvas.addEventListener('pointerup', (e) => onPointerUp(g, e), { signal });
    el.querySelector('[data-globe="zoom-in"]').addEventListener(
      'click',
      () => {
        g.zoom = Math.min(g.zoom * 1.35, 8);
        requestDraw(g);
      },
      { signal },
    );
    el.querySelector('[data-globe="zoom-out"]').addEventListener(
      'click',
      () => {
        g.zoom = Math.max(g.zoom / 1.35, 0.7);
        requestDraw(g);
      },
      { signal },
    );
    el.querySelector('[data-globe="spin"]').addEventListener(
      'click',
      () => {
        g.spinning = !g.spinning;
        syncButtons(g);
        syncSpin(g);
      },
      { signal },
    );

    loadWorld();
    return el;
  },

  update(el, props) {
    const g = globes.get(el);
    if (!g) return;
    const newlySelected = props.selectedKey && props.selectedKey !== g.props.selectedKey;
    g.props = props;
    g.insetCache = undefined;
    if (newlySelected) flyTo(g, props.points.find((p) => p.key === props.selectedKey));
    el.className = cls('relative w-full', wrapperHeight(props));
    observeAround(g);
    resize(g);
    syncButtons(g);
    syncSpin(g);
    // Drawn now rather than next frame, so a redraw never shows a blank canvas.
    if (g.drawRaf) {
      cancelAnimationFrame(g.drawRaf);
      g.drawRaf = 0;
    }
    draw(g);
  },

  destroy(el) {
    const g = globes.get(el);
    if (!g) return;
    g.alive = false;
    cancelAnimationFrame(g.raf);
    cancelAnimationFrame(g.drawRaf);
    g.raf = 0;
    g.drawRaf = 0;
    g.observer.disconnect();
    g.abort.abort();
    liveGlobes.delete(g);
    globes.delete(el);
  },
});

/**
 * Density layer: accumulate soft radial blobs in an offscreen alpha buffer,
 * then map that alpha through a cool→warm ramp. Drawing every point into one
 * buffer is what makes overlapping cities read as a single hot region.
 */
function drawHeat(ctx, points, projection, size, clip) {
  if (points.length === 0) return;
  const buffer = document.createElement('canvas');
  buffer.width = size.w;
  buffer.height = size.h;
  const bctx = buffer.getContext('2d');
  if (!bctx) return;

  const spread = Math.max(26, Math.min(size.w, size.h) * 0.11);
  for (const point of points) {
    const xy = projection([point.lng, point.lat]);
    if (!xy) continue;
    const radius = spread * (0.75 + Math.min(point.count, 8) * 0.09);
    const gradient = bctx.createRadialGradient(xy[0], xy[1], 0, xy[0], xy[1], radius);
    const strength = Math.min(0.75, 0.28 + point.count * 0.12);
    gradient.addColorStop(0, `rgba(0,0,0,${strength})`);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = gradient;
    bctx.beginPath();
    bctx.arc(xy[0], xy[1], radius, 0, Math.PI * 2);
    bctx.fill();
  }

  const image = bctx.getImageData(0, 0, size.w, size.h);
  const data = image.data;
  let peak = 0;
  for (let i = 3; i < data.length; i += 4) peak = Math.max(peak, data[i]);
  if (peak === 0) return;

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 0) continue;
    const t = alpha / peak;
    const [r, g, b] = heatColor(t);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = Math.round(Math.min(1, t * 1.15) * 205);
  }
  bctx.putImageData(image, 0, 0);

  ctx.save();
  if (clip) {
    ctx.beginPath();
    ctx.arc(clip.cx, clip.cy, clip.radius, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.drawImage(buffer, 0, 0);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
