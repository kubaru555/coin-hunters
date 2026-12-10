export const STEP = 1 / 60;
export const SCALE = 40;
export const PLAYER_SPEED = 4.5;
export const PLAYER_RADIUS = 0.3;
export const PLAYER_HEIGHT = 1.05;
export const GRAVITY = -18;
export const JUMP_SPEED = 6;
export const BULLET_SPEED = 10.5;
export const SKINS = {
  wolf: 'Wilk', duck: 'Pan Kaczor w stroju dinozaura', bear: 'Misiu w garniturze',
  dinosaur: 'Dinozaur w stroju słonia', portos: 'Portos król', penguin: 'Pingwin',
} as const;
export type Skin = keyof typeof SKINS;
// Alternating these models gives every existing (even-sized) wave a 50/50 mix.
export const ZOMBIE_SKINS = ['zombie-classic', 'zombie'] as const;
export type ZombieSkin = typeof ZOMBIE_SKINS[number];
export const WEAPONS = [
  { name: 'Miotacz groszku', price: 0, damage: 1, color: '#9fe36a' },
  { name: 'Wyrzutnia kości', price: 6, damage: 2, color: '#fff1ce' },
  { name: 'Wyrzutnia złotych kości', price: 14, damage: 3, color: '#ffd16d' },
];
export const WAVES = [
  { count: 6, health: 3, speed: 45 / SCALE }, { count: 8, health: 4, speed: 50 / SCALE },
  { count: 10, health: 5, speed: 55 / SCALE }, { count: 12, health: 6, speed: 60 / SCALE },
  { count: 14, health: 7, speed: 65 / SCALE },
];
export const ZOMBIE_TRAITS = {
  'zombie-classic': { healthOffset: -1, speedMultiplier: 1.25 },
  zombie: { healthOffset: 2, speedMultiplier: .75 },
} as const;

export function zombieStatsForWave(wave: typeof WAVES[number], kind: ZombieSkin) {
  const traits = ZOMBIE_TRAITS[kind];
  return {
    health: Math.max(1, wave.health + traits.healthOffset),
    speed: wave.speed * traits.speedMultiplier,
  };
}
export type Point = { x: number; y: number; z: number };
export type WorldId = 'earth' | 'sky';
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const BIOMES = [
  { id: 'forest', name: 'Las', x: 0, z: 0, w: 24, d: 19.2, color: '#527a42', species: ['sarna', 'królik', 'wilk'] },
  { id: 'winter', name: 'Zima', x: 24, z: 0, w: 24, d: 19.2, color: '#d9e9ea', species: ['pingwin', 'lis polarny', 'niedźwiedź polarny'] },
  { id: 'jungle', name: 'Dżungla', x: 0, z: 19.2, w: 24, d: 19.2, color: '#286849', species: ['małpa', 'papuga', 'jaguar'] },
  { id: 'desert', name: 'Pustynia', x: 24, z: 19.2, w: 24, d: 19.2, color: '#ddbc7c', species: ['wielbłąd', 'jaszczurka', 'skorpion'] },
];
export function randomSeed(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
