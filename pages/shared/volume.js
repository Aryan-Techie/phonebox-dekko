// The volume slider's behaviour, shared by Music and Mac controls. The finger moves the level from where it is, so
// touching the slider never makes the sound jump.

/**
 *   node       the slider
 *   travel()   how many px of movement make 0 to 100
 *   sideways() whether it lies: then right is louder, not up
 *   paint(v)   draws a level
 * Returns { set, busy }: set(v) takes the Mac's own level unless a finger is on the slider or just left it.
 */
function volumeSlider(node, { travel, paint, tap, sideways }) {
  let level = null, from = 0, start = null, moved = false, quietUntil = 0;
  const place = (event) => (sideways && sideways() ? event.clientX : -event.clientY);

  const send = () => { quietUntil = Date.now() + 2500; run('volume', level); };

  node.addEventListener('pointerdown', (event) => {
    if (level == null) return;
    start = place(event);
    from = level;
    moved = false;
    node.setPointerCapture(event.pointerId);
  });

  node.addEventListener('pointermove', (event) => {
    if (start == null) return;
    const more = place(event) - start;
    if (!moved) {
      if (Math.abs(more) < 6) return;
      moved = true;
      start = place(event);
      node.classList.add('drag');
      return;
    }
    const next = Math.round(clamp(from + more / travel() * 100, 0, 100));
    if (next === level) return;
    level = next;
    paint(level);
    send();
  });

  const end = (event) => {
    if (start == null) return;
    start = null;
    node.classList.remove('drag');
    if (moved) send();
    else if (tap && event.type === 'pointerup') tap();
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);

  return {
    set(value) {
      if (value == null || start != null || Date.now() < quietUntil) return;
      level = value;
      paint(level);
    },
  };
}
