function createFishSchools() {
  const tick = 1 / 60;
  const revolution = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const alarmDuration = .72;
  const schools = [
    { count: 64, pace: 28, rate: .111, phase: .51, ink: '#8fc9d9', opacity: .41 },
    { count: 48, pace: 43, rate: .15, phase: 0, ink: '#a8e8e3', opacity: .82 },
  ].map((school, index) => ({
    ...school,
    front: index === 1,
    alarms: [],
    fish: Array.from({ length: school.count }, (_, n) => ({
      seed: n,
      beat: n * goldenAngle,
      size: .30 + (n * 7 % 13) * .011,
      shimmer: .63 + (n * 5 % 9) * .043,
    })),
  }));
  const foreground = schools[1];
  let width = 0;
  let height = 0;
  let time = 0;
  let pending = 0;

  function current(school) {
    const mobile = width < 680;
    const phase = time * school.rate + school.phase;
    const reach = Math.min(width * .33, 530);
    const depth = school.front
      ? (mobile ? Math.min(height * .245, 174) : height * .76)
      : height * (mobile ? .32 : .21);
    const swell = height * (school.front && mobile ? .058 : .085);
    const bend = phase + (school.front ? 2.1 : 2.2);
    return {
      x: width * (school.front && mobile ? .44 : .52) + reach * Math.sin(phase),
      y: depth + swell * Math.cos(bend),
      vx: reach * school.rate * Math.cos(phase),
      vy: -swell * school.rate * Math.sin(bend),
    };
  }

  function measure(nextWidth, nextHeight) {
    const oldWidth = width;
    const oldHeight = height;
    width = nextWidth;
    height = nextHeight;
    const spacing = Math.max(.72, Math.min(1, width / 580));
    for (const school of schools) {
      const flow = current(school);
      school.spacing = spacing;
      school.sight = (school.front ? 52 : 46) * spacing;
      school.separation = (school.front ? 13 : 10.5) * spacing;
      for (const fish of school.fish) {
        if (oldWidth) {
          fish.x *= width / oldWidth;
          fish.y *= height / oldHeight;
          fish.angle = Math.atan2(fish.vy * height / oldHeight, fish.vx * width / oldWidth);
        } else {
          const ring = Math.sqrt((fish.seed + .35) / school.count);
          fish.x = flow.x + Math.cos(fish.beat) * ring * 102 * spacing;
          fish.y = flow.y + Math.sin(fish.beat) * ring * 46 * spacing;
          fish.angle = Math.atan2(flow.vy, flow.vx) + Math.sin(fish.beat) * .52;
          fish.speed = school.pace * spacing * (.67 + (fish.seed % 9) * .063);
          fish.tail = fish.beat;
        }
        fish.vx = Math.cos(fish.angle) * fish.speed;
        fish.vy = Math.sin(fish.angle) * fish.speed;
        fish.oldX = fish.x;
        fish.oldY = fish.y;
        fish.turn = 0;
        fish.tailStep = 0;
      }
      school.alarms.length = 0;
    }
  }

  function findNeighbors(school) {
    const fish = school.fish;
    const sightSquared = school.sight ** 2;
    const separationSquared = school.separation ** 2;
    let sumX = 0;
    let sumY = 0;
    for (const a of fish) {
      a.neighbors = 0;
      a.cohesionX = a.cohesionY = 0;
      a.alignmentX = a.alignmentY = 0;
      a.separationX = a.separationY = 0;
      sumX += a.x;
      sumY += a.y;
    }

    // Accumulate both sides of each pair before any fish moves.
    for (let i = 0; i < fish.length; i++) {
      const a = fish[i];
      for (let j = i + 1; j < fish.length; j++) {
        const b = fish[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= sightSquared) continue;

        const weight = 1 - distanceSquared / sightSquared;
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

        if (distanceSquared < separationSquared) {
          const distance = Math.sqrt(distanceSquared);
          const force = (1 - distance / school.separation) ** 2;
          const separateX = (distance ? dx / distance : 1) * force;
          const separateY = (distance ? dy / distance : 0) * force;
          a.separationX -= separateX;
          a.separationY -= separateY;
          b.separationX += separateX;
          b.separationY += separateY;
        }
      }
    }
    return { x: sumX / fish.length, y: sumY / fish.length };
  }

  function edge(position, velocity, extent) {
    const margin = Math.min(extent * .19, 64);
    const lookAhead = position + velocity * .54;
    return (Math.max(0, margin - lookAhead) - Math.max(0, lookAhead - extent + margin)) * 3.6;
  }

  function swim(school) {
    const flow = current(school);
    const { spacing, alarms } = school;
    const center = findNeighbors(school);
    while (alarms.length && time - alarms[0].start >= alarmDuration) alarms.shift();

    for (const fish of school.fish) {
      let escapeX = 0;
      let escapeY = 0;
      let alarmLevel = 0;
      for (const alarm of alarms) {
        const dx = fish.x - alarm.x;
        const dy = fish.y - alarm.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= alarm.radius) continue;
        const pressure = (1 - distance / alarm.radius) * (1 - (time - alarm.start) / alarmDuration);
        const away = distance ? Math.atan2(dy, dx) : fish.beat;
        escapeX += Math.cos(away) * pressure * 430;
        escapeY += Math.sin(away) * pressure * 430;
        alarmLevel = Math.max(alarmLevel, pressure);
      }

      const social = (1 - alarmLevel * .84) / Math.max(1, fish.neighbors);
      // The current influences travel, with a soft return for stragglers.
      const dx = flow.x - fish.x;
      const dy = flow.y - fish.y;
      const drift = Math.hypot(dx / 107, dy / 55) / spacing;
      const returnForce = drift > 1 ? (1 - 1 / drift) * 1.5 : 0;
      // Outliers can reconnect once local cohesion falls out of sight.
      const centerX = center.x - fish.x;
      const centerY = center.y - fish.y;
      const distanceToSchool = Math.hypot(centerX, centerY);
      const regroupDistance = 43 * spacing;
      const regroup = distanceToSchool > regroupDistance
        ? (1 - regroupDistance / distanceToSchool) * (1 - alarmLevel) * 1.7
        : 0;
      const wander = Math.sin(time * 1.7 + fish.beat) * 11 * spacing;
      const ax = fish.separationX * 185 + (fish.alignmentX * 1.5 + fish.cohesionX * 1.14) * social +
        (flow.vx - fish.vx) * .78 + dx * returnForce + centerX * regroup + edge(fish.x, fish.vx, width) + escapeX -
        Math.sin(fish.angle) * wander;
      const ay = fish.separationY * 185 + (fish.alignmentY * 1.5 + fish.cohesionY * 1.14) * social +
        (flow.vy - fish.vy) * .78 + dy * returnForce + centerY * regroup + edge(fish.y, fish.vy, height) + escapeY +
        Math.cos(fish.angle) * wander;

      const vx = fish.vx + ax * tick;
      const vy = fish.vy + ay * tick;
      const turn = (Math.atan2(vy, vx) - fish.angle + Math.PI + revolution) % revolution - Math.PI;
      const maxTurn = (4.2 + alarmLevel * 5) * tick;
      const minSpeed = school.pace * spacing * .36 + alarmLevel * 24;
      const maxSpeed = school.pace * spacing * 1.9 + alarmLevel * 75;
      fish.turn = Math.max(-maxTurn, Math.min(maxTurn, turn));
      fish.angle = (fish.angle + fish.turn + revolution) % revolution;
      fish.speed = Math.max(minSpeed, Math.min(maxSpeed, Math.hypot(vx, vy)));
      fish.vx = Math.cos(fish.angle) * fish.speed;
      fish.vy = Math.sin(fish.angle) * fish.speed;
      fish.oldX = fish.x;
      fish.oldY = fish.y;
      fish.x += fish.vx * tick;
      fish.y += fish.vy * tick;
      fish.tailStep = (8 + fish.speed * .14) * tick;
      fish.tail += fish.tailStep;
    }
  }

  function update(nextWidth, nextHeight, delta) {
    if (nextWidth !== width || nextHeight !== height) measure(nextWidth, nextHeight);
    pending += delta;
    // Use the same simulation steps at different display refresh rates.
    while (pending + 1e-9 >= tick) {
      pending = Math.max(0, pending - tick);
      time += tick;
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

  function scatter(x, y, tolerance) {
    const reach = (tolerance + 4) ** 2;
    const nearby = foreground.fish.some(fish => (fish.x - x) ** 2 + (fish.y - y) ** 2 <= reach);
    if (!nearby) return false;

    if (foreground.alarms.length >= 3) foreground.alarms.shift();
    foreground.alarms.push({ x, y, start: time, radius: 68 + tolerance });
    return true;
  }

  return { update, draw, scatter };
}
