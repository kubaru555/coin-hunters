const multiplayerModes = { coop: 'Kooperacja', explore: 'Zwiedzanie', teams: 'Czerwoni kontra niebiescy' };
const multiplayerMessages = {
  help: 'Pomocy!', rescue: 'Uratuj mnie!', shop: 'Do sklepu', portal: 'Do portalu', ready: 'Gotowy', thanks: 'Dzięki!',
};
const roomCapacity = 8;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { multiplayerModes, multiplayerMessages, roomCapacity };
}
