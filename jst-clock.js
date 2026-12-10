function createJstClock(clock, motion) {
  const wide = matchMedia('(min-width: 60rem)');
  const time = clock.querySelector('time');
  const minutes = time.querySelector('.jst-minutes');
  const seconds = time.querySelector('.jst-seconds');
  const orbit = clock.querySelector('.jst-orbit');
  const current = clock.querySelector('.jst-current-fill');
  const formatter = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  let timer = 0;
  let animations = [];

  function elapsedInMinute(date) {
    return date.getUTCSeconds() * 1000 + date.getUTCMilliseconds();
  }

  function tick() {
    const now = new Date();
    const display = formatter.format(now);
    minutes.textContent = display.slice(0, 5);
    seconds.textContent = display.slice(5);
    time.dateTime = now.toISOString();
    if (!animations.length) {
      const fraction = elapsedInMinute(now) / 60_000;
      orbit.style.rotate = fraction * 360 + 'deg';
      current.style.scale = fraction + ' 1';
    }
    timer = setTimeout(tick, 1012 - now.getUTCMilliseconds());
  }

  function sync() {
    clearTimeout(timer);
    for (const animation of animations) animation.cancel();
    animations = [];
    clock.hidden = !wide.matches;
    if (!wide.matches || document.hidden) return;

    if (motion.active) {
      const elapsed = elapsedInMinute(new Date());
      const options = { duration: 60_000, iterations: Infinity, easing: 'linear' };
      animations = [
        orbit.animate([{ rotate: '0deg' }, { rotate: '360deg' }], options),
        current.animate([{ scale: '0 1' }, { scale: '1 1' }], options),
      ];
      for (const animation of animations) animation.currentTime = elapsed;
    }
    tick();
  }

  wide.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  motion.subscribe(sync);
}
