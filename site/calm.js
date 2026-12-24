// Somebody who asked their system for less motion gets the end of a movement at once.
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
