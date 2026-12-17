const board = document.querySelector('#board');
const context = board.getContext('2d');

let worldWidth = 1920;
let worldHeight = 1536;
const player = { x: 146, y: 370, size: playerSize, angle: Math.PI / 2 };
const game = {
  world: 'earth', stage: 'ready', paused: false, wave: 0, health: 5, coins: 0,
  weapon: 0, owned: new Set([0]), invulnerable: 0, shotCooldown: 0,
  pickupCooldown: 0, elapsed: 0,
};
const zombies = [];
const bullets = [];
const coins = [];
const floatingTexts = [];
const pointer = { x: board.width / 2, y: board.height / 2, down: false, aiming: false };

function playerCenter() {
  return { x: player.x + playerSize / 2, y: player.y + playerSize / 2 };
}

function isInsideCabin(x, y) {
  return game.world === 'earth' && x > cabin.x + cabin.wall && x < cabin.x + cabin.w - cabin.wall
    && y > cabin.y + cabin.wall && y < cabin.y + cabin.h;
}
