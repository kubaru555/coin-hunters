function pozycjaPoRuchu(axis, distance, entity = player) {
  return moveAlong(activeWorld(), axis, distance, entity);
}

function przesunPostac(seconds) {
  const activeDirections = new Set();
  for (const key of pressedKeys) {
    activeDirections.add(directions[key]);
  }

  let horizontal = Number(activeDirections.has('right')) - Number(activeDirections.has('left'));
  let vertical = Number(activeDirections.has('down')) - Number(activeDirections.has('up'));

  // Na skos postać pokonuje tę samą odległość co w poziomie lub w pionie.
  if (horizontal !== 0 && vertical !== 0) {
    horizontal /= Math.SQRT2;
    vertical /= Math.SQRT2;
  }

  if (horizontal !== 0) player.x = pozycjaPoRuchu('x', horizontal * playerSpeed * seconds);
  if (vertical !== 0) player.y = pozycjaPoRuchu('y', vertical * playerSpeed * seconds);
}
