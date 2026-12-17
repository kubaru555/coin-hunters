// Stałe ziarno daje odtwarzalny teren.
function seededRandom(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const biomes = [
  { id:'forest', name:'Las', x:0, y:0, w:960, h:768, color:'#476a42', species:['sarna','królik','wilk'] },
  { id:'winter', name:'Zima', x:960, y:0, w:960, h:768, color:'#d9e9ea', species:['pingwin','lis polarny','niedźwiedź polarny'] },
  { id:'jungle', name:'Dżungla', x:0, y:768, w:960, h:768, color:'#285d49', species:['małpa','papuga','jaguar'] },
  { id:'desert', name:'Pustynia', x:960, y:768, w:960, h:768, color:'#ddbc7c', species:['wielbłąd','jaszczurka','skorpion'] },
];
function biomeAt(x,y) { return biomes.find(b=>x>=b.x && x<b.x+b.w && y>=b.y && y<b.y+b.h); }
function building(x,y,desert=false) {
  const b={x,y,w:164,h:104,wall:12,doorWidth:48,desert};
  b.walls=[{x,y,w:164,h:12},{x,y:y+12,w:12,h:92},{x:x+152,y:y+12,w:12,h:92},
    {x:x+12,y:y+92,w:46,h:12},{x:x+106,y:y+92,w:46,h:12}];
  return b;
}
const cabin=building(718,58);
const houses=[1120,1440,1760].flatMap(x=>[building(x-82,860,true),building(x-82,1220,true)]);
const buildings=[cabin,...houses];
function insideBuilding(b,x,y) { return x>b.x+12 && x<b.x+b.w-12 && y>b.y+12 && y<b.y+b.h; }
const trees=[], thickets=[], rocks=[{x:355,y:347,w:25,h:16}], decorations=[];
const terrainRandom=seededRandom(7123);
function reserved(x,y) {
  return Math.abs(y-384)<65 || Math.abs(y-768)<55 || Math.abs(y-1100)<65
    || Math.abs(x-640)<55 || Math.abs(x-960)<55 || Math.abs(x-1440)<55
    || buildings.some(b=>x>b.x-55 && x<b.x+b.w+55 && y>b.y-55 && y<b.y+b.h+85)
    || Math.hypot(x-160,y-384)<85 || Math.hypot(x-650,y-200)<70;
}
for(const b of biomes) {
  for(let i=0;i<95;i++) {
    const x=b.x+40+terrainRandom()*880,y=b.y+45+terrainRandom()*675;
    if(reserved(x,y)) continue;
    if(i%4===0) rocks.push({x,y,w:22+terrainRandom()*14,h:18+terrainRandom()*8});
    else if(i%4===1) thickets.push({x,y,w:28,h:20});
    else trees.push([x,y,25+terrainRandom()*12]);
  }
  for(let i=0;i<140;i++) decorations.push({x:b.x+terrainRandom()*960,y:b.y+terrainRandom()*768,stick:i%3===0});
}
const earthObstacles=[...rocks,...thickets,...trees.map(([x,y])=>({x:x-8,y:y-9,w:16,h:18})),...buildings.flatMap(b=>b.walls)];
const worlds={
  earth:{width:1920,height:1536,obstacles:earthObstacles,animals:[],chests:[],portal:{x:650,y:200},spawn:{x:680,y:210}},
  sky:{width:640,height:384,obstacles:[{x:0,y:0,w:640,h:32},{x:0,y:352,w:640,h:32},{x:0,y:32,w:32,h:320},{x:608,y:32,w:32,h:320}],animals:[],chests:[],portal:{x:120,y:192},spawn:{x:154,y:178}},
};
let obstacles = earthObstacles;
function activeWorld() { return worlds[game.world]; }
function activateWorld(id) {
  game.world=id; const w=activeWorld();
  worldWidth=w.width; worldHeight=w.height; obstacles=w.obstacles;
}
const arenaHalf = [
  { x: 176, y: 134, w: 64, h: 44, kind: 'crates' },
  { x: 176, y: 334, w: 64, h: 44, kind: 'crates' },
  { x: 292, y: 86, w: 36, h: 86, kind: 'wall' },
  { x: 292, y: 340, w: 36, h: 86, kind: 'wall' },
  { x: 236, y: 228, w: 104, h: 56, kind: 'hedge' },
];
worlds.arena = { width: 960, height: 512, obstacles: [
  ...arenaHalf,
  ...arenaHalf.map(obstacle => ({ ...obstacle, x: 960 - obstacle.x - obstacle.w })),
  { x: 446, y: 100, w: 68, h: 44, kind: 'wall' },
  { x: 446, y: 368, w: 68, h: 44, kind: 'wall' },
  { x: 440, y: 220, w: 80, h: 72, kind: 'fountain' },
], animals: [] };
// Indeks przestrzenny ogranicza sprawdzanie kolizji do najbliższych przeszkód.
for (const w of Object.values(worlds)) {
  w.buckets = new Map();
  for(const o of w.obstacles) for(let y=Math.floor(o.y/128);y<=Math.floor((o.y+o.h)/128);y++)
    for(let x=Math.floor(o.x/128);x<=Math.floor((o.x+o.w)/128);x++) {
      const key=x+','+y;if(!w.buckets.has(key)) w.buckets.set(key,[]);w.buckets.get(key).push(o);
    }
}
function worldObstacles(w,x1,y1,x2=x1,y2=y1,padding=0) {
  const found=new Set();
  for(let y=Math.floor((Math.min(y1,y2)-padding)/128);y<=Math.floor((Math.max(y1,y2)+padding)/128);y++)
    for(let x=Math.floor((Math.min(x1,x2)-padding)/128);x<=Math.floor((Math.max(x1,x2)+padding)/128);x++)
      for(const o of w.buckets.get(x+','+y)||[]) found.add(o);
  return [...found];
}

function nearbyObstacles(...coordinates) { return worldObstacles(activeWorld(), ...coordinates); }
if (typeof module !== "undefined" && module.exports) module.exports = { worlds, houses, cabin, insideBuilding, worldObstacles };
