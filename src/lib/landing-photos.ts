// Photos for the landing page: Unsplash CDN, free to use under the Unsplash License.
// Credits are shown in the page footer (not required by the license, but fair).
const unsplash = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=70`;

export const PHOTOS = {
  hero: { src: unsplash('photo-1641825828856-4fce6a159ff0'), alt: 'Red car parked in front of a building', by: 'C Joyful' },
  oil: {
    src: unsplash('photo-1643700973089-baa86a1ab9ee'),
    alt: 'Mechanic changing the oil of a car',
    by: 'Jimmy Nilsson Masth',
  },
  tires: {
    src: unsplash('photo-1764015805414-df7de89d405b'),
    alt: 'Mechanic using an impact wrench on a wheel',
    by: 'Lex',
  },
  inspection: {
    src: unsplash('photo-1771340012319-0b4fca008b54'),
    alt: 'Mechanic checking a car engine',
    by: 'Dextar Studio',
  },
  repair: {
    src: unsplash('photo-1708805282683-50a060eba80f'),
    alt: 'Gloved hand working on a car wheel',
    by: 'Zac Nielson',
  },
} as const;
