import { useRef } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

// One yolk: an empty ring until earned, then a glossy yolk.
// It pops in only when it becomes earned while you're looking at it.
export function Yolk({ earned, size = 'md', pop = false }) {
  const ref = useRef(null);
  const was = useRef(earned && !pop); // `pop`: animate even if already earned when it appears

  useGSAP(
    () => {
      if (!earned || was.current) return;
      was.current = true;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.fromTo(ref.current, { scale: 0.3 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.45)' });
    },
    { dependencies: [earned] }
  );

  return <span ref={ref} className={`yolk yolk-${size} ${earned ? 'is-earned' : ''}`} aria-hidden="true" />;
}

export function YolkRow({ earned, size }) {
  const count = earned.filter(Boolean).length;
  return (
    <span className="yolk-row" role="img" aria-label={`${count} of ${earned.length} yolks earned`}>
      {earned.map((e, i) => (
        <Yolk key={i} earned={e} size={size} />
      ))}
    </span>
  );
}
