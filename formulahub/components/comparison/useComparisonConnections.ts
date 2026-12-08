'use client';

import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';

export type ComparisonMotion = { start: (id: string) => void; end: (id: string) => void };

/** DOM reads are batched; SVG writes never cause a React render per frame. */
export function useComparisonConnections(area: RefObject<HTMLDivElement | null>, anchor: RefObject<HTMLDivElement | null>) {
  const svg = useRef<SVGSVGElement>(null);
  const active = useRef(new Set<string>());
  const frame = useRef(0);
  const mounted = useRef(false);
  const draw = useCallback(() => {
    if (!area.current || !anchor.current || !svg.current) return;
    const base = area.current.getBoundingClientRect();
    const origin = anchor.current.getBoundingClientRect();
    const cards = [...area.current.querySelectorAll<HTMLElement>('[data-compare-shell]')].map(card => ({
      id: card.dataset.language!, rect: card.getBoundingClientRect(), opacity: Number(card.style.opacity || 0),
    }));
    const root = svg.current;
    root.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
    root.style.opacity = active.current.size ? '.32' : '.08';
    const wanted = new Set(cards.map(card => card.id));
    [...root.children].forEach(path => { if (!wanted.has(path.getAttribute('data-language')!)) path.remove(); });
    cards.forEach(({ id, rect, opacity }) => {
      let path = [...root.children].find(path => path.getAttribute('data-language') === id);
      if (!path) {
        path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('data-language', id); path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#bda3e9'); path.setAttribute('stroke-width', '1'); root.appendChild(path);
      }
      const x1 = origin.left + origin.width / 2 - base.left, y1 = origin.bottom - base.top;
      const x2 = rect.left + rect.width / 2 - base.left, y2 = rect.top - base.top;
      const middle = y1 + Math.max(0, y2 - y1) * .55;
      path.setAttribute('d', `M${x1},${y1} C${x1},${middle} ${x2},${middle} ${x2},${y2}`);
      path.setAttribute('opacity', String(Math.max(0, opacity)));
    });
  }, [area, anchor]);
  const tick = useCallback(function update() {
    draw();
    frame.current = active.current.size && mounted.current ? requestAnimationFrame(update) : 0;
  }, [draw]);
  const start = useCallback((id: string) => {
    active.current.add(id);
    if (!frame.current && mounted.current) frame.current = requestAnimationFrame(tick);
  }, [tick]);
  const end = useCallback((id: string) => {
    active.current.delete(id);
    if (mounted.current && !frame.current) frame.current = requestAnimationFrame(tick);
  }, [tick]);
  useEffect(() => {
    mounted.current = true;
    const observer = new ResizeObserver(() => { if (!frame.current) frame.current = requestAnimationFrame(tick); });
    if (area.current) observer.observe(area.current);
    const scrollRoot = area.current?.closest('.fh-comparison-scroll');
    const scroll = () => { if (!frame.current) frame.current = requestAnimationFrame(tick); };
    scrollRoot?.addEventListener('scroll', scroll, { passive: true });
    draw();
    return () => { scrollRoot?.removeEventListener('scroll', scroll); mounted.current = false; observer.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [area, draw, tick]);
  return { svg, motion: useMemo(() => ({ start, end }), [start, end]) };
}
