import { WAVES, WEAPONS, type Point, type WorldId, distance } from './config';

export type Stage = 'ready' | 'wave' | 'break' | 'won' | 'lost';
export type Chest = { position: Point; reward: number; opened: boolean };
export class GameState {
  stage: Stage = 'ready';
  world: WorldId = 'earth';
  paused = false;
  shopOpen = false;
  wave = 0;
  health = 5;
  coins = 0;
  weapon = 0;
  owned = new Set([0]);
  invulnerable = 0;
  shotCooldown = 0;
  elapsed = 0;
  startWave(joined: boolean) {
    if (!joined && this.stage === 'ready') return false;
    if (this.world !== 'earth' || this.paused || !['ready', 'break'].includes(this.stage)) return false;
    this.wave++;
    this.stage = 'wave';
    this.shotCooldown = 0;
    return true;
  }
  completeWave() {
    if (this.stage !== 'wave') return;
    this.health = Math.min(5, this.health + 1);
    this.stage = this.wave === WAVES.length ? 'won' : 'break';
  }
  buy(index: number, inside: boolean) {
    const weapon = WEAPONS[index];
    if (this.stage !== 'break' || !this.shopOpen || !inside || !weapon || this.owned.has(index)
      || index <= this.weapon || this.coins < weapon.price) return false;
    this.coins -= weapon.price;
    this.weapon = index;
    this.owned.add(index);
    return true;
  }
  hurt(force = false) {
    if (!['wave', 'break'].includes(this.stage) || (!force && this.invulnerable > 0)) return false;
    this.health--;
    this.invulnerable = 1;
    if (this.health <= 0) this.stage = 'lost';
    return true;
  }
  tick(dt: number) {
    if (this.paused || !['wave', 'break'].includes(this.stage)) return false;
    this.elapsed += dt;
    if (this.world === 'earth') {
      this.invulnerable = Math.max(0, this.invulnerable - dt);
      this.shotCooldown = Math.max(0, this.shotCooldown - dt);
    }
    return true;
  }
  reset() { Object.assign(this, new GameState()); }
}
export function chestRewards(random = Math.random) {
  const rewards = [0, 0, 0, ...Array.from({ length: 3 }, () => 1 + Math.floor(random() * 3))];
  for (let i = rewards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rewards[i], rewards[j]] = [rewards[j], rewards[i]];
  }
  return rewards;
}
export function canInteract(a: Point, b: Point, clear: (a: Point, b: Point) => boolean, range = 1.2) {
  return distance(a, b) <= range && clear(a, b);
}
// Continuous segment/sphere test: keeps fast bullets and different floors correct.
export function segmentSphere(a: Point, b: Point, center: Point, radius: number) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const ox = a.x - center.x, oy = a.y - center.y, oz = a.z - center.z;
  const aa = dx * dx + dy * dy + dz * dz;
  const cc = ox * ox + oy * oy + oz * oz - radius * radius;
  if (cc <= 0) return 0;
  if (aa === 0) return Infinity;
  const bb = 2 * (ox * dx + oy * dy + oz * dz);
  const discriminant = bb * bb - 4 * aa * cc;
  if (discriminant < 0) return Infinity;
  const t = (-bb - Math.sqrt(discriminant)) / (2 * aa);
  return t >= 0 && t <= 1 ? t : Infinity;
}
