/**
 * Official ThinkSmart Systems Dual Profile (V3-4) pure Euclidean C1-tangent
 * circle-grid geometry, synchronized from thinksmart-systems/.github/brand/mark-mono-light.svg.
 */
export const DUAL_PROFILE_VIEWBOX = 320;

export const DUAL_PROFILE_FRAME_D =
  'M 0 0 H 320.0 V 320.0 H 0 Z M 15.2 15.2 V 304.8 H 304.8 V 15.2 Z';

export const DUAL_PROFILE_LEFT_D =
  'M 13.7 13.7 L 103.1568 13.7 L 103.1568 15.2000 A 106.0000 106.0000 0 0 1 174.0000 115.2000 L 174.0000 118.0000 A 20.0000 20.0000 0 0 0 176.0545 126.8295 L 198.4809 172.4097 A 7.0000 7.0000 0 0 1 193.7017 182.3370 L 180.6765 185.1979 A 8.5000 8.5000 0 0 0 174.0000 193.5000 L 174.0000 240.0000 A 22.4000 22.4000 0 0 1 151.6000 262.4000 L 123.0000 262.4000 A 13.0000 13.0000 0 0 0 110.0000 275.4000 L 110.0000 304.8000 L 110.0000 306.3 L 13.7 306.3 Z';

export const DUAL_PROFILE_RIBBON_D =
  'M 163.3277 13.7 L 163.3277 15.2000 A 100.2000 100.2000 0 0 1 257.2000 115.2000 L 257.2000 118.0000 A 25.8000 25.8000 0 0 0 259.8504 129.3901 L 282.2767 174.9702 A 1.2000 1.2000 0 0 1 281.4574 176.6721 L 268.4323 179.5329 A 14.3000 14.3000 0 0 0 257.2000 193.5000 L 257.2000 240.0000 A 16.6000 16.6000 0 0 1 240.6000 256.6000 L 212.0000 256.6000 A 18.8000 18.8000 0 0 0 193.2000 275.4000 L 193.2000 304.8000 L 193.2000 306.3 L 204.8000 306.3 L 204.8000 304.8000 L 204.8000 275.4000 A 7.2000 7.2000 0 0 1 212.0000 268.2000 L 240.6000 268.2000 A 28.2000 28.2000 0 0 0 268.8000 240.0000 L 268.8000 193.5000 A 2.7000 2.7000 0 0 1 270.9208 190.8629 L 283.9460 188.0020 A 12.8000 12.8000 0 0 0 292.6851 169.8491 L 270.2587 124.2690 A 14.2000 14.2000 0 0 1 268.8000 118.0000 L 268.8000 115.2000 A 111.8000 111.8000 0 0 0 206.9924 15.2000 L 206.9924 13.7 Z';

/** Graceful 2D vector SVG fallback when WebGL2 is unavailable. */
export function renderVectorFallback(container: HTMLElement): void {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 320 320');
  svg.setAttribute('width', '240');
  svg.setAttribute('height', '240');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'ThinkSmart Systems');

  const frame = document.createElementNS(svgNS, 'path');
  frame.setAttribute('fill', '#F2F0EA');
  frame.setAttribute('fill-rule', 'evenodd');
  frame.setAttribute('d', DUAL_PROFILE_FRAME_D);

  const left = document.createElementNS(svgNS, 'path');
  left.setAttribute('fill', '#F2F0EA');
  left.setAttribute('d', DUAL_PROFILE_LEFT_D);

  const ribbon = document.createElementNS(svgNS, 'path');
  ribbon.setAttribute('fill', '#F2F0EA');
  ribbon.setAttribute('d', DUAL_PROFILE_RIBBON_D);

  svg.append(frame, left, ribbon);
  container.replaceChildren(svg);
  container.hidden = false;
}
