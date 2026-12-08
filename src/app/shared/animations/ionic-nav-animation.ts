import { Animation, createAnimation } from '@ionic/angular';

/**
 * Custom Ionic page transition using GPU-accelerated opacity + subtle vertical lift.
 * Respects both OS `prefers-reduced-motion` and MyTravel's `html.mt-reduce-motion` setting.
 */
export function myTravelNavAnimation(_baseEl: HTMLElement, opts?: { enteringEl?: HTMLElement; leavingEl?: HTMLElement }): Animation {
  const reducedMotion =
    typeof document !== 'undefined'
    && (
      document.documentElement.classList.contains('mt-reduce-motion')
      || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    );

  const rootAnimation = createAnimation()
    .duration(reducedMotion ? 0 : 260)
    .easing('cubic-bezier(0.22, 1, 0.36, 1)');

  if (opts?.enteringEl) {
    const enterAnim = createAnimation()
      .addElement(opts.enteringEl)
      .beforeRemoveClass('ion-page-invisible')
      .fromTo('opacity', reducedMotion ? '1' : '0.01', '1')
      .fromTo(
        'transform',
        reducedMotion ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
        'translate3d(0, 0, 0)',
      );
    rootAnimation.addAnimation(enterAnim);
  }

  if (opts?.leavingEl) {
    const leaveAnim = createAnimation()
      .addElement(opts.leavingEl)
      .fromTo('opacity', '1', '0');
    rootAnimation.addAnimation(leaveAnim);
  }

  return rootAnimation;
}
