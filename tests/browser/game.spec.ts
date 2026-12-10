import { test, expect, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
async function load(page: Page, url = '/') {
  await page.goto(url);
  await expect(page.locator('#overlay-title')).toHaveText('Obroń park przed zombie!',{timeout:45000});
  await expect(page.locator('#presence-join')).toBeEnabled();
  await page.locator('#presence-nick').fill('Tester 3D');await page.locator('#presence-join').click();
  await expect(page.locator('#main-action')).toBeEnabled();
}
test('3D boots, presence gates start, a complete wave can finish and restart',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await expect(page.locator('#main-action')).toBeDisabled();
  await load(page);await page.locator('[data-skin="portos"]').click();
  await page.locator('#main-action').click();await expect(page.locator('#game-overlay')).toBeHidden();
  await expect(page.locator('#wave')).toContainText('Zombie: 6');
  await page.evaluate(()=>{const g=(window as any).__game;g.pause();g.zombies.forEach((z:any)=>z.model.root.dispose());g.zombies=[];g.state.wave=5;g.state.paused=false;g.step(1/60);});
  await expect(page.locator('#overlay-title')).toHaveText('Park uratowany!');
  await page.locator('#main-action').click();await expect(page.locator('.skins')).toBeVisible();
  await expect(page.locator('#coins')).toHaveText('◉ 0');expect(errors).toEqual([]);
});
test('pause freezes simulation, shop purchases and portal preserve earth state',async({page})=>{
  await load(page);await page.locator('#main-action').click();
  await page.evaluate(()=>{const g=(window as any).__game;g.pause();});
  const elapsed=await page.evaluate(()=>(window as any).__game.state.elapsed);
  await page.waitForTimeout(250);expect(await page.evaluate(()=>(window as any).__game.state.elapsed)).toBe(elapsed);
  await page.evaluate(()=>{
    const g=(window as any).__game;g.state.stage='break';g.state.coins=20;
    const b=g.world.buildings[0];g.controller.setPosition(g.world.spawn.clone().set(b.x+2,.65,b.z+1.6));g.openShop();
  });
  await expect(page.locator('#shop')).toBeVisible();await page.getByRole('button',{name:'Kup i wyposaż'}).first().click();
  await expect(page.locator('#coins')).toHaveText('◉ 14');
  await page.locator('#close-shop').click();
  expect(await page.evaluate(()=>document.activeElement?.id)).toBe('board');
  await page.evaluate(()=>{(window as any).__game.pause();});
  await page.evaluate(()=>{const g=(window as any).__game;g.state.shopOpen=false;g.controller.setPosition(g.world.portal.clone().addInPlaceFromFloats(.8,0,0));g.interact();});
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.state.world)).toBe('sky');
  const timers=await page.evaluate(()=>{const g=(window as any).__game;return [g.state.shotCooldown,g.zombies.map((z:any)=>z.position.asArray())];});
  await page.evaluate(()=>{const g=(window as any).__game;g.state.paused=false;g.input.active=true;g.step(.1);});
  expect(await page.evaluate(()=>{const g=(window as any).__game;return [g.state.shotCooldown,g.zombies.map((z:any)=>z.position.asArray())];})).toEqual(timers);
});
test('camera collision and elevated paths use real world geometry',async({page})=>{
  await load(page);
  const result=await page.evaluate(()=>{
    const g=(window as any).__game,w=g.world,b=w.buildings.find((b:any)=>b.accessible);
    const start=w.spawn.clone().set(b.x-5,0,b.z+1.3),end=start.clone().set(b.x+2,2.55,b.z+1.3);
    const path=w.navigation.computePathSmooth(start,end,{stepSize:.25});
    const wall=w.hit(start.clone().set(b.x+2,1,b.z-1),start.clone().set(b.x+2,1,b.z+1));
    return {path:path.map((p:any)=>[p.x,p.y,p.z]),wall:wall?.hit};
  });
  expect(result.path.length).toBeGreaterThan(2);expect(result.path.some((p:number[])=>p[1]>2)).toBeTruthy();expect(result.wall).toBeTruthy();
});
test('real projectiles damage zombies, respect a wall at the muzzle, and coins fly to the player',async({page})=>{
  await load(page);await page.locator('#main-action').click();
  const result=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();
    const victim=g.zombies[0],p=g.position.clone();
    victim.position.copyFrom(p).addInPlaceFromFloats(0,-.52,-2.5);victim.health=1;
    g.input.yaw=Math.PI;g.input.pitch=.2;g.updateCamera();g.state.shotCooldown=0;
    const count=g.zombies.length;g.shoot();
    for(let i=0;i<60;i++)g.updateCombat(1/60);
    const killed=g.zombies.length===count-1,coin=g.coins[0];
    if(coin){coin.position.copyFrom(p).addInPlaceFromFloats(0,0,-.3);coin.start.copyFrom(coin.position);g.input.collecting=true;for(let i=0;i<30;i++)g.updateLoot(1/60);}
    const b=g.world.buildings[0];
    // At the north wall, the barrel would extend through the wall if unchecked.
    g.controller.setPosition(p.set(b.x+2,.65,b.z-.1));g.input.yaw=0;g.updateCamera();g.state.shotCooldown=0;
    const before=g.bullets.length;g.shoot();
    return{killed,coins:g.state.coins,blocked:g.bullets.length===before};
  });
  expect(result).toEqual({killed:true,coins:1,blocked:true});
});
test('jump rises above ground, ignores a second jump and lands',async({page})=>{
  await load(page);await page.locator('#main-action').click();
  const heights=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();
    for(let i=0;i<60;i++)g.move(1/60);
    const floor=g.position.y;g.input.jump=true;g.move(1/60);
    let peak=g.position.y;
    for(let i=0;i<100;i++){if(i===15)g.input.jump=true;g.move(1/60);peak=Math.max(peak,g.position.y);}
    return{floor,peak,end:g.position.y};
  });
  expect(heights.peak-heights.floor).toBeGreaterThan(.8);expect(heights.peak-heights.floor).toBeLessThan(1.3);
  expect(Math.abs(heights.end-heights.floor)).toBeLessThan(.08);
});
test('fall returns to safe ground and the last heart produces the loss screen',async({page})=>{
  await load(page);await page.locator('#main-action').click();
  const result=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();g.state.paused=false;
    g.controller.setPosition(g.position.clone().set(100,-10,100));g.step(1/60);
    const rescued=g.state.health===4&&g.position.y>0&&g.position.x<48;
    g.state.health=1;g.controller.setPosition(g.position.clone().set(100,-10,100));g.step(1/60);
    return{rescued,health:g.state.health,active:g.input.active};
  });
  expect(result).toEqual({rescued:true,health:0,active:false});
  await expect(page.locator('#overlay-title')).toHaveText('Zombie wygrały tę rundę');
  await page.locator('#main-action').click();await expect(page.locator('#health')).toHaveText('♥♥♥♥♥');
});
test('rejected pointer lock enables right-button camera fallback',async({page},info)=>{
  test.skip(info.project.name!=='desktop');await load(page);
  await page.evaluate(()=>{document.querySelector<HTMLCanvasElement>('#board')!.requestPointerLock=()=>Promise.reject(new Error('unsupported'));});
  await page.locator('#main-action').click();await expect(page.locator('#game-status')).toContainText('prawym przyciskiem');
  await page.locator('#board').scrollIntoViewIfNeeded();
  const before=await page.evaluate(()=>(window as any).__game.input.yaw),heading=await page.evaluate(()=>(window as any).__game.heading.yaw),bounds=await page.locator('#board').boundingBox();
  await page.mouse.move(bounds!.x+300,bounds!.y+200);await page.mouse.down({button:'right'});
  expect(await page.evaluate(()=>(window as any).__game.input.rightDown)).toBeTruthy();
  await page.mouse.move(bounds!.x+360,bounds!.y+200);await page.mouse.up({button:'right'});
  expect(await page.evaluate(()=>(window as any).__game.input.yaw)).toBeGreaterThan(before);
  expect(await page.evaluate(()=>(window as any).__game.heading.yaw)).toBeCloseTo(heading,4);
});
test('initialization failure leaves start disabled with a useful message',async({page})=>{
  await page.route(/\.wasm(?:\?v=[^&]+)?$/,route=>route.abort());await page.goto('/');
  await expect(page.locator('#overlay-title')).toHaveText('Nie udało się uruchomić gry',{timeout:45000});
  await expect(page.locator('#main-action')).toBeDisabled();await expect(page.locator('#overlay-description')).toContainText('WebAssembly SIMD');
});
test('production build runs from Express and exposes no debug harness',async({page})=>{
  await load(page,'http://127.0.0.1:3000');
  expect(await page.evaluate(()=>(window as any).__game)).toBeUndefined();
  await page.locator('#main-action').click();await expect(page.locator('#wave')).toContainText('Zombie: 6');
});
test('Escape releases desktop controls and explicit resume captures them again',async({page},info)=>{
  test.skip(info.project.name!=='desktop');await load(page);await page.locator('#main-action').click();
  await page.keyboard.press('Escape');await expect(page.locator('#main-action')).toHaveText('Wznów grę');
  expect(await page.evaluate(()=>(window as any).__game.input.active)).toBeFalsy();
  await page.locator('#main-action').click();await expect(page.locator('#game-overlay')).toBeHidden();
});
test('fifth-wave rendering produces a device-labelled performance sample',async({page,browser},info)=>{
  await load(page);await page.locator('#main-action').click();
  await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();g.clearCombat();g.state.wave=5;g.spawnWave();
    g.state.invulnerable=999;g.input.fallback=true;g.state.paused=false;
  });
  await page.waitForTimeout(8000);
  const sample=await page.evaluate(()=>{
    const g=(window as any).__game;g.pause();
    const gl=g.engine._gl,extension=gl.getExtension('WEBGL_debug_renderer_info');
    return {renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):'unavailable',fps:Math.round(g.engine.getFps()),zombies:g.zombies.length,quality:g.quality,viewport:[innerWidth,innerHeight],userAgent:navigator.userAgent};
  });
  expect(sample.zombies).toBe(14);
  const report=JSON.stringify({environment:'Windows host, headless Edge; emulated viewport, not a physical phone. Actual graphics backend is recorded as renderer.',project:info.project.name,browser:browser.version(),...sample},null,2);
  await writeFile(info.outputPath('performance.json'),report);
  await info.attach('performance.json',{body:report,contentType:'application/json'});
  await page.evaluate(()=>{const g=(window as any).__game;g.state.paused=false;g.refresh();});
  await page.locator('#board').screenshot({path:info.outputPath('gameplay.png')});
});
test('touch supports simultaneous movement, look and fire; portrait pauses',async({page},info)=>{
  test.skip(info.project.name!=='touch');await load(page);await page.locator('#main-action').click();
  const session=await page.context().newCDPSession(page);
  const joy=await page.locator('#joystick').boundingBox();const fire=await page.locator('#touch-fire').boundingBox();
  const points=[{id:1,x:joy!.x+joy!.width/2,y:joy!.y+25},{id:2,x:600,y:130},{id:3,x:fire!.x+25,y:fire!.y+25}];
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points.map(p=>p.id===2?{...p,x:p.x+45}:p)});
  expect(await page.evaluate(()=>{const g=(window as any).__game;return g.input.moveZ>0&&g.input.firing&&g.input.yaw>Math.PI;})).toBeTruthy();
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.setViewportSize({width:412,height:915});await expect(page.locator('#orientation')).toBeVisible();
  expect(await page.evaluate(()=>(window as any).__game.state.paused)).toBeTruthy();
  await page.setViewportSize({width:915,height:412});await expect(page.locator('#orientation')).toBeHidden();
  await expect(page.locator('#main-action')).toHaveText('Wznów grę');
});
