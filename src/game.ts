import {
  CharacterSupportedState, Engine, FreeCamera, Mesh, MeshBuilder, PhysicsCharacterController, Ray, Vector3,
} from './babylon';
import HavokPhysics from '@babylonjs/havok';
import havokUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import { BIOMES, BULLET_SPEED, GRAVITY, JUMP_SPEED, PLAYER_HEIGHT, PLAYER_RADIUS, PLAYER_SPEED, STEP, WAVES, WEAPONS, ZOMBIE_SKINS, zombieStatsForWave, type Skin, type WorldId } from './config';
import { character, ellipsoid, material, vector, type CharacterModel } from './models';
import { GameState, canInteract, segmentSphere } from './rules';
import { World, insideBuilding } from './world';
import { Input } from './input';
import { angleDelta, CharacterHeading, followAngle } from './camera';
import { createHealthBar } from './health-bar';

type Audio = { unlock(): unknown; play(name: string, variant?: number): unknown; stopAll(): void };
type Zombie = { model: CharacterModel; position: Vector3; health: number; maxHealth: number; healthBar: ReturnType<typeof createHealthBar>; speed: number; path: Vector3[]; timer: number; flash: number };
type Bullet = { mesh: Mesh; position: Vector3; velocity: Vector3; life: number; damage: number };
type Coin = { mesh: Mesh; position: Vector3; flight: number | null; start: Vector3 };
export class Game {
  state = new GameState();
  input: Input;
  worlds!: Record<WorldId, World>;
  cameras!: Record<WorldId, FreeCamera>;
  controllers!: Record<WorldId, PhysicsCharacterController>;
  models!: Record<WorldId, CharacterModel>;
  engine: Engine;
  zombies: Zombie[] = [];
  bullets: Bullet[] = [];
  coins: Coin[] = [];
  ready = false;
  error = '';
  skin: Skin = 'wolf';
  joined = false;
  grounded = false;
  lastSafe!: Vector3;
  quality: 'low' | 'standard' = 'standard';
  heading = new CharacterHeading();
  private cameraAim = 0;
  private cameraReturn: number | null = null;
  private cameraLookRevision = 0;
  private frontView = false;
  private shopDismissed = false;
  private accumulated = 0;
  private velocityY = 0;
  private recoil = 0;
  private uiTime = 0;
  private slowTime = 0;
  private qualityWarmup = 0;
  private lastStage = 'ready';
  constructor(canvas: HTMLCanvasElement, public audio: Audio, public refresh: () => void, public message: (s: string) => void) {
    this.engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false }, false);
    if (this.engine.webGLVersion < 2) { this.engine.dispose(); throw new Error('WebGL 2 is required'); }
    this.input = new Input(canvas, () => this.pause(), message);
    this.quality = this.input.touch ? 'low' : 'standard';
    window.addEventListener('resize', () => this.resize());
    new ResizeObserver(() => this.engine.resize()).observe(canvas);
    this.engine.onContextLostObservable.add(() => { this.pause(); this.message('Utracono dostęp do grafiki. Czekamy na przywrócenie obrazu.'); });
    this.engine.onContextRestoredObservable.add(() => { this.message('Grafika przywrócona. Wznów grę.'); });
  }
  get world() { return this.worlds[this.state.world]; }
  get controller() { return this.controllers[this.state.world]; }
  get camera() { return this.cameras[this.state.world]; }
  get model() { return this.models[this.state.world]; }
  get position() { return this.controller.getPosition(); }
  async initialize() {
    try {
      const response = await fetch(havokUrl, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`Physics download failed: ${response.status}`);
      const hk = await HavokPhysics({ wasmBinary: await response.arrayBuffer() });
      const earth = new World(this.engine, 'earth', hk), sky = new World(this.engine, 'sky', hk);
      this.worlds = { earth, sky };
      await earth.initialize();
      this.cameras = {} as Record<WorldId, FreeCamera>;
      this.controllers = {} as Record<WorldId, PhysicsCharacterController>;
      this.models = {} as Record<WorldId, CharacterModel>;
      for (const id of ['earth', 'sky'] as const) {
        const w = this.worlds[id];
        const camera = new FreeCamera('follow-camera', new Vector3(4, 3, 5), w.scene);
        camera.inputs.clear(); camera.minZ = .06; camera.maxZ = 100; camera.fov = .95;
        w.scene.activeCamera = camera; this.cameras[id] = camera;
        const controller = new PhysicsCharacterController(w.spawn.clone(), { capsuleHeight: PLAYER_HEIGHT, capsuleRadius: PLAYER_RADIUS }, w.scene);
        controller.shape.filterMembershipMask = 2;
        controller.shape.filterCollideMask = 1;
        controller.maxSlopeCosine = Math.cos(40 * Math.PI / 180); controller.maxStepHeight = .18; controller.keepDistance = .025;
        this.controllers[id] = controller;
        this.models[id] = character(w.scene, this.skin);
        this.models[id].root.rotation.y = this.heading.yaw;
        this.models[id].root.position.copyFrom(w.spawn).y -= PLAYER_HEIGHT / 2;
        this.models[id].root.getChildMeshes().forEach(mesh => w.shadows.addShadowCaster(mesh));
        // Flush static transforms and broadphase before the first controller query.
        w.scene.getPhysicsEngine()!._step(STEP);
      }
      this.lastSafe = earth.spawn.clone();
      this.ready = true; this.setQuality(this.quality); this.updateCamera(); this.refresh();
      this.engine.runRenderLoop(() => this.frame());
      this.message('Wybierz postać i dołącz przez nick, aby rozpocząć.');
    } catch (error) {
      console.error(error);
      this.error = 'Nie udało się uruchomić 3D. Potrzebujesz WebGL 2 i WebAssembly SIMD (iPhone: iOS 16.4 lub nowszy). Sprawdź połączenie i odśwież stronę.';
      this.ready = false; this.refresh();
    }
  }
  setSkin(skin: Skin) {
    if (this.state.stage !== 'ready') return;
    this.skin = skin;
    if (!this.models) return;
    for (const id of ['earth', 'sky'] as const) {
      this.models[id].root.getChildMeshes().forEach(mesh => this.worlds[id].shadows.removeShadowCaster(mesh));
      this.models[id].root.dispose();
      this.models[id] = character(this.worlds[id].scene, skin);
      this.models[id].root.rotation.y = this.heading.yaw;
      this.models[id].root.position.copyFrom(this.controllers[id].getPosition()).y -= PLAYER_HEIGHT / 2;
      this.models[id].root.getChildMeshes().forEach(mesh => this.worlds[id].shadows.addShadowCaster(mesh));
    }
  }
  setQuality(quality: 'low' | 'standard') {
    this.quality = quality; this.slowTime = 0; this.qualityWarmup = 0;
    this.engine.setHardwareScalingLevel(quality === 'low' ? 1.6 : Math.max(1, devicePixelRatio / 1.5));
    for (const w of Object.values(this.worlds || {})) w.scene.shadowsEnabled = quality === 'standard';
    this.engine.resize();
    const select = document.querySelector<HTMLSelectElement>('#quality'); if (select) select.value = quality;
  }
  resize() {
    this.engine.resize();
    if (this.input.portrait && ['wave', 'break'].includes(this.state.stage)) this.pause();
    this.refresh();
  }
  pause() {
    if (!['wave', 'break'].includes(this.state.stage)) return;
    this.state.paused = true; this.input.stop(); this.audio.stopAll(); this.accumulated = 0; this.refresh();
  }
  resume() {
    if (!this.ready || this.input.portrait || this.state.shopOpen) return;
    this.state.paused = false; this.audio.unlock(); this.input.capture(); this.accumulated = 0; this.refresh();
  }
  action() {
    this.audio.unlock();
    if (this.state.stage === 'won' || this.state.stage === 'lost') { this.reset(); return; }
    if (this.input.portrait) { this.message('Obróć telefon poziomo, aby rozpocząć.'); return; }
    if (this.state.paused) { this.resume(); return; }
    if (this.state.stage === 'ready' && this.ready && this.state.startWave(this.joined)) {
      this.updateCamera(); this.spawnWave(); this.resume();
    }
  }
  reset() {
    this.input.stop(); this.audio.stopAll(); this.clearCombat();
    this.state.reset(); this.lastStage = 'ready'; this.velocityY = 0; this.shopDismissed = false; this.recoil = 0;
    this.input.yaw = Math.PI; this.input.pitch = .2;
    this.heading.yaw = Math.PI; this.cameraAim = 0; this.cameraReturn = null; this.frontView = false;
    for (const w of Object.values(this.worlds)) {
      w.reset(); this.controllers[w.id].setPosition(w.spawn.clone()); this.controllers[w.id].setVelocity(Vector3.Zero());
      this.models[w.id].root.position.copyFrom(w.spawn).y -= PLAYER_HEIGHT / 2;
      this.models[w.id].root.rotation.y = this.heading.yaw;
    }
    this.lastSafe = this.world.spawn.clone(); this.updateCamera(); this.refresh();
    this.message('Wybierz postać i rozpocznij nową grę.');
  }
  clearCombat() {
    this.zombies.forEach(z => z.model.root.dispose()); this.zombies = [];
    this.bullets.forEach(b => b.mesh.dispose()); this.bullets = [];
    this.coins.forEach(c => c.mesh.dispose()); this.coins = [];
  }
  spawnWave() {
    const settings = WAVES[this.state.wave - 1], nav = this.worlds.earth.navigation;
    const candidates: Vector3[] = [];
    for (let z = 2; z < 37; z += 2) for (let x = 2; x < 47; x += 2) {
      const p = nav.getClosestPoint(new Vector3(x, 0, z));
      if (p && Vector3.Distance(p, this.position) > 5 && !this.world.buildings.some(b => insideBuilding(b, p))
        && nav.computePath(p, this.feet()).length > 1) candidates.push(p);
    }
    for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
    for (const p of candidates) {
      if (this.zombies.length >= settings.count) break;
      if (this.zombies.some(z => Vector3.Distance(z.position, p) < .9)) continue;
      const kind = ZOMBIE_SKINS[this.zombies.length % ZOMBIE_SKINS.length];
      const model = character(this.worlds.earth.scene, kind); model.root.position.copyFrom(p);
      const stats = zombieStatsForWave(settings, kind);
      const healthBar = createHealthBar(model.root, stats.health);
      this.zombies.push({ model, position: p.clone(), ...stats, maxHealth: stats.health, healthBar, path: [], timer: Math.random() * .3, flash: 0 });
    }
    if (this.zombies.length !== settings.count) throw new Error('Brak dostępnych miejsc dla pełnej fali zombie.');
    this.audio.play('waveStart'); this.message(`Fala ${this.state.wave}! Celuj i broń parku.`);
  }
  feet() { return this.position.subtract(new Vector3(0, PLAYER_HEIGHT / 2, 0)); }
  move(dt: number) {
    const previousPosition=this.position.clone();
    const axes = this.input.axes(), yaw = this.input.yaw;
    const support = this.controller.checkSupport(dt, new Vector3(0, -1, 0));
    // Support probes can still see the floor just after takeoff. Do not cancel
    // the upward velocity until the character has actually landed.
    this.grounded = support.supportedState === CharacterSupportedState.SUPPORTED && this.velocityY <= 0;
    const jump = this.input.takeJump();
    if (this.grounded) this.velocityY = jump ? JUMP_SPEED : 0;
    else this.velocityY += GRAVITY * dt;
    this.controller.setVelocity(new Vector3((Math.sin(yaw) * axes.z + Math.cos(yaw) * axes.x) * PLAYER_SPEED, this.velocityY,
      (Math.cos(yaw) * axes.z - Math.sin(yaw) * axes.x) * PLAYER_SPEED));
    this.controller.integrate(dt, support, new Vector3(0, GRAVITY, 0));
    this.world.scene.getPhysicsEngine()!._step(dt);
    const p = this.position;
    if (p.y < -5 || p.x < -.5 || p.x > this.world.width + .5 || p.z < -.5 || p.z > this.world.depth + .5) {
      if (this.state.hurt(true)) this.audio.play('hurt');
      this.controller.setPosition(this.lastSafe.clone()); this.controller.setVelocity(Vector3.Zero()); this.velocityY = 0;
      this.message('Powrót na bezpieczne podłoże. −1 serce.');
    } else if (this.grounded && p.x > .7 && p.x < this.world.width - .7 && p.z > .7 && p.z < this.world.depth - .7) this.lastSafe.copyFrom(p);
    this.model.root.position.copyFrom(this.position).y -= PLAYER_HEIGHT / 2;
    this.model.root.rotation.y = this.heading.update(yaw,axes.x,axes.z,this.input.aiming,dt);
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.model.aimPitch = this.input.pitch;
    const speed=Math.min(1,Math.hypot(this.position.x-previousPosition.x,this.position.z-previousPosition.z)/(PLAYER_SPEED*dt));
    this.model.animate(this.state.elapsed, speed, !this.grounded,
      this.state.invulnerable > 0 && Math.floor(this.state.invulnerable * 12) % 2 === 0, this.recoil,this.input.aiming,dt);
    this.model.gun.material = material(this.world.scene, WEAPONS[this.state.weapon].color);
  }
  updateCamera(dt?: number) {
    const seconds = dt ?? 0;
    if(this.input.takeReverse()) {
      this.frontView=!this.frontView;
      this.cameraReturn=this.heading.yaw+(this.frontView?Math.PI:0);
      this.cameraLookRevision=this.input.lookRevision;
    }
    if(this.input.takeRecenter()) {this.frontView=false;this.cameraReturn=this.heading.yaw;this.cameraLookRevision=this.input.lookRevision;}
    if(this.input.lookRevision!==this.cameraLookRevision || this.input.aiming)this.cameraReturn=null;
    if(this.cameraReturn!==null) {
      this.input.yaw=followAngle(this.input.yaw,this.cameraReturn,seconds,9);
      if(Math.abs(angleDelta(this.input.yaw,this.cameraReturn))<.005)this.cameraReturn=null;
    }
    const selecting=this.state.stage==='ready';
    const time=performance.now()/1000;
    const p = this.position;
    const yaw=selecting?this.heading.yaw+Math.PI+.24+Math.sin(time*.25)*.22:this.input.yaw;
    const pitch=selecting?.12:this.input.pitch;
    const aimTarget=Number(!selecting&&this.input.aiming);
    this.cameraAim=dt===undefined?aimTarget:this.cameraAim+(aimTarget-this.cameraAim)*(1-Math.exp(-seconds*12));
    const forward = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const feet=this.feet();
    const target=feet.add(new Vector3(0,selecting?this.model.focusHeight*.63:this.model.focusHeight+this.cameraAim*.12,0));
    const radius=selecting?3.5:this.input.distance+(3.6-this.input.distance)*this.cameraAim;
    const shoulder=selecting?0:this.cameraAim*1.05;
    const wanted = target.subtract(forward.scale(radius)).add(right.scale(shoulder));
    const wall = this.world.hit(target, wanted);
    const direction=wanted.subtract(target).normalize();
    const safe=wall?.hit?target.add(direction.scale(Math.max(.18,wall.distance-.18))):wanted;
    if(dt===undefined || wall?.hit)this.camera.position.copyFrom(safe);
    else if(seconds>0)Vector3.LerpToRef(this.camera.position,safe,1-Math.exp(-seconds*10),this.camera.position);
    // Test the damped position too: smoothing must never carry the camera through a wall.
    const obstruction=this.world.hit(target,this.camera.position);
    if(obstruction?.hit)this.camera.position.copyFrom(target.add(this.camera.position.subtract(target).normalize().scale(Math.max(.18,obstruction.distance-.18))));
    const menuOffset=selecting&&innerWidth>700?1.12:0;
    this.camera.setTarget(selecting?target.add(right.scale(menuOffset)):target.add(forward.scale(10)).add(right.scale(shoulder)));
    this.camera.fov=selecting?.70:.95-this.cameraAim*.18;
    for (const b of this.world.buildings) b.roof.visibility = insideBuilding(b, p) ? 0 : 1;
  }
  shoot() {
    if (this.state.shotCooldown > .000001) return;
    const direction = this.camera.getForwardRay().direction;
    const origin = this.camera.position.clone(), end = origin.add(direction.scale(70));
    const wall = this.world.hit(origin, end);
    let targetDistance = wall?.hit ? wall.distance : 70;
    for (const z of this.zombies) {
      const t = segmentSphere(origin, end, z.position.add(new Vector3(0, .65, 0)), .5);
      targetDistance = Math.min(targetDistance, t * 70);
    }
    const target = origin.add(direction.scale(targetDistance));
    this.heading.yaw=this.input.yaw;
    this.model.root.position.copyFrom(this.position).y-=PLAYER_HEIGHT/2;
    this.model.root.rotation.y=this.heading.yaw;
    const body = this.position.add(new Vector3(0, .12, 0));
    this.model.gun.computeWorldMatrix(true);
    const muzzle=Vector3.TransformCoordinates(new Vector3(0,0,.38),this.model.gun.getWorldMatrix());
    this.state.shotCooldown = .3; this.recoil = 1; this.audio.play('shot', this.state.weapon);
    if (!this.world.clear(body, muzzle)) return;
    const mesh = ellipsoid(this.world.scene, this.state.weapon ? 'bone-bullet' : 'pea-bullet', this.state.weapon ? [.12, .12, .3] : [.18, .18, .18], [muzzle.x, muzzle.y, muzzle.z], WEAPONS[this.state.weapon].color);
    mesh.isPickable = false;
    this.bullets.push({ mesh, position: muzzle, velocity: target.subtract(muzzle).normalize().scale(BULLET_SPEED), life: 2.5, damage: WEAPONS[this.state.weapon].damage });
  }
  updateCombat(dt: number) {
    if (this.state.stage === 'wave' && this.input.firing) this.shoot();
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i], next = b.position.add(b.velocity.scale(dt));
      const wall = this.world.hit(b.position, next);
      let first = wall?.hit ? wall.distance / Vector3.Distance(b.position, next) : Infinity;
      let target: Zombie | undefined;
      for (const z of this.zombies) {
        const t = segmentSphere(b.position, next, z.position.add(new Vector3(0, .65, 0)), .47);
        if (t < first) { first = t; target = z; }
      }
      b.life -= dt;
      if (target) {
        target.health -= b.damage; target.flash = .13; this.audio.play('hit');
        target.healthBar.update(target.health);
        if (target.health <= 0) {
          this.dropCoin(target.position); target.model.root.dispose(); this.zombies.splice(this.zombies.indexOf(target), 1);
        }
      }
      if (first < Infinity || b.life <= 0) { b.mesh.dispose(); this.bullets.splice(i, 1); }
      else { b.position.copyFrom(next); b.mesh.position.copyFrom(next); }
    }
    if (this.state.stage === 'wave' && this.zombies.length === 0) {
      this.state.completeWave(); this.bullets.forEach(b => b.mesh.dispose()); this.bullets = [];
      if (this.state.wave < WAVES.length) this.audio.play('waveEnd');
      this.message('Fala pokonana! +1 serce. Zbierz monety i wróć do sklepu w lesie.');
    }
  }
  updateZombies(dt: number) {
    const nav = this.world.navigation, feet = this.feet();
    for (const zombie of this.zombies) {
      zombie.timer -= dt; zombie.flash = Math.max(0, zombie.flash - dt);
      if (zombie.timer <= 0) {
        zombie.timer = .4; zombie.path = nav.computePathSmooth(zombie.position, feet, { stepSize: .25, maxSmoothPathPoints: 512 });
      }
      while (zombie.path.length && Vector3.Distance(zombie.position, zombie.path[0]) < .12) zombie.path.shift();
      if (zombie.path.length) {
        const delta = zombie.path[0].subtract(zombie.position), length = delta.length();
        zombie.position.addInPlace(delta.scale(Math.min(length, zombie.speed * dt) / Math.max(length, .0001)));
        zombie.model.root.rotation.y = Math.atan2(delta.x, delta.z);
      }
      zombie.model.root.position.copyFrom(zombie.position);
      zombie.model.animate(this.state.elapsed, zombie.path.length > 0, false, zombie.flash > 0);
      const center = zombie.position.add(new Vector3(0, PLAYER_HEIGHT / 2, 0));
      if (Vector3.Distance(center, this.position) < .8 && this.world.clear(center, this.position)) {
        if (this.state.hurt()) this.audio.play('hurt');
      }
    }
  }
  dropCoin(position: Vector3) {
    const mesh = MeshBuilder.CreateCylinder('coin', { diameter: .36, height: .07, tessellation: 12 }, this.worlds.earth.scene);
    mesh.rotation.x = Math.PI / 2; mesh.material = material(this.worlds.earth.scene, '#ffd16d'); mesh.isPickable = false;
    const p = position.add(new Vector3(0, .3, 0)); mesh.position.copyFrom(p);
    this.coins.push({ mesh, position: p, start: p.clone(), flight: null });
  }
  updateLoot(dt: number, pickup = true) {
    const mouth = this.position.add(new Vector3(0, .3, 0));
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i]; c.mesh.rotation.y += dt * 2;
      if (c.flight === null && pickup && (this.input.collecting || this.input.keys.has('e')) && canInteract(mouth, c.position, (a, b) => this.world.clear(vector(a), vector(b)))) c.flight = 0;
      if (c.flight !== null) {
        c.flight = Math.min(1, c.flight + dt * 3);
        c.mesh.position.copyFrom(Vector3.Lerp(c.start, mouth, c.flight));
        if (c.flight === 1) { this.state.coins++; this.audio.play('coin'); c.mesh.dispose(); this.coins.splice(i, 1); this.message('+1 moneta'); }
      }
    }
  }
  interactionTarget() {
    const chest = this.world.chests.filter(c => !c.opened).map(c => ({ kind: 'chest' as const, position: vector(c.position), chest: c }));
    return [...chest, { kind: 'portal' as const, position: this.world.portal, chest: undefined }]
      .filter(t => canInteract(this.position, t.position, (a,b) => this.world.clear(vector(a),vector(b))))
      .sort((a,b) => Vector3.Distance(this.position,a.position)-Vector3.Distance(this.position,b.position))[0];
  }
  interact() {
    const target = this.interactionTarget(); if (!target) return;
    if (target.kind === 'chest') {
      const c = target.chest!; c.opened = true; c.lid.rotation.x = -1; this.state.coins += c.reward;
      this.audio.play(c.reward ? 'treasure' : 'empty'); this.message(c.reward ? `Skarb! +${c.reward} monet.` : 'Ta skrzynia jest pusta.');
    } else {
      this.state.world = this.state.world === 'earth' ? 'sky' : 'earth';
      this.controller.setPosition(this.world.id === 'earth' ? this.world.portal.add(new Vector3(.8, 0, .25)) : this.world.spawn.clone());
      this.controller.setVelocity(Vector3.Zero()); this.velocityY = 0; this.input.release(); this.lastSafe = this.position.clone();
      this.model.root.position.copyFrom(this.position).y -= PLAYER_HEIGHT / 2;
      this.updateCamera(); this.audio.play('portal');
      this.message(this.state.world === 'sky' ? 'Niebo! Walka na ziemi czeka na Twój powrót.' : 'Powrót na ziemię.');
    }
  }
  get inShop() { return this.state.world === 'earth' && insideBuilding(this.world.buildings[0], this.position); }
  openShop() {
    this.state.shopOpen = true; this.state.paused = true; this.input.stop(); this.audio.stopAll(); this.refresh();
  }
  closeShop(nextWave = false) {
    if (!this.state.shopOpen || this.input.portrait) return;
    this.state.shopOpen = false; this.state.paused = false; this.shopDismissed = true;
    if (nextWave && this.state.startWave(this.joined)) this.spawnWave();
    this.resume();
  }
  buy(index: number) { if (this.state.buy(index, this.inShop)) this.audio.play('purchase'); this.refresh(); }
  step(dt: number) {
    if (!this.state.paused && this.state.world === 'earth' && ['won','lost'].includes(this.state.stage)) { this.updateLoot(dt, false); return; }
    if (!this.state.tick(dt)) return;
    this.move(dt); this.updateCamera(dt); this.world.updateAnimals(dt);
    if (this.input.takeInteraction()) this.interact();
    if (this.state.world === 'earth') {
      if (this.state.stage === 'wave') this.updateZombies(dt);
      if (this.state.stage !== 'lost') { this.updateCombat(dt); this.updateLoot(dt); }
      if (!this.inShop) this.shopDismissed = false;
      if (this.state.stage === 'break' && this.inShop && !this.shopDismissed) this.openShop();
    }
    if (['won', 'lost'].includes(this.state.stage) && this.lastStage !== this.state.stage) {
      this.input.stop(); this.audio.play(this.state.stage); this.message(this.state.stage === 'won' ? 'Park uratowany! Pokonano pięć fal.' : 'Koniec gry. Spróbuj ponownie.'); this.refresh();
    }
    if (this.lastStage !== this.state.stage) this.refresh();
    this.lastStage = this.state.stage;
  }
  frame() {
    const wallTime = Math.min(this.engine.getDeltaTime() / 1000, 1);
    const dt = Math.min(wallTime, .1);
    this.accumulated = Math.min(this.accumulated + dt, .1);
    while (this.accumulated >= STEP) {
      this.step(STEP); this.accumulated -= STEP;
    }
    if (this.state.stage==='ready') this.model.animate(performance.now()/1000,false,false,false,0,false,wallTime);
    if (!this.state.paused) this.updateCamera(this.state.stage==='ready'?wallTime:0);
    this.world.scene.render();
    this.uiTime += wallTime;
    if (this.uiTime > .15) { this.uiTime = 0; this.refresh(); }
    if (!this.state.paused && ['wave','break'].includes(this.state.stage)) {
      this.qualityWarmup += wallTime;
      if (this.qualityWarmup > 3) {
        this.slowTime = this.engine.getFps() < (this.input.touch ? 28 : 55) ? this.slowTime + wallTime : Math.max(0, this.slowTime - wallTime);
        if (this.slowTime > 4) {
          if (this.quality === 'standard') this.setQuality('low');
          else this.engine.setHardwareScalingLevel(Math.min(2.5, this.engine.getHardwareScalingLevel() + .25));
          this.slowTime = 0; this.message('Dostosowano jakość obrazu, aby poprawić płynność.');
        }
      }
    }
  }
  location() {
    if (!this.ready) return 'Ładowanie';
    if (this.state.world === 'sky') return 'Niebo';
    const p = this.position;
    return BIOMES.find(b => p.x >= b.x && p.x < b.x+b.w && p.z >= b.z && p.z < b.z+b.d)?.name || 'Ziemia';
  }
}
