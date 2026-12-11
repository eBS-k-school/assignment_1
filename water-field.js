function createWaterField(canvas, motion, fishToggle, gauge) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { impulse() {} };

  const fishStorageKey = 'class-todo-fish-visible';
  const schools = createFishSchools();
  const overview = document.querySelector('.overview');
  try {
    fishToggle.checked = localStorage.getItem(fishStorageKey) !== 'false';
  } catch {
    // The current setting still applies when storage is unavailable.
  }

  const waves = [];
  let width = 0;
  let height = 0;
  let ink;
  let ribbon;
  let surface;
  let surfaceInk;
  let frame = 0;
  let lastTime = 0;
  let time = 0;
  let aimX = .32;
  let aimY = .63;
  let lightX = aimX;
  let lightY = aimY;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio, 1.28, 1240 / width, 900 / height);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ink = ctx.createLinearGradient(0, height * .55, width, height * .28);
    ink.addColorStop(0, '#47acb254');
    ink.addColorStop(.2, '#86ffe5a6');
    ink.addColorStop(.42, '#5dceecac');
    ink.addColorStop(.65, '#929cfc80');
    ink.addColorStop(.86, '#6481c35e');
    ink.addColorStop(1, '#7bcdeb1c');

    ribbon = ctx.createLinearGradient(0, height * .75, width, height * .31);
    ribbon.addColorStop(0, '#1b536d00');
    ribbon.addColorStop(.19, '#2bbaa668');
    ribbon.addColorStop(.46, '#396cd659');
    ribbon.addColorStop(.72, '#5d5bea42');
    ribbon.addColorStop(1, '#5760af00');

    surface = ctx.createLinearGradient(0, 0, 0, height * .53);
    surface.addColorStop(0, '#369eac69');
    surface.addColorStop(.22, '#1c74936a');
    surface.addColorStop(.66, '#25548231');
    surface.addColorStop(1, '#25548200');

    surfaceInk = ctx.createLinearGradient(0, 0, width, height * .13);
    surfaceInk.addColorStop(0, '#56c7e126');
    surfaceInk.addColorStop(.23, '#adfff0b5');
    surfaceInk.addColorStop(.47, '#75ddec76');
    surfaceInk.addColorStop(.75, '#74a8d557');
    surfaceInk.addColorStop(1, '#6fc7df1a');
    paint();
  }

  function curve(x, depth) {
    const base = .61 - Math.sin(x * 2.98 - .24) * .26 + x * .04;
    const swell = Math.sin(x * 5.4 + depth * 2.8 + time * .36) * .083;
    const refraction = Math.sin(x * 10.5 - time * .52 + depth * 4.2) * (.016 + depth * .024);
    const drift = (lightY - .58) * .09 + (lightX - .46) * (x - .5) * .08;
    return height * (base + swell + refraction + drift + depth * depth * .68 - .26);
  }

  function trace(depth, inverted = false) {
    const segments = width < 660 ? 48 : 72;
    for (let index = 0; index <= segments; index++) {
      const fraction = inverted ? 1 - index / segments : index / segments;
      const x = fraction * width;
      const y = curve(fraction, depth);
      if (index === 0 && !inverted) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }

  function paintSurfaceLight() {
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, width, height * .53);

    // Soft shafts diverge from the rippling surface and lose contrast with depth.
    for (let ray = 0; ray < 6; ray++) {
      const x = width * (.12 + ray * .128 + (lightX - .5) * .1);
      const drift = Math.sin(time * .34 + ray * 1.7);
      ctx.save();
      ctx.translate(x, -height * .07);
      ctx.rotate(-.24 + ray * .069 + drift * .042);
      ctx.scale(Math.max(24, width * (.04 + ray % 3 * .016)), height * (.45 + ray % 3 * .12));
      const beam = ctx.createRadialGradient(0, .19, 0, 0, .19, 1.03);
      beam.addColorStop(0, '#94fff2a1');
      beam.addColorStop(.3, '#62d3eb67');
      beam.addColorStop(.65, '#4aa6d220');
      beam.addColorStop(1, '#4aa6d200');
      ctx.fillStyle = beam;
      ctx.globalAlpha = .46 + drift * .095;
      ctx.fillRect(-1.08, -.86, 2.16, 2.16);
      ctx.restore();
    }

    ctx.strokeStyle = surfaceInk;
    for (let line = 0; line < 16; line++) {
      const distance = line / 15;
      ctx.beginPath();
      for (let sample = 0; sample <= 64; sample++) {
        const x = sample / 64;
        const y = distance ** 1.55 * .205 - .035 +
          Math.sin(x * 21 + distance * 8 - time * .87) * (.008 + distance * .011) +
          Math.sin(x * 39 - distance * 8.8 + time * .51) * .008;
        if (sample === 0) ctx.moveTo(0, y * height);
        else ctx.lineTo(x * width, y * height);
      }
      ctx.lineWidth = line % 4 === 0 ? 1.35 : .65;
      ctx.globalAlpha = (1 - distance * .87) * (line % 4 === 0 ? .82 : .43);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function paintDrift() {
    const narrow = width < 680;
    ctx.fillStyle = '#c5fff1';
    for (let grain = 0; grain < (narrow ? 24 : 42); grain++) {
      const near = grain % 6 === 0;
      const rise = (grain * .618033 + time * (near ? .019 : .009)) % 1;
      const x = width * ((grain * 73 % 113) / 113) +
        Math.sin(time * .49 + grain * 2.4) * (near ? 12 : 5) + (lightX - .5) * (near ? 24 : 7);
      const y = height * (1.03 - rise);
      const radius = (near ? 1.15 : .52) + grain % 4 * .15;
      ctx.globalAlpha = Math.sin(Math.PI * rise) * (near ? .5 : .26);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintBubbles() {
    const narrow = width < 680;
    const count = narrow ? 12 : 24;
    for (let index = 0; index < count; index++) {
      const rise = (index * .38197 + time * (.042 + index % 5 * .008)) % 1;
      const center = narrow ? .91 : (index % 3 === 0 ? .48 : .93);
      const x = width * (center + ((index * 29 % 100) - 50) * (narrow ? .0011 : .00145)) +
        Math.sin(rise * 7 + index * 1.8) * 9;
      const y = height * (.95 - rise * .76);
      const radius = 1.7 + (index * 13 % 17) * .31;
      const alpha = Math.sin(rise * Math.PI) * (.36 + index % 4 * .11);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#439cb322';
      ctx.fill();
      ctx.lineWidth = .8;
      ctx.strokeStyle = '#8bd3df';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(.5, radius - 1), 3.48, 4.92);
      ctx.strokeStyle = '#d6fff5';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function paint(delta = 0) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);

    paintSurfaceLight();

    const glow = ctx.createRadialGradient(lightX * width, lightY * height, 0, lightX * width, lightY * height, width * .42);
    glow.addColorStop(0, '#47d2cf3b');
    glow.addColorStop(.43, '#3b8ccc23');
    glow.addColorStop(1, '#3975a900');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    if (fishToggle.checked) {
      schools.update(width, height, delta);
      schools.draw(ctx, false);
    }

    ctx.fillStyle = ribbon;
    for (const [depth, thickness, alpha] of [[.29, .19, .38], [.54, .17, .82], [.77, .16, .45], [.94, .13, .34]]) {
      ctx.beginPath();
      trace(depth);
      trace(depth + thickness, true);
      ctx.closePath();
      ctx.globalAlpha = alpha;
      ctx.fill();
    }

    ctx.strokeStyle = ink;
    for (let line = 0; line < 38; line++) {
      const depth = .1 + line / 37 * 1.06;
      ctx.beginPath();
      trace(depth);
      ctx.lineWidth = line % 7 === 0 ? 1.5 : .68;
      ctx.globalAlpha = (line % 7 === 0 ? .55 : .23) * (.72 + .28 * Math.sin(line * .54 + time * .9));
      ctx.stroke();
    }

    paintDrift();
    paintBubbles();
    if (fishToggle.checked) schools.draw(ctx, true);
    ctx.globalCompositeOperation = 'screen';
    for (const wave of waves) {
      const progress = (time - wave.start) / 1.65;
      const radius = 12 + Math.pow(progress, .73) * Math.max(width, height) * .66;
      const opacity = (1 - progress) ** 2 * Math.min(.75, wave.strength * .49);
      const flash = ctx.createRadialGradient(wave.x, wave.y, 0, wave.x, wave.y, 130 + radius * .16);
      flash.addColorStop(0, '#9fffee7e');
      flash.addColorStop(.31, '#52e7da40');
      flash.addColorStop(1, '#52e7da00');
      ctx.globalAlpha = opacity;
      ctx.fillStyle = flash;
      ctx.fillRect(wave.x - 230, wave.y - 230, 460, 460);
      ctx.strokeStyle = '#9cf8eb';
      for (let ring = 0; ring < 3; ring++) {
        const size = radius * (1 - ring * .18);
        ctx.beginPath();
        ctx.ellipse(wave.x, wave.y, size, size * .58, -.27, 0, Math.PI * 2);
        ctx.globalAlpha = opacity * (1 - ring * .23);
        ctx.lineWidth = 1.8 - ring * .37;
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function tick(stamp) {
    frame = requestAnimationFrame(tick);
    const step = lastTime ? stamp - lastTime : 34;
    if (step < (width >= 960 ? 14 : 29)) return;
    lastTime = stamp;
    const delta = Math.min(step, 70) / 1000;
    const ease = 1 - Math.exp(-delta * 3.6);
    time += delta;
    lightX += (aimX - lightX) * ease;
    lightY += (aimY - lightY) * ease;
    while (waves.length && time - waves[0].start >= 1.65) waves.shift();
    paint(delta);
  }

  function impulse(x, y, strength = 1) {
    if (!motion.active) return;
    if (waves.length >= 5) waves.shift();
    waves.push({ x, y, strength, start: time });
  }

  function isOpenWater(target, x, y) {
    if (!(target instanceof Element) || target.closest('button, input, select, textarea, a, summary, label, dialog, .water-theme-panel, .backup-panel, .todo-item, .composer, .task-toolbar, .undo-strip')) return false;
    if (!overview.contains(target)) return true;
    const orb = gauge.getBoundingClientRect();
    const distance = Math.hypot(x - orb.left - orb.width / 2, y - orb.top - orb.height / 2);
    // The opaque sphere occupies 130 units of the gauge's 320-unit drawing area.
    return distance >= orb.width * (130 / 320);
  }

  fishToggle.addEventListener('change', () => {
    try {
      localStorage.setItem(fishStorageKey, String(fishToggle.checked));
    } catch {
      // The current setting still applies when storage is unavailable.
    }
    schools.setPointer();
    paint();
  });

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', event => {
    if (!motion.active || !width || !height || event.pointerType === 'touch') return;
    const { clientX: x, clientY: y } = event;
    aimX = x / width;
    aimY = y / height;
    if (event.pointerType === 'mouse' && event.isPrimary && !event.buttons && fishToggle.checked && isOpenWater(event.target, x, y)) {
      schools.setPointer(x, y);
    } else {
      schools.setPointer();
    }
  }, { passive: true });
  window.addEventListener('pointerout', event => {
    if (!event.relatedTarget) schools.setPointer();
  }, { passive: true });
  window.addEventListener('blur', () => schools.setPointer());
  overview.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) impulse(event.clientX, event.clientY, .85);
  });
  window.addEventListener('pointerdown', event => {
    schools.setPointer();
    if (!motion.active || !fishToggle.checked || !width || !height || !event.isPrimary || event.button !== 0) return;
    const { clientX: x, clientY: y, target } = event;
    if (!isOpenWater(target, x, y)) return;
    const hit = schools.scatter(x, y, event.pointerType === 'touch' ? 32 : 24);
    if (hit && !overview.contains(target)) impulse(x, y, .55);
  }, { passive: true });
  resize();

  motion.subscribe(() => {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (motion.active) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
      frame = requestAnimationFrame(tick);
    } else {
      waves.length = 0;
      schools.setPointer();
      paint();
    }
  });

  return { impulse };
}
