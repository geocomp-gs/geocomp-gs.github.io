function createComparison(gallery, updatePlayback) {
  const tools = gallery.querySelector('.wipe-tools').content.cloneNode(true);
  const overlays = Array.from(tools.children);
  const baseline = tools.querySelector('.baseline');
  const handle = tools.querySelector('.wipe-handle');
  const picker = gallery.querySelector('.method-picker select');
  let slide;
  let stage;
  let split = 50;

  function setSplit(value) {
    split = Math.max(0, Math.min(100, Math.round(value)));
    stage.style.setProperty('--split', `${split}%`);
    handle.setAttribute('aria-valuenow', split);
    handle.setAttribute('aria-valuetext', `${split}% ${picker.selectedOptions[0].label}`);
  }

  function selectSource() {
    const method = picker.selectedOptions[0];
    baseline.dataset.src = `media/public-view/${slide.dataset.scene}/${method.value}.mp4`;
    baseline.setAttribute('aria-label', `${method.label} rendering of ${slide.dataset.name}`);
    stage.setAttribute('aria-busy', 'true');
    setSplit(split);
  }

  picker.addEventListener('change', () => {
    selectSource();
    updatePlayback();
  });

  function drag(event) {
    const bounds = stage.getBoundingClientRect();
    setSplit(100 * (event.clientX - bounds.left) / bounds.width);
  }
  handle.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
    drag(event);
  });
  function dragCaptured(event) {
    if (handle.hasPointerCapture(event.pointerId)) drag(event);
  }
  handle.addEventListener('pointermove', dragCaptured);
  handle.addEventListener('pointerup', dragCaptured);
  handle.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 10 : 1;
    const values = { ArrowLeft: split - step, ArrowRight: split + step, Home: 0, End: 100 };
    if (!(event.key in values)) return;
    event.preventDefault();
    event.stopPropagation();
    setSplit(values[event.key]);
  });

  return {
    baseline,
    attach(next) {
      if (stage) stage.removeAttribute('aria-busy');
      slide = next;
      stage = slide.querySelector('.wipe-stage');
      stage.append(...overlays);
      selectSource();
    },
    ready(value) { stage.setAttribute('aria-busy', String(!value)); },
  };
}
