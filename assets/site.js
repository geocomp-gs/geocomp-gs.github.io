const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pageRoot = document.documentElement;
const paperPage = document.querySelector('.paper-page');

function updatePageWidth() {
  const visibleWidth = window.visualViewport?.width ?? pageRoot.clientWidth;
  pageRoot.toggleAttribute('data-page-clipped', paperPage.offsetWidth - visibleWidth > 0.5);
}
(window.visualViewport ?? window).addEventListener('resize', updatePageWidth);
updatePageWidth();

const coverCurtain = document.querySelector('.cover-curtain');
const coverSpacer = document.querySelector('.cover-spacer');
const scrollCoverSupported = CSS.supports?.('animation-timeline', 'scroll()') ?? false;
const mobileUi = pageRoot.hasAttribute('data-mobile-ui');

function updateCoverFallback() {
  if (!coverCurtain) return;
  const manual = !mobileUi && (reducedMotion.matches || !scrollCoverSupported);
  pageRoot.classList.toggle('cover-manual', manual);
  if (!manual) {
    pageRoot.classList.remove('cover-open');
    return;
  }
  const threshold = (coverSpacer?.offsetHeight ?? window.innerHeight) - 1;
  pageRoot.classList.toggle('cover-open', window.scrollY >= threshold);
}
if (coverCurtain) {
  window.addEventListener('scroll', updateCoverFallback, { passive: true });
  window.addEventListener('resize', updateCoverFallback);
  window.addEventListener('pageshow', updateCoverFallback);
  reducedMotion.addEventListener('change', updateCoverFallback);
  updateCoverFallback();
  document.querySelector('.cover-scroll')?.addEventListener('click', () => {
    window.scrollTo({
      top: coverSpacer?.offsetHeight ?? window.innerHeight,
      behavior: reducedMotion.matches ? 'auto' : 'smooth'
    });
  });
}

const researchSwitcher = document.querySelector('.research-switcher');
if (researchSwitcher) {
  const researchToggle = researchSwitcher.querySelector('.research-toggle');
  const setResearchOpen = (open) => {
    researchSwitcher.toggleAttribute('data-open', open);
    researchToggle.setAttribute('aria-expanded', String(open));
  };
  researchSwitcher.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') setResearchOpen(true);
  });
  researchSwitcher.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') setResearchOpen(false);
  });
  researchToggle.addEventListener('click', () => {
    setResearchOpen(!researchSwitcher.hasAttribute('data-open'));
  });
  researchSwitcher.addEventListener('focusout', (event) => {
    if (!researchSwitcher.contains(event.relatedTarget)) setResearchOpen(false);
  });
  researchSwitcher.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && researchSwitcher.hasAttribute('data-open')) {
      setResearchOpen(false);
      researchToggle.focus();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!researchSwitcher.contains(event.target)) setResearchOpen(false);
  });
}

