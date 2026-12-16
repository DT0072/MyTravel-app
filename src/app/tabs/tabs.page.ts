import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

import {
  AccessibilityPreferencesService,
  AppLanguage,
} from '../services/accessibility-preferences.service';
import { SpringController, createSpring } from '../shared/utils/spring-physics';

type LocalizedText = Record<AppLanguage, string>;
type TabKey = 'explore' | 'navigate' | 'community' | 'profile';

const TABS_COPY = {
  tabBarAria: { EN: 'Primary app sections', BM: 'Bahagian utama aplikasi' },
  explore: { EN: 'Explore', BM: 'Teroka' },
  navigate: { EN: 'Navigate', BM: 'Navigasi' },
  community: { EN: 'Community', BM: 'Komuniti' },
  profile: { EN: 'Profile', BM: 'Profil' },
  exploreTabAria: { EN: 'Open Explore tab', BM: 'Buka tab Teroka' },
  navigateTabAria: { EN: 'Open Navigate tab', BM: 'Buka tab Navigasi' },
  communityTabAria: { EN: 'Open Community tab', BM: 'Buka tab Komuniti' },
  profileTabAria: { EN: 'Open Profile tab', BM: 'Buka tab Profil' },
} as const;

const TAB_INDEX_MAP: Record<string, number> = {
  tab1: 0,
  tab2: 1,
  tab3: 2,
  tab4: 3,
};

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  standalone: false,
})
export class TabsPage implements AfterViewInit, OnDestroy {
  @ViewChild('tabLens', { read: ElementRef }) private tabLensRef?: ElementRef<HTMLElement>;

  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly router = inject(Router, { optional: true });
  private readonly ngZone = inject(NgZone);
  private readonly preferencesSubscription = new Subscription();
  private lensSpring: SpringController | null = null;
  private hasInitializedTabs = false;

  readonly copy = TABS_COPY;
  language: AppLanguage = 'EN';
  isHovered = false;
  activeTabIndex = 0;

  constructor() {
    this.language = this.accessibilityPreferencesService.getPreferences().language;
    this.activeTabIndex = this.resolveIndexFromUrl(this.router?.url ?? '');
    this.preferencesSubscription.add(
      this.accessibilityPreferencesService.preferences$.subscribe((preferences) => {
        this.language = preferences.language;
      }),
    );
    if (this.router?.events) {
      this.preferencesSubscription.add(
        this.router.events
          .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
          .subscribe((event) => {
            this.moveTabLens(this.resolveIndexFromUrl(event.urlAfterRedirects));
          }),
      );
    }
  }

  ngAfterViewInit(): void {
    this.ngZone.runOutsideAngular(() => {
      // Resting/reduced-motion CSS pill positioner; active travel & drag are driven by LiquidGlassLensDirective
      this.lensSpring = createSpring(this.activeTabIndex, 420, 32, (pos) => {
        const el = this.tabLensRef?.nativeElement;
        if (!el) return;
        el.style.transform = `translate3d(${(pos * 100).toFixed(3)}%, 0, 0)`;
      });
      this.lensSpring.set(this.activeTabIndex, true);
    });
  }

  ngOnDestroy(): void {
    this.lensSpring?.stop();
    this.preferencesSubscription.unsubscribe();
  }

  onTabsDidChange(event: { tab: string }): void {
    const idx = TAB_INDEX_MAP[event.tab];
    if (idx === undefined) return;
    if (!this.hasInitializedTabs) {
      this.hasInitializedTabs = true;
      this.activeTabIndex = idx;
      this.lensSpring?.set(idx, true);
      return;
    }
    this.moveTabLens(idx);
  }

  private resolveIndexFromUrl(url: string): number {
    if (url.includes('/tabs/tab2')) return 1;
    if (url.includes('/tabs/tab3')) return 2;
    if (url.includes('/tabs/tab4') || url.includes('/tabs/profile/')) return 3;
    return 0;
  }

  private moveTabLens(nextIndex: number): void {
    this.activeTabIndex = nextIndex;
    this.ngZone.runOutsideAngular(() => {
      this.lensSpring?.set(nextIndex);
    });
  }

  t(text: LocalizedText): string {
    return text[this.language];
  }

  onCommunityTabClick(event: Event): void {
    if (!this.router) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.router.navigate(['/tabs/tab3'], { queryParams: {} });
  }

  onProfileTabClick(event: Event): void {
    if (!this.router) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.router.navigate(['/tabs/tab4'], { queryParams: {} });
  }

  tabAriaLabel(tab: TabKey): string {
    switch (tab) {
      case 'navigate':
        return this.t(this.copy.navigateTabAria);
      case 'community':
        return this.t(this.copy.communityTabAria);
      case 'profile':
        return this.t(this.copy.profileTabAria);
      default:
        return this.t(this.copy.exploreTabAria);
    }
  }
}
