import {test,expect} from '@playwright/test';

test('front showcase exposes each distinct articulated hero',async({page},info)=>{
  await page.goto('/');await expect(page.locator('#overlay-title')).toHaveText('Obroń park przed zombie!',{timeout:45000});
  for(const skin of ['wolf','portos','penguin','duck','bear','dinosaur']) {
    await page.locator(`[data-skin="${skin}"]`).click();
    const result=await page.evaluate(()=>{
      const g=(window as any).__game,m=g.model;
      const towardCamera=g.camera.position.subtract(m.root.position).normalize();
      const facing=m.root.position.clone().set(Math.sin(m.root.rotation.y),0,Math.cos(m.root.rotation.y));
      return{legs:m.legs.length,arms:m.arms.length,front:towardCamera.dot(facing),gait:m.gait};
    });
    expect(result.legs).toBe(skin==='wolf'||skin==='portos'?4:2);expect(result.front).toBeGreaterThan(.5);
    await page.waitForTimeout(100);
    if(info.project.name==='desktop')await page.locator('.game-board').screenshot({path:info.outputPath(`${skin}-showcase.png`)});
  }
});

test('orbit reveals the front without turning the hero; recenter and aim remain usable',async({page},info)=>{
  await page.goto('/');await expect(page.locator('#overlay-title')).toHaveText('Obroń park przed zombie!',{timeout:45000});
  await expect(page.locator('#presence-join')).toBeEnabled();await page.locator('#presence-nick').fill('Kamera');await page.locator('#presence-join').click();
  await page.locator('#main-action').click();
  const heading=await page.evaluate(()=>(window as any).__game.heading.yaw);
  if(info.project.name==='touch')await page.locator('#touch-camera').click();else await page.keyboard.press('v');
  await expect.poll(()=>page.evaluate(()=>{
    const g=(window as any).__game,offset=g.camera.position.subtract(g.position);
    return offset.x*Math.sin(g.heading.yaw)+offset.z*Math.cos(g.heading.yaw);
  }),{timeout:5000}).toBeGreaterThan(2);
  expect(await page.evaluate(()=>(window as any).__game.heading.yaw)).toBeCloseTo(heading,4);
  await page.locator('.game-board').screenshot({path:info.outputPath('front-in-game.png')});
  if(info.project.name==='touch')await page.locator('#touch-camera').click();else await page.keyboard.press('c');
  await expect.poll(()=>page.evaluate(()=>{
    const g=(window as any).__game,offset=g.camera.position.subtract(g.position);
    return offset.x*Math.sin(g.heading.yaw)+offset.z*Math.cos(g.heading.yaw);
  })).toBeLessThan(-2);
});

test('running toward the camera shows four moving paws; bipeds also swing both arms',async({page})=>{
  await page.goto('/');await expect(page.locator('#overlay-title')).toHaveText('Obroń park przed zombie!',{timeout:45000});
  await expect(page.locator('#presence-join')).toBeEnabled();await page.locator('#presence-nick').fill('Animacja');await page.locator('#presence-join').click();
  await page.locator('#main-action').click();
  await page.evaluate(()=>{const g=(window as any).__game;g.state.invulnerable=999;g.controller.setPosition(g.world.spawn.clone().set(16,.65,9.6));g.updateCamera();});
  await page.keyboard.down('s');
  await expect.poll(()=>page.evaluate(()=>{
    const g=(window as any).__game,offset=g.camera.position.subtract(g.position);
    const front=offset.x*Math.sin(g.heading.yaw)+offset.z*Math.cos(g.heading.yaw);
    return g.position.z>10&&front>2&&g.model.legs.length===4&&g.model.legs.some((leg:any)=>Math.abs(leg.rotation.x)>.15);
  })).toBeTruthy();
  await page.keyboard.up('s');
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.model.legs.every((leg:any)=>Math.abs(leg.rotation.x)<.05))).toBeTruthy();
  await page.evaluate(()=>{(window as any).__game.reset();});await page.locator('[data-skin="bear"]').click();await page.locator('#main-action').click();
  await page.evaluate(()=>{const g=(window as any).__game;g.controller.setPosition(g.world.spawn.clone().set(16,.65,9.6));g.updateCamera();});
  await page.keyboard.down('w');
  await expect.poll(()=>page.evaluate(()=>{
    const m=(window as any).__game.model;return m.arms.length===2&&m.arms.every((arm:any,i:number)=>Math.abs(arm.rotation.x)>.08&&arm.rotation.x*m.legs[i].rotation.x<0);
  })).toBeTruthy();
  await page.keyboard.up('w');
});
