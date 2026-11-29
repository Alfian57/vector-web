import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function animateLandingHero(hero: HTMLElement, stage: HTMLElement, divider: HTMLElement | null) {
  gsap.registerPlugin(ScrollTrigger);
  const state = { progress: 0 };
  let coveredAt = Infinity;

  const context = gsap.context(() => {
    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: hero,
        start: "top top",
        end: "bottom top",
        scrub: true,
        invalidateOnRefresh: true,
        onRefresh: (trigger) => {
          coveredAt = trigger.end - stage.offsetHeight + 1;
          stage.toggleAttribute("data-video-covered", trigger.scroll() >= coveredAt);
        },
        onUpdate: (trigger) => stage.toggleAttribute("data-video-covered", trigger.scroll() >= coveredAt),
      },
    });

    timeline.fromTo(
      state,
      { progress: 0 },
      {
        // Preserve the existing headline's fade and upward travel per scroll distance.
        progress: () => hero.offsetHeight / (stage.offsetHeight * (innerWidth <= 1023 ? 2.05 : 2.4)),
        duration: 1,
        onUpdate: () => {
          stage.style.setProperty("--scene", String(state.progress));
          stage.toggleAttribute("data-hint-passed", state.progress >= 0.32);
        },
      },
      0,
    );

    if (divider) {
      const back = divider.querySelector<HTMLElement>('[data-botanical="back"]');
      const middle = divider.querySelector<HTMLElement>('[data-botanical="middle"]');
      const harvest = divider.querySelector<HTMLElement>('[data-botanical="harvest"]');
      if (back && middle) {
        // The foreground travels with About. Smaller offsets let the rear layers trail it.
        timeline.fromTo(back, { y: () => -Math.min(140, stage.offsetHeight * 0.16) }, { y: 0, duration: 0.65 }, 0);
        timeline.fromTo(middle, { y: () => -Math.min(65, stage.offsetHeight * 0.075) }, { y: 0, duration: 0.65 }, 0);
      }
      if (harvest) {
        timeline.fromTo(harvest, { y: () => -Math.min(37, stage.offsetHeight * 0.045) }, { y: 0, duration: 0.65 }, 0);
      }
    }
  }, hero);

  return () => {
    context.revert();
    stage.style.removeProperty("--scene");
    stage.removeAttribute("data-hint-passed");
    stage.removeAttribute("data-video-covered");
  };
}
