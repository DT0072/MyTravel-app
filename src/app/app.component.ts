import { Component, NgZone, OnDestroy, inject } from '@angular/core';
import { environment } from '../environments/environment';
import { AccessibilityPreferencesService } from './services/accessibility-preferences.service';
import { AppStateService } from './services/app-state.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnDestroy {
  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly appStateService = inject(AppStateService);
  private readonly ngZone = inject(NgZone);

  isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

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
      if (environment.production && 'serviceWorker' in navigator) {
        window.addEventListener('load', () => {
          void navigator.serviceWorker.register('/mytravel-sw.js').catch(() => {
            // Non-blocking fallback when SW registration is unsupported (e.g. Capacitor native WebView)
          });
        }, { once: true });
      }
    }
  }

  get offlineBannerText(): string {
    const lang = this.accessibilityPreferencesService.getPreferences().language;
    return lang === 'BM'
      ? 'Mod luar talian · Meneroka destinasi & jejak Malaysia yang dicache'
      : 'Offline mode · Exploring cached Malaysia destinations & trails';
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', this.onOffline);
      window.removeEventListener('online', this.onOnline);
    }
  }
}
