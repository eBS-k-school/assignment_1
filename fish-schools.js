function createFishSchools() {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const schools = [
    { count: 20, speed: .115, phase: -1.05, ink: '#8fc9d9', glint: '#c0edf2' },
    { count: 14, speed: .19, phase: 0, ink: '#9fdfdf', glint: '#e3fff1' },
  ].map((school, depth) => ({
    ...school,
    front: depth === 1,
    fish: Array.from({ length: school.count }, (_, index) => {
      const ring = Math.sqrt((index + .35) / school.count);
      const angle = index * goldenAngle;
      return {
        along: Math.cos(angle) * ring,
        across: Math.sin(angle) * ring,
        beat: index * 1.83,
        size: .65 + (index * 7 % 11) * .031,
        opacity: .62 + (index * 5 % 9) * .042,
        offsetX: 0, offsetY: 0, vx: 0, vy: 0,
      };
    }),
  }));
  const foreground = schools[1].fish;

  function update(width, height, time, delta) {
    const compact = width < 680;
    const spread = Math.min(1, width / 580);
    const drag = Math.exp(-5.4 * delta);
    for (const school of schools) {
      const { front, fish } = school;
      const phase = time * school.speed + school.phase;
      const xRadius = width * (front ? .34 : .38);
      const xCenter = width * (front ? (compact ? .42 : .54) : .51);
      const yRadius = height * (front ? (compact ? .072 : .12) : .075);
      const yCenter = front ? (compact ? Math.min(height * .17, 155) : height * .7) : height * .23;
      const x = xCenter + xRadius * Math.sin(phase);
      const y = yCenter + yRadius * Math.cos(phase + 1.13);
      const dx = xRadius * Math.cos(phase);
      const dy = -yRadius * Math.sin(phase + 1.13);
      const heading = Math.atan2(dy, dx);
      const alongX = Math.cos(heading);
      const alongY = Math.sin(heading);
      for (const swimmer of fish) {
        swimmer.vx = (swimmer.vx - swimmer.offsetX * 16 * delta) * drag;
        swimmer.vy = (swimmer.vy - swimmer.offsetY * 16 * delta) * drag;
        swimmer.offsetX += swimmer.vx * delta;
        swimmer.offsetY += swimmer.vy * delta;

        const along = swimmer.along * (front ? 105 : 119) * spread;
        const across = swimmer.across * (front ? 47 : 27) * spread;
        const wave = Math.sin(time * 2.4 + swimmer.beat);
        swimmer.x = x + along * alongX - across * alongY + swimmer.offsetX;
        swimmer.y = y + along * alongY + across * alongX + swimmer.offsetY + wave * 2.6;
        swimmer.angle = Math.atan2(dy * school.speed + swimmer.vy * .65, dx * school.speed + swimmer.vx * .65) + wave * .14;
        swimmer.scale = swimmer.size * (front ? (compact ? .8 : 1) : .56);
        swimmer.alpha = swimmer.opacity * (front ? .73 : .36);
        swimmer.tail = Math.sin(time * (front ? 12 : 8) + swimmer.beat);
      }
    }
  }

  function draw(ctx, front) {
    const school = schools[front ? 1 : 0];
    for (const fish of school.fish) {
      ctx.save();
      ctx.translate(fish.x, fish.y);
      ctx.rotate(fish.angle);
      ctx.scale(fish.scale, fish.scale);
      ctx.fillStyle = school.ink;
      ctx.globalAlpha = fish.alpha;
      ctx.beginPath();
      ctx.moveTo(7.8, 0);
      ctx.bezierCurveTo(4.8, -4.1, -1.4, -4.7, -6.5, -.75);
      ctx.quadraticCurveTo(-10, -3.1, -12 + fish.tail * 2.4, -3.25);
      ctx.lineTo(-10.1 + fish.tail * 1.6, 0);
      ctx.lineTo(-12 + fish.tail * 2.4, 3.25);
      ctx.quadraticCurveTo(-10, 3.1, -6.5, .75);
      ctx.bezierCurveTo(-2.2, 3.7, 5.5, 3.1, 7.8, 0);
      ctx.fill();

      ctx.strokeStyle = school.glint;
      ctx.lineWidth = .95;
      ctx.beginPath();
      ctx.moveTo(-3.8, -.6);
      ctx.quadraticCurveTo(.2, -3.65, 5.4, -1.3);
      ctx.stroke();
      ctx.restore();
    }
  }

  function scatter(x, y, tolerance) {
    if (!foreground.some(fish => Math.hypot(fish.x - x, fish.y - y) <= tolerance)) return false;
    for (const fish of foreground) {
      const dx = fish.x - x;
      const dy = fish.y - y;
      const angle = (dx || dy ? Math.atan2(dy, dx) : fish.beat) + .24 * Math.sin(fish.beat);
      const force = 205 * Math.exp(-Math.hypot(dx, dy) / 105);
      fish.vx = Math.max(-240, Math.min(240, fish.vx + Math.cos(angle) * force));
      fish.vy = Math.max(-240, Math.min(240, fish.vy + Math.sin(angle) * force));
    }
    return true;
  }

  return { update, draw, scatter };
}
