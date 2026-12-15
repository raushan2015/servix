// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect, useState } from 'react';
import { LogoMark } from '@servix/ui';
import { t } from '@/lib/i18n';

const SLIDES: readonly { src: string; hasEmbeddedBrand: boolean }[] = [
  { src: '/images/brand/mt-fuji-card.jpg', hasEmbeddedBrand: false },
  { src: '/images/brand/bouddha-card.jpg', hasEmbeddedBrand: false },
  { src: '/images/brand/great-wall-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/iguazu-falls-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/lake-baikal-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/mumbai-heritage-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/royal-exhibition-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/statue-of-liberty-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/sydney-opera-house-card.jpg', hasEmbeddedBrand: true },
  { src: '/images/brand/wadi-rum-card.jpg', hasEmbeddedBrand: true },
];
const SLIDE_INTERVAL_MS = 5000;

/** Sidebar card with a rotating background slideshow and the page's tagline (bottom of the sidebar). */
export function PromoCard({
  lines,
  sub,
  large,
  compact,
  className,
}: {
  lines: string[];
  sub?: string[];
  large?: boolean;
  /** Tighter type for the busy My Server sidebar. */
  compact?: boolean;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % SLIDES.length);
    }, SLIDE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const activeSlide = SLIDES[index];

  return (
    <div
      className={`relative ml-[0.5rem] overflow-hidden rounded-[0.5rem] border border-[#102139] bg-[#0b1a3a] ${className ?? ''}`}
    >
      {SLIDES.map((slide, i) => (
        <div
          key={slide.src}
          aria-hidden="true"
          className={`absolute inset-0 bg-cover bg-bottom transition-opacity duration-700 ${
            i === index ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ backgroundImage: `url('${slide.src}')` }}
        />
      ))}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-[5] h-[55%] bg-gradient-to-b from-[#061326]/70 via-[#061326]/25 to-transparent transition-opacity duration-700 ${
          activeSlide?.hasEmbeddedBrand ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div className={`relative z-10 px-[1.2rem] ${compact ? 'pt-[0.9rem]' : 'pt-[1.9rem]'}`}>
        <p className={`font-light text-white/90 ${large ? 'text-[1.6rem] leading-[1.9rem]' : compact ? 'text-[0.98rem] leading-[1.1rem]' : 'text-[1.15rem] leading-[1.55rem]'}`}>
          {lines.map((l, i) => (
            <span key={i} className="block">
              {t(l)}
            </span>
          ))}
        </p>
        {sub && (
          <p className="mt-[1.1rem] text-[0.95rem] leading-[1.35rem] font-light text-white/80">
            {sub.map((l, i) => (
              <span key={i} className="block">
                {t(l)}
              </span>
            ))}
          </p>
        )}
      </div>
      <div
        className={`absolute right-0 bottom-[0.8rem] left-0 z-10 flex items-center justify-center gap-[0.4rem] pl-[2.5rem] text-[0.72rem] font-medium tracking-[0.3em] text-white/45 transition-opacity duration-700 ${
          activeSlide?.hasEmbeddedBrand ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <LogoMark className="h-[0.7rem] w-[0.7rem] opacity-60" glow={false} />
        {t('SERVIX by TECHSHAN')}
      </div>
    </div>
  );
}
