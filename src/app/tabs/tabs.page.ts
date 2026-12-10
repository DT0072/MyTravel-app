import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

import {
  AccessibilityPreferencesService,
  AppLanguage,
} from '../services/accessibility-preferences.service';
import { triggerGlassHaptic } from '../shared/utils/haptics';
import { createPillDisplacementDataUrl } from '../shared/utils/liquid-lens-map';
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

const TAB_ROUTES = ['/tabs/tab1', '/tabs/tab2', '/tabs/tab3', '/tabs/tab4'] as const;

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  standalone: false,
})
export class TabsPage implements AfterViewInit, OnDestroy {
  @ViewChild('tabBar', { read: ElementRef }) private tabBarRef?: ElementRef<HTMLElement>;
  @ViewChild('tabLens', { read: ElementRef }) private tabLensRef?: ElementRef<HTMLElement>;
  @ViewChild('lensFilter', { read: ElementRef }) private lensFilterRef?: ElementRef<SVGFilterElement>;
  @ViewChild('lensMapImg', { read: ElementRef }) private lensMapImgRef?: ElementRef<SVGFEImageElement>;

  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly router = inject(Router, { optional: true });
  private readonly ngZone = inject(NgZone);
  private readonly preferencesSubscription = new Subscription();
  private lensSpring: SpringController | null = null;
  private lensResizeObserver: ResizeObserver | null = null;
  private liftTimer: ReturnType<typeof setTimeout> | null = null;
  private dragPointerId: number | null = null;
  private downClientX = 0;
  private lastDragIndex = -1;
  private dragMoved = false;
  private hasInitializedTabs = false;
  private currentPos = 0;
  private lastFilterWidth = 0;
  private lastFilterHeight = 0;

  readonly copy = TABS_COPY;
  language: AppLanguage = 'EN';
  isHovered = false;
  isLensLifted = false;
  activeTabIndex = 0;

  private readonly onBarPointerDownBound = (event: PointerEvent) => this.handleBarPointerDown(event);
  private readonly onBarPointerMoveBound = (event: PointerEvent) => this.handleBarPointerMove(event);
  private readonly onBarPointerUpBound = (event: PointerEvent) => this.handleBarPointerUp(event);

