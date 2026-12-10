function createWaterGauge(canvas, percentage, toggle) {
  const scene = canvas.closest('.overview');
  const context = canvas.getContext('2d');
  const rippleField = scene.querySelector('.water-ripples');
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const preferenceKey = 'class-todo-water-paused';
  let paused = false;
  try {
    paused = localStorage.getItem(preferenceKey) === '1';
  } catch {
    // The visual setting can still be changed for this visit.
  }

  let visible = false;
  let flowing = false;
  let frame = 0;
  let lastTime = 0;
  let target = null;
  let previousCompleted = 0;
  let level = 0;
  let phase = 0;
  let surge = 0;
  let tilt = 0;
  let pointerTilt = 0;

  function paint() {
    if (context) drawWaterGauge(context, canvas.width, level, phase, tilt, surge);
  }

  function animate(time) {
    frame = requestAnimationFrame(animate);
    const elapsed = lastTime ? time - lastTime : 34;
    if (elapsed < 30) return;
    lastTime = time;

    const step = Math.min(elapsed, 68);
    const ease = 1 - Math.exp(-step / 175);
    level += ((target ?? 0) - level) * ease;
    if (Math.abs((target ?? 0) - level) < .0003) level = target ?? 0;
    tilt += (pointerTilt - tilt) * ease;
    phase += step / 560;
    surge *= Math.exp(-step / 730);
    paint();
  }

  function clearPointer() {
    pointerTilt = 0;
    scene.removeAttribute('data-tracking');
    scene.style.removeProperty('--water-shift-x');
    scene.style.removeProperty('--water-shift-y');
  }

  function updateMotion() {
    const available = !reduced.matches;
    const enabled = available && !paused;
    toggle.hidden = !available;
    toggle.setAttribute('aria-pressed', String(enabled));
    const next = enabled && visible && !document.hidden;
    if (flowing === next) return;

    flowing = next;
    scene.toggleAttribute('data-flowing', flowing);
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (flowing) {
      if (context) frame = requestAnimationFrame(animate);
    } else {
      clearPointer();
      rippleField.replaceChildren();
      phase = tilt = surge = 0;
      level = target ?? 0;
      paint();
    }
  }

  function position(event) {
    const bounds = scene.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    };
  }

  scene.addEventListener('pointermove', event => {
    if (!flowing || event.pointerType === 'touch') return;
    const { x, y } = position(event);
    pointerTilt = (x - .5) * 17;
    scene.style.setProperty('--water-x', x * 100 + '%');
    scene.style.setProperty('--water-y', y * 100 + '%');
    scene.style.setProperty('--water-shift-x', (x - .5) * 24 + 'px');
    scene.style.setProperty('--water-shift-y', (y - .5) * 15 + 'px');
    scene.setAttribute('data-tracking', '');
  });
  scene.addEventListener('pointerleave', clearPointer);

  function makeRipple(x, y, rising) {
    const ripple = document.createElement('span');
    ripple.className = rising ? 'water-ring water-ring-rise' : 'water-ring';
    ripple.style.left = x * 100 + '%';
    ripple.style.top = y * 100 + '%';
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    if (rippleField.childElementCount >= 4) rippleField.firstElementChild.remove();
    rippleField.append(ripple);
  }

  scene.addEventListener('pointerdown', event => {
    if (!flowing || !event.isPrimary || event.button !== 0) return;
    const { x, y } = position(event);
    makeRipple(x, y, false);
    surge = 1;
  });

  toggle.addEventListener('click', () => {
    paused = !paused;
    try {
      localStorage.setItem(preferenceKey, paused ? '1' : '0');
    } catch {
      // The setting still applies for this visit.
    }
    updateMotion();
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateMotion();
  }).observe(scene);
  document.addEventListener('visibilitychange', updateMotion);
  reduced.addEventListener('change', updateMotion);
  updateMotion();

  return (completed, total) => {
    const next = completed / total;
    const hasNewCompletion = target !== null && completed > previousCompleted;
    previousCompleted = completed;
    if (next === target) return;
    percentage.textContent = Math.floor(completed * 100 / total) + '%';
    if (target === null || !flowing) level = next;
    else surge = Math.min(1.65, .65 + Math.abs(next - target) * 2);
    if (flowing && hasNewCompletion) makeRipple(.62, .57, true);
    target = next;
    paint();
  };
}


