function createFishRoute(points, width, height, forkStart, forkEnd, forkWidth) {
  const curve = (a, b, c, d, t) => b + .5 * t *
    (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const samples = [];
  for (let i = 0; i < points.length; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(offset => points[(i + offset + points.length) % points.length]);
    for (let j = 0; j < 20; j++) {
      const t = j / 20;
      samples.push({
        x: curve(a[0], b[0], c[0], d[0], t) * width,
        y: curve(a[1], b[1], c[1], d[1], t) * height,
      });
    }
  }

  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const next = samples[(i + 1) % samples.length];
    p.distance = length;
    length += Math.hypot(next.x - p.x, next.y - p.y);
  }

  const ease = n => {
    const t = Math.max(0, Math.min(1, n));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const next = samples[(i + 1) % samples.length];
    const previous = samples[(i + samples.length - 1) % samples.length];
    const tangent = Math.atan2(next.y - previous.y, next.x - previous.x);
    const nx = -Math.sin(tangent);
    const ny = Math.cos(tangent);
    const phase = p.distance / length;
    const fork = ease((phase - forkStart) / .075) * ease((forkEnd - phase) / .09);
    // Give both branches room to turn before they reach the edges of the scene.
    const xClearance = (Math.min(p.x, width - p.x) - 27) / Math.max(.01, Math.abs(nx));
    const yClearance = (Math.min(p.y, height - p.y) - 27) / Math.max(.01, Math.abs(ny));
    const offset = Math.max(0, Math.min(forkWidth, xClearance, yClearance)) * fork;
    p.offsetX = nx * offset;
    p.offsetY = ny * offset;
    p.fork = fork;
  }
  samples.push({ ...samples[0], distance: length });

  function sample(distance, lane, result) {
    distance = ((distance % length) + length) % length;
    let low = 0;
    let high = samples.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (samples[middle].distance <= distance) low = middle;
      else high = middle;
    }
    const a = samples[low];
    const b = samples[high];
    const t = (distance - a.distance) / (b.distance - a.distance);
    result.x = a.x + (b.x - a.x) * t + (a.offsetX + (b.offsetX - a.offsetX) * t) * lane;
    result.y = a.y + (b.y - a.y) * t + (a.offsetY + (b.offsetY - a.offsetY) * t) * lane;
    result.fork = a.fork + (b.fork - a.fork) * t;
  }

  return { length, sample };
}

