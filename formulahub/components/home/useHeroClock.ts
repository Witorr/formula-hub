'use client';

import { useEffect, type RefObject } from 'react';

/** One seekable clock drives words, icon motion and the gradient crossfade. */
export function useHeroClock(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const words = [...root.querySelectorAll<HTMLElement>('[data-word]')];
    const panels = [...root.querySelectorAll<HTMLElement>('[data-tone]')];
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const slot = 3000;
    const duration = slot * words.length;
    const clock = root.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 86400000, iterations: Infinity });
    let frame = 0;
    let visible = true;
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    const easeOut = (n: number) => 1 - Math.pow(1 - clamp(n), 3);
    const easeIn = (n: number) => Math.pow(clamp(n), 3);
    const draw = () => {
      const time = Number(clock.currentTime || 0);
      const loop = time % duration;
      words.forEach((word, index) => {
        const local = (loop - index * slot + duration) % duration;
        const active = local < slot;
        const enter = easeOut(local / 500);
        const leave = easeIn((local - (slot - 420)) / 420);
        word.style.opacity = String(active ? enter * (1 - leave) : 0);
        const text = word.querySelector<HTMLElement>('.fh-cycle-word')!;
        text.style.transform = `translateY(${(1 - enter) * .32 - leave * .16}em) scale(${.96 + enter * .04})`;
        text.style.filter = `blur(${(1 - enter) * 10 + leave * 8}px)`;
        const iconEnter = easeOut((local - 60) / 500);
        const icon = word.querySelector<HTMLElement>('.fh-cycle-icon')!;
        icon.style.opacity = String(active ? iconEnter * (1 - leave) : 0);
        icon.style.transform = `translateY(${(1 - iconEnter) * .32 + Math.sin(time / 1300) * .028 - leave * .16}em) scale(${.7 + iconEnter * .3}) rotate(${(1 - iconEnter) * -14 + Math.sin(time / 1700) * 3}deg)`;
        let weight = active ? 1 : 0;
        if (local >= duration - 385) weight = (local - (duration - 385)) / 770;
        if (active && local < 385 && time >= slot) weight = .5 + local / 770;
        if (local >= slot && local < slot + 385) weight = 1;
        panels[index].style.zIndex = String(active ? 1 : local >= duration - 385 ? 2 : 0);
        panels[index].style.opacity = String(clamp(weight));
        panels[index].style.transform = `translate(${Math.sin(time / 13000 + index) * 2.2}%, ${Math.cos(time / 16000 + index) * 1.6}%) scale(1.08)`;
      });
    };
    const tick = () => { draw(); frame = requestAnimationFrame(tick); };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (motion.matches) {
        clock.pause();
        words.forEach((word, index) => {
          word.style.opacity = index === 0 ? '1' : '0';
          word.querySelector<HTMLElement>('.fh-cycle-word')!.removeAttribute('style');
          word.querySelector<HTMLElement>('.fh-cycle-icon')!.style.cssText = '';
          panels[index].removeAttribute('style');
        });
      } else if (document.hidden || !visible) clock.pause();
      else { clock.play(); tick(); }
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(root);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      clock.cancel();
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
    };
  }, [ref]);
}
