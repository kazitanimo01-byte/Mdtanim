import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Crosshair } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { LatLngLiteral } from '../types/location';

interface PlaceInputFieldProps {
  label: string;
  placeholder: string;
  valueText: string;
  onChangeText: (val: string) => void;
  onSelectPlace: (coords: LatLngLiteral, label: string) => void;
  onPickOnMap: () => void;
  onUseCurrentPin: () => void;
  pickActive: boolean;
  pickOnMapLabel: string;
  useCurrentPinLabel: string;
  dotColorClass: string;
}

export const PlaceInputField: React.FC<PlaceInputFieldProps> = ({
  label,
  placeholder,
  valueText,
  onChangeText,
  onSelectPlace,
  onPickOnMap,
  onUseCurrentPin,
  pickActive,
  pickOnMapLabel,
  useCurrentPinLabel,
  dotColorClass,
}) => {
  const placesLib = useMapsLibrary('places');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { suggestions, resetSession } = useAutocompleteSuggestions(valueText);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      const text = suggestion.placePrediction.text.text;
      try {
        await place.fetchFields({ fields: ['displayName', 'location'] });
        if (place.location) {
          onSelectPlace(
            {
              lat: Number(place.location.lat().toFixed(6)),
              lng: Number(place.location.lng().toFixed(6)),
            },
            place.displayName || text
          );
        }
        setOpen(false);
        resetSession();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Route place fetch error:', err);
      }
    },
    [placesLib, onSelectPlace, resetSession]
  );

  return (
    <div ref={wrapRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotColorClass}`} />
          <span>{label}</span>
        </label>
        <div className="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={onUseCurrentPin}
            className="font-medium text-slate-500 hover:text-[#1A73E8] whitespace-nowrap"
          >
            {useCurrentPinLabel}
          </button>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <button
            type="button"
            onClick={onPickOnMap}
            className={`flex items-center gap-1 font-medium whitespace-nowrap ${
              pickActive ? 'text-[#1A73E8] underline' : 'text-slate-500 hover:text-[#1A73E8]'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            <span>{pickOnMapLabel}</span>
          </button>
        </div>
      </div>

      <input
        type="text"
        value={valueText}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChangeText(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className={`h-10 w-full rounded-lg border px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1A73E8] focus:outline-none ${
          pickActive ? 'border-[#1A73E8] bg-blue-50/40' : 'border-slate-200 bg-white'
        }`}
      />

      {open && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-40 mt-1 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelect(s)}
                  className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left text-xs text-slate-800 hover:bg-slate-50"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