function createFishSchools() {
  const tick = 1 / 60;
  const revolution = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const alarmDuration = .72;
  const bandCount = 13;
  const pointer = { x: 0, y: 0, active: false, strength: 0 };
  const schools = [
    {
      front: false, count: 152, compactCount: 108, pace: .68, start: .18, compactStart: .46,
      desktop: [[.12,.29],[.41,.16],[.74,.19],[.88,.48],[.63,.69],[.30,.59],[.12,.48]],
      mobile: [[.16,.36],[.33,.56],[.69,.81],[.84,.66],[.77,.35],[.54,.28],[.26,.21]],
      forkStart: .30, forkEnd: .64, ink: '#8fc9d9', opacity: .43,
    },
    {
      front: true, count: 128, compactCount: 84, pace: 1, start: .12, compactStart: .65,
      desktop: [[.16,.69],[.32,.81],[.63,.77],[.87,.58],[.87,.33],[.65,.17],[.34,.22],[.14,.43]],
      mobile: [[.20,.65],[.43,.81],[.75,.70],[.81,.46],[.72,.24],[.46,.17],[.23,.30],[.17,.49]],
      forkStart: .16, forkEnd: .49, ink: '#a8e8e3', opacity: .82,
    },
  ].map(school => ({
    ...school, fish: [], alarms: [], bands: Array.from({ length: bandCount * 2 }, () => ({})),
    guide: {}, ahead: {},
  }));
  const foreground = schools[1];
  let width = 0;
  let height = 0;
  let time = 0;
  let pending = 0;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (a, b, fraction) => a + (b - a) * fraction;

  function updateBands(school) {
    for (let band = 0; band < bandCount; band++) {
      const station = school.distance + (band / (bandCount - 1) - .5) * school.span;
      for (let lane = 0; lane < 2; lane++) {
        const side = lane * 2 - 1;
        const center = school.bands[band * 2 + lane];
        school.route.sample(station, side, center);
        school.route.sample(station + school.speed * .12, side, school.ahead);
        const vx = (school.ahead.x - center.x) / .12;
        const vy = (school.ahead.y - center.y) / .12;
        center.speed = Math.max(.01, Math.hypot(vx, vy));
        center.ux = vx / center.speed;
        center.uy = vy / center.speed;
      }
    }
  }

  function fishGuide(school, fish) {
    const { bands, guide } = school;
    const start = bands[fish.band];
    const end = bands[fish.band + 2];
    const t = fish.fraction;
    const ux = mix(start.ux, end.ux, t);
    const uy = mix(start.uy, end.uy, t);
    const length = Math.max(.01, Math.hypot(ux, uy));
    guide.x = mix(start.x, end.x, t);
    guide.y = mix(start.y, end.y, t);
    guide.speed = mix(start.speed, end.speed, t);
    guide.fork = mix(start.fork, end.fork, t);
    guide.ux = ux / length;
    guide.uy = uy / length;
    return guide;
  }

  function measure(nextWidth, nextHeight) {
    const oldWidth = width;
    const oldHeight = height;
    width = nextWidth;
    height = nextHeight;
    const mobile = width < 680;
    const spacing = clamp(width / 650, .76, 1);
    const cruise = clamp(Math.hypot(width, height) * .113, 89, 218);
    for (const school of schools) {
      const phase = school.route
        ? school.distance / school.route.length
        : (mobile ? school.compactStart : school.start);
      const forkWidth = Math.min(width * .22, height * .205, 170) * (school.front ? 1 : .73);
      school.route = createFishRoute(
        mobile ? school.mobile : school.desktop, width, height, school.forkStart, school.forkEnd, forkWidth,
      );
      school.distance = phase * school.route.length;
      school.speed = cruise * school.pace;
      school.span = Math.min(550, width * .30 + height * .105) * (school.front ? 1 : 1.11);
      school.spacing = spacing;
      school.sight = (school.front ? 47 : 43) * spacing;
      school.separation = (school.front ? 13 : 10.5) * spacing;
      school.columns = Math.max(1, Math.ceil(width / school.sight));
      school.rows = Math.max(1, Math.ceil(height / school.sight));
      school.heads = new Int32Array(school.columns * school.rows);
      const count = mobile ? school.compactCount : school.count;
      const streamWidth = (school.front ? 47 : 37) * (mobile ? .72 : 1);
      school.fish.length = Math.min(school.fish.length, count);
      school.next = new Int32Array(count);
      updateBands(school);

      for (const fish of school.fish) {
        fish.x *= width / oldWidth;
        fish.y *= height / oldHeight;
        fish.oldX = fish.x;
        fish.oldY = fish.y;
      }
      for (let i = school.fish.length; i < count; i++) {
        const direction = i * goldenAngle;
        const lane = i % 2;
        const progress = (Math.floor(i / 2) * .618034 + lane * .007) % 1;
        const station = progress * (bandCount - 1);
        const band = Math.floor(station) * 2 + lane;
        const fraction = station % 1;
        const guide = fishGuide(school, { band, fraction });
        const envelope = .62 + .47 * Math.sin(Math.PI * progress);
        const spread = Math.sin(direction) * streamWidth * envelope * spacing;
        const x = guide.x - guide.uy * spread;
        const y = guide.y + guide.ux * spread;
        const turn = Math.atan2(guide.uy, guide.ux) + Math.sin(direction * 2) * .21;
        const speed = guide.speed * (.88 + (i % 11) * .024);
        school.fish.push({
          band, fraction, direction, lateral: spread * .82, x, y, oldX: x, oldY: y, angle: turn, turn: 0,
          vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed,
          tail: direction, tailStep: 0,
          size: .29 + (i * 7 % 13) * .011,
          shimmer: .62 + (i * 5 % 9) * .045,
        });
      }
      school.alarms.length = 0;
    }
  }

  function findNeighbors(school) {
    const { fish, heads, next, columns, rows, sight, separation, bands } = school;
    const sightSquared = sight ** 2;
    const separationSquared = separation ** 2;
    heads.fill(-1);
    for (let i = 0; i < fish.length; i++) {
      const a = fish[i];
      a.neighbors = 0;
      a.cohesionX = a.cohesionY = 0;
      a.alignmentX = a.alignmentY = 0;
      a.separationX = a.separationY = 0;
      a.col = clamp(Math.floor(a.x / sight), 0, columns - 1);
      a.row = clamp(Math.floor(a.y / sight), 0, rows - 1);
      const cell = a.row * columns + a.col;
      next[i] = heads[cell];
      heads[cell] = i;
    }

    // One cell is one sight radius wide. Read both sides of every pair before moving.
    for (let i = 0; i < fish.length; i++) {
      const a = fish[i];
      for (let row = Math.max(0, a.row - 1); row <= Math.min(rows - 1, a.row + 1); row++) {
        for (let col = Math.max(0, a.col - 1); col <= Math.min(columns - 1, a.col + 1); col++) {
          for (let j = heads[row * columns + col]; j > i; j = next[j]) {
            const b = fish[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= sightSquared) continue;
            const sameStream = a.band % 2 === b.band % 2;
            const social = sameStream ? 1 : 1 - .88 * Math.max(bands[a.band].fork, bands[b.band].fork);
            const weight = (1 - d2 / sightSquared) * social;
            const alignX = (b.vx - a.vx) * weight;
            const alignY = (b.vy - a.vy) * weight;
            a.neighbors += weight;
            b.neighbors += weight;
            a.alignmentX += alignX;
            a.alignmentY += alignY;
            b.alignmentX -= alignX;
            b.alignmentY -= alignY;
            a.cohesionX += dx * weight;
            a.cohesionY += dy * weight;
            b.cohesionX -= dx * weight;
            b.cohesionY -= dy * weight;

            if (d2 < separationSquared) {
              const distance = Math.sqrt(d2);
              const force = (1 - distance / separation) ** 2;
              const separateX = (distance ? dx / distance : 1) * force;
              const separateY = (distance ? dy / distance : 0) * force;
              a.separationX -= separateX;
              a.separationY -= separateY;
              b.separationX += separateX;
              b.separationY += separateY;
            }
          }
        }
      }
    }
  }

  function edge(position, velocity, extent) {
    const margin = Math.min(extent * .11, 57);
    const lookAhead = position + velocity * .29;
    return (Math.max(0, margin - lookAhead) - Math.max(0, lookAhead - extent + margin)) * 5;
  }

  function swim(school) {
    school.distance = (school.distance + school.speed * tick) % school.route.length;
    updateBands(school);
    findNeighbors(school);
    const { spacing, alarms, speed } = school;
    while (alarms.length && time - alarms[0].start >= alarmDuration) alarms.shift();

    for (const fish of school.fish) {
      const guide = fishGuide(school, fish);
      const { ux, uy } = guide;
      const dx = guide.x - fish.x;
      const dy = guide.y - fish.y;
      const along = dx * ux + dy * uy;
      const across = dy * ux - dx * uy + fish.lateral;
      // Each section follows the current loosely so that local neighbors shape the stream.
      const forward = guide.speed + clamp(along * 1.6, -speed * .54, speed * .54);
      const sideways = clamp(across * (1.35 + guide.fork * .38), -speed * .95, speed * .95);

      let escapeX = 0;
      let escapeY = 0;
      let alarmLevel = 0;
      for (const alarm of alarms) {
        const ax = fish.x - alarm.x;
        const ay = fish.y - alarm.y;
        const distance = Math.hypot(ax, ay);
        if (distance >= alarm.radius) continue;
        const pressure = (1 - distance / alarm.radius) * (1 - (time - alarm.start) / alarmDuration);
        const away = distance ? Math.atan2(ay, ax) : fish.direction;
        escapeX += Math.cos(away) * pressure * 575;
        escapeY += Math.sin(away) * pressure * 575;
        alarmLevel = Math.max(alarmLevel, pressure);
      }

      let hover = 0;
      if (school.front && pointer.strength > .005) {
        // Anticipate the approach and bias the response sideways so the stream flows around it.
        const hx = fish.x + fish.vx * .14 - pointer.x;
        const hy = fish.y + fish.vy * .14 - pointer.y;
        const distance = Math.hypot(hx, hy);
        const radius = clamp(width * .088, 85, 122);
        hover = Math.max(0, 1 - distance / radius) ** 2 * pointer.strength;
        const side = clamp((hy * ux - hx * uy) / 16, -1, 1);
        const turn = hover * 450 * (side || (fish.band % 2 ? 1 : -1));
        escapeX -= uy * turn;
        escapeY += ux * turn;
      }

      const social = (1 - Math.max(alarmLevel * .83, hover * .5)) / Math.max(1, fish.neighbors);
      const wander = Math.sin(time * 2.1 + fish.direction) * 25 * spacing;
      const steer = 2.8 - alarmLevel * 1.55;
      const ax = fish.separationX * 195 + (fish.alignmentX * .88 + fish.cohesionX * .65) * social +
        (ux * forward - uy * (sideways + wander) - fish.vx) * steer + edge(fish.x, fish.vx, width) + escapeX;
      const ay = fish.separationY * 195 + (fish.alignmentY * .88 + fish.cohesionY * .65) * social +
        (uy * forward + ux * (sideways + wander) - fish.vy) * steer + edge(fish.y, fish.vy, height) + escapeY;

      const vx = fish.vx + ax * tick;
      const vy = fish.vy + ay * tick;
      const turn = (Math.atan2(vy, vx) - fish.angle + Math.PI + revolution) % revolution - Math.PI;
      const maxTurn = (4.25 + alarmLevel * 4) * tick;
      const pace = clamp(Math.hypot(vx, vy), speed * .38, speed * 1.65 + alarmLevel * 74);
      fish.turn = clamp(turn, -maxTurn, maxTurn);
      fish.angle = (fish.angle + fish.turn + revolution) % revolution;
      fish.vx = Math.cos(fish.angle) * pace;
      fish.vy = Math.sin(fish.angle) * pace;
      fish.oldX = fish.x;
      fish.oldY = fish.y;
      fish.x += fish.vx * tick;
      fish.y += fish.vy * tick;
      fish.tailStep = (9 + pace * .057) * tick;
      fish.tail += fish.tailStep;
    }
  }

  function update(nextWidth, nextHeight, delta) {
    if (nextWidth !== width || nextHeight !== height) measure(nextWidth, nextHeight);
    pending += delta;
    while (pending + 1e-9 >= tick) {
      pending = Math.max(0, pending - tick);
      time += tick;
      pointer.strength += (Number(pointer.active) - pointer.strength) * .13;
      for (const school of schools) swim(school);
    }
  }

  function draw(ctx, front) {
    const school = schools[front ? 1 : 0];
    const blend = pending / tick;
    const scale = (front ? 1 : .64) * (.84 + school.spacing * .16);
    ctx.fillStyle = school.ink;
    for (const fish of school.fish) {
      const tail = Math.sin(fish.tail - fish.tailStep * (1 - blend));
      const size = fish.size * scale;
      ctx.save();
      ctx.translate(fish.oldX + (fish.x - fish.oldX) * blend, fish.oldY + (fish.y - fish.oldY) * blend);
      ctx.rotate(fish.angle - fish.turn * (1 - blend) + tail * .073);
      ctx.scale(size, size);
      ctx.globalAlpha = fish.shimmer * school.opacity * (.82 + Math.abs(Math.cos(fish.angle)) * .18);
      ctx.beginPath();
      ctx.moveTo(7.8, 0);
      ctx.bezierCurveTo(4.8, -4.1, -1.4, -4.7, -6.5, -.75);
      ctx.quadraticCurveTo(-10, -3.1, -12 + tail * 2.4, -3.25);
      ctx.lineTo(-10.1 + tail * 1.6, 0);
      ctx.lineTo(-12 + tail * 2.4, 3.25);
      ctx.quadraticCurveTo(-10, 3.1, -6.5, .75);
      ctx.bezierCurveTo(-2.2, 3.7, 5.5, 3.1, 7.8, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  function setPointer(x, y) {
    pointer.active = x !== undefined;
    if (pointer.active) {
      pointer.x = x;
      pointer.y = y;
    }
  }

  function scatter(x, y, tolerance) {
    const reach = (tolerance + 4) ** 2;
    const nearby = foreground.fish.some(fish => (fish.x - x) ** 2 + (fish.y - y) ** 2 <= reach);
    if (!nearby) return false;

    if (foreground.alarms.length >= 3) foreground.alarms.shift();
    foreground.alarms.push({ x, y, start: time, radius: 68 + tolerance });
    return true;
  }

  return { update, draw, scatter, setPointer };
}
