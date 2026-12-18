/** Vite `base` is `/skydark/`; files in `public/` are served at that root. */
const base = import.meta.env.BASE_URL.endsWith("/")
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export const publicLogoUrl = `${base}logo.png`;
export const publicFaviconUrl = `${base}favicon.png`;

/** Calendar weather hero background (`public/weather-card-bg.webp`, ~200 KB vs 2.1 MB PNG). */
export const weatherCardBackgroundUrl = `${base}weather-card-bg.webp`;

/** Compact calendar hero panorama (`public/weather-hero-bg.webp`, 1920x195 ≈ hero 9.87:1):
 * open lake on the left behind the weather text, whole family + pets on the right. */
export const weatherHeroBackgroundUrl = `${base}weather-hero-bg.webp`;
