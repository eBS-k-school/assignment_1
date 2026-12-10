function createMotionSettings(toggle) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const storageKey = 'class-todo-water-paused';
  const listeners = new Set();
  let paused = false;
  let active = false;

  try {
    paused = localStorage.getItem(storageKey) === '1';
  } catch {
    // The setting can still be changed for this visit.
  }

  function sync() {
    const enabled = !reduced.matches && !paused;
    const running = enabled && !document.hidden;
    toggle.hidden = reduced.matches;
    toggle.setAttribute('aria-pressed', String(enabled));
    document.documentElement.toggleAttribute('data-motion', running);
    if (running === active) return;
    active = running;
    for (const listener of listeners) listener();
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    try {
      localStorage.setItem(storageKey, paused ? '1' : '0');
    } catch {
      // The setting still applies for this visit.
    }
    sync();
  });
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();

  return {
    get active() { return active; },
    subscribe(listener) {
      listeners.add(listener);
      listener();
    },
  };
}

function createTaskMotion(list, layer, field, motion) {
  const easing = 'cubic-bezier(.18,.75,.19,1)';
  const scroller = list.closest('.task-scroll');
  const animations = new Set();
  const flights = new Map();
  let flightFrame = 0;
  let currentRows = new Map();
  let tiltedRow = null;

  function inView(rect, top = 0, bottom = innerHeight) {
    return rect.width > 0 && bottom > top && rect.bottom > top && rect.top < bottom &&
      rect.right > 0 && rect.left < document.documentElement.clientWidth;
  }

  function visibleWindow() {
    const rect = scroller.getBoundingClientRect();
    return [Math.max(0, rect.top), Math.min(innerHeight, rect.bottom)];
  }

  function measureRows() {
    const rows = new Map();
    const [top, bottom] = visibleWindow();
    for (const row of list.children) {
      const rect = row.getBoundingClientRect();
      if (rect.top > bottom + 80) break;
      if (inView(rect, top, bottom)) rows.set(row.dataset.id, { row, rect });
    }
    return rows;
  }

  function animate(element, keyframes, options, cleanup = () => {}) {
    const effect = element.animate(keyframes, options);
    animations.add(effect);
    function finished() {
      animations.delete(effect);
      cleanup();
    }
    effect.finished.then(finished, finished);
  }

  function capture(intent) {
    if (!motion.active) return null;
    return {
      intent,
      rows: measureRows(),
      source: intent?.origin?.getBoundingClientRect(),
      scrollY,
      listScroll: scroller.scrollTop,
    };
  }

  function surfaceRing(x, y, strength) {
    const ring = document.createElement('span');
    ring.className = 'arrival-ring';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    layer.append(ring);
    const size = 1.15 + strength * .55;
    animate(ring, [
      { transform: 'translate(-50%, -50%) scale(.04, .08)', opacity: .94 },
      { transform: 'translate(-50%, -50%) scale(' + size * .66 + ', ' + size * .53 + ')', opacity: .65, offset: .33 },
      { transform: 'translate(-50%, -50%) scale(' + size + ', ' + size * .84 + ')', opacity: 0 },
    ], { duration: 1060, easing }, () => ring.remove());
    field.impulse(x, y, strength);
  }

  function glow(row, strength = .7) {
    const shine = row.querySelector('.row-sheen > span');
    if (shine) {
      animate(shine, [
        { opacity: .18, transform: 'translateX(-36%) scaleX(.65)' },
        { opacity: strength, offset: .24 },
        { opacity: 0, transform: 'translateX(27%) scaleX(1.12)' },
      ], { duration: 790, easing });
    }
  }

  function flightPosition(flight, end, p) {
    const curve = Math.sin(p * Math.PI);
    const progress = (1 - Math.cos(p * Math.PI)) / 2;
    const half = flight.width / 2;
    const maxX = document.documentElement.clientWidth - half - 4;
    const endX = Math.min(maxX, end.left + half + 25);
    const endY = end.top + Math.min(end.height / 2, 29);
    const distance = Math.abs(endY - flight.y);
    const arc = 62 + distance * .19;
    const x = Math.max(half, Math.min(maxX, flight.x + (endX - flight.x) * progress + curve * 37));
    const y = Math.max(20, flight.y + (endY - flight.y) * progress - curve * arc);
    const scale = .89 + curve * .14 + progress * .07;
    const opacity = Math.min(1, (p + .07) * 8, (1.025 - p) * 14);
    flight.element.style.transform =
      'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) rotate(' +
      (curve * -10) + 'deg) scale(' + scale + ')';
    flight.element.style.opacity = opacity;
    const direction = Math.atan2(
      (endY - flight.y) * curve / 2 - Math.cos(p * Math.PI) * arc,
      (endX - flight.x) * curve / 2 + Math.cos(p * Math.PI) * 37,
    );
    flight.wake.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' +
      direction + 'rad) translate(-100%,-50%) scaleX(' + (.48 + curve * .68) + ')';
    flight.wake.style.opacity = curve * .86;
  }

  function updateFlights(time) {
    flightFrame = 0;
    const [top, bottom] = visibleWindow();
    for (const [id, flight] of flights) {
      const row = currentRows.get(id)?.row;
      const end = row?.isConnected ? row.getBoundingClientRect() : null;
      const progress = Math.max(0, Math.min(1, (time - flight.start) / 650));
      const visible = end && inView(end, top, bottom);
      if (!visible || progress >= 1) {
        if (visible) {
          surfaceRing(end.left + 28, end.top + Math.min(end.height / 2, 29), 1.6);
          glow(row);
        }
        flight.element.remove();
        flight.wake.remove();
        flights.delete(id);
      } else {
        flightPosition(flight, end, progress);
      }
    }
    if (flights.size) flightFrame = requestAnimationFrame(updateFlights);
  }

  function makeToken(kind, text, width) {
    const element = document.createElement('div');
    element.className = 'task-token ' + kind;
    element.style.width = width + 'px';
    element.textContent = text;
    layer.append(element);
    return element;
  }

  function sendTask(id, text, source, destination) {
    const width = Math.min(292, source.width, document.documentElement.clientWidth - 28);
    const token = makeToken('task-flight', text, width);
    const wake = document.createElement('span');
    wake.className = 'flight-wake';
    layer.insertBefore(wake, token);
    const flight = {
      element: token, wake, width,
      x: source.left + width / 2,
      y: source.top + source.height / 2,
      start: performance.now(),
    };
    if (flights.size >= 4) {
      const [oldId, old] = flights.entries().next().value;
      old.element.remove();
      old.wake.remove();
      flights.delete(oldId);
    }
    flights.set(id, flight);
    flightPosition(flight, destination.rect, 0);
    if (!flightFrame) flightFrame = requestAnimationFrame(updateFlights);
  }

  function dissolve({ row, rect }) {
    const token = makeToken('task-dissolve', row.querySelector('.todo-text').textContent, Math.min(310, rect.width - 30));
    token.style.left = rect.left + 24 + 'px';
    token.style.top = rect.top + 8 + 'px';
    animate(token, [
      { opacity: .86, transform: 'translate(0,0) scale(1)' },
      { opacity: 0, transform: 'translate(54px,13px) scale(.84)', filter: 'blur(4px)' },
    ], { duration: 390, easing }, () => token.remove());
  }

  function play(snapshot) {
    if (!snapshot || !motion.active) return;
    const { intent, source, rows } = snapshot;
    const next = measureRows();
    currentRows = next;
    for (const [id, { row, rect }] of next) {
      const previous = rows.get(id);
      if (previous) {
        const dx = previous.rect.left - rect.left;
        const dy = previous.rect.top - rect.top + snapshot.scrollY - scrollY +
          snapshot.listScroll - scroller.scrollTop;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          const rebound = Math.max(-6, Math.min(6, -dy * .04));
          animate(row, [
            { translate: dx + 'px ' + dy + 'px', easing },
            { offset: .79, translate: '0 ' + rebound + 'px', easing: 'ease-out' },
            { translate: '0 0' },
          ], { duration: Math.min(525, 390 + Math.abs(dy) * .3) });
        }
      } else if (intent) {
        animate(row, [
          { opacity: .28, translate: '-16px 9px' },
          { opacity: 1, translate: '0 0' },
        ], { duration: intent.type === 'add' ? 540 : 340, easing });
      }
    }

    if (!intent) return;
    const target = next.get(intent.id);
    if (intent.type === 'add') {
      if (target && source && inView(source)) {
        sendTask(intent.id, intent.text, source, target);
        field.impulse(source.left + Math.min(180, source.width / 2), source.top + source.height / 2, .46);
      } else if (source && inView(source)) {
        surfaceRing(source.right - 9, source.top + source.height / 2, .45);
      }
    } else if (intent.type === 'remove') {
      const deletedIds = new Set(intent.removed.map(({ task }) => task.id));
      const vanished = [...rows].filter(([id]) => deletedIds.has(id));
      for (const [, item] of vanished.slice(0, 3)) dissolve(item);
      const origin = vanished[0]?.[1].rect;
      if (origin) surfaceRing(origin.left + 24, origin.top + 22, .72);
    } else if (intent.type === 'complete' || intent.type === 'edit' || intent.type === 'undo') {
      const origin = rows.get(intent.id)?.rect ?? target?.rect;
      if (origin) surfaceRing(origin.left + 22, origin.top + 26, intent.type === 'complete' ? 1.18 : .55);
      if (target) glow(target.row, .5);
    } else if (source && inView(source)) {
      field.impulse(source.left + source.width / 2, source.top + source.height / 2, .36);
    }
  }

  function clearTilt() {
    if (tiltedRow) tiltedRow.removeAttribute('data-tilted');
    tiltedRow = null;
  }

  list.addEventListener('pointermove', event => {
    if (!motion.active || event.pointerType === 'touch') return;
    const row = event.target.closest('.todo-item');
    if (row !== tiltedRow) clearTilt();
    if (!row) return;
    const rect = row.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    row.style.setProperty('--row-light', x * 100 + '%');
    row.style.setProperty('--row-tilt-x', (y - .5) * -12 + 'deg');
    row.style.setProperty('--row-tilt-y', (x - .5) * 8 + 'deg');
    row.dataset.tilted = '';
    tiltedRow = row;
  });
  list.addEventListener('pointerleave', clearTilt);

  motion.subscribe(() => {
    if (motion.active) return;
    cancelAnimationFrame(flightFrame);
    flightFrame = 0;
    flights.clear();
    currentRows.clear();
    for (const effect of animations) effect.cancel();
    layer.replaceChildren();
    clearTilt();
  });

  return { capture, play };
}
