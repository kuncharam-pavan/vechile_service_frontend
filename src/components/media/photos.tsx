import type { ReactNode } from 'react';
import { Img } from '../ui/Misc';
import { cx } from '../ui/tones';
import { GarageIllustration, HeroBanner } from '../illustrations';

/**
 * Locally hosted photographs (frontend/public/images, licences in CREDITS.md).
 * Never hotlinked: every file ships with the app.
 */
export const PHOTOS = {
  login: '/images/auth-workshop.jpg',
  signup: '/images/auth-service-bay.jpg',
  dashboard: '/images/dashboard-workshop.jpg',
} as const;

/**
 * Thumbnails for service categories, matched by keywords in the category name.
 * Order matters: the first match wins, so the more specific groups come first
 * ("Two-Wheeler Service" is a two-wheeler category, not general servicing).
 */
const CATEGORY_PHOTOS: { match: RegExp; src: string }[] = [
  { match: /two.?wheel|motor.?cycle|motorbike|scooter|\bbikes?\b/i, src: '/images/categories/two-wheeler.jpg' },
  { match: /brake|suspension|steering|shock/i, src: '/images/categories/brakes.jpg' },
  { match: /tyre|tire|wheel|align|balanc/i, src: '/images/categories/tyres.jpg' },
  { match: /electric|battery|light|wiring|\bac\b|a\/c|air.?con/i, src: '/images/categories/electrical.jpg' },
  { match: /engine|transmission|gear|clutch|diagnos|cool/i, src: '/images/categories/engine.jpg' },
  { match: /body|paint|dent|wash|detail|clean|polish/i, src: '/images/categories/bodywork.jpg' },
  { match: /oil|lube|periodic|maint|servic/i, src: '/images/categories/maintenance.jpg' },
];
export const CATEGORY_FALLBACK_PHOTO = '/images/categories/general.jpg';

export function categoryPhoto(name: string | null | undefined): string {
  const n = name ?? '';
  return CATEGORY_PHOTOS.find((c) => c.match.test(n))?.src ?? CATEGORY_FALLBACK_PHOTO;
}

/** A photo that falls back to an inline SVG scene if the file cannot be loaded. */
export function Photo({
  src,
  alt,
  className,
  fallback = 'garage',
}: {
  src: string;
  alt: string;
  className?: string;
  fallback?: 'garage' | 'hero' | ReactNode;
}) {
  const art =
    fallback === 'garage' ? (
      <GarageIllustration className={cx('bg-ink-950 object-cover', className)} title={alt} />
    ) : fallback === 'hero' ? (
      <HeroBanner className={className} title={alt} />
    ) : (
      fallback
    );
  return <Img src={src} alt={alt} className={className} fallback={art} />;
}
