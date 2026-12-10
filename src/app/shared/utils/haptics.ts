import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

/**
 * Triggers a lightweight native Taptic Engine tap on iOS/Android Capacitor
 * builds for Apple iOS 26 Liquid Glass lens & button interactions.
 * Safely no-ops on web browsers.
 */
export function triggerGlassHaptic(style: 'light' | 'selection' = 'light'): void {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  if (style === 'selection') {
    void Haptics.selectionChanged().catch(() => {});
    return;
  }
  void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}
