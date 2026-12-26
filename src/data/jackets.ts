export const jackets = [
  { color: '#152b43', width: 3.1, height: 91 },
  { color: '#5c2832', width: 2.85, height: 84 },
  { color: '#284434', width: 3.6, height: 96 },
  { color: '#743e2b', width: 3.25, height: 89 },
  { color: '#193849', width: 2.8, height: 81 },
  { color: '#49344c', width: 3.85, height: 93 },
];

export function jacketIndex(id: string) {
  const hash = Array.from(id).reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return hash % jackets.length;
}
