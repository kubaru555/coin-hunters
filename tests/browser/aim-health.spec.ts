import { test, expect } from '@playwright/test';

test('shoulder aiming clears every hero and zombie bars shrink on real projectile hits', async ({page},info) => {
  await page.goto('/');
  await expect(page.locator('#overlay-title')).toHaveText('Obroń park przed zombie!',{timeout:45000});
  await expect(page.locator('#presence-join')).toBeEnabled();
  await page.locator('#presence-nick').fill('Celownik i życie');await page.locator('#presence-join').click();
  await page.locator('#main-action').click();
  const heroes=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();g.clearCombat();
    const results=[];
    for(const skin of ['wolf','portos','duck','bear','dinosaur','penguin']){
      g.state.stage='ready';g.setSkin(skin);g.state.stage='wave';
      g.controller.setPosition(g.world.spawn.clone().set(16,.65,9));
      g.model.root.position.copyFrom(g.feet());g.heading.yaw=g.input.yaw=Math.PI;
      g.model.root.rotation.y=Math.PI;g.input.pitch=.2;g.input.firing=true;
      g.model.animate(0,false,false,false,0,true);g.updateCamera();
      const ray=g.camera.getForwardRay(12);
      const blocked=g.model.root.getChildMeshes().some((m:any)=>{
        m.computeWorldMatrix(true);return ray.intersectsMesh(m,false).hit;
      });
      results.push({skin,blocked});
    }
    g.input.firing=false;return results;
  });
  expect(heroes).toEqual(['wolf','portos','duck','bear','dinosaur','penguin'].map(skin=>({skin,blocked:false})));
  const health=await page.evaluate(()=>{
    const g=(window as any).__game;
    g.spawnWave();g.input.firing=true;g.input.pitch=.15;g.updateCamera();
    const z=g.zombies[0],target=g.camera.getForwardRay().origin.add(g.camera.getForwardRay().direction.scale(7));
    z.position.copyFrom(target);z.position.y-=.65;z.model.root.position.copyFrom(z.position);
    const initial=z.health;g.state.shotCooldown=0;g.shoot();g.input.firing=false;
    for(let i=0;i<60;i++)g.updateCombat(1/60);
    return{initial,remaining:z.health,fill:z.healthBar.fill.scaling.x,max:z.maxHealth,barAlive:z.healthBar.root.isEnabled()};
  });
  expect(health.remaining).toBe(health.initial-1);
  expect(health.fill).toBeCloseTo(health.remaining/health.max);
  expect(health.barAlive).toBeTruthy();
  await page.addStyleTag({content:'#game-overlay{display:none!important} #crosshair{display:block!important}'});
  await page.waitForTimeout(100);
  await page.locator('.game-board').screenshot({path:info.outputPath('shoulder-aim-health.png')});
});
