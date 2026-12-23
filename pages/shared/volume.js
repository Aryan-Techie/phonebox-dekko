// The volume slider's behaviour, shared by Music and Mac controls. The finger moves the level from where it is, so
// touching the slider never makes the sound jump.

/**
 *   node       the slider
 *   travel()   how many px of movement make 0 to 100
 *   paint(v)   draws a level
 * Returns { set, busy }: set(v) takes the Mac's own level unless a finger is on the slider or just left it.
 */
function volumeSlider(node, { travel, paint, tap }) {
  let level = null, from = 0, startY = null, moved = false, quietUntil = 0;

  const send = () => { quietUntil = Date.now() + 2500; run('volume', level); };

  node.addEventListener('pointerdown', (event) => {
    if (level == null) return;
    startY = event.clientY;
    from = level;
    moved = false;
    node.setPointerCapture(event.pointerId);
  });

  node.addEventListener('pointermove', (event) => {
    if (startY == null) return;
    const up = startY - event.clientY;
    if (!moved) {
      if (Math.abs(up) < 6) return;
      moved = true;
      startY = event.clientY;
      node.classList.add('drag');
      return;
    }
    const next = Math.round(clamp(from + up / travel() * 100, 0, 100));
    if (next === level) return;
    level = next;
    paint(level);
    send();
  });

  const end = (event) => {
    if (startY == null) return;
    startY = null;
    node.classList.remove('drag');
    if (moved) send();
    else if (tap && event.type === 'pointerup') tap();
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);

  return {
    set(value) {
      if (value == null || startY != null || Date.now() < quietUntil) return;
      level = value;
      paint(level);
    },
  };
}
