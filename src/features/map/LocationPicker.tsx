import { useEffect, useState } from 'react';
import { GlobeCanvas } from './GlobeCanvas';
import { countryName, nearestCity } from '../../lib/geo';
import {
  Field,
  GhostButton,
  PrimaryButton,
  Segmented,
  Sheet,
  inputCls,
} from '../../components/ui';
import type { PlaceValue } from '../../components/CityPicker';

/**
 * Drop a point by hand, for the places the bundled city list does not know:
 * a village, a campus, a boat. Tap the globe (or the flat map) to place it,
 * name it whatever you call it, and the nearest known city supplies the
 * country so the map's country counts still work.
 */
export function LocationPicker(props: {
  /** Name typed in the field before opening the picker, if any. */
  initialName?: string | null;
  initial?: { lat: number; lng: number } | null;
  onCancel: () => void;
  onConfirm: (place: PlaceValue) => void;
}) {
  const [mode, setMode] = useState<'globe' | 'flat'>('flat');
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(props.initial ?? null);
  const [name, setName] = useState(props.initialName?.trim() ?? '');
  const [nearby, setNearby] = useState<{ label: string; country: string | null; km: number } | null>(
    null,
  );
  const [looking, setLooking] = useState(false);

  useEffect(() => {
    if (!point) {
      setNearby(null);
      return;
    }
    let live = true;
    setLooking(true);
    void nearestCity(point.lat, point.lng).then((found) => {
      if (!live) return;
      setLooking(false);
      setNearby(
        found
          ? { label: found.city.name, country: found.city.country, km: Math.round(found.km) }
          : null,
      );
    });
    return () => {
      live = false;
    };
  }, [point]);

  const confirm = () => {
    if (!point) return;
    props.onConfirm({
      city: name.trim() || nearby?.label || 'Custom location',
      country: nearby?.country ?? null,
      lat: Number(point.lat.toFixed(4)),
      lng: Number(point.lng.toFixed(4)),
    });
  };

  return (
    <Sheet title="Place it yourself" onClose={props.onCancel} elevated>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs leading-relaxed text-muted">
            {point
              ? 'Tap again to move the point.'
              : mode === 'flat'
                ? 'Tap the map where they are. Drag to pan, use + to zoom in first.'
                : 'Rotate the globe, then tap where they are.'}
          </p>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              ['flat', 'Map'],
              ['globe', 'Globe'],
            ]}
          />
        </div>

        <div className="relative -mx-1">
          <GlobeCanvas
            mode={mode}
            view="pins"
            points={[]}
            selectedKey={null}
            onSelect={() => {}}
            pick={point}
            onPick={setPoint}
          />
        </div>

        {point ? (
          <>
            <div className="rounded-lg border border-line px-3 py-2.5">
              <div className="font-mono text-xs tabular-nums">
                {point.lat.toFixed(3)}, {point.lng.toFixed(3)}
              </div>
              <div className="mt-0.5 text-2xs text-muted">
                {looking
                  ? 'Looking up the nearest known place…'
                  : nearby
                    ? `Nearest known place: ${nearby.label}${
                        nearby.country ? `, ${countryName(nearby.country)}` : ''
                      } · about ${nearby.km} km away`
                    : 'No known place nearby.'}
              </div>
            </div>

            <Field label="What do you call this place?">
              <input
                className={inputCls}
                value={name}
                placeholder={nearby?.label ?? 'Place name'}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <p className="text-2xs text-muted">Nothing placed yet.</p>
        )}

        <div className="flex gap-2 pt-1">
          <GhostButton className="flex-1" onClick={props.onCancel}>
            Cancel
          </GhostButton>
          <PrimaryButton className="flex-1" disabled={!point} onClick={confirm}>
            Use this point
          </PrimaryButton>
        </div>
      </div>
    </Sheet>
  );
}
