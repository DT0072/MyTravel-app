import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { of, Subject } from 'rxjs';

import {
  AccessibilityPreferences,
  AccessibilityPreferencesService,
} from '../services/accessibility-preferences.service';
import { AppStateService } from '../services/app-state.service';
import {
  NavigationService,
  RecentLocation,
  RouteOption,
  ServiceStatus,
} from '../services/navigation.service';
import { Tab2Page } from './tab2.page';

describe('Tab2Page', () => {
  let component: Tab2Page;
  let fixture: ComponentFixture<Tab2Page>;
  let accessibilityPreferencesService: jasmine.SpyObj<AccessibilityPreferencesService>;
  let appStateService: jasmine.SpyObj<AppStateService>;
  let navigationService: jasmine.SpyObj<NavigationService>;
  let router: Router;

  const preferences: AccessibilityPreferences = {
    language: 'EN',
    textSize: 'Standard',
    settings: {
      contrast: true,
      motion: false,
      underline: true,
      reader: true,
      voice: false,
      wheelchair: true,
    },
  };

  function createRoute(mode: string): RouteOption {
    return {
      mode,
      detail: `${mode} route`,
      color: '#0754cc',
      depart: '10:00 AM',
      arrive: '10:30 AM',
      duration: '30 min',
      fare: 'RM2.00',
      walk: '220 m',
      transfers: 1,
      isAccessible: true,
      accessibilityNote: 'Accessible route',
      points: '+20',
    };
  }

  function createState(): ReturnType<AppStateService['getSnapshot']> {
    return {
      version: 2,
      ecoPoints: 0,
      activeJourney: null,
      journeyHistory: [],
      recentLocationValues: [],
      postReactions: {},
      contributions: [],
      communityTips: [],
      tipDraft: null,
      savedNoticeIds: [],
      completedVerificationIds: [],
      transactions: [],
    };
  }

  beforeEach(async () => {
    accessibilityPreferencesService = jasmine.createSpyObj<AccessibilityPreferencesService>(
      'AccessibilityPreferencesService',
      ['getPreferences', 'setLanguage'],
    );
    appStateService = jasmine.createSpyObj<AppStateService>('AppStateService', [
      'startJourney',
      'completeActiveJourney',
      'cancelActiveJourney',
      'getSnapshot',
      'recordRecentLocations',
      'removeRecentLocation',
    ]);
    navigationService = jasmine.createSpyObj<NavigationService>(
      'NavigationService',
      [
        'getModes',
        'getServiceStatuses',
        'getAllServiceStatuses',
        'getRecentLocations',
        'buildPlan',
        'swapLocations',
        'findLocationCoords',
        'getLocationSuggestions',
        'registerLocation',
        'searchMalaysiaPlacesRemote',
        'reverseGeocodeMalaysia',
      ],
    );

    accessibilityPreferencesService.getPreferences.and.returnValue(preferences);
    accessibilityPreferencesService.setLanguage.and.returnValue(preferences);
    navigationService.getModes.and.returnValue(['MRT', 'Bus']);
    navigationService.getServiceStatuses.and.returnValue(of<ServiceStatus[]>([]));
    navigationService.getAllServiceStatuses.and.returnValue([]);
    navigationService.getRecentLocations.and.returnValue(of<RecentLocation[]>([]));
    navigationService.getLocationSuggestions.and.returnValue([]);
    navigationService.searchMalaysiaPlacesRemote.and.resolveTo([]);
    navigationService.reverseGeocodeMalaysia.and.resolveTo({
      name: 'Bandar Sunway, Subang Jaya',
      subtitle: 'Current GPS Location',
      state: 'Selangor',
      lat: 3.0659,
      lng: 101.6085,
    });
    navigationService.findLocationCoords.and.returnValue({
      name: 'KL Sentral',
      subtitle: 'Transit Hub',
      state: 'Kuala Lumpur',
      lat: 3.1342,
      lng: 101.6861,
    });
    navigationService.buildPlan.and.returnValue(of<RouteOption[]>([createRoute('MRT')]));
    appStateService.getSnapshot.and.returnValue(createState());

    await TestBed.configureTestingModule({
      declarations: [Tab2Page],
      imports: [FormsModule, IonicModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: AccessibilityPreferencesService, useValue: accessibilityPreferencesService },
        { provide: AppStateService, useValue: appStateService },
        { provide: NavigationService, useValue: navigationService },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(Tab2Page);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
    expect(component.savedNoticeCount).toBe(0);
  });

  it('clears from and to location inputs cleanly', () => {
    component.from = 'Sunway Medical Centre';
    component.to = "Taylor's University Lakeside Campus";
    component.clearLocationInput('from');
    expect(component.from).toBe('');
    expect(component.activeInputField).toBe('from');
    component.clearLocationInput('to');
    expect(component.to).toBe('');
    expect(component.activeInputField).toBe('to');
  });

  it('refreshes saved notice count when the page re-enters', () => {
    appStateService.getSnapshot.and.returnValue({
      ...createState(),
      savedNoticeIds: ['notice-kelana-jaya-delay'],
    });

    component.ionViewWillEnter();

    expect(component.savedNoticeCount).toBe(1);
  });

  it('persists planned locations into recent locations after a valid search', () => {
    component.from = 'Batu Caves';
    component.to = 'KLCC';
    component.plannerDate = '2026-07-01';
    component.plannerTime = '09:15';

    component.findRoute();

    expect(appStateService.recordRecentLocations).toHaveBeenCalledWith(['Batu Caves', 'KLCC']);
    expect(component.view).toBe('results');
    expect(navigationService.getRecentLocations).toHaveBeenCalledWith('EN', []);
  });

  it('resets the navigation viewport and focuses the results heading after route search', fakeAsync(() => {
    const scrollToTop = jasmine.createSpy('scrollToTop').and.resolveTo();
    const focus = jasmine.createSpy('focus');

    (component as unknown as {
      navigationContent: { scrollToTop: jasmine.Spy };
      resultsHeadingRef: { nativeElement: { focus: jasmine.Spy } };
    }).navigationContent = { scrollToTop };
    (component as unknown as {
      resultsHeadingRef: { nativeElement: { focus: jasmine.Spy } };
    }).resultsHeadingRef = { nativeElement: { focus } };
    component.from = 'KL Sentral';
    component.to = 'Pasar Seni';
    component.plannerDate = '2026-07-01';
    component.plannerTime = '09:15';

    component.findRoute();
    tick();

    expect(scrollToTop).toHaveBeenCalledOnceWith(0);
    expect(focus).toHaveBeenCalledOnceWith({ preventScroll: true });
  }));

  it('shows state-aware departure and arrival summaries on the results card', () => {
    component.from = 'Batu Caves';
    component.to = 'KLCC';
    component.plannerDate = '2026-07-01';
    component.plannerTime = '09:15';

    component.findRoute();

    expect(component.journeyDepartureSummary()).toContain('1 Jul');
    expect(component.journeyDepartureSummary()).toContain('9:15');
    expect(component.journeyArrivalSummary()).toBe('10:30 AM · MRT');
  });

  it('uses the active transport context in the results summary text', () => {
    component.activeMode = 'Bus';
    component.routes = [createRoute('MRT')];

    expect(component.resultsSummaryModeLabel()).toBe('Bus');
    expect(component.journeyArrivalSummary()).toBe('10:30 AM · Bus');

    component.activeMode = 'Walk';
    component.routes = [createRoute('Bus')];

    expect(component.resultsSummaryModeLabel()).toBe('Walk');
    expect(component.journeyArrivalSummary()).toBe('10:30 AM · Walk');
  });

  it('falls back to a live loading summary while route options are still resolving', () => {
    const pendingRoutes$ = new Subject<RouteOption[]>();

    navigationService.buildPlan.and.returnValue(pendingRoutes$.asObservable());

    fixture = TestBed.createComponent(Tab2Page);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.journeyArrivalSummary()).toBe('Checking route options');
  });

  it('persists recent location removals', () => {
    component.recentLocations = [
      {
        label: 'KL Sentral',
        value: 'KL Sentral',
        description: 'Transit hub and airport rail link',
      },
    ];

    component.removeRecentLocation(component.recentLocations[0]);

    expect(appStateService.removeRecentLocation).toHaveBeenCalledWith('KL Sentral');
    expect(component.recentLocations).toEqual([]);
  });

  it('builds localized accessibility labels for recent-location removal and route details', () => {
    const location: RecentLocation = {
      label: 'KL Sentral',
      value: 'KL Sentral',
      description: 'Transit hub',
    };
    const route = createRoute('Bus');

    expect(component.removeRecentLocationAriaLabel(location)).toBe('Remove recent location: KL Sentral');
    expect(component.routeDetailsAriaLabel(route)).toBe('View details for Bus');
  });

  it('builds descriptive planner action labels for service-status and recent-location actions', () => {
    const location: RecentLocation = {
      label: 'KL Sentral',
      value: 'KL Sentral',
      description: 'Transit hub',
    };
    const status: ServiceStatus = {
      line: 'MRT Kajang',
      route: 'Kajang to Sungai Buloh',
      state: 'Normal',
      color: '#0754cc',
    };

    expect(component.serviceStatusOverviewAriaLabel()).toBe('Show all service updates');
    expect(component.serviceStatusAriaLabel(status)).toBe('Open service update: MRT Kajang. Kajang to Sungai Buloh. Normal.');
    expect(component.manageRecentLocationsAriaLabel()).toBe('Manage recent locations');
    expect(component.recentLocationAriaLabel(location)).toBe('Use recent location: KL Sentral. Transit hub.');

    component.manageRecentLocations();

    expect(component.manageRecentLocationsAriaLabel()).toBe('Finish managing recent locations');
  });

  it('localizes Tab 2 accessibility labels in Bahasa Melayu', () => {
    accessibilityPreferencesService.setLanguage.and.returnValue({
      ...preferences,
      language: 'BM',
    });

    component.updateLanguage('BM');

    const location: RecentLocation = {
      label: 'KL Sentral',
      value: 'KL Sentral',
      description: 'Hab transit',
    };
    const route = createRoute('Bus');

    expect(component.removeRecentLocationAriaLabel(location)).toBe('Buang lokasi terkini: KL Sentral');
    expect(component.routeDetailsAriaLabel(route)).toBe('Lihat butiran untuk Bas');
    expect(component.serviceStatusOverviewAriaLabel()).toBe('Tunjukkan semua kemas kini perkhidmatan');
    expect(component.serviceStatusAriaLabel({
      line: 'MRT Kajang',
      route: 'Kajang ke Sungai Buloh',
      state: 'Normal',
      color: '#0754cc',
    })).toBe('Buka kemas kini perkhidmatan: MRT Kajang. Kajang ke Sungai Buloh. Normal.');
    expect(component.manageRecentLocationsAriaLabel()).toBe('Urus lokasi terkini');
    expect(component.recentLocationAriaLabel(location)).toBe('Guna lokasi terkini: KL Sentral. Hab transit.');
  });

  it('renders descriptive aria labels for planner service and recent-location controls', () => {
    component.serviceStatuses = [
      {
        line: 'MRT Kajang',
        route: 'Kajang to Sungai Buloh',
        state: 'Normal',
        color: '#0754cc',
      },
    ];
    component.recentLocations = [
      {
        label: 'KL Sentral',
        value: 'KL Sentral',
        description: 'Transit hub and airport rail link',
      },
    ];
    fixture.detectChanges();

    const viewAllButton = fixture.nativeElement.querySelector('.service-card .section-title button') as HTMLButtonElement;
    const serviceRow = fixture.nativeElement.querySelector('.service-row') as HTMLButtonElement;
    const manageButton = fixture.nativeElement.querySelector('.recent-card .section-title button') as HTMLButtonElement;
    const recentButton = fixture.nativeElement.querySelector('.recent-row > button:first-child') as HTMLButtonElement;

    expect(viewAllButton.getAttribute('aria-label')).toBe('Show all service updates');
    expect(serviceRow.getAttribute('aria-label')).toBe('Open service update: MRT Kajang. Kajang to Sungai Buloh. Normal.');
    expect(manageButton.getAttribute('aria-label')).toBe('Manage recent locations');
    expect(recentButton.getAttribute('aria-label')).toBe('Use recent location: KL Sentral. Transit hub and airport rail link.');

    manageButton.click();
    fixture.detectChanges();

    expect(manageButton.getAttribute('aria-label')).toBe('Finish managing recent locations');
  });

  it('renders context-aware aria labels for primary route actions', () => {
    fixture.detectChanges();

    const findRouteButton = fixture.nativeElement.querySelector('.find-route') as HTMLButtonElement;

    expect(findRouteButton.getAttribute('aria-label')).toBe('Find route. Enter origin and destination first.');

    component.from = 'KL Sentral';
    component.to = 'Pasar Seni';
    fixture.detectChanges();

    expect(findRouteButton.getAttribute('aria-label')).toBe('Find route from KL Sentral to Pasar Seni');

    component.view = 'results';
    component.selectedRoute = createRoute('MRT');
    fixture.detectChanges();

    const startJourneyButton = fixture.nativeElement.querySelector('.route-sheet .mt-primary') as HTMLButtonElement;
    const chooseAnotherRouteButton = fixture.nativeElement.querySelector('.route-sheet .route-cancel') as HTMLButtonElement;

    expect(startJourneyButton.getAttribute('aria-label')).toBe('Start this journey by MRT to Pasar Seni');
    expect(chooseAnotherRouteButton.getAttribute('aria-label')).toBe('Close route details and choose another route');
  });

  it('keeps the primary route CTA inside the planner card for floating-tabbar clearance', () => {
    fixture.detectChanges();

    const plannerCard = fixture.nativeElement.querySelector('.planner-card') as HTMLElement;
    const findRouteButton = fixture.nativeElement.querySelector('.find-route') as HTMLButtonElement;

    expect(plannerCard.contains(findRouteButton)).toBeTrue();
  });

  it('marks the screen when navigation results are active for responsive layout rules', () => {
    const navScreen = fixture.nativeElement.querySelector('.nav-screen') as HTMLElement;

    expect(navScreen.classList.contains('results-active')).toBeFalse();

    component.view = 'results';
    fixture.detectChanges();

    expect(navScreen.classList.contains('results-active')).toBeTrue();
  });

  it('makes the navigation screen scroll-safe above the floating tabbar', () => {
    fixture.detectChanges();

    const navScreen = fixture.nativeElement.querySelector('.nav-screen') as HTMLElement;
    const styles = getComputedStyle(navScreen);

    expect(navScreen.classList.contains('mt-tabbar-scroll-screen')).toBeTrue();
    expect(styles.overflowY).toBe('auto');
    expect(styles.overscrollBehaviorY).toBe('contain');
    expect(parseFloat(styles.paddingBottom)).toBeGreaterThanOrEqual(170);
  });

  it('renders localized route mode labels in results, dialogs, and journey feedback', () => {
    accessibilityPreferencesService.setLanguage.and.returnValue({
      ...preferences,
      language: 'BM',
    });

    component.updateLanguage('BM');
    component.view = 'results';
    component.from = 'KL Sentral';
    component.to = 'Pasar Seni';
    component.routes = [createRoute('Bus')];
    component.selectedRoute = createRoute('Bus');
    fixture.detectChanges();

    const routeMode = fixture.nativeElement.querySelector('.route-name b') as HTMLElement;
    const routeDialogTitle = fixture.nativeElement.querySelector('.route-sheet h2') as HTMLElement;

    expect(routeMode.textContent?.trim()).toBe('Bas');
    expect(routeDialogTitle.textContent?.trim()).toBe('Bas');
    expect(component.routeDialogAriaLabel()).toBe('Bas butiran laluan');

    appStateService.startJourney.and.returnValue({
      id: 'journey-1',
      from: 'KL Sentral',
      to: 'Pasar Seni',
      mode: 'Bus',
      detail: 'Bus route',
      depart: '10:00 AM',
      arrive: '10:30 AM',
      duration: '30 min',
      fare: 'RM2.00',
      walk: '220 m',
      isAccessible: true,
      travelDate: '2026-07-01',
      travelTime: '09:15',
      startedAt: '2026-07-01T09:15:00.000Z',
      completedAt: null,
      points: 20,
    });

    component.startJourney();

    expect(component.toast).toBe('Bas perjalanan dimulakan');
  });

  it('renders transport-mode icons that match the selected route type', () => {
    expect(component.modeIconName('MRT')).toBe('train-outline');
    expect(component.modeIconName('Bus')).toBe('bus-outline');
    expect(component.modeIconName('Walk')).toBe('walk-outline');
  });

  it('uses the active transport context for the results summary icon', () => {
    component.activeMode = 'Bus';
    expect(component.resultsSummaryIconName()).toBe('bus-outline');

    component.activeMode = 'Walk';
    component.routes = [createRoute('Walk')];
    expect(component.resultsSummaryIconName()).toBe('walk-outline');
  });

  it('shows the empty-state transport status message when no provider data exists', () => {
    component.serviceStatuses = [];

    component.openServiceStatus();

    expect(component.toast).toBe('Live transit service updates are currently syncing.');
  });

  it('omits pre-search transport mode picker and displays multi-modal search hint', () => {
    fixture.detectChanges();

    const modeRow = fixture.nativeElement.querySelector('.mode-row');
    const multimodalHint = fixture.nativeElement.querySelector('.multimodal-hint') as HTMLElement;

    expect(modeRow).toBeNull();
    expect(multimodalHint).toBeTruthy();
    expect(multimodalHint.textContent).toContain('Multi-modal search');
  });

  it('renders Image 1 leg breadcrumb pills and Image 2 vertical connected timeline with expandable stops', () => {
    const detailedRoute: RouteOption = {
      ...createRoute('LRT'),
      depart: '07:08 PM',
      arrive: '08:19 PM',
      duration: '1 hr 11 min',
      firstBoardingText: '07:28 PM from Sunmed',
      legs: [
        {
          type: 'walk',
          icon: 'walk-outline',
          badgeLabel: 'Walk',
          badgeColor: '#2563eb',
          fromName: 'Sunway University',
          toName: 'Sunmed',
          departTime: '07:08 PM',
          arriveTime: '07:20 PM',
          durationText: 'About 12 min',
          distanceText: '850 m',
          coords: [[3.0672, 101.6038], [3.065, 101.6095]],
        },
        {
          type: 'transit',
          icon: 'bus-outline',
          badgeLabel: 'BRT Sunway Line',
          badgeColor: '#115e59',
          headsign: 'From USJ 7 to Sunway-Setia Jaya',
          fromName: 'Sunmed',
          toName: 'Sunway-Setia Jaya',
          departTime: '07:28 PM',
          arriveTime: '07:34 PM',
          durationText: '6 min',
          stopCount: 3,
          intermediateStops: ['Sunway Lagoon', 'Mentari'],
          isAccessible: true,
          coords: [[3.065, 101.6095], [3.083, 101.611]],
        },
      ],
    };

    component.view = 'results';
    component.from = 'Sunway University';
    component.to = 'Mid Valley Megamall';
    component.routes = [detailedRoute, createRoute('MRT')];
    fixture.detectChanges();

    const linePill = fixture.nativeElement.querySelector('.leg-line-pill') as HTMLElement;
    expect(linePill).toBeTruthy();
    expect(linePill.textContent?.trim()).toBe('BRT Sunway Line');

    component.openRouteDetails(detailedRoute, 0);
    fixture.detectChanges();

    const timeline = fixture.nativeElement.querySelector('.transit-timeline') as HTMLElement;
    const stopItems = fixture.nativeElement.querySelectorAll('.intermediate-stops-list li');
    expect(timeline).toBeTruthy();
    expect(stopItems.length).toBe(2);
  });

  it('locks destination search while active navigation is in progress until exited', () => {
    component.activeJourney = {
      id: 'active-1',
      from: 'KL Sentral',
      to: 'KLCC',
      mode: 'LRT',
      detail: 'Kelana Jaya Line',
      depart: '09:00 AM',
      arrive: '09:14 AM',
      duration: '14 min',
      fare: 'RM2.40',
      walk: '180 m',
      isAccessible: true,
      travelDate: '2026-11-24',
      travelTime: '09:00',
      startedAt: '2026-11-24T09:00:00.000Z',
      completedAt: null,
      points: 20,
    };
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.active-nav-lock-banner')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.planner-card')).toBeNull();

    component.exitActiveNavigation();
    fixture.detectChanges();

    expect(appStateService.cancelActiveJourney).toHaveBeenCalled();
    expect(component.activeJourney).toBeNull();
    expect(fixture.nativeElement.querySelector('.planner-card')).toBeTruthy();
  });

  it('keeps navigation planner helper typography above the tiny-text readability floor', () => {
    component.serviceStatuses = [
      {
        line: 'MRT Kajang',
        route: 'Kajang to SBK13',
        state: 'Normal',
        color: '#0754cc',
      },
    ];
    component.recentLocations = [
      {
        label: 'KL Sentral',
        value: 'KL Sentral',
        description: 'Transit hub and airport rail link',
      },
    ];
    fixture.detectChanges();

    const plannerLabel = fixture.nativeElement.querySelector('.planner-card label') as HTMLElement;
    const plannerInput = fixture.nativeElement.querySelector('.planner-card label input') as HTMLElement;
    const swapButton = fixture.nativeElement.querySelector('.swap-button') as HTMLElement;
    const dateCaption = fixture.nativeElement.querySelector('.date-row label span') as HTMLElement;
    const dateInput = fixture.nativeElement.querySelector('.date-row label input') as HTMLElement;
    const sectionTitle = fixture.nativeElement.querySelector('.service-card .section-title b') as HTMLElement;
    const sectionAction = fixture.nativeElement.querySelector('.service-card .section-title button') as HTMLElement;
    const serviceLabel = fixture.nativeElement.querySelector('.service-row b') as HTMLElement;
    const serviceCopy = fixture.nativeElement.querySelector('.service-row small') as HTMLElement;
    const serviceRow = fixture.nativeElement.querySelector('.service-row') as HTMLElement;
    const recentLabel = fixture.nativeElement.querySelector('.recent-row b') as HTMLElement;
    const recentCopy = fixture.nativeElement.querySelector('.recent-row small') as HTMLElement;
    const recentAction = fixture.nativeElement.querySelector('.recent-row > button:first-child') as HTMLElement;

    expect(parseFloat(getComputedStyle(plannerLabel).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(plannerInput).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(plannerInput).minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(swapButton).width)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(swapButton).height)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(dateCaption).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(dateInput).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(dateInput).minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(sectionTitle).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(sectionAction).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(sectionAction).minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(serviceLabel).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(serviceCopy).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(serviceRow).minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(recentLabel).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(recentCopy).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(recentAction).minHeight)).toBeGreaterThanOrEqual(44);
  });

  it('keeps planner and result text containers shrinkable for compact layouts', () => {
    component.serviceStatuses = [
      {
        line: 'MRT Putrajaya',
        route: 'Sentul Timur to Putrajaya Sentral with accessibility support updates',
        state: 'Partial disruption',
        color: '#0754cc',
      },
    ];
    component.recentLocations = [
      {
        label: 'Terminal Bersepadu Selatan',
        value: 'Terminal Bersepadu Selatan',
        description: 'Interchange for coach, rail, and accessible onward connections',
      },
    ];
    fixture.detectChanges();

    const serviceContent = fixture.nativeElement.querySelector('.service-row > div') as HTMLElement;
    const serviceCopy = fixture.nativeElement.querySelector('.service-row small') as HTMLElement;
    const recentAction = fixture.nativeElement.querySelector('.recent-row > button:first-child') as HTMLElement;

    expect(getComputedStyle(serviceContent).minWidth).toBe('0px');
    expect(getComputedStyle(serviceCopy).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(recentAction).minWidth).toBe('0px');

    component.view = 'results';
    component.from = 'Terminal Bersepadu Selatan';
    component.to = 'Persiaran KLCC Convention Centre';
    component.routes = [
      {
        ...createRoute('MRT'),
        detail: 'Putrajaya Line via interchange for Bukit Bintang and KLCC accessible platforms',
      },
    ];
    fixture.detectChanges();

    const routeSummaryContent = fixture.nativeElement.querySelector('.route-summary > div') as HTMLElement;
    const routeSummaryCopy = fixture.nativeElement.querySelector('.route-summary small') as HTMLElement;
    const sortRow = fixture.nativeElement.querySelector('.sort-row') as HTMLElement;
    const routeNameContent = fixture.nativeElement.querySelector('.route-name > div') as HTMLElement;
    const routeMetaItem = fixture.nativeElement.querySelector('.route-meta > span') as HTMLElement;
    const routeMetaLabel = fixture.nativeElement.querySelector('.route-meta small') as HTMLElement;
    const infoNoteContent = fixture.nativeElement.querySelector('.info-note > span') as HTMLElement;

    expect(getComputedStyle(routeSummaryContent).minWidth).toBe('0px');
    expect(getComputedStyle(routeSummaryCopy).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(sortRow).flexWrap).toBe('wrap');
    expect(getComputedStyle(routeNameContent).minWidth).toBe('0px');
    expect(getComputedStyle(routeMetaItem).minWidth).toBe('0px');
    expect(getComputedStyle(routeMetaLabel).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(infoNoteContent).minWidth).toBe('0px');
  });

  it('renders accessible pressed states for route sort options', () => {
    component.view = 'results';
    fixture.detectChanges();

    const sortButtons = Array.from(
      fixture.nativeElement.querySelectorAll('.sort-row button'),
    ) as HTMLButtonElement[];

    expect(sortButtons[0].getAttribute('aria-pressed')).toBe('false');
    expect(sortButtons[0].getAttribute('aria-label')).toBe('Sort routes by Fastest');
    expect(sortButtons[2].getAttribute('aria-pressed')).toBe('true');

    component.selectSort('Fastest');
    fixture.detectChanges();

    expect(sortButtons[0].getAttribute('aria-pressed')).toBe('true');
    expect(sortButtons[2].getAttribute('aria-pressed')).toBe('false');
  });

  it('localizes transport mode and sort accessibility labels in Bahasa Melayu', () => {
    accessibilityPreferencesService.setLanguage.and.returnValue({
      ...preferences,
      language: 'BM',
    });

    component.updateLanguage('BM');

    expect(component.modeButtonAriaLabel('Bus')).toBe('Pilih mod pengangkutan Bas');
    expect(component.sortButtonAriaLabel('Less walking')).toBe('Susun laluan mengikut Kurang berjalan');
  });

  it('marks decorative Tab 2 icons as hidden from assistive technology', () => {
    component.view = 'planner';
    fixture.detectChanges();

    const swapIcon = fixture.nativeElement.querySelector('.swap-button ion-icon') as HTMLElement;
    const hintIcon = fixture.nativeElement.querySelector('.multimodal-hint ion-icon') as HTMLElement;
    const findRouteIcon = fixture.nativeElement.querySelector('.find-route ion-icon') as HTMLElement;

    expect(swapIcon.getAttribute('aria-hidden')).toBe('true');
    expect(hintIcon.getAttribute('aria-hidden')).toBe('true');
    expect(findRouteIcon.getAttribute('aria-hidden')).toBe('true');

    component.recentLocations = [
      {
        label: 'KL Sentral',
        value: 'KL Sentral',
        description: 'Transit hub',
      },
    ];
    component.managingRecentLocations = true;
    fixture.detectChanges();

    const recentRemoveIcon = fixture.nativeElement.querySelector('.recent-remove ion-icon') as HTMLElement;
    expect(recentRemoveIcon.getAttribute('aria-hidden')).toBe('true');

    component.view = 'results';
    component.routes = [createRoute('MRT')];
    component.from = 'KL Sentral';
    component.to = 'Pasar Seni';
    component.selectedRoute = createRoute('MRT');
    fixture.detectChanges();

    const routeDetailsIcon = fixture.nativeElement.querySelector('.route-meta button ion-icon') as HTMLElement;
    const closeSheetIcon = fixture.nativeElement.querySelector('.sheet-close ion-icon') as HTMLElement;

    expect(routeDetailsIcon.getAttribute('aria-hidden')).toBe('true');
    expect(closeSheetIcon.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the newest route results when earlier requests finish later', () => {
    const initialRoutes$ = new Subject<RouteOption[]>();
    const staleRoutes$ = new Subject<RouteOption[]>();
    const latestRoutes$ = new Subject<RouteOption[]>();

    navigationService.buildPlan.and.returnValues(
      initialRoutes$.asObservable(),
      staleRoutes$.asObservable(),
      latestRoutes$.asObservable(),
    );

    fixture = TestBed.createComponent(Tab2Page);
    component = fixture.componentInstance;
    fixture.detectChanges();

    component.selectMode('Bus');
    component.selectSort('Accessible');

    latestRoutes$.next([createRoute('Latest route')]);
    expect(component.routes).toEqual([createRoute('Latest route')]);
    expect(component.isLoadingRoutes).toBeFalse();

    staleRoutes$.next([createRoute('Stale route')]);
    initialRoutes$.next([createRoute('Initial route')]);

    expect(component.routes).toEqual([createRoute('Latest route')]);
  });

  it('stops pending route updates after the page is destroyed', () => {
    const pendingRoutes$ = new Subject<RouteOption[]>();

    navigationService.buildPlan.and.returnValue(pendingRoutes$.asObservable());

    fixture = TestBed.createComponent(Tab2Page);
    component = fixture.componentInstance;
    fixture.detectChanges();

    fixture.destroy();
    pendingRoutes$.next([createRoute('Late route')]);

    expect(component.routes).toEqual([]);
    expect(component.isLoadingRoutes).toBeTrue();
  });

  it('opens travel notices directly from the topbar notification action', () => {
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    component.openNotifications();

    expect(navigateSpy).toHaveBeenCalledWith(
      ['/tabs/tab3'],
      { queryParams: { view: 'notices' } },
    );
  });

  it('renders the route details sheet as an accessible dialog and closes it on escape', () => {
    component.view = 'results';
    component.selectedRoute = createRoute('MRT');
    fixture.detectChanges();

    const routeSheet = fixture.nativeElement.querySelector('.route-sheet') as HTMLElement;

    expect(routeSheet.getAttribute('role')).toBe('dialog');
    expect(routeSheet.getAttribute('aria-modal')).toBe('true');
    expect(routeSheet.getAttribute('tabindex')).toBe('-1');
    expect(routeSheet.getAttribute('aria-label')).toBe('MRT route details');

    routeSheet.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.selectedRoute).toBeNull();
  });

  it('keeps navigation result and route-detail helper typography above the tiny-text readability floor', () => {
    component.view = 'results';
    component.from = 'KL Sentral';
    component.to = 'Pasar Seni';
    component.isLoadingRoutes = true;
    fixture.detectChanges();

    const sortButton = fixture.nativeElement.querySelector('.sort-row button') as HTMLElement;
    const routeLoadingTitle = fixture.nativeElement.querySelector('.route-loading b') as HTMLElement;
    const routeLoadingCopy = fixture.nativeElement.querySelector('.route-loading small') as HTMLElement;
    const backButton = fixture.nativeElement.querySelector('.results-heading .mt-back') as HTMLElement;

    expect(parseFloat(getComputedStyle(backButton).width)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(backButton).height)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(sortButton).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(sortButton).minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(routeLoadingTitle).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(routeLoadingCopy).fontSize)).toBeGreaterThanOrEqual(10);

    component.isLoadingRoutes = false;
    component.routes = [createRoute('MRT')];
    component.selectedRoute = createRoute('MRT');
    fixture.detectChanges();

    const routeSummaryTitle = fixture.nativeElement.querySelector('.route-summary b') as HTMLElement;
    const routeSummaryCopy = fixture.nativeElement.querySelector('.route-summary small') as HTMLElement;
    const sheetKicker = fixture.nativeElement.querySelector('.sheet-kicker') as HTMLElement;
    const routeMetaLabel = fixture.nativeElement.querySelector('.route-meta small') as HTMLElement;
    const routeMetaValue = fixture.nativeElement.querySelector('.route-meta b') as HTMLElement;
    const routeMetaAction = fixture.nativeElement.querySelector('.route-meta button') as HTMLElement;
    const routeDetailMeta = fixture.nativeElement.querySelector('.route-detail-grid small') as HTMLElement;
    const routeDetailNoteTitle = fixture.nativeElement.querySelector('.route-detail-note b') as HTMLElement;
    const routeDetailNoteCopy = fixture.nativeElement.querySelector('.route-detail-note small') as HTMLElement;
    const closeSheetButton = fixture.nativeElement.querySelector('.sheet-close') as HTMLElement;

    expect(parseFloat(getComputedStyle(routeSummaryTitle).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(routeSummaryCopy).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(sheetKicker).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(routeMetaLabel).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(routeMetaValue).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(routeMetaAction).width)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(routeMetaAction).height)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(routeDetailMeta).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(routeDetailNoteTitle).fontSize)).toBeGreaterThanOrEqual(11);
    expect(parseFloat(getComputedStyle(routeDetailNoteCopy).fontSize)).toBeGreaterThanOrEqual(10);
    expect(parseFloat(getComputedStyle(closeSheetButton).width)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(closeSheetButton).height)).toBeGreaterThanOrEqual(44);
  });
});
