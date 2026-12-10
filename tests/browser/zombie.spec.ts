import { test, expect } from '@playwright/test';

test('every wave mixes classic and brute zombies equally and both models still follow the player', async ({page},info) => {
  await page.goto('/');
  await expect(page.locator('#overlay-title')).toHaveText('Obroń park przed zombie!',{timeout:45000});
  await expect(page.locator('#presence-join')).toBeEnabled();
  await page.locator('#presence-nick').fill('Zombie 1 i 4');await page.locator('#presence-join').click();
  await page.locator('#main-action').click();
  const firstWave=await page.evaluate(()=>{
    const g=(window as any).__game;g.state.invulnerable=999;
    return g.zombies.map((z:any)=>({variant:z.model.root.metadata.designVariant,health:z.health,speed:z.speed,gait:z.model.gait,position:z.position.asArray()}));
  });
  expect(firstWave).toHaveLength(6);
  expect(firstWave.every((z:any)=>z.gait==='shuffle'&&z.health===(z.variant===1?2:5))).toBeTruthy();
  expect(firstWave.filter((z:any)=>z.variant===1)).toHaveLength(3);
  expect(firstWave.filter((z:any)=>z.variant===4)).toHaveLength(3);
  await expect.poll(()=>page.evaluate((positions:number[][])=>{
    const g=(window as any).__game;
    return [1,4].every(variant=>g.zombies.some((z:any,i:number)=>z.model.root.metadata.designVariant===variant&&Math.hypot(z.position.x-positions[i][0],z.position.z-positions[i][2])>.06));
  },firstWave.map((z:any)=>z.position))).toBeTruthy();
  const waves=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();const snapshots=[];
    for(let wave=1;wave<=5;wave++){
      g.clearCombat();g.state.stage='break';g.state.world='earth';g.state.wave=wave-1;g.state.paused=false;
      if(!g.state.startWave(true))throw new Error('Cannot start wave '+wave);g.spawnWave();
      snapshots.push(g.zombies.map((z:any)=>({variant:z.model.root.metadata.designVariant,health:z.health,speed:z.speed})));
    }
    g.pause();return snapshots;
  });
  for(let i=0;i<5;i++){
    expect(waves[i]).toHaveLength(6+i*2);
    expect(waves[i].filter((z:any)=>z.variant===1)).toHaveLength(3+i);
    expect(waves[i].filter((z:any)=>z.variant===4)).toHaveLength(3+i);
    expect(waves[i].every((z:any)=>z.health===(z.variant===1?2+i:5+i)&&Math.abs(z.speed-(45+i*5)/40*(z.variant===1?1.25:.75))<.001)).toBeTruthy();
  }
  const distances=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();g.state.invulnerable=999;
    g.controller.setPosition(g.world.spawn.clone().set(16,.65,9));
    g.zombies.slice(0,2).forEach((z:any,index:number)=>{
      z.position.set(15.6+index*.8,.08,11.5);z.path=[];z.timer=0;
    });
    const starts=g.zombies.slice(0,2).map((z:any)=>z.position.clone());
    for(let i=0;i<30;i++)g.updateZombies(1/60);
    return g.zombies.slice(0,2).map((z:any,index:number)=>({variant:z.model.root.metadata.designVariant,distance:z.position.subtract(starts[index]).length()}));
  });
  expect(distances.find((z:any)=>z.variant===1)!.distance).toBeGreaterThan(distances.find((z:any)=>z.variant===4)!.distance*1.4);
  await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();g.model.root.setEnabled(false);
    g.zombies.slice(2).forEach((other:any)=>other.model.root.setEnabled(false));
    g.zombies.slice(0,2).forEach((z:any,index:number)=>{
      z.position.copyFrom(g.world.spawn).set(3.2+index*1.5,.05,9.6);z.model.root.position.copyFrom(z.position);z.model.root.rotation.y=.12;
      for(let i=0;i<20;i++)z.model.animate(.2+i/60,true);
    });
    g.camera.position.copyFrom(g.world.spawn).set(4,1.45,13.8);
    g.camera.setTarget(g.world.spawn.clone().set(4,.77,9.6));g.camera.fov=.73;
  });
  await page.addStyleTag({content:'#game-overlay,#orientation,#shop,.hud{visibility:hidden!important}'});
  await page.locator('.game-board').screenshot({path:info.outputPath('zombies-classic-and-brute.png')});
});
