import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Compass,
  Menu,
  Navigation,
  Search,
  ShieldCheck,
  X,
  Gamepad2,
  Power,
  Globe,
  Lock,
  Unlock,
} from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { DrawerTab, Language, LatLngLiteral } from '../types/location';
import { PWAInstallButton } from './PWAInstallButton';

interface SearchBarProps {
  lang: Language;
  t: Record<string, string>;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onOpenTab: (tab: DrawerTab) => void;
  onSelectCoordinates: (coords: LatLngLiteral, label?: string) => void;
  isSpoofing: boolean;
  onToggleSpoofing: () => void;
  isLocked: boolean;
  onToggleLock: () => void;
  joystickOpen: boolean;
  onToggleJoystick: () => void;
  onToggleLang: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  lang,
  t,
  drawerOpen,
  onToggleDrawer,
  onOpenTab,
  onSelectCoordinates,
  isSpoofing,
  onToggleSpoofing,
  isLocked,
  onToggleLock,
  joystickOpen,
  onToggleJoystick,
  onToggleLang,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(query);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectPrediction = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      const displayLabel = suggestion.placePrediction.text.text;

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        if (place.location) {
          const lat = place.location.lat();
          const lng = place.location.lng();
          onSelectCoordinates({ lat, lng }, place.displayName || displayLabel);
          if (map) {
            if (place.viewport) {
              map.fitBounds(place.viewport);
            } else {
              map.panTo({ lat, lng });
              map.setZoom(16);
            }
          }
        }
        setQuery(displayLabel);
        setFocused(false);
        resetSession();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place detail fetch failed:', err);
      }
    },
    [placesLib, map, onSelectCoordinates, resetSession]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const parts = query
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 2) {
      const lat = Number(parts[0]);
      const lng = Number(parts[1]);
      if (
        !Number.isNaN(lat) &&
        !Number.isNaN(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        const coords = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
        onSelectCoordinates(coords);
        if (map) {
          map.panTo(coords);
          map.setZoom(16);
        }
        setFocused(false);
        return;
      }
    }
    if (suggestions.length > 0 && suggestions[0].placePrediction) {
      void handleSelectPrediction(suggestions[0]);
    }
  };

  const showDropdown = focused && (suggestions.length > 0 || isLoading || Boolean(error));

  return (
    <div
      className={`pointer-events-none fixed top-3 left-3 right-3 z-30 flex items-start gap-3 transition-transform duration-200 ${
        drawerOpen ? 'md:left-[396px]' : 'md:left-3'
      }`}
    >
      {/* Google Maps-style floating Search Pill */}
      <div ref={containerRef} className="pointer-events-auto relative w-full max-w-[392px]">
        <div className="flex h-12 items-center rounded-full bg-white px-2 shadow-[0_2px_8px_rgba(0,0,0,0.22)] ring-1 ring-black/5">
          <button
            type="button"
            onClick={onToggleDrawer}
            aria-label={drawerOpen ? t.hidePanel : t.showPanel}
            title={drawerOpen ? t.hidePanel : t.showPanel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1A73E8]"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex shrink-0 items-center gap-1.5 pr-1.5">
            <img
              src="/icon.svg"
              alt={t.appName}
              className="h-5 w-5 rounded-md shadow-xs"
            />
            <span className="font-display text-xs font-bold tracking-tight text-[#0866FF] whitespace-nowrap">
              {t.appShortName || t.appName}
            </span>
          </div>

          <input
            type="text"
            value={query}
            onFocus={() => setFocused(true)}
            onKeyDown={handleInputKeyDown}
            onChange={(e) => {
              setQuery(e.target.value);
              setFocused(true);
            }}
            placeholder={t.searchPlaceholder}
            className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                resetSession();
              }}
              aria-label="Clear search"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          <div className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

          <button
            type="button"
            onClick={() => onOpenTab('route')}
            title={t.directionsBtn}
            aria-label={t.directionsBtn}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#1A73E8] transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-[#1A73E8]"
          >
            <Navigation className="h-5 w-5" />
          </button>
        </div>

        {/* Autocomplete Dropdown */}
        {showDropdown && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_6px_24px_rgba(0,0,0,0.16)]">
            {isLoading && (
              <div className="flex items-center gap-2.5 px-4 py-3 text-xs text-slate-500">
                <Search className="h-3.5 w-3.5 animate-spin text-[#1A73E8]" />
                <span>{t.searching}</span>
              </div>
            )}

            {error && (
              <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-red-600">
                <span>{t.searchError}</span>
                <button
                  type="button"
                  onClick={retry}
                  className="font-semibold text-[#1A73E8] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.retry}
                </button>
              </div>
            )}

            {suggestions.length > 0 && (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {suggestions.map((s) => {
                  const pred = s.placePrediction;
                  if (!pred) return null;
                  return (
                    <li key={pred.placeId || pred.text.text}>
                      <button
                        type="button"
                        onClick={() => void handleSelectPrediction(s)}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                      >
                        <Compass className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span className="text-sm text-slate-800">{pred.text.text}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Google Maps-style floating category / quick controls strip */}
      <div className="pointer-events-auto hidden items-center gap-2 overflow-x-auto py-1 md:flex">
        <button
          type="button"
          onClick={onToggleSpoofing}
          className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors whitespace-nowrap ${
            isSpoofing
              ? 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          <span>{isSpoofing ? t.spoofActive : t.spoofPaused}</span>
        </button>

        <button
          type="button"
          onClick={onToggleLock}
          className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors whitespace-nowrap ${
            isLocked
              ? 'bg-amber-500 text-white hover:bg-amber-600'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          <span>{isLocked ? t.locationLocked : t.lockLocation}</span>
        </button>

        <button
          type="button"
          onClick={onToggleJoystick}
          className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-medium shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors whitespace-nowrap ${
            joystickOpen
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Gamepad2 className="h-3.5 w-3.5" />
          <span>{t.joystickToggle}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenTab('root')}
          className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-xs font-medium text-slate-700 shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors hover:bg-slate-50 whitespace-nowrap"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>{t.tabRoot}</span>
        </button>

        <PWAInstallButton lang={lang} onOpenApkTab={() => onOpenTab('root')} />

        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Toggle language"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors hover:bg-slate-50 whitespace-nowrap"
        >
          <Globe className="h-3.5 w-3.5 text-slate-500" />
          <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
        </button>
      </div>
    </div>
  );
};
