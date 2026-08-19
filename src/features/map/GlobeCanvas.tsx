import { useEffect, useMemo, useRef, useState } from 'react';
import {
  geoDistance,
  geoGraticule10,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
  type GeoProjection,
} from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import worldData from '../../data/countries-110m.json';

export type MapPoint = { lat: number; lng: number; count: number; key: string; label?: string };

const topology = worldData as unknown as {
  objects: { countries: Parameters<typeof feature>[1] };
};
const world = feature(
  topology as never,
  topology.objects.countries,
) as unknown as FeatureCollection<Geometry>;

const graticule = geoGraticule10();

type Palette = {
  space: string;
  oceanInner: string;
  oceanOuter: string;
  land: string;
  landEdge: string;
  graticule: string;
  atmosphere: string;
  label: string;
};

const LIGHT: Palette = {
  space: 'transparent',
  oceanInner: '#7fb2e8',
  oceanOuter: '#2f6fb5',
  land: '#f4f7f4',
  landEdge: '#cfd9cf',
  graticule: 'rgba(255,255,255,0.35)',
  atmosphere: 'rgba(99,140,255,0.45)',
  label: '#0f172a',
};

const DARK: Palette = {
  space: 'transparent',
  oceanInner: '#123a63',
  oceanOuter: '#050d1c',
  land: '#26364a',
  landEdge: '#3c516c',
  graticule: 'rgba(148,180,255,0.18)',
  atmosphere: 'rgba(96,140,255,0.55)',
  label: '#e2e8f0',
};

/**
 * The centrepiece: a drag-to-rotate orthographic globe (or a pannable flat
 * map) drawn on canvas — atmosphere halo, graticule, glowing pins, and a
 * slow idle spin that stops the moment you touch it.
 */
