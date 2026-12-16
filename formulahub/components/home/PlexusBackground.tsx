'use client';

import { useEffect, useRef } from 'react';

const LINK_RADIUS = 150;
const POINTER_RADIUS = 190;
const MAX_POINTS = 170;

// Positions are normalized so resizing the catalog preserves the network.
function createPoint(x = Math.random(), y = Math.random()) {
  return { x, y, vx: (Math.random() - .5) * 21.6, vy: (Math.random() - .5) * 21.6 };
}

export function PlexusBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    const section = canvas?.parentElement;
    if (!canvas || !context || !section) return;

    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const points: ReturnType<typeof createPoint>[] = [];
    let width = 0, height = 0, frame = 0, visible = false, last = 0;
    let pointer: { clientX: number; clientY: number } | null = null;

    const localPosition = (event: { clientX: number; clientY: number }) => {
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
      return x >= 0 && x <= width && y >= 0 && y <= height ? { x, y } : null;
    };
    const resetPointer = () => { pointer = null; };
    const movePointer = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' && !preference.matches) {
        pointer = { clientX: event.clientX, clientY: event.clientY };
      }
    };
    const addPoints = (event: MouseEvent) => {
      if (preference.matches || !event.detail || !width || !height) return;
      if (event.target instanceof Element && event.target.closest('button, a, input, label, select, textarea, [role="button"]')) return;
      const cursor = localPosition(event);
      if (!cursor) return;
      for (let i = 0; i < 6 && points.length < MAX_POINTS; i++) {
        const x = cursor.x + (Math.random() - .5) * 48;
        const y = cursor.y + (Math.random() - .5) * 48;
        points.push(createPoint(Math.max(0, Math.min(1, x / width)), Math.max(0, Math.min(1, y / height))));
      }
    };

    const connect = (x: number, y: number, targetX: number, targetY: number, radius: number, opacity: number) => {
      const dx = targetX - x, dy = targetY - y;
      const squared = dx * dx + dy * dy;
      if (squared >= radius * radius) return;
      context.globalAlpha = (1 - Math.sqrt(squared) / radius) * opacity;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(targetX, targetY);
      context.stroke();
    };
    const paint = (seconds: number) => {
      if (!width || !height) return;
      context.clearRect(0, 0, width, height);
      const cursor = pointer && localPosition(pointer);
      for (const point of points) {
        point.x += point.vx * seconds / width;
        point.y += point.vy * seconds / height;
        if (point.x < 0 || point.x > 1) point.vx *= -1;
        if (point.y < 0 || point.y > 1) point.vy *= -1;
        point.x = Math.max(0, Math.min(1, point.x));
        point.y = Math.max(0, Math.min(1, point.y));
      }

      context.strokeStyle = '#9b7fc6';
      for (let i = 0; i < points.length; i++) {
        const x = points[i].x * width, y = points[i].y * height;
        for (let j = i + 1; j < points.length; j++) {
          connect(x, y, points[j].x * width, points[j].y * height, LINK_RADIUS, .18);
        }
      }
      context.strokeStyle = '#c6a5ff';
      context.fillStyle = '#b89be4';
      for (const point of points) {
        const x = point.x * width, y = point.y * height;
        if (cursor) connect(x, y, cursor.x, cursor.y, POINTER_RADIUS, .45);
        context.globalAlpha = .5;
        context.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
      }
    };
    const tick = (now: number) => {
      // Keep the same drift speed across refresh rates and avoid jumps after stalls.
      paint(last ? Math.min(now - last, 50) / 1000 : 0);
      last = now;
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      resetPointer();
      if (preference.matches) paint(0);
      else if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => {
      width = canvas.clientWidth; height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.round(Math.min(90, Math.max(46, width / 15)));
      while (points.length < count) points.push(createPoint());
      paint(0);
    });
    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    resize.observe(canvas); intersection.observe(canvas);
    const controller = new AbortController();
    const options = { passive: true, signal: controller.signal };
    preference.addEventListener('change', sync, options);
    document.addEventListener('visibilitychange', sync, options);
    section.addEventListener('pointermove', movePointer, options);
    section.addEventListener('click', addPoints, options);
    section.addEventListener('pointerleave', resetPointer, options);
    section.addEventListener('pointercancel', resetPointer, options);
    window.addEventListener('blur', resetPointer, options);
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      resize.disconnect();
      intersection.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="fh-plexus" aria-hidden="true" />;
}
