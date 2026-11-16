// Force-directed network map (port of NetworkGraph.tsx), as an island so
// the simulation and the canvas survive app redraws. d3-force comes from
// the vendored UMD build (global `d3`).
//
//   island('network-graph', 'network-graph', {
//     contacts, connections, highlight: ['id', …], select: ['handler.name', ...args],
//   })
//
// A tap on a node calls the `select` handler with the contact id as its
// last argument.

import { defineIsland, invoke } from './core.js';
import { LOGO_PATH } from './logo-path.js';

// Neutral by default; the circle only shifts the tone, never the hue.
const LIGHT_GROUPS = {
  family: '#1a1a1a',
  friends: '#5c5c58',
  work: '#8a8a86',
  acquaintances: '#b6b6b1',
  me: '#000000',
};

const DARK_GROUPS = {
  family: '#eeeeec',
  friends: '#c2c2be',
  work: '#96968f',
  acquaintances: '#6d6d68',
  me: '#ffffff',
};

/**
 * Everyone is linked to "Me" so isolated contacts still place sensibly;
 * explicit connections add the real edges.
 */
function buildGraph(contacts, connections) {
  const nodes = [
    { id: '__me__', label: 'Me', group: 'me', me: true },
    ...contacts.map((c) => ({
      id: c.id,
      label: c.nickname || c.first_name,
      group: c.circle,
    })),
  ];
  const ids = new Set(nodes.map((n) => n.id));
  const links = contacts.map((c) => ({ source: '__me__', target: c.id }));
  for (const cn of connections) {
    if (ids.has(cn.contact_a) && ids.has(cn.contact_b)) {
      links.push({ source: cn.contact_a, target: cn.contact_b });
    }
  }
  return { nodes, links };
}

/**
 * What the drawing depends on. The selectors hand out a new array after
 * any write, so the graph is only rebuilt (and re-laid out) when this
 * changes — not when an unrelated row is saved.
 */
function signature(contacts, connections) {
  return JSON.stringify([
    contacts.map((c) => [c.id, c.nickname || c.first_name, c.circle]),
    connections.map((cn) => [cn.contact_a, cn.contact_b]),
  ]);
}

// Forces are expressed per unit of canvas size, so the graph fills a big
// desktop canvas instead of huddling in the middle of it.
function unitOf(size) {
  return Math.max(1, Math.min(size.w, size.h) / 380);
}

function restartSimulation(g) {
  g.sim?.stop();
  const { d3 } = window;
  const unit = unitOf(g.size);
  g.sim = d3
    .forceSimulation(g.nodes)
    .force(
      'link',
      d3
        .forceLink(g.links)
        .id((d) => d.id)
        .distance(62 * unit)
        .strength(0.32),
    )
    .force('charge', d3.forceManyBody().strength(-190 * unit))
    .force('center', d3.forceCenter(g.size.w / 2, g.size.h / 2))
    .force('collide', d3.forceCollide(26 * unit))
    .on('tick', () => draw(g));
}

function draw(g) {
  const { canvas, size, links, nodes } = g;
  const highlight = g.props.highlight;
  const unit = unitOf(size);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = size.w * dpr;
  canvas.height = size.h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  ctx.clearRect(0, 0, size.w, size.h);

  const groups = dark ? DARK_GROUPS : LIGHT_GROUPS;
  ctx.lineWidth = 1;
  for (const link of links) {
    const s = link.source;
    const t = link.target;
    if (typeof s !== 'object' || typeof t !== 'object' || s.x == null || t.x == null) continue;
    const highlighted = highlight.includes(s.id) && highlight.includes(t.id);
    ctx.strokeStyle = highlighted
      ? dark
        ? '#db7a6f'
        : '#b8503f'
      : dark
        ? 'rgba(255,255,255,0.13)'
        : 'rgba(0,0,0,0.11)';
    ctx.lineWidth = highlighted ? 2 * unit : 1 * Math.min(unit, 1.4);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
  }

  for (const node of nodes) {
    if (node.x == null) continue;
    const r = (node.me ? 18 : 8) * unit;
    ctx.beginPath();
    ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
    // "Me" is the tree: a page-coloured disc hides the links running under it.
    ctx.fillStyle = node.me ? (dark ? '#0c0c0d' : '#ffffff') : (groups[node.group] ?? groups.acquaintances);
    ctx.fill();
    if (highlight.includes(node.id)) {
      ctx.strokeStyle = dark ? '#db7a6f' : '#b8503f';
      ctx.lineWidth = 2.5 * unit;
      ctx.stroke();
    }
    if (node.me) {
      ctx.save();
      ctx.translate(node.x - r, node.y - r);
      ctx.scale((r * 2) / 100, (r * 2) / 100);
      ctx.fillStyle = groups.me;
      ctx.fill(new Path2D(LOGO_PATH));
      ctx.restore();
    }
    ctx.fillStyle = dark ? '#96968f' : '#8a8a86';
    ctx.font = `${Math.round(10 * Math.min(unit, 1.6))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(node.label.slice(0, 14), node.x, node.y + r + 12 * Math.min(unit, 1.6));
  }
}

// The canvas grows with the graph rather than with the window, so a
// handful of contacts never floats in a mostly empty rectangle.
function resize(g) {
  const el = g.el;
  // Detached or hidden: keep the last size rather than collapse to nothing.
  if (!el.clientWidth) return;
  const desktop = window.innerWidth >= 1024;
  const wanted = 190 + g.nodeCount * 34;
  const cap = desktop ? window.innerHeight * 0.68 : 400;
  const next = {
    w: el.clientWidth,
    h: Math.max(desktop ? 340 : 300, Math.min(el.clientWidth, cap, wanted)),
  };
  if (next.w === g.size.w && next.h === g.size.h) return;
  g.size = next;
  g.canvas.style.width = `${next.w}px`;
  g.canvas.style.height = `${next.h}px`;
  restartSimulation(g);
  draw(g);
}

defineIsland('network-graph', {
  create(props) {
    const el = document.createElement('div');
    el.className = 'w-full';
    const canvas = document.createElement('canvas');
    canvas.style.width = '360px';
    canvas.style.height = '380px';
    canvas.style.touchAction = 'manipulation';
    el.append(canvas);

    const g = {
      el,
      canvas,
      props,
      size: { w: 360, h: 380 },
      sig: null,
      nodes: [],
      links: [],
      nodeCount: 0,
      sim: null,
    };
    g.onClick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const unit = unitOf(g.size);
      for (const node of g.nodes) {
        if (node.x == null || node.me) continue;
        if (Math.hypot(node.x - x, node.y - y) < 18 * unit) {
          const [name, ...args] = g.props.select;
          invoke(name, null, el, ...args, node.id);
          return;
        }
      }
    };
    canvas.addEventListener('click', g.onClick);
    g.observer = new ResizeObserver(() => resize(g));
    g.observer.observe(el);
    el._graph = g;
    return el;
  },

  update(el, props) {
    const g = el._graph;
    g.props = props;
    const sig = signature(props.contacts, props.connections);
    if (sig !== g.sig) {
      g.sig = sig;
      ({ nodes: g.nodes, links: g.links } = buildGraph(props.contacts, props.connections));
      g.nodeCount = props.contacts.length + 1;
      restartSimulation(g);
    }
    // Size follows the node count; resize() restarts the forces when it changes.
    resize(g);
    draw(g);
  },

  destroy(el) {
    const g = el._graph;
    if (!g) return;
    g.sim?.stop();
    g.observer.disconnect();
    g.canvas.removeEventListener('click', g.onClick);
    delete el._graph;
  },
});
