function resetChests() {
  const rewards=[0,0,0,...Array.from({length:3},()=>1+Math.floor(Math.random()*3))];
  for(let i=rewards.length-1;i>0;i--) {const j=Math.floor(Math.random()*(i+1));[rewards[i],rewards[j]]=[rewards[j],rewards[i]];}
  worlds.earth.chests=houses.map((b,i)=>({x:b.x+82,y:b.y+45,reward:rewards[i],opened:false}));
  worlds.sky.chests=[{x:470,y:180,reward:3,opened:false}];
}
function interactionTarget() {
  if(game.paused || !['wave','break'].includes(game.stage)) return null;
  const c=playerCenter(),w=activeWorld();
  return [...w.chests.filter(ch=>!ch.opened).map(ch=>({kind:'chest',object:ch})),{kind:'portal',object:w.portal}]
    .filter(t=>Math.hypot(t.object.x-c.x,t.object.y-c.y)<=48 && !obstacles.some(o=>segmentHit(c.x,c.y,t.object.x,t.object.y,o)!==Infinity))
    .sort((a,b)=>Math.hypot(a.object.x-c.x,a.object.y-c.y)-Math.hypot(b.object.x-c.x,b.object.y-c.y))[0] || null;
}
function interact() {
  const target=interactionTarget();if(!target) return;
  if(target.kind==='chest') {
    const ch=target.object;ch.opened=true;game.coins+=ch.reward;
    gameAudio.play(ch.reward ? 'treasure' : 'empty');
    statusMessage.textContent=ch.reward?`Skarb! +${ch.reward} monet.`:'Ta skrzynia jest pusta.';
  } else {
    activateWorld(game.world==='earth'?'sky':'earth');
    gameAudio.play('portal');
    Object.assign(player,activeWorld().spawn);releaseControls();pointer.aiming=false;
    statusMessage.textContent=game.world==='sky'?'Niebo! Ziemia czeka na Twój powrót.':'Powrót na ziemię. Fala trwa dalej.';
  }
  updateInterface();
}
function drawInteractions(w = activeWorld(), id = game.world, showPortal = true) {
  const art=context;
  for(const ch of w.chests) {
    art.fillStyle='#77502e';art.fillRect(ch.x-13,ch.y-7,26,17);
    art.fillStyle=ch.opened?'#493724':'#c68b45';art.fillRect(ch.x-13,ch.y-(ch.opened?15:9),26,9);
    art.fillStyle='#ffe18a';art.fillRect(ch.x-2,ch.y-4,4,7);
  }
  if (!showPortal) return;
  const p=w.portal;
  drawOval(art,p.x,p.y+18,24,7,'#253b4655');drawOval(art,p.x,p.y,21,28,'#6653ae');drawOval(art,p.x,p.y,15,22,'#9bdef4');drawOval(art,p.x,p.y,9,16,'#e0f9ff');
  art.font='bold 12px system-ui';art.textAlign='center';art.fillStyle='#172c3c';art.fillText(id==='earth'?'NIEBO':'ZIEMIA',p.x,p.y+40);
}
function drawInteractionHint(camera) {
  const target=interactionTarget();if(!target) return;
  const art=context,x=target.object.x-camera.x,y=target.object.y-camera.y-38;
  const text=target.kind==='chest'?'E — otwórz skrzynię':'E — przejdź przez portal';
  art.font='bold 12px system-ui';art.textAlign='center';art.fillStyle='#14282eef';
  art.fillRect(Math.max(0,Math.min(board.width-200,x-100)),Math.max(4,y-15),200,24);
  art.fillStyle='#fff0b5';art.fillText(text,Math.max(100,Math.min(board.width-100,x)),Math.max(20,y+1));
}
resetChests();
resetWildlife();
