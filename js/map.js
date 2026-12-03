function drawTree(art, x, y, radius) {
  drawOval(art, x + 8, y + 1, radius, radius * 0.62, '#254833');
  drawOval(art, x, y + 8, 13, 6, '#4c3c2d');
  drawOval(art, x, y - 1, 9, 12, '#654633');
  drawOval(art, x - 3, y + 3, 3, 6, '#a07449');
  drawOval(art, x, y - radius * 0.57, radius, radius * 0.66, '#21513c');
  drawOval(art, x - radius * 0.34, y - radius * 0.66, radius * 0.62, radius * 0.53, '#34734b');
  drawOval(art, x + radius * 0.36, y - radius * 0.78, radius * 0.58, radius * 0.48, '#316b47');
  drawOval(art, x - 4, y - radius * 0.92, radius * 0.58, radius * 0.46, '#3d8050');
  drawOval(art, x - 11, y - radius, radius * 0.27, radius * 0.14, '#589456');
}

function drawThicket(art, { x, y, w, h }) {
  art.fillStyle = '#204a35';
  art.fillRect(x, y, w, h);
  const horizontal = w > h;
  const length = horizontal ? w : h;
  const count = Math.ceil(length / 20);
  for (let i = 0; i < count; i++) {
    const distance = (i + 0.5) * length / count;
    const bushX = x + (horizontal ? distance : w / 2);
    const bushY = y + (horizontal ? h / 2 : distance);
    drawOval(art, bushX, bushY, horizontal ? 16 : w / 2 + 2, horizontal ? h / 2 + 2 : 16, '#2a6040');
    drawOval(art, bushX - 3, bushY - 4, 12, 10, i % 2 ? '#3a7546' : '#4a824a');
    drawOval(art, bushX - 6, bushY - 7, 5, 2, '#609253');
  }
}

function drawRock(art, { x, y, w, h }) {
  art.save();
  art.translate(x, y);
  art.scale(w / 28, h / 20);
  drawOval(art, 15, 17, 16, 6, '#284638');
  drawShape(art, 'M0 15 L4 5 L14 0 L24 4 L28 13 L24 19 L7 20 Z', '#6e8078');
  drawShape(art, 'M2 14 L6 6 L14 2 L22 5 L17 11 L7 14 Z', '#a4ad92', false);
  drawShape(art, 'M7 16 L17 12 L25 13 L22 17 L10 19 Z', '#526c61', false);
  art.restore();
}

function drawVine(art, x, y, length) {
  art.save();
  art.translate(x, y);
  art.lineWidth = 3;
  art.strokeStyle = '#243d28';
  art.beginPath();
  art.moveTo(0, 0);
  art.bezierCurveTo(-22, length * 0.26, 22, length * 0.56, -2, length);
  art.stroke();
  for (let i = 1; i < 6; i++) {
    const side = i % 2 ? 1 : -1;
    const offset = [-4, -3, 0, 3, 2][i - 1];
    art.save();
    art.translate(offset, i * length / 6);
    art.rotate(side * -0.65);
    drawOval(art, side * 5, 0, 8, 3.5, i % 2 ? '#8bb457' : '#638f46');
    art.restore();
  }
  art.restore();
}

function drawFossil(art, x, y) {
  art.save();
  art.translate(x, y);
  art.rotate(-0.18);
  const ribs = new Path2D('M-83 7 Q-48 -3 20 1');
  for (let i = 0; i < 6; i++) {
    const ribX = -47 + i * 10;
    const span = 12 + i * 2;
    ribs.moveTo(ribX - 8, -span);
    ribs.quadraticCurveTo(ribX + 7, -span * 0.7, ribX, 0);
    ribs.quadraticCurveTo(ribX + 8, span * 0.7, ribX - 5, span);
  }
  art.lineWidth = 8;
  art.strokeStyle = '#755b43';
  art.stroke(ribs);
  art.lineWidth = 5;
  art.strokeStyle = '#ead4a2';
  art.stroke(ribs);
  art.lineWidth = 2.5;
  art.strokeStyle = '#755b43';
  drawShape(art, 'M14 -5 Q14 -19 29 -22 Q40 -24 49 -14 L67 -9 Q73 -5 69 2 L62 5 L60 10 L55 6 L51 11 L47 6 L39 7 L32 14 L22 11 Z', '#f1deb3');
  drawShape(art, 'M25 -8 Q25 -15 34 -15 Q42 -14 39 -8 Q35 -3 28 -4 Z', '#755b43', false);
  drawOval(art, 59, -4, 4, 2, '#755b43');
  drawShape(art, 'M22 20 Q37 23 52 17 L57 18 Q56 25 36 28 L24 26 Z', '#ead4a2');
  drawShape(art, 'M-45 38 Q-51 33 -47 30 Q-43 26 -39 32 L-21 37 Q-16 33 -13 38 Q-11 44 -18 46 Q-21 46 -24 43 L-41 38 Q-43 42 -45 38 Z', '#ead4a2');
  art.restore();
}

