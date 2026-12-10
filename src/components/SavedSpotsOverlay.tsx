import React, { useState } from 'react';
import { ArrowLeft, Bookmark, Plus, Search, Trash2 } from 'lucide-react';
import type { LatLngLiteral, SavedSpot } from '../types/location';

interface SavedSpotsOverlayProps {
  open: boolean;
  spots: SavedSpot[];
  t: Record<string, string>;
  onClose: () => void;
  onSelectSpot: (coords: LatLngLiteral, name: string) => void;
  onDeleteSpot: (id: string) => void;
  onOpenAddCoordinate: () => void;
}

function formatSpotDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatCoord(val: number): string {
  const rounded6 = Number(val.toFixed(6));
  return Math.abs(val - rounded6) > 1e-8 ? val.toFixed(7) : val.toFixed(6);
}

export const SavedSpotsOverlay: React.FC<SavedSpotsOverlayProps> = ({
  open,
  spots,
  t,
  onClose,
  onSelectSpot,
  onDeleteSpot,
  onOpenAddCoordinate,
}) => {
  const [query, setQuery] = useState('');

  if (!open) return null;

  const filtered = spots.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.lat.toFixed(6).includes(q) ||
      s.lng.toFixed(6).includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F4F5F7]">
      {/* Minimal Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 shadow-xs">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="flex-1 truncate font-display text-base font-bold text-slate-900">
          {t.tabSaved}
        </h1>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenAddCoordinate();
          }}
          aria-label={t.inputCoordTitle}
          className="flex h-11 w-11 items-center justify-center rounded-full text-[#0866FF] hover:bg-blue-50"
        >
          <Plus className="h-5 w-5" />
        </button>
      </header>

      {/* Search Bar */}
      {spots.length > 0 && (
        <div className="shrink-0 px-3 pt-3">
          <div className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-xs">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.savedSearchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Dark Cards List (Exact Match to Reference Screenshot) */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {filtered.length === 0 ? (
          <div className="mx-auto mt-12 max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-3 shadow-xs">
            <Bookmark className="mx-auto h-8 w-8 text-slate-300" />
            <div className="text-sm font-bold text-slate-800">{t.noSavedSpots}</div>
            <p className="text-xs leading-relaxed text-slate-500">{t.noSavedSpotsDesc}</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAddCoordinate();
              }}
              className="inline-flex h-10 items-center justify-center rounded-full bg-[#3F434A] px-5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {t.inputCoordTitle}
            </button>
          </div>
        ) : (
          filtered.map((spot) => (
            <div
              key={spot.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                onSelectSpot({ lat: spot.lat, lng: spot.lng }, spot.name);
                onClose();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSpot({ lat: spot.lat, lng: spot.lng }, spot.name);
                  onClose();
                }
              }}
              className="group relative flex cursor-pointer items-center gap-3.5 rounded-2xl bg-gradient-to-b from-[#3E3F42] to-[#262729] px-4 py-3.5 text-white shadow-[0_6px_16px_rgba(0,0,0,0.16)] transition-transform active:scale-[0.99]"
            >
              {/* Left White App Icon Thumbnail */}
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm">
                <img
                  src="/icon.svg"
                  alt={spot.name}
                  className="h-full w-full object-contain"
                />
              </div>

              {/* 4-Row Key-Value Telemetry Grid */}
              <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">Name</span>
                  <span className="truncate font-semibold text-white">{spot.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">Date</span>
                  <span className="font-mono-tabular text-slate-200">
                    {formatSpotDate(spot.createdAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">Latitude</span>
                  <span className="font-mono-tabular font-medium text-white">
                    {formatCoord(spot.lat)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">Longitude</span>
                  <span className="font-mono-tabular font-medium text-white">
                    {formatCoord(spot.lng)}
                  </span>
                </div>
              </div>

              {/* Delete Trigger */}
              <button
                type="button"
                aria-label={t.deleteSpot}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSpot(spot.id);
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
