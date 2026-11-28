import './style.css';
import { renderVectorFallback } from './brand';
import { TitaniumEmblemRenderer } from './renderer';

const stage = document.querySelector<HTMLElement>('.stage');
const canvas = document.getElementById('emblem-canvas') as HTMLCanvasElement | null;
const fallbackRoot = document.getElementById('fallback-root');

if (stage && canvas) {
  try {
    const renderer = new TitaniumEmblemRenderer(stage, canvas);
    renderer.start();
  } catch (err) {
    console.error('[thinksmart-webgl]', err);
    if (fallbackRoot) {
      canvas.hidden = true;
      renderVectorFallback(fallbackRoot);
    }
  }
}