function drawBuilding(art,b,roof=false) {
  const {x,y,w,h}=b;
  art.fillStyle=b.desert?'#e4c28a':'#aa754a';
  art.fillRect(x,y,w,h);
  art.fillStyle=b.desert?'#96754e':'#583d31';
  for(const wall of b.walls) art.fillRect(wall.x,wall.y,wall.w,wall.h);
  art.fillStyle='#ffe2a1'; art.fillRect(x+58,y+h-5,48,8);
  if(roof) {
    art.fillStyle=b.desert?'#b16e45':'#875343';
    art.fillRect(x-5,y-6,w+10,h-6);
    art.strokeStyle=b.desert?'#e0ab72':'#c28659'; art.lineWidth=3;
    for(let i=12;i<h-8;i+=14) { art.beginPath();art.moveTo(x,y+i);art.lineTo(x+w,y+i);art.stroke(); }
    art.fillStyle='#fff0c4'; art.font='bold 13px system-ui';art.textAlign='center';
    art.fillText(b.desert?'DOMEK':'SKLEP',x+w/2,y+50);
  }
}
function createMap(id) {
  const w=worlds[id],map=document.createElement('canvas');map.width=w.width;map.height=w.height;
  const art=map.getContext('2d'); art.lineCap='round';art.lineJoin='round';
  if(id==='sky') {
    art.fillStyle='#8ccce5';art.fillRect(0,0,w.width,w.height);
    for(let x=0;x<700;x+=80) for(const y of [20,355]) drawOval(art,x,y,66,29,'#eefaff');
    art.fillStyle='#edf8ef';art.fillRect(32,32,576,320);
    for(let i=0;i<20;i++) drawOval(art,40+(i*103)%550,40+(i*67)%300,24,8,'#d7e9ef');
    return map;
  }
  const random=seededRandom(9123);
  for(const b of biomes) {
    art.fillStyle=b.color;art.fillRect(b.x,b.y,b.w,b.h);
    for(let i=0;i<650;i++) drawOval(art,b.x+random()*b.w,b.y+random()*b.h,2+random()*4,1,b.id==='winter'?'#f6ffff':b.id==='desert'?'#c9a264':'#578355');
    art.fillStyle=b.id==='winter'?'#b7d5da':b.id==='desert'?'#edcf92':'#aa996b';
    for(const y of [384,768,1100]) if(y>=b.y && y<=b.y+b.h) art.fillRect(b.x,Math.max(b.y,y-32),b.w,Math.min(64,b.y+b.h-Math.max(b.y,y-32)));
    for(const x of [640,960,1440]) if(x>=b.x && x<=b.x+b.w) art.fillRect(Math.max(b.x,x-32),b.y,Math.min(64,b.x+b.w-Math.max(b.x,x-32)),b.h);
  }
  for(const d of decorations) {
    const b=biomeAt(d.x,d.y);
    art.strokeStyle=b.id==='winter'?'#8faaa9':'#8c704a';art.lineWidth=2;
    if(d.stick) {art.beginPath();art.moveTo(d.x-5,d.y+3);art.lineTo(d.x+6,d.y-3);art.lineTo(d.x+2,d.y-6);art.stroke();}
    else drawOval(art,d.x,d.y,4,2,b.id==='winter'?'#ffffff':b.id==='desert'?'#bb9a5c':'#80a35a');
  }
  for(const t of thickets) {
    const b=biomeAt(t.x,t.y);
    if(b.id==='desert') {art.fillStyle='#54805c';art.fillRect(t.x+10,t.y-10,9,30);art.fillRect(t.x,t.y,28,7);}
    else if(b.id==='winter') drawOval(art,t.x+14,t.y+10,18,12,'#f8ffff');
    else drawThicket(art,t);
  }
  for(const [x,y,r] of trees) {
    const b=biomeAt(x,y);
    if(b.id==='desert') {art.fillStyle='#6b8c5a';art.fillRect(x-7,y-28,14,40);drawOval(art,x,y-28,9,9,'#739b61');}
    else if(b.id==='winter') {drawShape(art,`M${x} ${y-r*1.6} L${x-r} ${y+4} L${x+r} ${y+4} Z`,'#518879');drawShape(art,`M${x} ${y-r*1.6} L${x-r*.7} ${y-r*.4} L${x+r*.7} ${y-r*.4} Z`,'#f5ffff');}
    else {drawTree(art,x,y,b.id==='jungle'?r*1.2:r);if(b.id==='jungle') drawVine(art,x+12,y-r,40);}
  }
  for(const r of rocks) drawRock(art,r);
  for(const b of buildings) drawBuilding(art,b);
  return map;
}
const maps={earth:createMap('earth'),sky:createMap('sky')};
