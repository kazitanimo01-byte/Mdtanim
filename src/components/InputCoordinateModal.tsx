import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import type { LatLngLiteral } from '../types/location';

interface InputCoordinateModalProps {
  open: boolean;
  initialCoords: LatLngLiteral;
  initialLocked: boolean;
  t: Record<string, string>;
  onClose: () => void;
  onSaveCoordinate: (coords: LatLngLiteral, name: string, lockAfter: boolean) => void;
}

export const InputCoordinateModal: React.FC<InputCoordinateModalProps> = ({
  open,
  initialCoords,
  initialLocked,
  t,
  onClose,
  onSaveCoordinate,
}) => {
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [nameText, setNameText] = useState('');
  const [lockAfter, setLockAfter] = useState(initialLocked);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setLatText(initialCoords.lat.toFixed(6));
      setLngText(initialCoords.lng.toFixed(6));
      setNameText('');
      setLockAfter(initialLocked);
      setError('');
    }
  }, [open, initialCoords, initialLocked]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latText.trim());
    const lng = Number(lngText.trim());
    if (
      !latText.trim() ||
      !lngText.trim() ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setError(t.invalidCoords);
      return;
    }

    const cleanName =
      nameText.trim() || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    onSaveCoordinate(
      { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
      cleanName,
      lockAfter
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[340px] rounded-[28px] bg-[#F3F4F6] px-6 pt-6 pb-6 shadow-[0_20px_50px_rgba(0,0,0,0.3)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.cancel}
          className="absolute top-3.5 right-3.5 flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-black/5 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="mb-5 text-center font-display text-lg font-bold text-slate-700">
          {t.inputCoordTitle}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              type="text"
              inputMode="decimal"
              value={latText}
              onChange={(e) => setLatText(e.target.value)}
              placeholder={t.latitudePlaceholder}
              className="w-full border-b border-slate-400/80 bg-transparent py-2 text-center font-mono-tabular text-sm text-slate-900 placeholder:font-sans placeholder:italic placeholder:text-slate-500 focus:border-[#0866FF] focus:outline-none"
            />
          </div>

          <div>
            <input
              type="text"
              inputMode="decimal"
              value={lngText}
              onChange={(e) => setLngText(e.target.value)}
              placeholder={t.longitudePlaceholder}
              className="w-full border-b border-slate-400/80 bg-transparent py-2 text-center font-mono-tabular text-sm text-slate-900 placeholder:font-sans placeholder:italic placeholder:text-slate-500 focus:border-[#0866FF] focus:outline-none"
            />
          </div>

          <div>
            <input
              type="text"
              value={nameText}
              onChange={(e) => setNameText(e.target.value)}
              placeholder={t.nameCoordPlaceholder}
              className="w-full border-b border-slate-400/80 bg-transparent py-2 text-center text-sm text-slate-900 placeholder:italic placeholder:text-slate-500 focus:border-[#0866FF] focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-center gap-2 pt-1 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={lockAfter}
              onChange={(e) => setLockAfter(e.target.checked)}
              className="h-4 w-4 accent-[#0866FF]"
            />
            <Lock className="h-3.5 w-3.5 text-amber-600" />
            <span>{t.setAndLock}</span>
          </label>

          {error && (
            <p className="text-center text-xs font-medium text-red-600">{error}</p>
          )}

          <button
            type="submit"
            className="mt-2 flex h-11 w-full items-center justify-center rounded-full bg-[#3F434A] px-6 text-xs font-semibold tracking-wider text-white uppercase shadow-md transition-colors hover:bg-slate-800 active:scale-[0.98]"
          >
            {t.saveCoordinateBtn}
          </button>
        </form>
      </div>
    </div>
  );
};
