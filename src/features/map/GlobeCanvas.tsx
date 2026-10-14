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
import { Icon } from '../../components/Icon';

export type MapPoint = { lat: number; lng: number; count: number; key: string; label?: string };

const topology = worldData as unknown as {
  objects: { countries: Parameters<typeof feature>[1] };
};
const world = feature(
  topology as never,
  topology.objects.countries,
) as unknown as FeatureCollection<Geometry>;

const graticule = geoGraticule10();

/**
 * Radius of the drawn sphere. Clamped: a pane still being laid out can
 * measure zero, and canvas throws on a negative radius — which used to take
 * the whole app down with it.
 */
function sphereRadius(w: number, h: number, zoom: number): number {
  return Math.max(1, (Math.min(w, h) / 2 - 6) * zoom);
}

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
  /**
   * Desktop only: take the height of the parent pane instead of a share of
   * the window, so the page never has to scroll to show the whole globe.
   */
  fill?: boolean;
  /** Tapping the sphere reports coordinates instead of selecting a pin. */
  pick?: { lat: number; lng: number } | null;
  onPick?: (coords: { lat: number; lng: number }) => void;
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
    const resize = () => {
      // A container mid-layout reports 0; keep the last good size instead.
      if (el.clientWidth <= 0) return;
      const desktop = window.innerWidth >= 1024;
      if (props.fill && desktop && el.clientHeight > 0) {
        // The pane already has the right height; just occupy it.
        setSize({ w: el.clientWidth, h: el.clientHeight });
        return;
      }
      setSize({
        w: el.clientWidth,
        h: props.height ?? Math.min(el.clientWidth, Math.max(280, window.innerHeight * 0.46)),
      });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    // The pane is what actually changes height when the window does; watching
    // both means a missed notification on either still resizes the globe.
    if (el.parentElement) observer.observe(el.parentElement);
    window.addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [props.height, props.fill]);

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
        .scale(sphereRadius(w, h, zoom))
        .rotate([rotation[0], rotation[1]])
        .clipAngle(90);
    }
    return geoNaturalEarth1()
      .translate([w / 2 + rotation[0] * 2 * zoom, h / 2 + rotation[1] * 2 * zoom])
      .scale(Math.max(1, (w / 6.1) * zoom));
  }, [props.mode, size, rotation, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (size.w < 24 || size.h < 24) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    const palette = window.matchMedia('(prefers-color-scheme: dark)').matches ? DARK : LIGHT;
    const path = geoPath(projection, ctx);
    const cx = size.w / 2;
    const cy = size.h / 2;
    const radius = sphereRadius(size.w, size.h, zoom);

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

      // Pins scale with the drawn globe, so they read the same on a phone
      // and on a 700px desktop sphere.
      const unit = Math.max(1, Math.min(size.w, size.h) / 340);
      const r = Math.min((3.2 + Math.sqrt(point.count) * 1.8) * unit, 18);
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r + 1.4 * unit, 0, Math.PI * 2);
      ctx.fillStyle = palette.pinRing;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
      ctx.fillStyle = selected ? palette.pinSelected : palette.pin;
      ctx.fill();

      if (point.count > 1 && r >= 7) {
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
        props.mode === 'globe' &&
        geoDistance([props.pick.lng, props.pick.lat], center) > Math.PI / 2;
      const xy = behind ? null : projection([props.pick.lng, props.pick.lat]);
      if (xy) {
        const unit = Math.max(1, Math.min(size.w, size.h) / 340);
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
  }, [
    projection,
    props.points,
    props.selectedKey,
    props.mode,
    props.view,
    props.pick,
    size,
    rotation,
    zoom,
  ]);

  const pointerPos = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    // With `fill`, this wrapper takes the pane's height so measuring it
    // gives the space available rather than the canvas's own last size.
    <div className={`relative w-full ${props.fill ? 'lg:h-full' : ''}`}>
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

          if (props.onPick) {
            // Outside the disc there is no globe to place a point on.
            if (props.mode === 'globe') {
              const radius = sphereRadius(size.w, size.h, zoom);
              if (Math.hypot(x - size.w / 2, y - size.h / 2) > radius) return;
            }
            const inverted = projection.invert?.([x, y]);
            if (
              inverted &&
              Number.isFinite(inverted[0]) &&
              Number.isFinite(inverted[1]) &&
              Math.abs(inverted[1]) <= 90 &&
              Math.abs(inverted[0]) <= 180
            ) {
              props.onPick({ lat: inverted[1], lng: inverted[0] });
            }
            return;
          }

          const center: [number, number] =
            props.mode === 'globe' ? [-rotation[0], -rotation[1]] : [0, 0];
          let best: { key: string; dist: number } | null = null;
          for (const point of props.points) {
            if (props.mode === 'globe' && geoDistance([point.lng, point.lat], center) > Math.PI / 2)
              continue;
            const xy = projection([point.lng, point.lat]);
            if (!xy) continue;
            const dist = Math.hypot(xy[0] - x, xy[1] - y);
            const hit = 24 * Math.max(1, Math.min(size.w, size.h) / 340);
            if (dist < hit && (!best || dist < best.dist)) best = { key: point.key, dist };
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
            <Icon name={spinning ? 'pause' : 'play'} size={12} strokeWidth={2} />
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
