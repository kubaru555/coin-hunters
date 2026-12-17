// Zwierzęta nie należą do walki ani listy przeszkód.
function resetWildlife() {
  const random=seededRandom(5432);
  for(const id of ['earth', 'sky']) {
    const w=worlds[id];
    w.animals=[];
    const regions=id==='earth'?biomes:[{x:48,y:48,w:544,h:288,species:['ptak']}];
    for(const region of regions) for(const [index,species] of region.species.entries()) {
      const count=index===2?1:3;
      for(let i=0;i<count;i++) {
        let position=null;
        for(let attempt=0;attempt<500;attempt++) {
          const x=region.x+30+random()*(region.w-80),y=region.y+30+random()*(region.h-80);
          if(!w.obstacles.some(o=>overlaps({x,y,w:24,h:24},o)) && !(id==='earth' && buildings.some(b=>insideBuilding(b,x+12,y+12)))) {position={x,y};break;}
        }
        if(!position) throw new Error('Brak miejsca dla zwierzęcia');
        w.animals.push({...position,size:24,species,region,angle:random()*Math.PI*2,timer:1+random()*2,moving:true});
      }
    }
  }
}
function updateWildlife(seconds, id = game.world) {
  const world = worlds[id];
  for(const a of world.animals) {
    a.timer-=seconds;
    if(a.timer<=0) {a.moving=!a.moving;a.timer=1+Math.random()*3;a.angle=Math.random()*Math.PI*2;}
    if(!a.moving) continue;
    const x=a.x+Math.cos(a.angle)*28*seconds,y=a.y+Math.sin(a.angle)*28*seconds,r=a.region;
    if(x<r.x+8 || y<r.y+8 || x+24>r.x+r.w-8 || y+24>r.y+r.h-8 || !canStandIn(world,x,y,24)
      || (id==='earth' && buildings.some(b=>insideBuilding(b,x+12,y+12)))) {a.angle+=Math.PI*.65;continue;}
    a.x=x;a.y=y;
  }
}
function drawAnimal(a) {
  const s=a.species, art=context;
  const colors={'sarna':'#bb895a','królik':'#c8b7a3','wilk':'#87959e','małpa':'#98633c','papuga':'#4fc874','jaguar':'#e5b54f','wielbłąd':'#c5935c','jaszczurka':'#80a94c','skorpion':'#824c45','pingwin':'#304452','lis polarny':'#f5f6ef','niedźwiedź polarny':'#f5f1dd','ptak':'#719dd4'};
  art.save();art.translate(a.x+12,a.y+12); if(Math.cos(a.angle)<0) art.scale(-1,1);
  const bounce=a.moving?Math.sin(game.elapsed*10+a.x)*1.2:0;
  drawOval(art,0,9,13,4,'#223b3533');art.translate(0,bounce);
  const color=colors[s];
  if(['papuga','ptak'].includes(s)) {
    drawOval(art,0,0,10,7,color);drawOval(art,-3,-2,7,3,s==='papuga'?'#3c81c2':'#eef7ff');
    drawShape(art,'M-7 3 L-17 11 L-11 0 Z',color);drawShape(art,'M8 -3 L17 0 L8 3 Z','#efb348');
  } else if(s==='skorpion') {
    drawOval(art,0,2,9,5,color);
    art.strokeStyle=color;art.lineWidth=2;
    for(let i=-1;i<=1;i++) {art.beginPath();art.moveTo(i*5,0);art.lineTo(i*6-3,-8);art.moveTo(i*5,4);art.lineTo(i*6-3,11);art.stroke();}
    drawShape(art,'M-8 0 Q-22 -14 -12 -17 L-10 -12 Q-17 -12 -6 0 Z',color);
    drawOval(art,12,-5,4,3,color);drawOval(art,12,8,4,3,color);
  } else if(s==='jaszczurka') {
    drawShape(art,'M-5 -3 L-23 4 L-6 4 Z',color);drawOval(art,0,1,10,4,color);drawOval(art,10,0,5,4,color);
    for(const x of [-4,5]) for(const y of [-6,7]) drawOval(art,x,y,4,2,color);
  } else {
    const upright=s==='pingwin';
    drawOval(art,0,0,upright?8:12,upright?13:8,color);
    if(upright) {drawOval(art,1,2,5,9,'#fff6df');drawOval(art,-6,12,4,2,'#eeaa36');drawOval(art,6,12,4,2,'#eeaa36');}
    else for(const x of [-7,6]) drawOval(art,x,8,3,5,color);
    drawOval(art,upright?2:10,-5,7,7,color);
    if(s==='królik') {drawOval(art,7,-16,2.5,9,color);drawOval(art,13,-16,2.5,8,color);}
    else if(!upright) {drawOval(art,7,-11,3,4,color);drawOval(art,13,-11,3,4,color);}
    if(['wilk','lis polarny','jaguar'].includes(s)) drawShape(art,'M-8 -2 Q-24 -13 -18 3 L-9 5 Z',color);
    if(s==='sarna') {art.strokeStyle='#725537';art.lineWidth=2;art.beginPath();art.moveTo(10,-10);art.lineTo(7,-20);art.lineTo(3,-22);art.moveTo(7,-20);art.lineTo(9,-24);art.stroke();}
    if(s==='wielbłąd') {drawOval(art,-4,-8,6,8,color);drawOval(art,6,-8,5,7,color);drawOval(art,12,-8,4,11,color);}
    if(s==='małpa') {drawOval(art,11,-4,5,4,'#e0ad7d');art.strokeStyle=color;art.lineWidth=3;art.beginPath();art.arc(-13,-3,7,0,Math.PI*1.7);art.stroke();}
    if(s==='jaguar') for(const [x,y] of [[-6,-3],[0,2],[4,-4],[-7,4]]) drawOval(art,x,y,1.5,1.5,'#664830');
    if(upright) drawShape(art,'M6 -5 L14 -3 L7 0 Z','#eeaa36');
  }
  drawOval(art,['ptak','papuga'].includes(s)?7:12,-6,1.3,1.3,'#182a30');art.restore();
}
