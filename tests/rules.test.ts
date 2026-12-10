import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameState, canInteract, chestRewards, segmentSphere } from '../src/rules';
import { PLAYER_SPEED, WAVES, WEAPONS, zombieStatsForWave } from '../src/config';

test('presence gates a new game; five waves heal, progress, and finish once', () => {
  const game = new GameState();
  assert.equal(game.startWave(false), false);
  for (let wave = 1; wave <= 5; wave++) {
    assert.equal(game.startWave(wave === 1), true);
    assert.equal(game.wave, wave);
    assert.equal(game.startWave(true), false);
    game.health = 4; game.completeWave();
    assert.equal(game.health, 5);
    assert.equal(game.stage, wave === 5 ? 'won' : 'break');
    game.completeWave(); assert.equal(game.wave, wave);
  }
  assert.equal(game.startWave(true), false);
  assert.deepEqual(WAVES.map(w => w.count), [6,8,10,12,14]);
});
test('shop requires a break and physical presence, charges once, reset clears purchases', () => {
  const game = new GameState(); game.coins = 20;
  assert.equal(game.buy(1,true),false);
  game.startWave(true); game.completeWave(); game.shopOpen = true; game.paused = true;
  assert.equal(game.buy(1,false),false);
  assert.equal(game.buy(1,true),true); assert.equal(game.coins,14);
  assert.equal(game.buy(1,true),false);
  assert.equal(game.buy(2,true),true); assert.equal(game.coins,0);
  assert.equal(game.buy(1,true),false);
  game.reset(); assert.equal(game.stage,'ready'); assert.equal(game.health,5); assert.equal(game.coins,0);
  assert.equal(game.weapon,0); assert.deepEqual([...game.owned],[0]);
});
test('pause and sky freeze earth timers; contact invulnerability and fatal fall', () => {
  const game=new GameState();game.startWave(true);game.shotCooldown=.3;game.invulnerable=1;
  game.paused=true;assert.equal(game.tick(.5),false);assert.equal(game.elapsed,0);
  game.paused=false;game.world='sky';game.tick(.5);assert.equal(game.shotCooldown,.3);assert.equal(game.invulnerable,1);
  game.world='earth';game.tick(.5);assert.equal(game.shotCooldown,0);assert.equal(game.invulnerable,.5);
  assert.equal(game.hurt(),false);assert.equal(game.hurt(true),true);assert.equal(game.health,4);
  game.health=1;game.hurt(true);assert.equal(game.stage,'lost');assert.equal(game.health,0);
  assert.equal(game.tick(1),false);
});
test('each new chest distribution contains exactly three empty chests and three rewards',()=>{
  for(let i=0;i<100;i++){const rewards=chestRewards();assert.equal(rewards.filter(n=>n===0).length,3);assert.ok(rewards.every(n=>n>=0&&n<=3));}
});
test('interactions reject walls and other floors, even when horizontal coordinates match',()=>{
  const p={x:0,y:.5,z:0};assert.ok(canInteract(p,{x:1,y:.3,z:0},()=>true));
  assert.equal(canInteract(p,{x:0,y:3,z:0},()=>true),false);
  assert.equal(canInteract(p,{x:1,y:.5,z:0},()=>false),false);
});
test('continuous 3D bullet hits find nearest intersection and reject another floor',()=>{
  const a={x:0,y:1,z:0},b={x:10,y:1,z:0};
  assert.ok(Math.abs(segmentSphere(a,b,{x:5,y:1,z:0},.5)-.45)<1e-8);
  assert.equal(segmentSphere(a,b,{x:5,y:3,z:0},.5),Infinity);
  assert.equal(segmentSphere(a,b,a,.5),0);
  assert.equal(segmentSphere(a,a,b,.5),Infinity);
});

test('classic is faster and takes fewer shots with every weapon; brute is slower and tougher in all waves',()=>{
  for(const wave of WAVES){
    const original={...wave};
    const classic=zombieStatsForWave(wave,'zombie-classic'),brute=zombieStatsForWave(wave,'zombie');
    assert.ok(classic.speed>wave.speed&&brute.speed<wave.speed);
    assert.ok(classic.speed<PLAYER_SPEED,'The player must still be able to outrun the fastest enemy');
    assert.ok(classic.health<wave.health&&brute.health>wave.health);
    for(const weapon of WEAPONS){
      assert.ok(Math.ceil(classic.health/weapon.damage)<Math.ceil(brute.health/weapon.damage),weapon.name);
    }
    assert.deepEqual(wave,original,'Type modifiers must not mutate the wave settings');
  }
  assert.deepEqual(WAVES.map(w=>zombieStatsForWave(w,'zombie-classic').health),[2,3,4,5,6]);
  assert.deepEqual(WAVES.map(w=>zombieStatsForWave(w,'zombie').health),[5,6,7,8,9]);
});

test('a weaker classic always spawns alive even if the wave starts with one health',()=>{
  assert.equal(zombieStatsForWave({count:6,health:1,speed:1},'zombie-classic').health,1);
});
