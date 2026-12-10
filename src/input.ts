export class Input {
  keys = new Set<string>(); moveX = 0; moveZ = 0; yaw = Math.PI; pitch = .2;
  firing = false; collecting = false; jump = false; interact = false; active = false; fallback = false;
  touch = navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches;
  lookRevision = 0;
  distance = 5.2;
  private reverseRequested = false;
  private recenterRequested = false;
  private rightDown = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private pointers = new Map<number, string>();
  constructor(public canvas: HTMLCanvasElement, private pause: () => void, private message: (text: string) => void) {
    document.body.classList.toggle('touch', this.touch);
    window.addEventListener('keydown', event => {
      if ((event.target as HTMLElement)?.closest('input, textarea, select, button')) return;
      const key = event.key.toLowerCase();
      if (key === 'escape') { this.pause(); return; }
      if (!this.active) return;
      if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','e','c','v'].includes(key)) event.preventDefault();
      if (!event.repeat && key === ' ') this.jump = true;
      if (!event.repeat && key === 'e') this.interact = true;
      if (!event.repeat && key === 'c') this.recenterRequested = true;
      if (!event.repeat && key === 'v') this.reverseRequested = true;
      this.keys.add(key);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    document.addEventListener('pointerlockchange', () => {
      if (this.active && !this.touch && !this.fallback && document.pointerLockElement !== canvas) this.pause();
    });
    document.addEventListener('pointerlockerror', () => this.useFallback());
    document.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const locked = document.pointerLockElement === canvas;
      if (this.active && (locked || this.fallback && this.rightDown)) {
        this.look(locked ? e.movementX : e.clientX - this.lastMouseX, locked ? e.movementY : e.clientY - this.lastMouseY, .0025);
      }
      this.lastMouseX = e.clientX; this.lastMouseY = e.clientY;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      if (!this.active) return;
      e.preventDefault(); this.distance = Math.max(3.2, Math.min(7, this.distance + e.deltaY * .003));
    }, { passive: false });
    canvas.addEventListener('pointerdown', e => {
      if (!this.active || e.pointerType === 'touch') return;
      if (e.button === 0) this.firing = true;
      if (e.button === 2) { this.rightDown = true; this.lastMouseX = e.clientX; this.lastMouseY = e.clientY; }
    });
    window.addEventListener('pointerup', e => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this.firing = false;
      if (e.button === 2) this.rightDown = false;
    });
    window.addEventListener('pointercancel', () => this.release());
    const joystick = document.querySelector<HTMLElement>('#joystick')!, nub = document.querySelector<HTMLElement>('#joystick-nub')!;
    const start = (element: HTMLElement, kind: string, down: (e: PointerEvent) => void, move?: (e: PointerEvent) => void, up?: () => void) => {
      element.addEventListener('pointerdown', e => {
        if (!this.active || this.pointers.has(e.pointerId) || [...this.pointers.values()].includes(kind)) return;
        e.preventDefault(); this.pointers.set(e.pointerId, kind); element.setPointerCapture(e.pointerId); down(e);
      });
      element.addEventListener('pointermove', e => { if (this.pointers.get(e.pointerId) === kind) { e.preventDefault(); move?.(e); } });
      const finish = (e: PointerEvent) => { if (this.pointers.get(e.pointerId) === kind) { this.pointers.delete(e.pointerId); up?.(); } };
      element.addEventListener('pointerup', finish); element.addEventListener('pointercancel', finish); element.addEventListener('lostpointercapture', finish);
    };
    const joy = (e: PointerEvent) => {
      const r = joystick.getBoundingClientRect();
      const x = (e.clientX-r.left-r.width/2)/(r.width*.35), z = -(e.clientY-r.top-r.height/2)/(r.height*.35);
      const length = Math.max(1, Math.hypot(x,z)); this.moveX=x/length; this.moveZ=z/length;
      nub.style.transform=`translate(${this.moveX*30}px,${-this.moveZ*30}px)`;
    };
    start(joystick,'move',joy,joy,()=>{this.moveX=this.moveZ=0;nub.style.transform='';});
    let lastX=0,lastY=0;
    start(document.querySelector('#touch-look')!,'look',e=>{lastX=e.clientX;lastY=e.clientY;},e=>{
      this.look(e.clientX-lastX,e.clientY-lastY,.006);lastX=e.clientX;lastY=e.clientY;
    });
    start(document.querySelector('#touch-fire')!,'fire',()=>{this.firing=true;},undefined,()=>{this.firing=false;});
    start(document.querySelector('#touch-jump')!,'jump',()=>{this.jump=true;});
    start(document.querySelector('#touch-interact')!,'interact',()=>{this.interact=true;this.collecting=true;},undefined,()=>{this.collecting=false;});
    document.querySelector('#touch-camera')?.addEventListener('click',()=>{if(this.active)this.reverseRequested=true;});
  }
  look(dx:number,dy:number,sensitivity:number){this.yaw+=dx*sensitivity;this.pitch=Math.max(-.55,Math.min(1.05,this.pitch+dy*sensitivity));this.lookRevision++;}
  useFallback(){this.fallback=true;this.message('Mysz nie została przechwycona. Obracaj widok prawym przyciskiem; wznowienie ponowi próbę.');}
  capture(){
    this.release();this.active=true;this.canvas.focus({preventScroll:true});if(this.touch)return;this.fallback=false;
    try {if(!this.canvas.requestPointerLock){this.useFallback();return;}const result=this.canvas.requestPointerLock() as Promise<void>|undefined;result?.catch(()=>this.useFallback());}catch{this.useFallback();}
  }
  release(){
    this.keys.clear();this.firing=this.collecting=this.rightDown=this.jump=this.interact=false;this.moveX=this.moveZ=0;this.pointers.clear();
    this.reverseRequested=this.recenterRequested=false;
    const nub=document.querySelector<HTMLElement>('#joystick-nub');if(nub)nub.style.transform='';
  }
  stop(){this.active=false;this.release();if(document.pointerLockElement)document.exitPointerLock();}
  axes(){
    const x=this.moveX+Number(this.keys.has('d')||this.keys.has('arrowright'))-Number(this.keys.has('a')||this.keys.has('arrowleft'));
    const z=this.moveZ+Number(this.keys.has('w')||this.keys.has('arrowup'))-Number(this.keys.has('s')||this.keys.has('arrowdown'));
    const length=Math.max(1,Math.hypot(x,z));return{x:x/length,z:z/length};
  }
  takeJump(){const value=this.jump;this.jump=false;return value;}
  takeInteraction(){const value=this.interact;this.interact=false;return value;}
  get aiming(){return this.firing||(this.rightDown&&!this.fallback);}
  takeReverse(){const value=this.reverseRequested;this.reverseRequested=false;return value;}
  takeRecenter(){const value=this.recenterRequested;this.recenterRequested=false;return value;}
  get portrait(){return this.touch&&window.innerHeight>window.innerWidth;}
}
