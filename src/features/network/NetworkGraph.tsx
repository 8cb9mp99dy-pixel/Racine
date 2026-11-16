import { useEffect, useMemo, useRef, useState } from 'react';
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import type { ConnectionRow, ContactRow } from '../../lib/db';
import { LOGO_PATH } from '../../components/Logo';

type Node = SimulationNodeDatum & { id: string; label: string; group: string; me?: boolean };
type Link = SimulationLinkDatum<Node>;

// Neutral by default; the circle only shifts the tone, never the hue.
const LIGHT_GROUPS: Record<string, string> = {
  family: '#1a1a1a',
  friends: '#5c5c58',
  work: '#8a8a86',
  acquaintances: '#b6b6b1',
  me: '#000000',
};

const DARK_GROUPS: Record<string, string> = {
  family: '#eeeeec',
  friends: '#c2c2be',
  work: '#96968f',
  acquaintances: '#6d6d68',
  me: '#ffffff',
};

/**
 * Force-directed network map. Everyone is linked to "Me" so isolated
 * contacts still place sensibly; explicit connections add the real edges.
 */
export function NetworkGraph(props: {
  contacts: ContactRow[];
  connections: ConnectionRow[];
  highlight: string[];
  onSelect: (id: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 360, h: 380 });
  const nodesRef = useRef<Node[]>([]);
  const [, setTick] = useState(0);

  const { nodes, links } = useMemo(() => {
    const nodes: Node[] = [
      { id: '__me__', label: 'Me', group: 'me', me: true },
      ...props.contacts.map((c) => ({
        id: c.id,
        label: c.nickname || c.first_name,
        group: c.circle,
      })),
    ];
    const ids = new Set(nodes.map((n) => n.id));
    const links: Link[] = props.contacts.map((c) => ({ source: '__me__', target: c.id }));
    for (const cn of props.connections) {
      if (ids.has(cn.contact_a) && ids.has(cn.contact_b)) {
        links.push({ source: cn.contact_a, target: cn.contact_b });
      }
    }
    return { nodes, links };
  }, [props.contacts, props.connections]);

  const nodeCount = props.contacts.length + 1;

  useEffect(() => {
    const el = canvasRef.current?.parentElement;
    if (!el) return;
    // The canvas grows with the graph rather than with the window, so a
    // handful of contacts never floats in a mostly empty rectangle.
    const resize = () => {
      const desktop = window.innerWidth >= 1024;
      const wanted = 190 + nodeCount * 34;
      const cap = desktop ? window.innerHeight * 0.68 : 400;
      setSize({
        w: el.clientWidth,
        h: Math.max(desktop ? 340 : 300, Math.min(el.clientWidth, cap, wanted)),
      });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [nodeCount]);

  // Forces are expressed per unit of canvas size, so the graph fills a big
  // desktop canvas instead of huddling in the middle of it.
  const unit = Math.max(1, Math.min(size.w, size.h) / 380);

  useEffect(() => {
    nodesRef.current = nodes;
    const sim = forceSimulation(nodes)
      .force(
        'link',
        forceLink<Node, Link>(links)
          .id((d) => d.id)
          .distance(62 * unit)
          .strength(0.32),
      )
      .force('charge', forceManyBody().strength(-190 * unit))
      .force('center', forceCenter(size.w / 2, size.h / 2))
      .force('collide', forceCollide(26 * unit))
      .on('tick', () => setTick((t) => t + 1));
    return () => {
      sim.stop();
    };
  }, [nodes, links, size.w, size.h, unit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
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
      const s = link.source as Node;
      const t = link.target as Node;
      if (s.x == null || t.x == null) continue;
      const highlighted =
        props.highlight.includes(s.id) && props.highlight.includes(t.id);
      ctx.strokeStyle = highlighted
        ? dark ? '#db7a6f' : '#b8503f'
        : dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.11)';
      ctx.lineWidth = highlighted ? 2 * unit : 1 * Math.min(unit, 1.4);
      ctx.beginPath();
      ctx.moveTo(s.x!, s.y!);
      ctx.lineTo(t.x!, t.y!);
      ctx.stroke();
    }

    for (const node of nodesRef.current) {
      if (node.x == null) continue;
      const r = (node.me ? 18 : 8) * unit;
      ctx.beginPath();
      ctx.arc(node.x, node.y!, r, 0, Math.PI * 2);
      // "Me" is the tree: a page-coloured disc hides the links running under it.
      ctx.fillStyle = node.me
        ? dark ? '#0c0c0d' : '#ffffff'
        : groups[node.group] ?? groups.acquaintances;
      ctx.fill();
      if (props.highlight.includes(node.id)) {
        ctx.strokeStyle = dark ? '#db7a6f' : '#b8503f';
        ctx.lineWidth = 2.5 * unit;
        ctx.stroke();
      }
      if (node.me) {
        ctx.save();
        ctx.translate(node.x - r, node.y! - r);
        ctx.scale((r * 2) / 100, (r * 2) / 100);
        ctx.fillStyle = groups.me;
        ctx.fill(new Path2D(LOGO_PATH));
        ctx.restore();
      }
      ctx.fillStyle = dark ? '#96968f' : '#8a8a86';
      ctx.font = `${Math.round(10 * Math.min(unit, 1.6))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(node.label.slice(0, 14), node.x, node.y! + r + 12 * Math.min(unit, 1.6));
    }
  });

  return (
    <div className="w-full">
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, touchAction: 'manipulation' }}
        onClick={(e) => {
          const rect = canvasRef.current!.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          for (const node of nodesRef.current) {
            if (node.x == null || node.me) continue;
            if (Math.hypot(node.x - x, node.y! - y) < 18 * unit) {
              props.onSelect(node.id);
              return;
            }
          }
        }}
      />
    </div>
  );
}
