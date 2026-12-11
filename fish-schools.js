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
    ...school, fish: [], alarms: [], guides: [{}, {}, {}], ahead: {}, divided: false,
  }));
  const foreground = schools[1];
  let width = 0;
  let height = 0;
  let time = 0;
  let pending = 0;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const turnBetween = (from, to) => (to - from + Math.PI + revolution) % revolution - Math.PI;

  function updateGuides(school, reset = false) {
    for (let i = 0; i < school.guides.length; i++) {
      const guide = school.guides[i];
      school.route.sample(school.distance, i - 1, guide);
      school.route.sample(school.distance + school.speed * .15, i - 1, school.ahead);
      guide.vx = (school.ahead.x - guide.x) / .15;
      guide.vy = (school.ahead.y - guide.y) / .15;
      const angle = Math.atan2(guide.vy, guide.vx);
      const rotation = reset ? 0 : clamp(turnBetween(guide.angle, angle) / tick, -1.4, 1.4);
      guide.rotation = reset ? 0 : guide.rotation + (rotation - guide.rotation) * .12;
      guide.angle = angle;
      guide.ux = Math.cos(angle);
      guide.uy = Math.sin(angle);
    }
  }

  function chooseBranches(school) {
    const current = school.guides[1];
    const dividing = current.fork > .018;
    if (dividing && !school.divided) {
      // Let the fish already on either side flow into the corresponding branch.
      const ordered = [...school.fish].sort((a, b) =>
        (a.y - b.y) * current.ux - (a.x - b.x) * current.uy);
      ordered.forEach((fish, index) => { fish.lane = index < ordered.length / 2 ? 0 : 2; });
    }
    school.divided = dividing;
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
      school.halfLength = clamp(width * .092 + height * .025, 68, 166);
      school.halfWidth = school.halfLength * (school.front ? .57 : .48);
      school.spacing = spacing;
      school.sight = (school.front ? 47 : 43) * spacing;
      school.separation = (school.front ? 21 : 18) * spacing;
      school.columns = Math.max(1, Math.ceil(width / school.sight));
      school.rows = Math.max(1, Math.ceil(height / school.sight));
      school.heads = new Int32Array(school.columns * school.rows);
      const count = mobile ? school.compactCount : school.count;
      school.fish.length = Math.min(school.fish.length, count);
      school.next = new Int32Array(count);
      updateGuides(school, true);

      for (const fish of school.fish) {
        fish.x *= width / oldWidth;
        fish.y *= height / oldHeight;
        fish.oldX = fish.x;
        fish.oldY = fish.y;
      }
      for (let i = school.fish.length; i < count; i++) {
        const direction = i * goldenAngle;
        const lane = i % 2 ? 2 : 0;
        const guide = school.guides[school.divided ? lane : 1];
        const radius = Math.sqrt((i + .35) / count);
        const along = Math.cos(direction) * radius * school.halfLength;
        const across = Math.sin(direction) * radius * school.halfWidth;
        const x = guide.x + guide.ux * along - guide.uy * across;
        const y = guide.y + guide.uy * along + guide.ux * across;
        const turn = guide.angle + Math.sin(direction * 2) * .21;
        const speed = school.speed * (.88 + (i % 11) * .024);
        school.fish.push({
          lane, direction, x, y, oldX: x, oldY: y, angle: turn, turn: 0,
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
    const { fish, heads, next, columns, rows, sight, separation, guides } = school;
    const crossBranchWeight = 1 - .86 * guides[1].fork;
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
            const share = a.lane === b.lane ? 1 : crossBranchWeight;
            const weight = (1 - d2 / sightSquared) * share;
            const alignX = (b.vx - a.vx) * weight;
            const alignY = (b.vy - a.vy) * weight;
            a.neighbors += weight;
            b.neighbors += weight;
            a.alignmentX += alignX;
            a.alignmentY += alignY;
            b.alignmentX -= alignX;
            b.alignmentY -= alignY;
            if (d2 < separationSquared) {
              const distance = Math.sqrt(d2);
              const force = (1 - distance / separation) ** 2;
              const separateX = (distance ? dx / distance : 1) * force;
              const separateY = (distance ? dy / distance : 0) * force;
              a.separationX -= separateX;
              a.separationY -= separateY;
              b.separationX += separateX;
              b.separationY += separateY;
            } else {
              a.cohesionX += dx * weight;
              a.cohesionY += dy * weight;
              b.cohesionX -= dx * weight;
              b.cohesionY -= dy * weight;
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
    updateGuides(school);
    chooseBranches(school);
    findNeighbors(school);
    const { spacing, alarms, speed } = school;
    while (alarms.length && time - alarms[0].start >= alarmDuration) alarms.shift();

    for (const fish of school.fish) {
      const guide = school.guides[school.divided ? fish.lane : 1];
      const { ux, uy } = guide;
      const dx = fish.x - guide.x;
      const dy = fish.y - guide.y;
      const along = dx * ux + dy * uy;
      const across = dy * ux - dx * uy;
      const length = school.halfLength * (1 - guide.fork * .28);
      const breadth = school.halfWidth * (1 - guide.fork * .13);
      const distanceFromCore = Math.hypot(along / length, across / breadth);
      // Correct drift beyond a broad zone. Fish inside it can exchange places freely.
      const pressure = distanceFromCore > .78 ? 1 - .78 / distanceFromCore : 0;
      const correctionX = -along * pressure * 1.8;
      const correctionY = -across * pressure * (2.05 + guide.fork * .55);
      const preferredSpeed = Math.sin(fish.direction * 2.12 + time * .92) * speed * .105;
      const flowX = guide.vx + ux * (correctionX + preferredSpeed) - uy * correctionY - dy * guide.rotation * .65;
      const flowY = guide.vy + uy * (correctionX + preferredSpeed) + ux * correctionY + dx * guide.rotation * .65;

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
        const turn = hover * 450 * (side || (fish.lane ? 1 : -1));
        escapeX -= uy * turn;
        escapeY += ux * turn;
      }

      const social = (1 - Math.max(alarmLevel * .83, hover * .5)) / Math.max(1, fish.neighbors);
      const wander = Math.sin(time * 2.1 + fish.direction) * 29 * spacing;
      const steer = 2.65 - alarmLevel * 1.43;
      const ax = fish.separationX * 270 + (fish.alignmentX * 1.1 + fish.cohesionX * .45) * social +
        (flowX - uy * wander - fish.vx) * steer + edge(fish.x, fish.vx, width) + escapeX;
      const ay = fish.separationY * 270 + (fish.alignmentY * 1.1 + fish.cohesionY * .45) * social +
        (flowY + ux * wander - fish.vy) * steer + edge(fish.y, fish.vy, height) + escapeY;

      const vx = fish.vx + ax * tick;
      const vy = fish.vy + ay * tick;
      const turn = turnBetween(fish.angle, Math.atan2(vy, vx));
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