export function GlobeCanvas(props: {
  mode: 'globe' | 'flat';
  points: MapPoint[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 360, h: 360 });
  const [rotation, setRotation] = useState<[number, number]>([-10, -25]);
  const [zoom, setZoom] = useState(1);
  const [spinning, setSpinning] = useState(true);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = canvasRef.current?.parentElement;
    if (!el) return;
    const resize = () =>
      setSize({
        w: el.clientWidth,
        h: Math.min(el.clientWidth, Math.max(300, window.innerHeight * 0.5)),
      });
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Idle spin: a slow drift that makes the globe feel alive; any drag or
  // selection stops it so it never fights the user.
  useEffect(() => {
    if (!spinning || props.mode !== 'globe') return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      // Hidden tabs get no animation frames anyway; this keeps the globe
      // from lurching forward when the app comes back.
      if (document.visibilityState === 'visible') {
        setRotation(([rx, ry]) => [rx + Math.min(dt, 50) * 0.004, ry]);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [spinning, props.mode]);

  const projection: GeoProjection = useMemo(() => {
    const { w, h } = size;
    if (props.mode === 'globe') {
      return geoOrthographic()
        .translate([w / 2, h / 2])
        .scale((Math.min(w, h) / 2 - 16) * zoom)
        .rotate([rotation[0], rotation[1]])
        .clipAngle(90);
    }
    return geoNaturalEarth1()
      .translate([w / 2 + rotation[0] * 2 * zoom, h / 2 + rotation[1] * 2 * zoom])
      .scale((w / 6.2) * zoom);
  }, [props.mode, size, rotation, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    const palette = window.matchMedia('(prefers-color-scheme: dark)').matches ? DARK : LIGHT;
    const path = geoPath(projection, ctx);
    const cx = size.w / 2;
    const cy = size.h / 2;
    const radius = (Math.min(size.w, size.h) / 2 - 16) * zoom;

    ctx.clearRect(0, 0, size.w, size.h);

    if (props.mode === 'globe') {
      // Atmosphere: a soft halo bleeding just past the limb.
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.92, cx, cy, radius * 1.22);
      halo.addColorStop(0, palette.atmosphere);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ocean: lit from the upper left so the sphere reads as a sphere.
    ctx.beginPath();
    path({ type: 'Sphere' });
    if (props.mode === 'globe') {
      const ocean = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.4,
        radius * 0.1,
        cx,
        cy,
        radius,
      );
      ocean.addColorStop(0, palette.oceanInner);
      ocean.addColorStop(1, palette.oceanOuter);
      ctx.fillStyle = ocean;
    } else {
      const ocean = ctx.createLinearGradient(0, 0, 0, size.h);
      ocean.addColorStop(0, palette.oceanInner);
      ocean.addColorStop(1, palette.oceanOuter);
      ctx.fillStyle = ocean;
    }
    ctx.fill();

    // Graticule
    ctx.beginPath();
    path(graticule);
    ctx.strokeStyle = palette.graticule;
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Landmasses
    ctx.beginPath();
    for (const f of world.features) path(f);
    ctx.fillStyle = palette.land;
    ctx.fill();
    ctx.strokeStyle = palette.landEdge;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    if (props.mode === 'globe') {
      // Terminator-ish shading: darken the lower-right limb.
      const shade = ctx.createRadialGradient(
        cx - radius * 0.3,
        cy - radius * 0.35,
        radius * 0.2,
        cx,
        cy,
        radius,
      );
      shade.addColorStop(0, 'rgba(255,255,255,0.10)');
      shade.addColorStop(0.65, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = shade;
      ctx.fill();
    }

    // Pins
    const center: [number, number] =
      props.mode === 'globe' ? [-rotation[0], -rotation[1]] : [0, 0];
    for (const point of props.points) {
      if (props.mode === 'globe' && geoDistance([point.lng, point.lat], center) > Math.PI / 2) {
        continue; // behind the globe
      }
      const xy = projection([point.lng, point.lat]);
      if (!xy) continue;
      const selected = props.selectedKey === point.key;
      const r = Math.min(4.5 + Math.sqrt(point.count) * 2.5, 15);
      const color = selected ? '#fb7185' : '#a5b4fc';

      const glow = ctx.createRadialGradient(xy[0], xy[1], 0, xy[0], xy[1], r * 3);
      glow.addColorStop(0, selected ? 'rgba(251,113,133,0.55)' : 'rgba(165,180,252,0.45)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r * 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
      ctx.fillStyle = selected ? '#f43f5e' : '#6366f1';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.stroke();

      if (point.count > 1) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.max(9, r * 0.95)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(point.count), xy[0], xy[1]);
      }
      if (selected && point.label) {
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const width = ctx.measureText(point.label).width + 12;
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        roundRect(ctx, xy[0] - width / 2, xy[1] - r - 24, width, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(point.label, xy[0], xy[1] - r - 7);
      }
      void color;
    }
    ctx.restore();
  }, [projection, props.points, props.selectedKey, props.mode, size, rotation, zoom]);

  const pointerPos = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    <div className="relative w-full">
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, touchAction: 'none' }}
        className="rounded-2xl"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          setSpinning(false);
          const { x, y } = pointerPos(e);
          drag.current = { x, y, moved: false };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const { x, y } = pointerPos(e);
          const dx = x - drag.current.x;
          const dy = y - drag.current.y;
          if (Math.abs(dx) + Math.abs(dy) > 2) drag.current.moved = true;
          drag.current = { x, y, moved: drag.current.moved };
          setRotation(([rx, ry]) => {
            if (props.mode === 'globe') {
              const speed = 0.4 / zoom;
              return [rx + dx * speed, Math.max(-85, Math.min(85, ry - dy * speed))];
            }
            return [rx + dx / (2 * zoom), ry + dy / (2 * zoom)];
          });
        }}
        onPointerUp={(e) => {
          const wasDrag = drag.current?.moved;
          drag.current = null;
          if (wasDrag) return;
          const { x, y } = pointerPos(e);
          const center: [number, number] =
            props.mode === 'globe' ? [-rotation[0], -rotation[1]] : [0, 0];
          let best: { key: string; dist: number } | null = null;
          for (const point of props.points) {
            if (props.mode === 'globe' && geoDistance([point.lng, point.lat], center) > Math.PI / 2)
              continue;
            const xy = projection([point.lng, point.lat]);
            if (!xy) continue;
            const dist = Math.hypot(xy[0] - x, xy[1] - y);
            if (dist < 22 && (!best || dist < best.dist)) best = { key: point.key, dist };
          }
          props.onSelect(best?.key ?? null);
        }}
      />
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <GlobeButton onClick={() => setZoom((z) => Math.min(z * 1.4, 8))}>+</GlobeButton>
        <GlobeButton onClick={() => setZoom((z) => Math.max(z / 1.4, 0.7))}>−</GlobeButton>
        {props.mode === 'globe' && (
          <GlobeButton onClick={() => setSpinning((s) => !s)}>{spinning ? '❚❚' : '▶'}</GlobeButton>
        )}
      </div>
    </div>
  );
}

function GlobeButton(props: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/80 text-sm font-bold text-gray-700 shadow backdrop-blur dark:bg-gray-900/70 dark:text-gray-200"
    >
      {props.children}
    </button>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
