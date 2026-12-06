import { mountCatalogGesture } from './gesture.js';

export function mountArtwork(section: HTMLElement, title: string): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  if (section.dataset.kind === 'gesture') {
    mountCatalogGesture(section, signal);
    return () => controller.abort();
  }

  for (const hit of section.querySelectorAll<SVGRectElement>('rect[id][pointer-events]')) {
    const labels = Array.from(hit.closest('g')?.querySelectorAll('text') ?? [], node => node.textContent).slice(-2);
    hit.setAttribute('role', 'button');
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('aria-label', labels.join('，') || title);
    hit.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      hit.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }, { signal });
  }

  const rail = section.querySelector<HTMLElement>('.scroll-art [tabindex="0"]');
  if (rail) {
    for (const button of section.querySelectorAll<HTMLButtonElement>('[data-scroll]')) {
      button.addEventListener('click', () => {
        const direction = Number(button.dataset.scroll);
        const distance = section.dataset.n === '22'
          ? { top: direction * rail.clientHeight }
          : { left: direction * rail.clientWidth };
        rail.scrollBy({ ...distance, behavior: 'smooth' });
      }, { signal });
    }
  }

  const scenes = section.querySelectorAll<SVGSVGElement>('.plate > svg');
  const play = section.querySelector<HTMLButtonElement>('[data-catalog-play]');
  if (!play || !scenes.length) return () => controller.abort();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reduced.matches;
  let visible = false;
  const update = () => {
    for (const scene of scenes) {
      if (playing && visible && !document.hidden) scene.unpauseAnimations();
      else scene.pauseAnimations();
    }
    play.textContent = playing ? '暂停动画' : '播放动画';
    play.setAttribute('aria-pressed', String(playing));
  };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
  observer.observe(section);
  update();
  play.addEventListener('click', () => { playing = !playing; update(); }, { signal });
  document.addEventListener('visibilitychange', update, { signal });
  reduced.addEventListener('change', () => { playing = !reduced.matches; update(); }, { signal });
  return () => { controller.abort(); observer.disconnect(); };
}