function enableMousePan(scroller, canStart, afterPan) {
  let start;
  let dragged = false;
  scroller.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    start = null;
    dragged = false;
    const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
    if (event.pointerType !== 'mouse' || event.button !== 0 || modified || event.defaultPrevented) return;
    if (!canStart(event.target)) return;
    start = { id: event.pointerId, x: event.clientX, left: scroller.scrollLeft };
    if (event.target.closest('video, .render-panels')) event.preventDefault();
  });
  scroller.addEventListener('dragstart', (event) => { if (start) event.preventDefault(); });
  scroller.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.id || event.buttons !== 1) return;
    const delta = start.x - event.clientX;
    if (!dragged) {
      if (Math.abs(delta) < 6) return;
      dragged = true;
      scroller.classList.add('dragging');
      scroller.setPointerCapture(event.pointerId);
    }
    scroller.scrollTo({ left: start.left + delta, behavior: 'instant' });
  });
  function endDrag(event) {
    if (!start || event.pointerId !== start.id) return;
    if (dragged) {
      if (event.type === 'pointerup') scroller.scrollTo({ left: start.left + start.x - event.clientX, behavior: 'instant' });
      const left = scroller.scrollLeft;
      scroller.classList.remove('dragging');
      afterPan?.(left);
    }
    start = null;
  }
  scroller.addEventListener('pointerup', endDrag);
  scroller.addEventListener('pointercancel', endDrag);
  scroller.addEventListener('lostpointercapture', endDrag);
  scroller.addEventListener('click', (event) => {
    if (dragged && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
}

enableMousePan(pageRoot, (target) => {
  if (!pageRoot.hasAttribute('data-page-clipped')) return false;
  if (target.closest('[role="slider"], button:not(.choose-slide), select, input, textarea, [contenteditable]')) return false;
  if (target.closest('.gallery-track, .page-contents') || target.matches('img')) return true;
  return !target.closest('a, h1, h2, h3, p, figcaption, li');
});

function loadVideoPoster(video) {
  const poster = video.dataset.src.replace(/^media\//, 'assets/images/').replace(/\.mp4(?=\?|$)/, '.webp');
  if (video.getAttribute('poster') !== poster) video.poster = poster;
}

function loadVideo(video) {
  if (video.getAttribute('src') === video.dataset.src) return;
  loadVideoPoster(video);
  video.preload = 'auto';
  video.src = video.dataset.src;
}

function createCameraOverlay(canvas) {
  const drawing = canvas.getContext('2d');
  const atlas = new Image();
  let poses;

  function draw() {
    drawing.clearRect(0, 0, canvas.width, canvas.height);
    const cue = poses.activeCues?.[0];
    if (!cue) return;
    if (!atlas.src) atlas.src = canvas.dataset.cameraAtlas;
    if (!atlas.complete || !atlas.naturalWidth) return;
    // Each cue registers one cropped camera marker on the fixed panorama.
    const [sx, sy, width, height, x, y] = cue.text.split(' ').map(Number);
    drawing.drawImage(atlas, sx, sy, width, height, x, y, width, height);
  }

  atlas.addEventListener('load', draw);
  return (video) => {
    if (poses) {
      poses.removeEventListener('cuechange', draw);
      poses.mode = 'disabled';
    }
    poses = video.textTracks[0];
    poses.addEventListener('cuechange', draw);
    poses.mode = 'hidden';
    draw();
  };
}

function mountGallery(gallery) {
  const track = gallery.querySelector('.gallery-track');
  const slides = Array.from(track.children);
  const controls = gallery.querySelector('[data-gallery-controls]');
  const sceneButtons = Array.from(controls.querySelectorAll('[data-scene]'));
  const status = gallery.querySelector('.gallery-current');
  const captions = status.querySelectorAll('[data-scene]');
  const playButton = controls.querySelector('.gallery-play');
  const playIcon = playButton?.querySelector('use');
  const playLabel = playButton?.querySelector('.play-label');
  const comparison = gallery.querySelector('.wipe-tools') ? createComparison(gallery, updatePlayback) : null;
  const cameraCanvas = gallery.querySelector('canvas[data-camera-atlas]');
  const showCameraFor = cameraCanvas ? createCameraOverlay(cameraCanvas) : null;
  let current;
  let primary;
  let videos = [];
  let visible = false;
  let wantsPlay = !reducedMotion.matches;
  const lastTimes = new Map();

  function updatePlayback(userInitiatedPlay = false) {
    const onScreen = visible && !document.hidden;
    if (onScreen) {
      videos.forEach((video) => {
        const source = video.getAttribute('src');
        loadVideo(video);
        if (source !== video.getAttribute('src')) lastTimes.delete(video);
      });
    }
    const failed = videos.some((video) => video.error);
    const ready = videos.every((video) => video.getAttribute('src') === video.dataset.src && video.readyState >= video.HAVE_CURRENT_DATA && !video.seeking);
    const action = failed ? 'Retry' : wantsPlay ? 'Pause' : 'Play';
    const label = `${action} video`;
    if (playLabel && playLabel.textContent !== action) playLabel.textContent = action;
    playButton.setAttribute('aria-label', label);
    playButton.title = label;
    playIcon.setAttribute('href', `assets/icons.svg#${wantsPlay && !failed ? 'pause' : 'play'}`);

    if (onScreen && ready && !failed && videos.length > 1) {
      const frameRate = Number(current.dataset.fps || 10);
      const frameDuration = 1 / frameRate;
      const syncTolerance = frameDuration * 0.4;
      const times = videos.map((video) => video.currentTime);
      const loopWindow = frameDuration + syncTolerance;
      const wrapped = wantsPlay && videos.some((video) => {
        const previous = lastTimes.get(video);
        return previous !== undefined && previous - video.currentTime > loopWindow;
      });
      const nearEnd = videos.some((video) => Number.isFinite(video.duration)
        && video.duration > loopWindow * 2
        && video.duration - video.currentTime <= loopWindow);
      const nearStart = times.some((time) => time <= loopWindow);
      if (wrapped || (nearEnd && nearStart)) {
        videos.forEach((video) => video.pause());
        videos.forEach((video) => {
          if (video.currentTime !== 0) video.currentTime = 0;
          lastTimes.set(video, 0);
        });
        comparison?.ready(false);
        return;
      }

      const masterTime = primary.currentTime;
      const masterFrame = Math.floor(masterTime * frameRate);
      const differentFrame = times.some((time) => Math.floor(time * frameRate) !== masterFrame);
      const drifted = times.some((time) => Math.abs(time - masterTime) > syncTolerance);
      const restarting = wantsPlay && videos.some((video) => video.paused);
      if (drifted || (differentFrame && (!wantsPlay || restarting))) {
        videos.forEach((video) => video.pause());
        videos.forEach((video) => {
          if (video !== primary) video.currentTime = masterTime;
          lastTimes.set(video, masterTime);
        });
        comparison?.ready(false);
        return;
      }
    }
    if (ready && !failed) videos.forEach((video) => lastTimes.set(video, video.currentTime));
    if (comparison) comparison.ready(ready && !failed);
    if (!onScreen || !wantsPlay || failed || videos.some((video) => video.seeking)) {
      videos.forEach((video) => video.pause());
      return;
    }
    // iOS may stop at metadata until play() asks it to decode the first frame.
    const buffering = videos.some((video) => video.readyState < video.HAVE_FUTURE_DATA);
    videos.forEach((video) => {
      if (buffering && !userInitiatedPlay && video.readyState >= video.HAVE_FUTURE_DATA) {
        video.pause();
        return;
      }
      if (!video.paused) return;
      const source = video.dataset.src;
      video.play().then(() => {
        if (!videos.includes(video) || !wantsPlay || !visible || document.hidden) video.pause();
      }).catch((error) => {
        if (error.name === 'AbortError' || !videos.includes(video) || video.dataset.src !== source) return;
        wantsPlay = false;
        updatePlayback();
      });
    });
  }

  slides.forEach((slide, index) => { slide.dataset.index = index; });
  function copySlide(slide) {
    const copy = slide.cloneNode(true);
    copy.removeAttribute('aria-current');
    copy.setAttribute('aria-hidden', 'true');
    return copy;
  }
  // One copy wraps a full-width slide. Two keep both neighbors visible in the preview strips.
  const previewSelector = '.wipe-stage, .dataset-image';
  const edgeCount = track.querySelector(previewSelector) ? 2 : 1;
  track.prepend(...slides.slice(-edgeCount).map(copySlide));
  track.append(...slides.slice(0, edgeCount).map(copySlide));
  const items = Array.from(track.children);
  const previewStages = track.querySelectorAll(previewSelector);
  const previews = playButton ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.querySelectorAll('video[data-src]').forEach(loadVideoPoster);
      previews.unobserve(entry.target);
    }
  }, { rootMargin: '320px 0px' }) : null;
  items.forEach((item) => {
    item.firstElementChild.inert = true;
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'choose-slide';
    choose.tabIndex = -1;
    choose.setAttribute('aria-label', `Center ${item.dataset.name}`);
    item.append(choose);
    previews?.observe(item);
  });

  function select(slide) {
    if (slide === current) return;
    videos.forEach((video) => video.pause());
    lastTimes.clear();
    if (current) {
      current.removeAttribute('aria-current');
      current.firstElementChild.inert = true;
      current.querySelector('.choose-slide').hidden = false;
    }
    current = slide;
    current.setAttribute('aria-current', 'true');
    current.firstElementChild.inert = false;
    current.querySelector('.choose-slide').hidden = true;
    if (captions.length) {
      captions.forEach((caption) => { caption.hidden = caption.dataset.scene !== slide.dataset.scene; });
    } else {
      status.textContent = slide.dataset.name;
    }
    sceneButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.scene === slide.dataset.scene)));
    if (playButton) {
      if (comparison) comparison.attach(current);
      const slideVideos = Array.from(current.querySelectorAll('video')).filter((video) => video !== comparison?.baseline);
      primary = slideVideos[0];
      showCameraFor?.(primary);
      videos = comparison ? [...slideVideos, comparison.baseline] : slideVideos;
      updatePlayback();
    }
  }

  function centerPosition(item) { return item.offsetLeft + (item.offsetWidth - track.clientWidth) / 2; }
  function center(item, animate) {
    track.scrollTo({ left: centerPosition(item), behavior: animate && !reducedMotion.matches ? 'smooth' : 'instant' });
  }
  function nearest(candidates = items, left = track.scrollLeft) {
    return candidates.reduce((best, item) => Math.abs(centerPosition(item) - left) < Math.abs(centerPosition(best) - left) ? item : best);
  }
  let destination;
  function goTo(item) {
    destination = item;
    center(item, true);
    // Scrolling to the current position produces no scrollend event.
    if (Math.abs(track.scrollLeft - centerPosition(item)) < 1) settle();
  }
  function step(direction) {
    const from = destination || current;
    const adjacent = items[items.indexOf(from) + direction];
    goTo(adjacent || slides[(Number(from.dataset.index) + direction + slides.length) % slides.length]);
  }
  function settle() {
    if (track.classList.contains('dragging')) return;
    const item = nearest();
    const original = slides[Number(item.dataset.index)];
    destination = null;
    if (item !== original) center(original, false);
    select(original);
  }
  if ('onscrollend' in track) track.addEventListener('scrollend', settle);
  else {
    let timer;
    track.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(settle, 120); });
  }
  function updatePreviewBlur() {
    const pitch = items[1].offsetLeft - items[0].offsetLeft;
    const position = (track.scrollLeft - centerPosition(items[0])) / pitch;
    previewStages.forEach((stage, index) => {
      const radius = Math.round(40 * Math.min(1, Math.abs(index - position))) / 10;
      const filter = radius ? `blur(${radius}px)` : 'none';
      if (stage.style.filter !== filter) stage.style.filter = filter;
    });
  }
  function centerCurrent() {
    center(current, false);
    if (previewStages.length) updatePreviewBlur();
  }
  if (previewStages.length) track.addEventListener('scroll', updatePreviewBlur, { passive: true });
  select(track.querySelector('.slide[aria-current="true"]') ?? slides[0]);
  centerCurrent();
  new ResizeObserver(centerCurrent).observe(track);

  enableMousePan(track,
    (target) => !pageRoot.hasAttribute('data-page-clipped') && !target.closest('.wipe-handle'),
    (left) => goTo(nearest(items, left)));
  track.addEventListener('click', (event) => {
    const button = event.target.closest('.choose-slide');
    if (button) goTo(button.closest('.slide'));
  });
  track.addEventListener('keydown', (event) => {
    if (event.target !== track) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') step(event.key === 'ArrowLeft' ? -1 : 1);
    else if (event.key === 'Home' || event.key === 'End') goTo(event.key === 'Home' ? slides[0] : slides.at(-1));
    else return;
    event.preventDefault();
  });
  sceneButtons.forEach((button) => {
    const matches = items.filter((item) => item.dataset.scene === button.dataset.scene);
    button.addEventListener('click', () => goTo(nearest(matches)));
  });
  if (!playButton) return;
  playButton.addEventListener('click', () => {
    const failed = videos.filter((video) => video.error);
    wantsPlay = failed.length > 0 || !wantsPlay;
    failed.forEach((video) => video.load());
    updatePlayback(wantsPlay);
  });
  for (const type of ['loadeddata', 'canplay', 'seeking', 'seeked', 'waiting', 'timeupdate', 'error']) {
    track.addEventListener(type, (event) => { if (videos.includes(event.target)) updatePlayback(); }, true);
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }).observe(track);
  document.addEventListener('visibilitychange', () => updatePlayback());
  reducedMotion.addEventListener('change', () => { wantsPlay = !reducedMotion.matches; updatePlayback(); });
}

document.querySelectorAll('.gallery').forEach(mountGallery);
