function createWaterGauge(canvas, percentage) {
  const context = canvas.getContext('2d');
  let previousLevel = -1;

  return (completed, total) => {
    const level = completed / total;
    if (level === previousLevel) return;
    previousLevel = level;
    percentage.textContent = Math.floor(completed * 100 / total) + '%';
    if (context) drawWaterGauge(context, canvas.width, level);
  };
}

function drawWaterGauge(context, pixels, level) {
  const size = 320;
  const center = size / 2;
  const radius = 130;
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

  wash(gradient(context.createRadialGradient(115, 75, 3, 163, 155, 180), [
    [0, '#32677b'], [.34, '#12374f'], [.69, '#091b35'], [1, '#176770'],
  ]));
  wash(gradient(context.createRadialGradient(220, 249, 0, 218, 249, 120), [
    [0, '#6b81db8a'], [.48, '#37458d46'], [1, '#37458d00'],
  ]));

  if (level > 0) {
    const waterline = 30 + (1 - level) * 260;

    function wavePath(depth, side, amplitude) {
      context.beginPath();
      context.moveTo(0, depth + Math.sin(side) * amplitude);
      for (let x = 2; x <= size; x += 2) {
        const y = depth + Math.sin(x * .025 + side) * amplitude
          + Math.sin(x * .043 - side) * amplitude * .32;
        context.lineTo(x, y);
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

    const amplitude = Math.min(11, 3 + level * 28, 2 + (1 - level) * 44);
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
    wash(gradient(context.createRadialGradient(215, surface + 28, 2, 219, surface + 28, 112), [
      [0, '#83ffe9b4'], [.35, '#63f6ed50'], [1, '#63f6ed00'],
    ]));
    wash(gradient(context.createRadialGradient(109, 284, 0, 109, 284, 138), [
      [0, '#3172eb91'], [.5, '#3f63bc54'], [1, '#3f63bc00'],
    ]));

    // Refraction lines bend together near the surface and spread out with depth.
    for (let index = 0; index < 13; index++) {
      const depth = surface + 9 + index * (5 + index * .25);
      wavePath(depth, index * .36 + .8, amplitude * (.8 + index * .055));
      context.strokeStyle = gradient(context.createLinearGradient(32, 0, 282, 0), [
        [0, '#80ffee00'], [.25, '#80ffee18'], [.6, '#b7fff467'], [1, '#80ffee00'],
      ]);
      context.lineWidth = index % 4 === 0 ? 1.25 : .45;
      context.stroke();
    }
    context.restore();

    wavePath(surface + 6, .98, amplitude * .8);
    context.strokeStyle = gradient(context.createLinearGradient(27, 0, 280, 0), [
      [0, '#b3fff416'], [.48, '#b3fff4ad'], [.75, '#dafff7'], [1, '#b3fff42b'],
    ]);
    context.lineWidth = 1.15;
    context.stroke();
  }

  // Glass curvature, edge refraction and the reflected light source.
  wash(gradient(context.createRadialGradient(155, 145, 92, 160, 160, radius), [
    [0, '#06162b00'], [.73, '#06162b28'], [.96, '#7ceee26b'], [1, '#081d37ca'],
  ]));
  context.save();
  context.translate(98, 88);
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
