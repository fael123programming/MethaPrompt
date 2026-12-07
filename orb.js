const orb = document.getElementById('orb');
let drag = null;
orb.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  drag = { x: event.screenX, y: event.screenY, left: window.screenX, top: window.screenY, moved: false };
  orb.setPointerCapture(event.pointerId);
});
orb.addEventListener('pointermove', event => {
  if (!drag) return;
  const dx = event.screenX - drag.x, dy = event.screenY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
  if (drag.moved) window.metha.move({ x: drag.left + dx, y: drag.top + dy }).catch(console.error);
});
orb.addEventListener('pointerup', () => {
  if (!drag) return;
  const moved = drag.moved; drag = null;
  if (!moved) window.metha.open().catch(error => alert(error.message));
});
orb.addEventListener('pointercancel', () => { drag = null; });
