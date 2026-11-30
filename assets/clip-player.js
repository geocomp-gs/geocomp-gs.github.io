document.querySelectorAll('a.clip-player').forEach((link) => {
  const video = link.querySelector('video');
  const icon = link.querySelector('svg');
  const symbol = icon.querySelector('use');
  const description = video.getAttribute('aria-label');
  const source = link.href;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = link.className;
  video.setAttribute('aria-hidden', 'true');
  button.append(video, icon);
  link.replaceWith(button);

  let wantsPlay = Boolean(button.closest('[data-autoplay]'))
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false;

  function showState() {
    const playing = !video.paused && !video.ended && !video.error;
    const action = video.error ? 'Retry' : playing ? 'Pause' : 'Play';
    button.setAttribute('aria-label', `${action} video: ${description}`);
    button.toggleAttribute('data-playing', playing);
    symbol.setAttribute('href', `assets/icons.svg#${playing ? 'pause' : 'play'}`);
  }

  function play() {
    // iOS may wait at metadata until play() requests the first frame.
    if (!video.hasAttribute('src')) video.src = source;
    else if (video.error) video.load();
    video.play().catch((error) => {
      if (error.name !== 'AbortError' && video.paused) {
        wantsPlay = false;
        showState();
      }
    });
  }

  button.addEventListener('click', () => {
    wantsPlay = video.paused || video.ended || Boolean(video.error);
    if (wantsPlay) play();
    else video.pause();
  });
  for (const event of ['play', 'pause', 'ended', 'error']) {
    video.addEventListener(event, () => {
      if (video.ended || video.error) wantsPlay = false;
      showState();
    });
  }

  function updateVisibility() {
    if (!visible || document.hidden) {
      if (!video.paused) video.pause();
    } else if (wantsPlay && video.paused) {
      play();
    }
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateVisibility();
  }).observe(button);
  document.addEventListener('visibilitychange', updateVisibility);
  showState();
});
