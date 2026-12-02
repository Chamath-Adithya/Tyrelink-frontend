export const heroFilmAssets = {
  desktop: '/videos/tyrelink-hero-race.mp4',
  mobile: '/videos/tyrelink-hero-race-mobile.mp4',
  poster: '/videos/tyrelink-hero-race-poster.webp',
};

// Match the cuts in both exports. Each headline has two lines at every viewport size.
export const heroFilmScenes = [
  { start: 0, title: ['Grip for the', 'road ahead.'], cta: 'Shop tyres', href: '/shop/' },
  { start: 4.5, title: ['The right tools', 'for the job.'], cta: 'Shop garage tools', href: '/category/garage-tools/' },
  { start: 8.75, title: ['Equip your', 'tyre workshop.'], cta: 'Shop equipment', href: '/category/garage-equipment/' },
  { start: 12.75, title: ['Find the right', 'fit for your car.'], cta: 'Find my tyre size', href: '/tools/' },
] as const;

export function heroFilmSceneAt(time: number) {
  for (let index = heroFilmScenes.length - 1; index > 0; index--) {
    if (time >= heroFilmScenes[index].start) return heroFilmScenes[index];
  }
  return heroFilmScenes[0];
}
