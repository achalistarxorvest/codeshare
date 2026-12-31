// Visual effects only: season theme, falling weather, cursor trail, click sparks. Sharing works without this file.
(() => {
  // Oct-Jan winter, Feb-May summer, Jun-Sep monsoon (uses the device's date)
  const bySeason = (m) => (m >= 10 || m === 1 ? 'winter' : m <= 5 ? 'summer' : 'monsoon');
  const asked = new URLSearchParams(location.search).get('season'); // for testing: ?season=monsoon
  const season = ['winter', 'summer', 'monsoon'].includes(asked) ? asked : bySeason(new Date().getMonth() + 1);
  document.documentElement.dataset.season = season;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', { winter: '#0f2a5c', summer: '#c2410c', monsoon: '#134e4a' }[season]);

  /* ---------- background scene ---------- */
  const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-70 22-34H10L30-6H14L36 22H-36L-14-6H-30L-10-34H-22Z" fill="#0b3b4a"/><path d="M0-70 14-47Q0-40-14-47Z" fill="#e8f6ff"/></g>`;
  const cloud = (x, y, s, c, d) => `<g class="cloud" style="animation-duration:${d}s"><g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><ellipse rx="70" ry="28"/><circle cx="-22" cy="-16" r="30"/><circle cx="24" cy="-22" r="38"/></g></g>`;
  const hills = (back) => `<path d="M0 330Q200 250 420 315T860 300T1440 290V430H0Z" fill="${back}"/><path class="ground" d="M0 385Q260 330 560 378T1100 372T1440 360V430H0Z"/>`;
  const scenes = {
    winter: `<circle cx="1220" cy="100" r="48" fill="#fef9c3"/><circle cx="1240" cy="88" r="42" fill="#1e3a8a" opacity=".55"/>
      ${[[90, 60], [260, 130], [430, 45], [610, 105], [830, 40], [1010, 140], [1370, 190], [150, 210]].map(([x, y], i) => `<circle class="star" style="animation-delay:${i * .4}s" cx="${x}" cy="${y}" r="2.5" fill="#fff"/>`).join('')}
      ${hills('#bfdbfe')}${tree(90, 345, 1)}${tree(160, 360, .7)}${tree(1290, 330, 1.1)}${tree(1370, 350, .8)}
      <g transform="translate(1180 352)" fill="#fff"><circle r="26"/><circle cy="-36" r="18"/><path d="M0-38l18 4-18 3Z" fill="#f97316"/><circle cx="-6" cy="-41" r="2.5" fill="#0f172a"/><circle cx="6" cy="-41" r="2.5" fill="#0f172a"/></g>`,
    summer: `<g transform="translate(1200 120)"><g class="rays" stroke="#fde68a" stroke-width="7" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => `<line y1="-70" y2="-100" transform="rotate(${i * 30})"/>`).join('')}</g><circle r="56" fill="#fef08a"/></g>
      ${cloud(230, 90, .7, 'rgba(255,255,255,.55)', 26)}${hills('#fdba74')}
      <g transform="translate(120 360)" class="palm"><path d="M0 40Q-6-30 14-90" stroke="#7c2d12" stroke-width="11" fill="none"/><g fill="#166534"><path d="M14-90Q-30-120-66-80Q-24-100 14-90Z"/><path d="M14-90Q50-130 90-92Q50-108 14-90Z"/><path d="M14-90Q-6-140-48-134Q-6-122 14-90Z"/><path d="M14-90Q46-142 80-134Q40-124 14-90Z"/></g></g>`,
    monsoon: `<g fill="none" stroke-width="9" opacity=".45">${['#f87171', '#fbbf24', '#4ade80', '#60a5fa', '#a78bfa'].map((c, i) => `<path d="M${880 + i * 9} 330A${300 - i * 9} ${300 - i * 9} 0 0 1 ${1480 - i * 9} 330" stroke="${c}"/>`).join('')}</g>
      ${cloud(180, 80, 1.1, '#cbd5e1', 18)}${cloud(720, 55, .9, '#94a3b8', 24)}${cloud(1180, 100, 1.3, '#cbd5e1', 21)}${hills('#4d7c0f')}
      <g transform="translate(110 340)"><path d="M-55 0Q0-62 55 0Z" fill="#e11d48"/><path d="M0-4V48q0 10-12 6" stroke="#1f2937" stroke-width="5" fill="none"/></g>`
  };
  const blob = document.querySelector('.blob.b1');
  if (blob) blob.innerHTML = `<svg class="scene" viewBox="0 0 1440 430" preserveAspectRatio="xMidYMax slice">${scenes[season]}</svg>`;

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  /* ---------- weather and cursor trail on one canvas ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'weather'; canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;
  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * ratio; canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  const rand = (a, b) => a + Math.random() * (b - a);
  const born = (x, y, trail) => {
    const p = { x, y, trail, life: 1, turn: rand(0, 6.28), spin: rand(-.04, .04) };
    if (season === 'winter') Object.assign(p, { r: rand(2, trail ? 6 : 5), vx: rand(-.5, .5), vy: rand(.4, trail ? 1.6 : 1.3) });
    else if (season === 'summer') Object.assign(p, { r: rand(2, trail ? 6 : 5), vx: rand(-.6, .6), vy: trail ? rand(-.9, .4) : rand(-.7, -.2) });
    else Object.assign(p, { r: rand(8, trail ? 14 : 18), vx: -.8, vy: rand(trail ? 3 : 7, trail ? 6 : 11) });
    return p;
  };
  const sky = Array.from({ length: innerWidth < 700 ? 30 : 70 }, () => born(rand(0, innerWidth), rand(0, innerHeight), false));
  const trail = [];

  const draw = (p) => {
    ctx.globalAlpha = (p.trail ? p.life : .7);
    if (season === 'monsoon') {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 1.6, p.y + p.r); ctx.stroke();
    } else if (season === 'winter') {
      ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = p.turn + i * Math.PI / 3, c = Math.cos(a) * p.r, s = Math.sin(a) * p.r;
        ctx.moveTo(p.x - c, p.y - s); ctx.lineTo(p.x + c, p.y + s);
      }
      ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * .4, 0, 6.29); ctx.fill();
    } else { // summer: floating petals of light
      ctx.fillStyle = p.r > 3.5 ? '#f59e0b' : '#fb7185';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * .5, p.turn, 0, 6.29); ctx.fill();
    }
  };
  let before = performance.now();
  const frame = (now) => {
    const step = Math.min(3, (now - before) / 16.7); before = now;
    ctx.clearRect(0, 0, W, H);
    for (const p of [...sky, ...trail]) {
      p.x += (p.vx + (season === 'winter' ? Math.sin(p.turn) * .4 : 0)) * step;
      p.y += p.vy * step; p.turn += p.spin * step;
      if (p.trail) p.life -= .016 * step;
      else if (p.y > H + 20 || p.y < -20 || p.x < -20 || p.x > W + 20) {
        p.x = rand(0, W); p.y = season === 'summer' ? H + 10 : -10;
      }
      if (p.life > 0) draw(p);
    }
    for (let i = trail.length - 1; i >= 0; i--) if (trail[i].life <= 0) trail.splice(i, 1);
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  let lastDrop = 0;
  addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - lastDrop < 28 || trail.length > 90) return;
    lastDrop = now;
    trail.push(born(e.clientX + rand(-6, 6), e.clientY + rand(4, 14), true));
  });

  /* ---------- click sparks and button ripple ---------- */
  const COLORS = { winter: ['#38bdf8', '#93c5fd', '#e0f2fe', '#6366f1'], summer: ['#f59e0b', '#ef4444', '#facc15', '#fb7185'], monsoon: ['#06b6d4', '#22c55e', '#38bdf8', '#14b8a6'] }[season];
  addEventListener('pointerdown', (e) => {
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('div'), angle = (i / 10) * Math.PI * 2, far = rand(28, 50);
      s.className = 'spark'; s.style.left = `${e.clientX}px`; s.style.top = `${e.clientY}px`;
      s.style.background = COLORS[i % COLORS.length];
      document.body.append(s);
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
