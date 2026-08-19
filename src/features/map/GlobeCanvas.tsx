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
  ocean: string;
  land: string;
  landEdge: string;
  graticule: string;
  limb: string;
  pin: string;
  pinRing: string;
  pinSelected: string;
  labelBg: string;
  labelInk: string;
};

const LIGHT: Palette = {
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

const DARK: Palette = {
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
const HEAT_RAMP: [number, number, number][] = [
  [82, 122, 178],
  [96, 168, 150],
  [206, 178, 92],
  [196, 120, 66],
  [176, 62, 54],
];

function heatColor(t: number): [number, number, number] {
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

/**
 * The home screen's centrepiece: a drag-to-rotate orthographic globe (or a
 * pannable flat map) drawn straight onto the page background — no card, no
 * chrome. `view` switches between individual pins and a density heatmap.
 */
export function GlobeCanvas(props: {
  mode: 'globe' | 'flat';
  view: 'pins' | 'heat';
  points: MapPoint[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 360, h: 360 });
  const [rotation, setRotation] = useState<[number, number]>([-8, -22]);
  const [zoom, setZoom] = useState(1);
  const [spinning, setSpinning] = useState(true);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = canvasRef.current?.parentElement;
    if (!el) return;
    const resize = () =>
      setSize({
        w: el.clientWidth,
        h: props.height ?? Math.min(el.clientWidth, Math.max(280, window.innerHeight * 0.46)),
      });
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [props.height]);

  // Idle spin: a slow drift that makes the globe feel alive; any touch stops
  // it so it never fights the user.
  useEffect(() => {
    if (!spinning || props.mode !== 'globe') return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      if (document.visibilityState === 'visible') {
        setRotation(([rx, ry]) => [rx + Math.min(dt, 50) * 0.0035, ry]);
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
        .scale((Math.min(w, h) / 2 - 6) * zoom)
        .rotate([rotation[0], rotation[1]])
        .clipAngle(90);
    }
    return geoNaturalEarth1()
      .translate([w / 2 + rotation[0] * 2 * zoom, h / 2 + rotation[1] * 2 * zoom])
      .scale((w / 6.1) * zoom);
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
    const radius = (Math.min(size.w, size.h) / 2 - 6) * zoom;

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

    ctx.beginPath();
    for (const f of world.features) path(f);
    ctx.fillStyle = palette.land;
    ctx.fill();
    ctx.strokeStyle = palette.landEdge;
    ctx.lineWidth = 0.55;
    ctx.stroke();

    if (props.mode === 'globe') {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = palette.limb;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    const center: [number, number] =
      props.mode === 'globe' ? [-rotation[0], -rotation[1]] : [0, 0];
    const visible = props.points.filter(
      (p) =>
        props.mode !== 'globe' || geoDistance([p.lng, p.lat], center) <= Math.PI / 2,
    );

    if (props.view === 'heat') {
      drawHeat(ctx, visible, projection, size, props.mode === 'globe' ? { cx, cy, radius } : null);
    }

    for (const point of visible) {
      const xy = projection([point.lng, point.lat]);
      if (!xy) continue;
      const selected = props.selectedKey === point.key;
      if (props.view === 'heat' && !selected) continue;

      const r = Math.min(3.2 + Math.sqrt(point.count) * 1.8, 11);
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r + 1.4, 0, Math.PI * 2);
      ctx.fillStyle = palette.pinRing;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
      ctx.fillStyle = selected ? palette.pinSelected : palette.pin;
      ctx.fill();

      if (point.count > 1 && r >= 6) {
        ctx.fillStyle = palette.pinRing;
        ctx.font = `600 ${Math.round(r * 1.05)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(point.count), xy[0], xy[1] + 0.5);
      }

      if (selected && point.label) {
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const width = ctx.measureText(point.label).width + 14;
        roundRect(ctx, xy[0] - width / 2, xy[1] - r - 26, width, 19, 9.5);
        ctx.fillStyle = palette.labelBg;
        ctx.fill();
        ctx.fillStyle = palette.labelInk;
        ctx.fillText(point.label, xy[0], xy[1] - r - 16.5);
      }
    }

    ctx.restore();
  }, [projection, props.points, props.selectedKey, props.mode, props.view, size, rotation, zoom]);

  const pointerPos = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    <div className="relative w-full">
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, touchAction: 'none' }}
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
              const speed = 0.38 / zoom;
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
            if (dist < 24 && (!best || dist < best.dist)) best = { key: point.key, dist };
          }
          props.onSelect(best?.key ?? null);
        }}
      />
      <div className="absolute right-0 top-0 flex flex-col gap-1.5">
        <GlobeButton label="Zoom in" onClick={() => setZoom((z) => Math.min(z * 1.35, 8))}>
          +
        </GlobeButton>
        <GlobeButton label="Zoom out" onClick={() => setZoom((z) => Math.max(z / 1.35, 0.7))}>
          −
        </GlobeButton>
        {props.mode === 'globe' && (
          <GlobeButton
            label={spinning ? 'Pause rotation' : 'Resume rotation'}
            onClick={() => setSpinning((s) => !s)}
          >
            {spinning ? '❙❙' : '▶'}
          </GlobeButton>
        )}
      </div>
    </div>
  );
}

/**
 * Density layer: accumulate soft radial blobs in an offscreen alpha buffer,
 * then map that alpha through a cool→warm ramp. Drawing every point into one
 * buffer is what makes overlapping cities read as a single hot region.
 */
function drawHeat(
  ctx: CanvasRenderingContext2D,
  points: MapPoint[],
  projection: GeoProjection,
  size: { w: number; h: number },
  clip: { cx: number; cy: number; radius: number } | null,
): void {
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

function GlobeButton(props: { children: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface/80 text-[11px] font-medium text-muted backdrop-blur"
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
