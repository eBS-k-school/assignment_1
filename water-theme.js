function createWaterTheme(menu, motion) {
  const storageKey = 'class-todo-water-theme';
  const root = document.documentElement;
  const choices = [...menu.querySelectorAll('input[name="water-theme"]')];
  const pausedHint = menu.querySelector('.water-theme-paused');
  const cycle = ['blue', 'violet', 'amber', 'jade'];
  const palettes = {
    blue:   { hue: 0, tones: [[17, 55, 68], [22, 30, 67], [19, 39, 57], [4, 12, 24]] },
    violet: { hue: 74, tones: [[44, 27, 69], [41, 18, 53], [34, 26, 64], [13, 9, 25]] },
    amber:  { hue: 202, tones: [[75, 44, 24], [50, 30, 28], [58, 36, 24], [23, 13, 15]] },
    jade:   { hue: -58, tones: [[17, 63, 47], [21, 50, 46], [16, 53, 46], [5, 23, 20]] },
  };
  const colorProperties = ['--water-shallow', '--water-depth', '--water-horizon', '--water-floor'];
  let choice = 'blue';
  try {
    const saved = localStorage.getItem(storageKey);
    if (choices.some(input => input.value === saved)) choice = saved;
  } catch {
    // Color can still be changed for this visit.
  }

  let index = Math.max(0, cycle.indexOf(choice));
  let current = palettes[cycle[index]];
  let segment = null;
  let frame = 0;
  let lastFrame = 0;

  function show(palette) {
    current = palette;
    root.style.setProperty('--water-hue', palette.hue.toFixed(3) + 'deg');
    root.toggleAttribute('data-water-tinted', Math.abs(palette.hue % 360) > .01);
    palette.tones.forEach((channels, i) => {
      root.style.setProperty(colorProperties[i], 'rgb(' + channels.map(Math.round).join(' ') + ')');
    });
  }

  function begin(nextIndex, duration) {
    index = nextIndex;
    const destination = palettes[cycle[index]];
    const delta = ((destination.hue - current.hue + 180) % 360 + 360) % 360 - 180;
    segment = {
      from: current,
      to: { hue: current.hue + delta, tones: destination.tones },
      duration,
      elapsed: 0,
    };
    lastFrame = 0;
  }

  function tick(time) {
    frame = 0;
    if (!motion.active || !segment) return;
    const step = lastFrame ? time - lastFrame : 34;
    if (step >= 30) {
      lastFrame = time;
      segment.elapsed += step;
      const progress = Math.min(1, segment.elapsed / segment.duration);
      const mix = choice === 'drift' ? progress : progress * progress * (3 - 2 * progress);
      const { from, to } = segment;
      show({
        hue: from.hue + (to.hue - from.hue) * mix,
        tones: from.tones.map((tone, layer) =>
          tone.map((channel, n) => channel + (to.tones[layer][n] - channel) * mix)),
      });
      if (progress === 1) {
        show(palettes[cycle[index]]);
        segment = null;
        if (choice === 'drift') begin((index + 1) % cycle.length, 14_000);
      }
    }
    if (segment) frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastFrame = 0;
    pausedHint.hidden = choice !== 'drift' || motion.active;
    if (!motion.active) {
      if (choice !== 'drift' && segment) {
        segment = null;
        show(palettes[choice]);
      }
      return;
    }
    if (!segment && choice === 'drift') begin((index + 1) % cycle.length, 14_000);
    if (segment) frame = requestAnimationFrame(tick);
  }

  menu.addEventListener('change', event => {
    const input = event.target;
    if (!choices.includes(input) || !input.checked) return;
    choice = input.value;
    segment = null;
    if (choice !== 'drift') {
      index = cycle.indexOf(choice);
      if (motion.active) begin(index, 850);
      else show(palettes[choice]);
    }
    try {
      localStorage.setItem(storageKey, choice);
    } catch {
      // The selected color still applies.
    }
    sync();
  });

  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
      event.preventDefault();
    }
  });
  document.addEventListener('pointerdown', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });

  choices.find(input => input.value === choice).checked = true;
  if (choice !== 'blue') show(current);
  motion.subscribe(sync);
}
