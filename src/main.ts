import './style.css';
import { io } from 'socket.io-client';
import { Game } from './game';
import { WEAPONS, type Skin } from './config';
import { createAudio } from './audio.js';
import { createPresence } from './presence.js';

const node = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let game: Game | undefined;
let presence: ReturnType<typeof createPresence> | undefined;
const audio = createAudio({ get paused() { return game?.state.paused ?? false; } });
let selected = document.querySelector<HTMLButtonElement>('.skin-option[aria-pressed="true"]')!;
const message = (text: string) => { node('game-status').textContent = text; };
const text = (id: string, value: string) => { const element = node(id); if (element.textContent !== value) element.textContent = value; };
let lastShop = '';
function refresh() {
  if (!game) return;
  const state = game.state;
  game.joined = Boolean(presence?.joined);
  const live = ['wave','break'].includes(state.stage);
  document.body.classList.toggle('playing', live);
  document.body.classList.toggle('aiming',live&&!state.paused&&game.input.aiming);
  document.querySelector<HTMLElement>('.game-board')!.dataset.selecting=String(state.stage==='ready'&&game.ready);
  const descriptions={wolf:'Cztery łapy · puszysty ogon · leśny zwiadowca',portos:'Cocker spaniel · cztery łapy · królewska korona',duck:'Kaczy chód · płetwiaste stopy · kostium dinozaura',bear:'Dwie nogi · elegancki garnitur · spokojny krok',dinosaur:'Dwie nogi · ruchoma trąba · słoniowe przebranie',penguin:'Kołyszący chód · skrzydła · pomarańczowe płetwy'};
  text('hero-caption',descriptions[game.skin]);
  node<HTMLButtonElement>('pause-game').disabled = !live || state.paused;
  node('shop').hidden = !state.shopOpen;
  node('orientation').hidden = !live || !game.input.portrait;
  node('game-overlay').hidden = state.shopOpen || live && !state.paused;
  document.querySelector<HTMLElement>('.skins')!.hidden = state.stage !== 'ready';
  document.querySelectorAll<HTMLButtonElement>('.skin-option').forEach(button => { button.disabled = state.stage !== 'ready'; });
  const action = node<HTMLButtonElement>('main-action');
  action.disabled = !game.ready || Boolean(game.error) || state.stage === 'ready' && !game.joined || live && game.input.portrait;
  const content = game.error ? ['Nie udało się uruchomić gry', game.error, 'Odśwież stronę'] : !game.ready ?
    ['Przygotowujemy świat…','Ładowanie grafiki, fizyki i dróg przeciwników.','Ładowanie…'] : state.stage === 'ready' ?
    ['Obroń park przed zombie!', 'Wybierz bohatera, wpisz nick w panelu poniżej i dołącz. Odkryj cztery biomy i przetrwaj pięć fal.', 'Rozpocznij grę'] : state.stage === 'won' ?
    ['Park uratowany!', `Pokonano pięć fal. Pozostałe serca: ${state.health}/5.`, 'Zagraj ponownie'] : state.stage === 'lost' ?
    ['Zombie wygrały tę rundę', `Dotarłeś do fali ${state.wave}/5. Nowa gra zeruje monety i zakupy.`, 'Spróbuj ponownie'] :
    ['Gra wstrzymana', 'Twój świat czeka. Wznów, gdy będziesz gotowy.', 'Wznów grę'];
  text('overlay-title',content[0]);text('overlay-description',content[1]);text('main-action',content[2]);
  text('location',game.location());text('health','♥'.repeat(state.health)+'♡'.repeat(5-state.health));
  text('coins',`◉ ${state.coins}`);text('wave',`Fala ${state.wave}/5 · Zombie: ${game.zombies.length}`);
  text('weapon',WEAPONS[state.weapon].name);
  text('fps',game.ready?`${Math.round(game.engine.getFps())} FPS`:'');
  if (game.ready) {
    const target = live && !state.paused ? game.interactionTarget() : undefined;
    text('hint',target ? target.kind === 'chest' ? 'E / Akcja — otwórz skrzynię' : 'E / Akcja — przejdź przez portal' : '');
    if (state.stage === 'break' && state.world === 'earth') {
      const b = game.world.buildings[0], dx = b.x + b.w/2 - game.position.x, dz = b.z+b.d+.5-game.position.z;
      const angle = Math.atan2(dx,dz)-game.input.yaw;
      const arrows = ['↑','↗','→','↘','↓','↙','←','↖'];
      const index = ((Math.round(angle/(Math.PI/4))%8)+8)%8;
      text('shop-guide',`${arrows[index]} SKLEP · ${Math.round(Math.hypot(dx,dz))} m`);
    } else text('shop-guide','');
  }
  const key = `${state.coins}:${state.weapon}:${state.wave}:${state.shopOpen}`;
  if (state.shopOpen && key !== lastShop) {
    node('shop-items').replaceChildren();
    WEAPONS.forEach((weapon,index) => {
      const row=document.createElement('div');row.className='shop-item';
      const label=document.createElement('p');label.textContent=`${weapon.name} · ${weapon.price} monet · obrażenia ${weapon.damage}`;
      const button=document.createElement('button');const missing=Math.max(0,weapon.price-state.coins);
      button.textContent=state.weapon===index?'W użyciu':state.owned.has(index)?'Kupiona':index<state.weapon?'Masz mocniejszą':missing?`Brakuje ${missing}`:'Kup i wyposaż';
      button.disabled=state.owned.has(index)||index<state.weapon||missing>0;
      button.addEventListener('click',()=>game!.buy(index));row.append(label,button);node('shop-items').append(row);
    });
    text('next-wave',`Rozpocznij falę ${state.wave+1}`);lastShop=key;
  }
}
try {
  game=new Game(node<HTMLCanvasElement>('board'),audio,refresh,message);
  presence=createPresence(game.state,()=>selected,refresh,io);
  node('main-action').addEventListener('click',()=>{game!.action();node('main-action').blur();});
  node('pause-game').addEventListener('click',()=>game!.pause());
  node('close-shop').addEventListener('click',()=>game!.closeShop());
  node('next-wave').addEventListener('click',()=>game!.closeShop(true));
  node('quality').addEventListener('change',()=>game!.setQuality(node<HTMLSelectElement>('quality').value as 'low'|'standard'));
  document.querySelectorAll<HTMLButtonElement>('.skin-option').forEach(button=>button.addEventListener('click',()=>{
    if(game!.state.stage!=='ready')return;
    selected.setAttribute('aria-pressed','false');selected=button;selected.setAttribute('aria-pressed','true');
    game!.setSkin(button.dataset.skin as Skin);presence!.skinChanged();
  }));
  refresh();void game.initialize();
  // Only test/dev builds expose the harness. Production never exposes mutable game state.
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') Object.assign(window,{__game:game});
} catch(error) {
  console.error(error);text('overlay-title','Grafika 3D jest niedostępna');
  text('overlay-description','Włącz akcelerację sprzętową i otwórz grę w przeglądarce obsługującej WebGL 2.');
  node<HTMLButtonElement>('main-action').disabled=true;
}
