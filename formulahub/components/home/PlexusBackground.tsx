'use client';

import { useEffect, useRef } from 'react';

/** One bounded decorative canvas, paused while off-screen or in a hidden tab. */
export function PlexusBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0, height = 0, frame = 0, visible = false, last = 0, elapsed = 0;
    const points = Array.from({ length: 38 }, (_, i) => ({ x: ((i * 73 + 17) % 997) / 997, y: ((i * 137 + 89) % 991) / 991, phase: i * 1.7 }));
    const paint = (time: number) => {
      context.clearRect(0, 0, width, height);
      const positions = points.slice(0, width < 600 ? 20 : 38).map(point => ({
        x: point.x * width + Math.sin(time / 17000 + point.phase) * 16,
        y: point.y * height + Math.cos(time / 21000 + point.phase) * 12,
      }));
      positions.forEach((point, i) => {
        // Keep the center quieter so labels and code remain dominant.
        const opacity = Math.abs(point.x / width - .5) > .25 ? .35 : .12;
        context.fillStyle = `rgba(184,155,228,${opacity})`;
        context.beginPath(); context.arc(point.x, point.y, 1.1, 0, Math.PI * 2); context.fill();
        positions.slice(i + 1).forEach(other => {
          const distance = Math.hypot(point.x - other.x, point.y - other.y);
          if (distance > 170) return;
          context.strokeStyle = `rgba(155,127,198,${(1 - distance / 170) * opacity * .45})`;
          context.lineWidth = .65;
          context.beginPath(); context.moveTo(point.x, point.y); context.lineTo(other.x, other.y); context.stroke();
        });
      });
    };
    const tick = (now: number) => {
      if (now - last >= 1000 / 24) {
        elapsed += last ? Math.min(now - last, 100) : 0;
        last = now; paint(elapsed);
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame); last = 0;
      if (preference.matches) paint(0);
      else if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => {
      width = canvas.clientWidth; height = canvas.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0); paint(elapsed);
    });
    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    resize.observe(canvas); intersection.observe(canvas);
    preference.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(frame); resize.disconnect(); intersection.disconnect();
      preference.removeEventListener('change', sync); document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return <canvas ref={ref} className="fh-plexus" aria-hidden="true" />;
}
