const playerSpeed = 180; // Piksele na sekundę. Zmień tę liczbę i odśwież grę.
const playerSize = 28;

const weapons = [
  { name: 'Miotacz groszku', price: 0, damage: 1, color: '#9fe36a' },
  { name: 'Wyrzutnia kości', price: 6, damage: 2, color: '#fff1ce' },
  { name: 'Wyrzutnia złotych kości', price: 14, damage: 3, color: '#ffd16d' },
];
const waveSettings = [
  { count: 6, health: 3, speed: 45 },
  { count: 8, health: 4, speed: 50 },
  { count: 10, health: 5, speed: 55 },
  { count: 12, health: 6, speed: 60 },
  { count: 14, health: 7, speed: 65 },
];

if (typeof module !== "undefined" && module.exports) module.exports = { playerSpeed, playerSize, weapons, waveSettings };
