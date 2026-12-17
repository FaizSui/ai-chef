import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import SplitText from './reactbits/SplitText.jsx';
import FryingEgg from './FryingEgg.jsx';
import { linkTo, pageHref } from '../lib/route.js';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const START_F = 70;
const END_F = 185;
const SETTING_F = 140; // egg white starts to turn cloudy (see SCIENCE.md)
const SET_F = 180; // egg white is firm and opaque

const stageFor = (f) => (f >= SET_F ? 2 : f >= SETTING_F ? 1 : 0);

const HEADLINE = "What's really happening in the pan?";

export default function Hero() {
  const root = useRef(null);
  // The word-by-word reveal is skipped for people who ask for less motion.
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const temp = useRef(null);

  useGSAP(
    () => {
      const cooked = root.current.querySelector('.egg-cooked');
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const state = { f: START_F };
        let shownStage = -1;
        const render = () => {
          const f = Math.round(state.f);
          temp.current.textContent = f;
          const stage = stageFor(f);
          if (stage !== shownStage) {
            root.current.dataset.stage = stage;
            shownStage = stage;
          }
          const cookedness = gsap.utils.clamp(0, 1, (state.f - SETTING_F) / (SET_F - SETTING_F));
          cooked.setAttribute('opacity', cookedness.toFixed(3));
        };
        render();

        gsap.to(state, {
          f: END_F,
          ease: 'none',
          onUpdate: render,
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: '+=140%',
            pin: true,
            scrub: 0.6,
          },
        });
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        temp.current.textContent = END_F;
        cooked.setAttribute('opacity', 1);
        root.current.dataset.stage = 'all';
      });

      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <section className="hero" ref={root} data-stage="0" aria-labelledby="hero-title">
      <div className="hero-copy">
        {still ? (
          <h1 id="hero-title" className="hero-title">
            {HEADLINE}
          </h1>
        ) : (
          <div id="hero-title">
            <SplitText
              tag="h1"
              className="hero-title"
              text={HEADLINE}
              splitType="words"
              trigger="load"
              mask
              delay={70}
              duration={1.1}
              textAlign="left"
            />
          </div>
        )}
        <p className="hero-sub">
          Cook real recipes and watch the science happen, one step at a time. Made for curious 6th graders.
        </p>
        <a className="button" href={pageHref('recipe', 'pancakes')} onClick={linkTo('recipe', 'pancakes')}>
          Start cooking
        </a>
      </div>

      <div className="hero-stage">
        <FryingEgg />
        <p className="readout" aria-live="off">
          <span className="readout-value">
            <span ref={temp}>{START_F}</span>°F
          </span>
          <span className="readout-label">egg white temperature</span>
        </p>
        <div className="captions">
          <p className="caption" data-for="0">
            Raw egg white is mostly water, with proteins curled up into tiny balls. Light passes right through.
          </p>
          <p className="caption" data-for="1">
            Around 140°F, heat shakes the proteins loose. They unfold and tangle together, and the white turns cloudy.
          </p>
          <p className="caption" data-for="2">
            By about 180°F the tangled proteins form a solid net. Light can't get through anymore, so the white looks
            white.
          </p>
        </div>
        <p className="scroll-hint">Scroll to turn up the heat</p>
      </div>
    </section>
  );
}
