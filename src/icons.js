(() => {
  'use strict';

  const dialog = document.querySelector('.icon-show');
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !dialog.showModal) return;

  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  function ease(x) {
    const t = clamp(x);
    return t * t * (3 - 2 * t);
  }

  function bind(selector, duration, still, draw) {
    const button = document.querySelector(selector);
    if (!button) return;
    const icon = button.querySelector('img');
    if (icon.naturalWidth) button.disabled = false;
    else
      icon.addEventListener(
        'load',
        () => {
          button.disabled = false;
        },
        { once: true },
      );
    button.addEventListener('click', (clickEvent) => {
      if (dialog.open) return;
      const motion = matchMedia('(prefers-reduced-motion: reduce)');
      const controller = new AbortController();
      const { signal } = controller;
      const rect = icon.getBoundingClientRect();
      dialog.classList.toggle('from-pointer', clickEvent.detail > 0);
      dialog.showModal();
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(devicePixelRatio, 3, 2560 / Math.max(w, h));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const scale = Math.min(w / 400, h / 320, 2.6);
      icon.style.visibility = 'hidden';
      let raf, timer;
      function stop() {
        controller.abort();
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        icon.style.removeProperty('visibility');
        dialog.close();
        canvas.width = 0;
      }
      for (const type of ['click', 'cancel']) dialog.addEventListener(type, stop, { signal });
      dialog.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Tab') stop();
        },
        { signal },
      );
      const { scrollX, scrollY } = window;
      window.addEventListener(
        'scroll',
        () => {
          if (scrollX !== window.scrollX || scrollY !== window.scrollY) stop();
        },
        { signal },
      );
      for (const type of ['pagehide', 'orientationchange', 'resize']) window.addEventListener(type, stop, { signal });
      document.addEventListener('visibilitychange', stop, { signal });
      motion.addEventListener('change', stop, { signal });

      const start = performance.now();
      function tick(now) {
        const t = motion.matches ? still : Math.max(0, now - start) / 1000;
        if (t >= duration) return stop();
        const phase = Math.min(t, duration - t);
        const amount = ease(phase / 0.55);
        const art = ease((phase - 0.32) / 0.27);
        const size = mix(rect.width / 200, scale, amount);
        const x = mix(rect.left + rect.width / 2, w / 2, amount);
        const y = mix(rect.top + rect.height / 2, h / 2, amount);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.fillStyle = 'rgb(255 255 255 / ' + ease(phase / 0.3) + ')';
        ctx.fillRect(0, 0, w, h);
        ctx.translate(x, y);
        ctx.scale(size, size);
        if (art > 0) {
          ctx.save();
          ctx.globalAlpha = art;
          ctx.beginPath();
          const width = 100 + 96 * art;
          const height = 100 + 54 * art;
          ctx.roundRect(-width, -height, width * 2, height * 2, 18 * art);
          ctx.clip();
          draw(t);
          ctx.restore();
        }
        if (art < 1) {
          ctx.globalAlpha = 1 - art;
          ctx.drawImage(icon, -100, -100, 200, 200);
        }
        ctx.restore();
        if (motion.matches) timer = setTimeout(stop, 1800);
        else raf = requestAnimationFrame(tick);
      }
      tick(start);
    });
  }

  // 頭上の子はひと回りごとに体積が1/6になる。
  const ratio = Math.cbrt(1 / 6);
  const blue = ['#487ebb', '#4074ad', '#080973'];
  const cyan = ['#03bcbc', '#02acad', '#26358b'];
  const green = ['#04bd04', '#00ac0a', '#006019'];
  const colors = [blue, cyan, green];

  function figure(index, x, y, size, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    character(colors[index], 0, size, { center: 0, eye: -150 - y, distance: 1080 });
    ctx.restore();
  }

  function character([front, side, ink], bottom, size, camera) {
    const { center, eye, distance } = camera;
    // 原画の向きは45度。前後も左右も同じ倍率で投影する。
    const halfDiagonal = size * Math.SQRT1_2;
    function point(a, b, z = 0.5) {
      const k = distance / (distance - halfDiagonal * (z - a));
      return [center + halfDiagonal * (a + z) * k, eye + (bottom + size * (b - 1) - eye) * k];
    }
    function face(color, ...points) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const p of points) ctx.lineTo(...point(...p));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const y = bottom - size;
    ctx.strokeStyle = ink;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = size * 0.032;
    if (eye > y) {
      for (const a of [-1.5, 0.5]) face(side, [a, 0], [a + 1, 0], [a + 1, 0, -0.5], [a, 0, -0.5]);
    }
    if (eye > bottom) face(side, [-0.5, 1], [0.5, 1], [0.5, 1, -0.5], [-0.5, 1, -0.5]);
    const hand = 0.92;
    const reach = 1;
    ctx.lineWidth = size * 0.016;
    face('#918845', [0.5, 0], [0.5, 0, 0.16], [hand, reach, 0.16], [hand, reach]);
    ctx.lineWidth = size * 0.032;
    face(side, [-0.5, 0], [-0.5, 1], [-0.5, 1, -0.5], [-0.5, 0, -0.5]);
    ctx.lineWidth = size * 0.016;
    face('#ffff8a', [-0.5, 0], [-0.5, 0, 0.16], [-hand, reach, 0.16], [-hand, reach]);
    ctx.lineWidth = size * 0.032;
    face(side, [-1.5, -1], [-1.5, 0], [-1.5, 0, -0.5], [-1.5, -1, -0.5]);
    if (eye < y - size) {
      ctx.lineWidth = size * 0.008;
      face(front, [-1.5, -1], [1.5, -1], [1.5, -1, -0.5], [-1.5, -1, -0.5]);
      ctx.lineWidth = size * 0.032;
    }
    face(front, [-1.5, -1], [1.5, -1], [1.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1], [-0.5, 0], [-1.5, 0]);
    ctx.lineWidth = size * 0.014;
    face('#bbbb5d', [-1.5, -0.79], [-1.5, -0.4], [-1.5, -0.4, 0.18], [-1.5, -0.79, 0.18]);
    for (const a of [-0.5, 0.1]) face('#bbbb5d', [a, 1, 0.72], [a + 0.4, 1, 0.72], [a + 0.4, 0.5, 0.72], [a, 0.5, 0.72]);
    for (const a of [-0.79, 0.79]) face(ink, [a - 0.085, -0.74], [a + 0.085, -0.74], [a + 0.085, -0.37], [a - 0.085, -0.37]);
    ctx.lineWidth = size * 0.044;
    ctx.beginPath();
    ctx.moveTo(...point(-0.24, -0.24));
    ctx.quadraticCurveTo(...point(0, -0.01), ...point(0.24, -0.24));
    ctx.stroke();
  }

  function badge(y, t) {
    const open = ease(t / 0.28);
    if (!open) return;
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(open, open);
    ctx.fillStyle = '#15855b';
    ctx.beginPath();
    ctx.roundRect(-55, -23, 110, 46, 23);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AC', 0, 10);
    const spark = ease((t - 0.15) / 0.7);
    for (let i = 0; i < 12; i++) {
      ctx.save();
      const a = (i * Math.PI) / 6;
      const dir = i % 2 ? 1 : -1;
      ctx.translate(dir * (72 + 30 * spark + 17 * Math.cos(a)), 28 * Math.sin(a) * (1 + spark));
      ctx.rotate(a + 2 * t);
      ctx.scale(1 - spark, 1 - spark);
      ctx.fillStyle = ['#e55179', '#188ece', '#ffa00e'][i % 3];
      ctx.fillRect(-3, -5, 6, 10);
      ctx.restore();
    }
    ctx.restore();
  }

  // 灰色から赤色まで、レートが400上がるごとに一段下の子に視点を移す。
  const levels = [
    ['#96989d', '#81858d', '#424951'],
    ['#ae6f42', '#98592d', '#582600'],
    green,
    cyan,
    blue,
    ['#d5b711', '#be9c0c', '#7a6300'],
    ['#fb912e', '#e5811e', '#9e4313'],
    ['#ef5250', '#d53737', '#790016'],
  ];

  function rating(t) {
    const step = clamp((t - 1.15) / 5.6) * 7;
    const index = Math.floor(step);
    const level = index + ease((step - index) / 0.88);
    ctx.fillStyle = '#f2f6fc';
    ctx.fillRect(-196, -154, 392, 308);
    const camera = { center: 53, eye: -55, distance: 680 };
    const higher = [];
    for (let i = levels.length - 1; i >= 0; i--) {
      const size = 45 * ratio ** (level - i);
      // 頭上に積み重ねたときの収束点を固定し、全体の縮尺だけを変える。
      const top = -128 + (2 * size * ratio) / (1 - ratio);
      // 頭の奥の角まで画面の下に隠れたら描画しない。
      const far = camera.distance / (camera.distance + Math.SQRT2 * size);
      if (camera.eye + (top - camera.eye) * far > 155) continue;
      const bottom = top + 2 * size;
      // 視線より上では、下の子の頭が上の子の足を隠す。
      if (top < camera.eye) higher.push([levels[i], bottom, size]);
      else character(levels[i], bottom, size, camera);
    }
    for (const [palette, bottom, size] of higher) character(palette, bottom, size, camera);

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(-180, -140, 98, 280, 12);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.font = 'bold 17px system-ui, sans-serif';
    for (const [i, [color]] of levels.entries()) {
      const y = 34 * i - 119;
      const active = i === Math.round(level);
      if (active) {
        ctx.fillStyle = '#213757';
        ctx.beginPath();
        ctx.roundRect(-175, y - 15, 88, 30, 7);
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(-158, y, 8, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = active ? '#fff' : '#354765';
      ctx.fillText(String(i * 400), -101, y + 6);
    }
  }

  bind('.profile-icon', 8.37, 4.38, rating);

  function judge(t) {
    ctx.fillStyle = '#f2f6fc';
    ctx.fillRect(-196, -154, 392, 308);
    const bottom = 68;
    const unit = 48;
    let start = bottom - 6;
    const positions = [];
    for (let i = 0; i < 3; i++) {
      const size = unit * ratio ** i;
      const slot = 2 - i;
      const target = [-125, -34, 91][slot];
      const time = t - 0.73 - 0.71 * slot;
      const u = clamp(time / 0.63);
      const x = mix(78 * ease((t - 0.5) / 0.48), target, slot === 1 ? 1 - (1 - u) ** 3 : u);
      // 頭上から飛び出した順に、それぞれのテストへ着地する。
      const y = mix(start, bottom, u) - [320, 265, 238][slot] * u * (1 - u);
      const hit = time >= 0.63;
      const impact = Math.sin(Math.PI * clamp((time - 0.63) / 0.17));
      const width = [76, 92, 134][slot];
      ctx.save();
      ctx.translate(target, bottom + 5 * impact);
      ctx.fillStyle = '#d2dfef';
      ctx.beginPath();
      ctx.roundRect(-width / 2, 2, width, 44, 9);
      ctx.fill();
      ctx.fillStyle = hit ? '#168052' : '#e4edf9';
      ctx.beginPath();
      ctx.roundRect(-width / 2, 0, width, 42, 9);
      ctx.fill();
      ctx.fillStyle = hit ? '#ffffff' : '#536e9a';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('0' + (slot + 1), hit ? 11 : 0, 27);
      if (hit) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-22, 21);
        ctx.lineTo(-17, 26);
        ctx.lineTo(-8, 16);
        ctx.stroke();
      }
      ctx.restore();
      positions.push([i, x, y + impact * 5 - size * 0.15 * u, size]);
      start -= size * 2;
    }
    for (const position of positions) figure(...position);
    badge(-100, t - 2.87);
  }

  bind('button.logo-icon', 4.93, 3.32, judge);
})();