function drawWaterGauge(context, pixels, level, phase, tilt, surge) {
  const size = 320;
  const center = size / 2;
  const radius = 130;
  const light = Math.sin(phase * .52) * 17;
  const scale = pixels / size;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, size, size);

  function gradient(paint, stops) {
    for (const [offset, color] of stops) paint.addColorStop(offset, color);
    return paint;
  }

  function circle(r) {
    context.beginPath();
    context.arc(center, center, r, 0, Math.PI * 2);
  }

  function wash(paint) {
    context.fillStyle = paint;
    context.fillRect(0, 0, size, size);
  }

  // The lens and the water surface share a circular clip, so the scale stays true at any viewport width.
  context.save();
  circle(radius);
  context.clip();

  wash(gradient(context.createRadialGradient(115 + light, 75, 3, 163, 155, 180), [
    [0, '#32677b'], [.34, '#12374f'], [.69, '#091b35'], [1, '#176770'],
  ]));
  wash(gradient(context.createRadialGradient(220, 249, 0, 218, 249, 120), [
    [0, '#6b81db8a'], [.48, '#37458d46'], [1, '#37458d00'],
  ]));

  if (level > 0) {
    const waterline = 30 + (1 - level) * 260;

    function waveY(x, depth, side, amplitude) {
      return depth + Math.sin(x * .025 + side - phase) * amplitude
        + Math.sin(x * .043 - side + phase * .67) * amplitude * .36
        + (tilt + surge * Math.sin(phase * 1.33) * 20) * (x / size - .5)
        + Math.sin(x * .051 - phase * 1.8 + side) * surge * 4.5;
    }

    function wavePath(depth, side, amplitude) {
      context.beginPath();
      context.moveTo(0, waveY(0, depth, side, amplitude));
      for (let x = 4; x <= size; x += 4) {
        context.lineTo(x, waveY(x, depth, side, amplitude));
      }
    }

    function waveFill(depth, side, amplitude, colors) {
      wavePath(depth, side, amplitude);
      context.lineTo(size, size);
      context.lineTo(0, size);
      context.closePath();
      context.fillStyle = gradient(context.createLinearGradient(57, depth - 12, 155, size), colors);
      context.fill();
    }

    const amplitude = Math.min(14, 4 + level * 33, 3 + (1 - level) * 48);
    const surface = level === 1 ? 20 : waterline;
    waveFill(surface - 4, -.7, amplitude, [
      [0, '#abfff2'], [.27, '#278fc0'], [1, '#08263f'],
    ]);
    waveFill(surface + 6, .98, amplitude * .8, [
      [0, '#85f7e5'], [.15, '#198f9e'], [.49, '#105474'], [1, '#101c4c'],
    ]);

    context.save();
    wavePath(surface + 6, .98, amplitude * .8);
    context.lineTo(size, size);
    context.lineTo(0, size);
    context.clip();
    wash(gradient(context.createRadialGradient(215 + light * 2.6, surface + 28, 2, 219 + light * 2.6, surface + 28, 112), [
      [0, '#b3fff5d8'], [.27, '#74ffde82'], [1, '#63f6ed00'],
    ]));
    wash(gradient(context.createRadialGradient(109, 284, 0, 109, 284, 138), [
      [0, '#3172eb91'], [.5, '#3f63bc54'], [1, '#3f63bc00'],
    ]));

    // Refraction lines bend together near the surface and spread out with depth.
    for (let index = 0; index < 13; index++) {
      const depth = surface + 9 + index * (5 + index * .25) + Math.sin(phase * .63 + index * .74) * 3;
      wavePath(depth, index * .36 + .8, amplitude * (.8 + index * .055));
      context.strokeStyle = gradient(context.createLinearGradient(32, 0, 282, 0), [
        [0, '#80ffee00'], [.25, '#80ffee18'], [.6, '#b7fff467'], [1, '#80ffee00'],
      ]);
      context.lineWidth = index % 4 === 0 ? 1.25 : .45;
      context.stroke();
    }

    // The same fixed seeds drift at different rates so the light never flickers between frames.
    for (let index = 0; index < 19; index++) {
      const drift = (index * 137 + phase * (5 + index % 4)) % 170;
      const x = 62 + index * 83 % 194 + Math.sin(phase * .47 + index) * 6;
      const y = surface + 170 - drift;
      context.beginPath();
      context.arc(x, y, .55 + index % 4 * .34, 0, Math.PI * 2);
      context.fillStyle = 'rgba(180, 255, 241, ' + Math.sin(Math.PI * drift / 170) * .64 + ')';
      context.fill();
    }
    context.restore();

    wavePath(surface + 6, .98, amplitude * .8);
    context.strokeStyle = gradient(context.createLinearGradient(27, 0, 280, 0), [
      [0, '#b3fff416'], [.48, '#b3fff4ad'], [.75, '#dafff7'], [1, '#b3fff42b'],
    ]);
    context.lineWidth = 1.45;
    context.stroke();

    context.save();
    context.setLineDash([5, 2, 1, 9, 7, 15, 2, 13]);
    context.lineDashOffset = phase * 5;
    context.strokeStyle = '#eafff2a1';
    context.lineWidth = .75;
    context.stroke();
    context.restore();
  }

  // Glass curvature, edge refraction and the reflected light source.
  wash(gradient(context.createRadialGradient(155, 145, 92, 160, 160, radius), [
    [0, '#06162b00'], [.73, '#06162b28'], [.96, '#7ceee26b'], [1, '#081d37ca'],
  ]));
  context.save();
  context.translate(98 + light + tilt * .55, 88 + Math.sin(phase * .42) * 5);
  context.rotate(-.66);
  context.scale(1, .26);
  context.fillStyle = gradient(context.createRadialGradient(0, 0, 0, 0, 0, 80), [
    [0, '#e1fff2a8'], [.17, '#b9fff280'], [.65, '#9ee6ed25'], [1, '#9ee6ed00'],
  ]);
  context.fillRect(-80, -80, 160, 160);
  context.restore();
  context.restore();

  circle(radius);
  context.strokeStyle = gradient(context.createLinearGradient(77, 32, 230, 284), [
    [0, '#e0fff4'], [.23, '#8df9ecb9'], [.53, '#68b6db30'], [.8, '#76f6dea8'], [1, '#bb95ff'],
  ]);
  context.lineWidth = 1.25;
  context.stroke();
  circle(radius + 5);
  context.strokeStyle = '#97e9e247';
  context.lineWidth = .65;
  context.stroke();
}
