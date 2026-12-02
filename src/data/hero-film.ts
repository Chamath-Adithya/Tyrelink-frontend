export const heroFilmAssets = {
  desktop: '/videos/tyrelink-hero-race.mp4',
  mobile: '/videos/tyrelink-hero-race-mobile.mp4',
  poster: '/videos/tyrelink-hero-race-poster.webp',
};

// Cue times are seconds from the first frame of the edited master.
export const heroFilmScenes = [
  { start: 0, title: 'Tyres for the road ahead.', cta: 'Shop tyres', href: '/shop/' },
  { start: 2.25, title: 'Find your tyre size.', cta: 'Find my tyre size', href: '/tools/' },
  { start: 4.5, title: 'Tools for the tyre bay.', cta: 'Explore garage tools', href: '/category/garage-tools/' },
  { start: 8.75, title: 'Equip your workshop.', cta: 'Browse garage equipment', href: '/category/garage-equipment/' },
  { start: 12.75, title: 'Tyres for the road ahead.', cta: 'Shop tyres', href: '/shop/' },
] as const;

export function heroFilmSceneAt(time: number) {
  return heroFilmScenes.findLast(scene => scene.start <= time) ?? heroFilmScenes[0];
}