  constructor() {
    this.language = this.accessibilityPreferencesService.getPreferences().language;
    this.activeTabIndex = this.resolveIndexFromUrl(this.router?.url ?? '');
    this.currentPos = this.activeTabIndex;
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
      this.syncLensFilterGeometry();

      const lensEl = this.tabLensRef?.nativeElement;
      if (lensEl && typeof ResizeObserver !== 'undefined') {
        this.lensResizeObserver = new ResizeObserver(() => this.syncLensFilterGeometry());
        this.lensResizeObserver.observe(lensEl);
      }

      this.lensSpring = createSpring(this.activeTabIndex, 360, 28, (pos, velocity) => {
        this.currentPos = pos;
        const el = this.tabLensRef?.nativeElement;
        if (!el) return;
        const liftScaleX = this.isLensLifted ? 1.15 : 1;
        const liftScaleY = this.isLensLifted ? 1.26 : 1;
        const stretch = 1 + Math.min(Math.abs(velocity) * 0.028, 0.18);
        const squash = 1 / Math.sqrt(stretch);
        el.style.transform = `translate3d(${(pos * 100).toFixed(3)}%, 0, 0) scale(${(liftScaleX * stretch).toFixed(4)}, ${(liftScaleY * squash).toFixed(4)})`;
        this.updateTabOpticalMagnification(pos);
      });
      this.lensSpring.set(this.activeTabIndex, true);

      const bar = this.tabBarRef?.nativeElement;
      if (bar) {
        bar.addEventListener('pointerdown', this.onBarPointerDownBound, { passive: true });
        bar.addEventListener('pointermove', this.onBarPointerMoveBound, { passive: true });
        bar.addEventListener('pointerup', this.onBarPointerUpBound, { passive: true });
        bar.addEventListener('pointercancel', this.onBarPointerUpBound, { passive: true });
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('pointerup', this.onBarPointerUpBound, { passive: true });
        window.addEventListener('pointercancel', this.onBarPointerUpBound, { passive: true });
      }
    });
  }

  ngOnDestroy(): void {
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
      this.liftTimer = null;
    }
    this.lensResizeObserver?.disconnect();
    this.lensResizeObserver = null;
    const bar = this.tabBarRef?.nativeElement;
    if (bar) {
      bar.removeEventListener('pointerdown', this.onBarPointerDownBound);
      bar.removeEventListener('pointermove', this.onBarPointerMoveBound);
      bar.removeEventListener('pointerup', this.onBarPointerUpBound);
      bar.removeEventListener('pointercancel', this.onBarPointerUpBound);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', this.onBarPointerUpBound);
      window.removeEventListener('pointercancel', this.onBarPointerUpBound);
    }
    this.lensSpring?.stop();
    this.preferencesSubscription.unsubscribe();
  }

  private syncLensFilterGeometry(): void {
    const lens = this.tabLensRef?.nativeElement;
    const filterEl = this.lensFilterRef?.nativeElement;
    const feImg = this.lensMapImgRef?.nativeElement;
    if (!filterEl || !feImg) return;
    const rect = lens?.getBoundingClientRect();
    const width = Math.max(64, Math.round(rect?.width || 102));
    const height = Math.max(40, Math.round(rect?.height || 54));
    if (width === this.lastFilterWidth && height === this.lastFilterHeight) return;
    this.lastFilterWidth = width;
    this.lastFilterHeight = height;

    const wStr = String(width);
    const hStr = String(height);
    filterEl.setAttribute('width', wStr);
    filterEl.setAttribute('height', hStr);
    feImg.setAttribute('width', wStr);
    feImg.setAttribute('height', hStr);

    const mapUrl = createPillDisplacementDataUrl(width, height);
    if (mapUrl) {
      feImg.setAttribute('href', mapUrl);
      feImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', mapUrl);
    }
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
    if (idx !== this.activeTabIndex) {
      this.triggerLensPulse();
    }
    this.moveTabLens(idx);
  }

  private isReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return true;
    return (
      document.documentElement.classList.contains('mt-reduce-motion')
      || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    );
  }

  private setLensLiftedState(lifted: boolean): void {
    if (this.isLensLifted === lifted) return;
    this.isLensLifted = lifted;
    const bar = this.tabBarRef?.nativeElement;
    const lens = this.tabLensRef?.nativeElement;
    bar?.classList.toggle('lens-lifted', lifted);
    lens?.classList.toggle('lifted', lifted);
    if (lens) {
      const liftScaleX = lifted ? 1.15 : 1;
      const liftScaleY = lifted ? 1.26 : 1;
      lens.style.transform = `translate3d(${(this.currentPos * 100).toFixed(3)}%, 0, 0) scale(${liftScaleX}, ${liftScaleY})`;
    }
    this.updateTabOpticalMagnification(this.currentPos);
  }

  private updateTabOpticalMagnification(pos: number): void {
    const bar = this.tabBarRef?.nativeElement;
    if (!bar) return;
    const buttons = bar.querySelectorAll('ion-tab-button');
    buttons.forEach((btn, idx) => {
      const el = btn as HTMLElement;
      if (!this.isLensLifted) {
        el.style.removeProperty('transform');
        return;
      }
      const dist = Math.abs(idx - pos);
      if (dist < 0.85) {
        const proximity = 1 - dist / 0.85;
        const mag = 1 + proximity * 0.14;
        el.style.transform = `scale(${mag.toFixed(3)})`;
      } else {
        el.style.removeProperty('transform');
      }
    });
  }

  private triggerLensPulse(): void {
    if (this.isReducedMotion()) return;
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
    }
    this.setLensLiftedState(true);
    this.liftTimer = setTimeout(() => {
      if (this.dragPointerId === null) {
        this.setLensLiftedState(false);
      }
      this.liftTimer = null;
    }, 300);
  }

  private pointerToTabFloat(event: PointerEvent): number {
    const bar = this.tabBarRef?.nativeElement;
    if (!bar) return this.activeTabIndex;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return this.activeTabIndex;
    const innerWidth = Math.max(1, rect.width - 12);
    const localX = Math.max(0, Math.min(innerWidth, event.clientX - rect.left - 6));
    const tabWidth = innerWidth / 4;
    return Math.max(0, Math.min(3, localX / tabWidth - 0.5));
  }

  private handleBarPointerDown(event: PointerEvent): void {
    if (this.isReducedMotion()) return;
    this.dragPointerId = event.pointerId;
    this.downClientX = event.clientX;
    this.dragMoved = false;
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
      this.liftTimer = null;
    }
    this.syncLensFilterGeometry();
    this.setLensLiftedState(true);
    const tappedIndex = Math.max(0, Math.min(3, Math.round(this.pointerToTabFloat(event))));
    this.lastDragIndex = tappedIndex;
    triggerGlassHaptic('light');
    this.lensSpring?.set(tappedIndex);
  }

  private handleBarPointerMove(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) return;
    if (!this.dragMoved && Math.abs(event.clientX - this.downClientX) < 6) {
      return;
    }
    this.dragMoved = true;
    const targetFloat = this.pointerToTabFloat(event);
    const hoveredIdx = Math.max(0, Math.min(3, Math.round(targetFloat)));
    if (hoveredIdx !== this.lastDragIndex) {
      this.lastDragIndex = hoveredIdx;
      triggerGlassHaptic('selection');
    }
    this.lensSpring?.set(targetFloat);
  }

  private handleBarPointerUp(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) return;
    const wasDragged = this.dragMoved;
    this.dragPointerId = null;
    this.dragMoved = false;
    const snappedIndex = Math.max(0, Math.min(3, Math.round(this.pointerToTabFloat(event))));
    if (wasDragged && snappedIndex !== this.activeTabIndex && this.router) {
      this.ngZone.run(() => {
        void this.router?.navigate([TAB_ROUTES[snappedIndex]], { queryParams: {} });
      });
    }
    this.moveTabLens(snappedIndex);
    if (this.liftTimer) {
      clearTimeout(this.liftTimer);
    }
    this.liftTimer = setTimeout(() => {
      this.setLensLiftedState(false);
      this.liftTimer = null;
    }, 240);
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
