import { AfterViewInit, Component, NgZone, OnDestroy, inject } from '@angular/core';
import { environment } from '../environments/environment';
import { AccessibilityPreferencesService } from './services/accessibility-preferences.service';
import { AppStateService } from './services/app-state.service';
import { triggerGlassHaptic } from './shared/utils/haptics';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements AfterViewInit, OnDestroy {
  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly appStateService = inject(AppStateService);
  private readonly ngZone = inject(NgZone);

  isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
  private activeTapEl: HTMLElement | null = null;
  private activeTapTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly onGlobalPointerDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const interactive = target.closest(
      'button, [role="button"], ion-button, a[href], [role="radiogroup"] label',
    ) as HTMLElement | null;
    if (!interactive) return;
    if ((interactive as HTMLButtonElement).disabled || interactive.getAttribute('aria-disabled') === 'true') {
      return;
    }

    // Clear previous tap state if any
    this.clearActiveTap();
    this.activeTapEl = interactive;
    if (!interactive.classList.contains('mt-glass-press')) {
      const rect = interactive.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const localX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
        const localY = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
        interactive.style.setProperty('--mt-press-x', `${localX.toFixed(1)}px`);
        interactive.style.setProperty('--mt-press-y', `${localY.toFixed(1)}px`);
      }
    }
    interactive.classList.add('mt-tap-active');

    // Avoid double-firing haptics on controls that already trigger tailored haptics
    const hasDedicatedHaptic =
      interactive.classList.contains('mt-glass-press')
      || Boolean(interactive.closest('.mt-glass-segments, ion-tab-bar'));
    if (!hasDedicatedHaptic) {
      triggerGlassHaptic('light');
    }

    this.activeTapTimer = setTimeout(() => {
      this.clearActiveTap();
    }, 240);
  };

  private readonly onGlobalPointerRelease = () => {
    if (!this.activeTapEl) return;
    const el = this.activeTapEl;
    setTimeout(() => {
      el.classList.remove('mt-tap-active');
      if (this.activeTapEl === el) {
        this.activeTapEl = null;
      }
    }, 90);
  };

  private clearActiveTap(): void {
    if (this.activeTapTimer) {
      clearTimeout(this.activeTapTimer);
      this.activeTapTimer = null;
    }
    if (this.activeTapEl) {
      this.activeTapEl.classList.remove('mt-tap-active');
      this.activeTapEl = null;
    }
  }

  private readonly onOffline = () => {
    this.ngZone.run(() => {
      this.isOffline = true;
    });
  };

  private readonly onOnline = () => {
    this.ngZone.run(() => {
      this.isOffline = false;
    });
  };

  constructor() {
    this.accessibilityPreferencesService.initialize();
    this.appStateService.initialize();
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', this.onOffline);
      window.addEventListener('online', this.onOnline);
      this.ngZone.runOutsideAngular(() => {
        document.addEventListener('pointerdown', this.onGlobalPointerDown, { passive: true });
        window.addEventListener('pointerup', this.onGlobalPointerRelease, { passive: true });
        window.addEventListener('pointercancel', this.onGlobalPointerRelease, { passive: true });
      });
      if (environment.production && 'serviceWorker' in navigator) {
        window.addEventListener('load', () => {
          void navigator.serviceWorker.register('/mytravel-sw.js').catch(() => {
            // Non-blocking fallback when SW registration is unsupported (e.g. Capacitor native WebView)
          });
        }, { once: true });
      }
    }
  }

  ngAfterViewInit(): void {
    this.dismissLaunchSplash();
  }

  private dismissLaunchSplash(): void {
    if (typeof document === 'undefined') return;
    const splash = document.getElementById('mt-launch-splash');
    if (!splash) return;
    if (document.documentElement.classList.contains('mt-android-native')) {
      splash.remove();
      return;
    }
    this.ngZone.runOutsideAngular(() => {
      const hide = () => {
        splash.classList.add('mt-splash-hide');
        window.setTimeout(() => splash.remove(), 360);
      };
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.setTimeout(hide, 280);
        });
      });
    });
  }

  get offlineBannerText(): string {
    const lang = this.accessibilityPreferencesService.getPreferences().language;
    return lang === 'BM'
      ? 'Mod luar talian · Meneroka destinasi & jejak Malaysia yang dicache'
      : 'Offline mode · Exploring cached Malaysia destinations & trails';
  }

  ngOnDestroy(): void {
    this.clearActiveTap();
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', this.onOffline);
      window.removeEventListener('online', this.onOnline);
      document.removeEventListener('pointerdown', this.onGlobalPointerDown);
      window.removeEventListener('pointerup', this.onGlobalPointerRelease);
      window.removeEventListener('pointercancel', this.onGlobalPointerRelease);
    }
  }
}
