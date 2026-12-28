export interface MedievalPainting {
  id: string;
  shortLabel: string;
  title: string;
  artist: string;
  year: string;
  src: string;
  categories: string[];
  accentHex: string;
}

export const MEDIEVAL_PAINTINGS: MedievalPainting[] = [
  {
    id: 'knight',
    shortLabel: 'Knight',
    title: 'Knight at the Crossroads',
    artist: 'Viktor Vasnetsov',
    year: '1878',
    src: '/paintings/knight-crossroads.jpg',
    categories: ['Coding Agents', 'MCP & Skills'],
    accentHex: '#6BB0BC',
  },
  {
    id: 'horsemen',
    shortLabel: 'Horsemen',
    title: 'Four Horsemen of the Apocalypse',
    artist: 'Viktor Vasnetsov',
    year: '1887',
    src: '/paintings/four-horsemen.jpg',
    categories: ['Leaks & Rumors'],
    accentHex: '#D8BA74',
  },
  {
    id: 'abbey',
    shortLabel: 'Abbey',
    title: 'The Abbey in the Oakwood',
    artist: 'Caspar David Friedrich',
    year: '1809',
    src: '/paintings/abbey-oakwood.jpg',
    categories: ['Evals & Harnesses'],
    accentHex: '#7CC3CE',
  },
  {
    id: 'isle',
    shortLabel: 'Isle',
    title: 'Isle of the Dead',
    artist: 'Arnold Böcklin',
    year: '1901',
    src: '/paintings/isle-of-the-dead.jpg',
    categories: ['Infra & Latency'],
    accentHex: '#8FBAC4',
  },
  {
    id: 'herd',
    shortLabel: 'Herd',
    title: 'Nocturne Herd',
    artist: 'Equus Atelier',
    year: '2026',
    src: '/ethereal-horses.jpg',
    categories: ['Models & Weights'],
    accentHex: '#6BB0BC',
  },
];

export function getPaintingForCategory(category?: string): MedievalPainting {
  if (!category) return MEDIEVAL_PAINTINGS[0];
  return (
    MEDIEVAL_PAINTINGS.find((p) => p.categories.includes(category)) ||
    MEDIEVAL_PAINTINGS[0]
  );
}
