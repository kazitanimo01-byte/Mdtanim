import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/location';

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
  onOpenApkTab?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  compact = false,
  onOpenApkTab,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex shrink-0 items-center gap-1.5 rounded-full bg-[#34A853] font-semibold text-white shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors hover:bg-[#2d9248] whitespace-nowrap ${
          compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-xs'
        }`}
      >
        <Download className="h-3.5 w-3.5" />
        <span>{lang === 'bn' ? 'অ্যাপ ইনস্টল' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex shrink-0 items-center gap-1.5 rounded-full bg-white font-semibold text-slate-700 shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors hover:bg-slate-50 whitespace-nowrap ${
            compact ? 'h-9 px-3 text-xs' : 'h-10 px-3.5 text-xs'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5 text-[#1A73E8]" />
          <span>{lang === 'bn' ? 'হোমে যোগ' : 'Install'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
              <h3 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn' ? 'iPhone / iPad-এ ইনস্টল' : 'Install kazi on iPhone / iPad'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {lang === 'bn'
                  ? '১. নিচের Safari Share বাটনে ট্যাপ করুন।\n২. স্ক্রল করে "Add to Home Screen" সিলেক্ট করুন।'
                  : '1. Tap the Share button in Safari.\n2. Scroll down and tap "Add to Home Screen".'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 h-10 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Fallback button on desktop/non-prompt browsers that opens the APK + Install Kit
  if (onOpenApkTab) {
    return (
      <button
        type="button"
        onClick={onOpenApkTab}
        className={`flex shrink-0 items-center gap-1.5 rounded-full bg-white font-semibold text-slate-700 shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors hover:bg-slate-50 whitespace-nowrap ${
          compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3.5 text-xs'
        }`}
      >
        <Smartphone className="h-3.5 w-3.5 text-[#1A73E8]" />
        <span>APK</span>
      </button>
    );
  }

  return null;
};
