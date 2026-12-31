// Visual effects only: cursor follower, click effects, card glow. Sharing works without this file.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const make = (cls) => {
    const n = document.createElement('div');
    n.className = cls; n.setAttribute('aria-hidden', 'true');
    document.body.append(n);
    return n;
  };
  const CLICKABLE = 'button, a, summary, label, input[type=checkbox], .drop-zone';

  /* cursor: a dot and a ring that trails behind it (mouse only) */
  if (matchMedia('(pointer: fine)').matches) {
    const ring = make('cursor-ring'), dot = make('cursor-dot');
    let x = -100, y = -100, rx = -100, ry = -100, running = false;
    const move = (n, a, b) => { n.style.translate = `${a}px ${b}px`; };
    const follow = () => {
      rx += (x - rx) * .18; ry += (y - ry) * .18;
      move(ring, rx, ry);
      running = Math.abs(x - rx) + Math.abs(y - ry) > .2;
      if (running) requestAnimationFrame(follow);
    };
    addEventListener('pointermove', (e) => {
      x = e.clientX; y = e.clientY;
      move(dot, x, y);
      document.body.classList.add('has-cursor');
      ring.classList.toggle('hover', !!e.target.closest?.(CLICKABLE));
      if (!running) { running = true; requestAnimationFrame(follow); }
    });
    document.documentElement.addEventListener('mouseleave', () => document.body.classList.remove('has-cursor'));
    addEventListener('pointerdown', () => ring.classList.add('down'));
    addEventListener('pointerup', () => ring.classList.remove('down'));
  }

  /* click: sparks everywhere, ripple inside buttons */
  const COLORS = ['#4f46e5', '#db2777', '#06b6d4', '#f59e0b', '#22c55e'];
  addEventListener('pointerdown', (e) => {
    for (let i = 0; i < 10; i++) {
      const s = make('spark'), angle = (i / 10) * Math.PI * 2, far = 28 + Math.random() * 22;
      s.style.left = `${e.clientX}px`; s.style.top = `${e.clientY}px`;
      s.style.background = COLORS[i % COLORS.length];
      s.animate([
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * far}px), calc(-50% + ${Math.sin(angle) * far}px)) scale(0)`, opacity: 0 }
      ], { duration: 550, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => s.remove();
    }
    const button = e.target.closest?.('.btn, .picker');
    if (!button || button.disabled) return;
    const box = button.getBoundingClientRect(), r = document.createElement('span');
    r.className = 'ripple';
    r.style.left = `${e.clientX - box.left}px`; r.style.top = `${e.clientY - box.top}px`;
    r.style.setProperty('--size', `${Math.max(box.width, box.height) * 2.2}px`);
    button.append(r);
    setTimeout(() => r.remove(), 650);
  });

  /* soft light that follows the pointer across cards */
  addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.glass');
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - box.left}px`);
    card.style.setProperty('--my', `${e.clientY - box.top}px`);
  });
})();
