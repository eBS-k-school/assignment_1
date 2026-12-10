function createWaterField(canvas, motion) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { impulse() {} };

  const waves = [];
  let width = 0;
  let height = 0;
  let ink;
  let ribbon;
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
    paint();
  }

  function curve(x, depth) {
    const base = .61 - Math.sin(x * 2.98 - .24) * .26 + x * .04;
    const swell = Math.sin(x * 5.4 + depth * 2.8 + time * .36) * .071;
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

  function paint() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(lightX * width, lightY * height, 0, lightX * width, lightY * height, width * .42);
    glow.addColorStop(0, '#47d2cf3b');
    glow.addColorStop(.43, '#3b8ccc23');
    glow.addColorStop(1, '#3975a900');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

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

    paintBubbles();
    ctx.globalCompositeOperation = 'screen';
    for (const wave of waves) {
      const progress = (time - wave.start) / 1.65;
      const radius = 12 + Math.pow(progress, .73) * Math.max(width, height) * .58;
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
    if (step < 31) return;
    lastTime = stamp;
    time += Math.min(step, 64) / 1000;
    lightX += (aimX - lightX) * .095;
    lightY += (aimY - lightY) * .095;
    while (waves.length && time - waves[0].start >= 1.65) waves.shift();
    paint();
  }

  function impulse(x, y, strength = 1) {
    if (!motion.active) return;
    if (waves.length >= 5) waves.shift();
    waves.push({ x, y, strength, start: time });
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', event => {
    if (!motion.active || !width || !height || event.pointerType === 'touch') return;
    aimX = event.clientX / width;
    aimY = event.clientY / height;
  }, { passive: true });
  document.querySelector('.overview').addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) impulse(event.clientX, event.clientY, .85);
  });
  resize();

  motion.subscribe(() => {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (motion.active) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
      frame = requestAnimationFrame(tick);
    } else {
      waves.length = 0;
      paint();
    }
  });

  return { impulse };
}
