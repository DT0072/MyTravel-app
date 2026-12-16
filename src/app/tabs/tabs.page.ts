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
  @ViewChild('tabBar', { read: ElementRef }) private tabBarRef?: ElementRef<HTMLElement>;
  @ViewChild('tabLens', { read: ElementRef }) private tabLensRef?: ElementRef<HTMLElement>;

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly router = inject(Router, { optional: true });
  private readonly ngZone = inject(NgZone);
  private readonly preferencesSubscription = new Subscription();
  private lensSpring: SpringController | null = null;
  private hasInitializedTabs = false;
  private boundScroller: HTMLElement | null = null;
  private scrollerBindRaf = 0;
  private scrollerBindRetries = 0;
  private lastScrollY = 0;
  private scrollAnchorY = 0;
  private scrollDirection: -1 | 0 | 1 = 0;
  private readonly onActiveScroll = () => {
    const el = this.boundScroller;
    if (!el) return;
    this.handleScrollMetrics(el.scrollTop, el.scrollHeight, el.clientHeight);
  };

  readonly copy = TABS_COPY;
  language: AppLanguage = 'EN';
  isHovered = false;
  isCompact = false;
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
            this.setCompact(false);
            this.scheduleScrollerBind();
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
      this.scheduleScrollerBind();
    });
  }

  ngOnDestroy(): void {
    this.detachScroller();
    if (this.scrollerBindRaf) {
      cancelAnimationFrame(this.scrollerBindRaf);
      this.scrollerBindRaf = 0;
    }
    this.lensSpring?.stop();
    this.preferencesSubscription.unsubscribe();
  }

  onTabsDidChange(event: { tab: string }): void {
    const idx = TAB_INDEX_MAP[event.tab];
    if (idx === undefined) return;
    this.setCompact(false);
    this.scheduleScrollerBind();
    if (!this.hasInitializedTabs) {
      this.hasInitializedTabs = true;
      this.activeTabIndex = idx;
      this.lensSpring?.set(idx, true);
      return;
    }
    this.moveTabLens(idx);
  }

  /** Compact the floating tab bar on downward scroll and expand on upward scroll or near top. */
  handleScrollMetrics(scrollTop: number, scrollHeight: number, clientHeight: number): void {
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    if (maxScroll < 80 || scrollTop <= 24) {
      this.setCompact(false);
      this.lastScrollY = Math.max(0, scrollTop);
      this.scrollAnchorY = this.lastScrollY;
      this.scrollDirection = 0;
      return;
    }
    // Ignore iOS bottom rubber-band bounce so the pill doesn't flicker at page end
    if (scrollTop >= maxScroll - 8) {
      this.lastScrollY = scrollTop;
      return;
    }
    const delta = scrollTop - this.lastScrollY;
    if (Math.abs(delta) < 1) return;
    const dir: -1 | 1 = delta > 0 ? 1 : -1;
    if (dir !== this.scrollDirection) {
      this.scrollDirection = dir;
      this.scrollAnchorY = this.lastScrollY;
    }
    this.lastScrollY = scrollTop;
    if (dir === 1 && !this.isCompact && scrollTop > 48 && scrollTop - this.scrollAnchorY >= 18) {
      this.setCompact(true);
    } else if (dir === -1 && this.isCompact && this.scrollAnchorY - scrollTop >= 14) {
      this.setCompact(false);
    }
  }

  private setCompact(next: boolean): void {
    if (this.isCompact === next) return;
    this.isCompact = next;
    this.tabBarRef?.nativeElement.classList.toggle('tab-bar-compact', next);
  }

  private detachScroller(): void {
    if (this.boundScroller) {
      this.boundScroller.removeEventListener('scroll', this.onActiveScroll);
      this.boundScroller = null;
    }
  }

  private scheduleScrollerBind(): void {
    if (typeof requestAnimationFrame === 'undefined') return;
    this.ngZone.runOutsideAngular(() => {
      if (this.scrollerBindRaf) {
        cancelAnimationFrame(this.scrollerBindRaf);
      }
      this.scrollerBindRetries = 0;
      const attempt = () => {
        this.scrollerBindRaf = 0;
        const host = this.hostRef.nativeElement;
        const content =
          host.querySelector<HTMLElement>('ion-router-outlet > .ion-page:not(.ion-page-hidden) ion-content')
          ?? host.querySelector<HTMLElement>('ion-content');
        const getScrollElement = (content as (HTMLElement & { getScrollElement?: () => Promise<HTMLElement> }) | null)
          ?.getScrollElement;
        if (typeof getScrollElement !== 'function') {
          if (this.scrollerBindRetries < 4) {
            this.scrollerBindRetries += 1;
            this.scrollerBindRaf = requestAnimationFrame(attempt);
          }
          return;
        }
        void getScrollElement.call(content).then((scroller) => {
          if (!scroller || scroller === this.boundScroller) return;
          this.detachScroller();
          this.boundScroller = scroller;
          this.lastScrollY = Math.max(0, scroller.scrollTop);
          this.scrollAnchorY = this.lastScrollY;
          this.scrollDirection = 0;
          scroller.addEventListener('scroll', this.onActiveScroll, { passive: true });
        });
      };
      this.scrollerBindRaf = requestAnimationFrame(attempt);
    });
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

  onExploreTabClick(event: Event): void {
    if (!this.router) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.router.navigate(['/tabs/tab1']);
  }

  onNavigateTabClick(event: Event): void {
    if (!this.router) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.router.navigate(['/tabs/tab2']);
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
