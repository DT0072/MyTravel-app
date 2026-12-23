import { Component, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { collection, getDocs } from 'firebase/firestore';
import { Subscription, skip } from 'rxjs';
import { AccessibilityPreferencesService, AppLanguage } from '../services/accessibility-preferences.service';
import { AppJourney, AppStateService } from '../services/app-state.service';
import { AuthService, UserProfile } from '../services/auth.service';
import { FirebaseService } from '../services/firebase.service';
import { PassportService } from '../services/passport.service';
import {
  DestinationCategory,
  TourismDataService,
  TourismDestination,
  TourismEvent,
  TourismNewsCategory,
  TourismNewsItem,
} from '../services/tourism-data.service';
import { triggerGlassHaptic } from '../shared/utils/haptics';
import { ManagedTimeouts } from '../shared/utils/managed-timeouts';
import {
  buildChallengeProgress,
  buildPassportSummary,
  buildTravelProgress,
} from '../shared/utils/travel-progress';
import {
  buildVerificationProgress,
  VerificationTaskDefinition,
} from '../shared/utils/verification-tasks';
import {
  getTransitBadgeTextColor,
  getTransitReadableTextColor,
  getTransportModeIconName,
  resolveRapidKlLineColor,
} from '../shared/utils/transport-mode-icon';
import { getTransportModeLabel } from '../shared/utils/transport-mode-label';

type LocalizedText = Record<AppLanguage, string>;

interface HomeEvent {
  id: string;
  rawDate?: string;
  dateLabel: string;
  fullDateLabel?: string;
  venue: string;
  state: string;
  transitHint: string;
  title: LocalizedText;
  description: LocalizedText;
  targetPath: string;
  destinationQuery?: string;
  eventType?: 'event' | 'webinar';
  categoryBadge?: LocalizedText;
  organizer?: string;
  officialUrl?: string;
  highlights?: LocalizedText[];
}

interface NicheExperienceCard {
  id: string;
  icon: string;
  category: DestinationCategory;
  title: LocalizedText;
  quote: LocalizedText;
}

interface CuratedRailTrailStop {
  name: string;
  transitTip: LocalizedText;
  duration: string;
}

interface CuratedRailTrail {
  id: string;
  state: string;
  badge: LocalizedText;
  title: LocalizedText;
  summary: LocalizedText;
  durationLabel: string;
  ecoPoints: number;
  image: string;
  transitPassHint: LocalizedText;
  stops: CuratedRailTrailStop[];
}

const HOME_COPY = {
  welcomeTitle: { EN: 'Welcome to MyTravel', BM: 'Selamat datang ke MyTravel' },
  profileProviderPending: { EN: 'Profile provider pending', BM: 'Penyedia profil belum disambungkan' },
  destination: { EN: 'Featured destination', BM: 'Destinasi pilihan' },
  ecoPoints: { EN: 'Eco-Points', BM: 'Mata Eko' },
  digitalPassport: { EN: 'Digital Passport', BM: 'Pasport Digital' },
  quickEvents: { EN: 'Events &\nActivities', BM: 'Acara &\nAktiviti' },
  quickExplore: { EN: 'Explore\nMalaysia', BM: 'Teroka\nMalaysia' },
  quickVerification: { EN: 'MyTravel\nVerification', BM: 'Pengesahan\nMyTravel' },
  quickNotices: { EN: 'Travel\nNotices', BM: 'Notis\nPerjalanan' },
  currentJourney: { EN: 'Your current journey', BM: 'Perjalanan semasa anda' },
  inTransit: { EN: 'In transit', BM: 'Sedang dalam perjalanan' },
  departs: { EN: 'Departs', BM: 'Berlepas' },
  arrives: { EN: 'Arrives', BM: 'Tiba' },
  completeJourney: { EN: 'Complete journey', BM: 'Selesaikan perjalanan' },
  planJourneyTitle: { EN: 'Plan your next journey', BM: 'Rancang perjalanan seterusnya' },
  readyWhenYouAre: { EN: 'Ready when you are', BM: 'Sedia apabila anda sedia' },
  planJourneyPrompt: {
    EN: 'Choose a route, departure time, and accessibility preference in Navigation.',
    BM: 'Pilih laluan, masa berlepas, dan pilihan kebolehcapaian dalam Navigasi.',
  },
  planJourneyAction: { EN: 'Plan a journey', BM: 'Rancang perjalanan' },
  featuredDestinationAlt: { EN: 'Featured destination scenic view', BM: 'Pemandangan indah destinasi pilihan' },
  wiraMascotAlt: { EN: 'Wira travel guide mascot', BM: 'Maskot panduan perjalanan Wira' },
  manjaMascotAlt: { EN: 'Manja travel companion mascot', BM: 'Maskot teman perjalanan Manja' },
  closeSheet: { EN: 'Close panel', BM: 'Tutup panel' },
  closeEventsSheet: { EN: 'Close events panel', BM: 'Tutup panel acara' },
  closeExploreSheet: { EN: 'Close Explore Malaysia panel', BM: 'Tutup panel Teroka Malaysia' },
  verificationCardTitle: { EN: 'MyTravel Verification', BM: 'Pengesahan MyTravel' },
  weeklyMission: { EN: 'Weekly Mission with Wira', BM: 'Misi Mingguan bersama Wira' },
  weeklyMissionAction: { EN: 'View\nmission', BM: 'Lihat\nmisi' },
  weeklyMissionPendingTitle: { EN: 'Rewards provider pending', BM: 'Penyedia ganjaran belum disambungkan' },
  weeklyMissionPendingAction: { EN: 'View\nstatus', BM: 'Lihat\nstatus' },
  verificationKicker: { EN: 'MYTRAVEL VERIFICATION', BM: 'PENGESAHAN MYTRAVEL' },
  noVerificationTitle: { EN: 'All nearby checkpoints verified', BM: 'Semua pusat semakan berdekatan disahkan' },
  noVerificationCopy: {
    EN: 'Thank you for keeping Malaysian transit and tourism information accurate. New checkpoints will appear as you explore.',
    BM: 'Terima kasih kerana mengekalkan ketepatan maklumat transit dan pelancongan Malaysia. Pusat semakan baharu akan muncul apabila anda meneroka.',
  },
  verificationCardEmptyBadge: { EN: 'Awaiting\nprovider', BM: 'Menunggu\npenyedia' },
  verificationAnswerGroupAria: { EN: 'Verification answer options', BM: 'Pilihan jawapan pengesahan' },
  verificationAnswerPrefix: { EN: 'Select verification answer', BM: 'Pilih jawapan pengesahan' },
  answerYes: { EN: 'Yes', BM: 'Ya' },
  answerNo: { EN: 'No', BM: 'Tidak' },
  verificationNoteLabel: { EN: 'Optional field note', BM: 'Nota lapangan (pilihan)' },
  verificationNotePlaceholder: {
    EN: 'e.g. Lift B working smoothly, clear signage',
    BM: 'cth. Lif B berfungsi baik, papan tanda jelas',
  },
  verificationReviewTitle: { EN: 'Wira is reviewing with you', BM: 'Wira sedang menyemak bersama anda' },
  verificationReviewCopy: { EN: 'Points awarded after verification', BM: 'Mata diberikan selepas pengesahan' },
  verificationSubmit: { EN: 'Submit verification', BM: 'Hantar pengesahan' },
  eventsKicker: { EN: 'EVENTS & ACTIVITIES', BM: 'ACARA & AKTIVITI' },
  eventsTitle: { EN: 'Events & Activities', BM: 'Acara & Aktiviti' },
  noEventsTitle: { EN: 'No events yet', BM: 'Belum ada acara' },
  eventsProviderPendingTitle: { EN: 'Events provider pending', BM: 'Penyedia acara belum disambungkan' },
  eventsProviderPendingCopy: {
    EN: 'Events will appear here when your Firestore events provider is connected.',
    BM: 'Acara akan dipaparkan di sini apabila penyedia acara Firestore anda disambungkan.',
  },
  noEventsAvailableCopy: {
    EN: 'Upcoming events will appear here as soon as organisers publish them.',
    BM: 'Acara akan datang akan dipaparkan di sini sebaik sahaja penganjur menerbitkannya.',
  },
  eventsQuickStatus: { EN: 'Soon', BM: 'Segera' },
  eventsQuickPendingTitle: { EN: 'Events provider pending', BM: 'Penyedia acara belum disambungkan' },
  eventsQuickPendingCopy: {
    EN: 'Events & Activities will unlock here when your Firestore events provider is connected.',
    BM: 'Acara & Aktiviti akan dibuka di sini apabila penyedia acara Firestore anda disambungkan.',
  },
  eventsQuickUnavailableAria: {
    EN: 'Events and Activities unavailable. Events provider pending.',
    BM: 'Acara dan Aktiviti tidak tersedia. Penyedia acara belum disambungkan.',
  },
  exploreKicker: { EN: 'EXPLORE MALAYSIA', BM: 'TEROKA MALAYSIA' },
  exploreTitle: { EN: 'Verified tourism destinations', BM: 'Destinasi pelancongan disahkan' },
  exploreFilterAll: { EN: 'All', BM: 'Semua' },
  exploreFilterHeritage: { EN: 'Heritage', BM: 'Warisan' },
  exploreFilterNature: { EN: 'Nature', BM: 'Alam' },
  exploreFilterFood: { EN: 'Food', BM: 'Makanan' },
  exploreFilterCulture: { EN: 'Culture', BM: 'Budaya' },
  planTransitRoute: { EN: 'Plan transit route', BM: 'Rancang laluan transit' },
  wheelchairFriendly: { EN: 'Step-free access', BM: 'Akses mesra kerusi roda' },
  savePlace: { EN: 'Save', BM: 'Simpan' },
  savedPlace: { EN: 'Saved', BM: 'Disimpan' },
  rsvpEvent: { EN: 'Save event', BM: 'Simpan acara' },
  rsvpedEvent: { EN: 'Saved', BM: 'Disimpan' },
  eventSavedToast: { EN: 'Event saved to your travel plans.', BM: 'Acara disimpan ke rancangan perjalanan anda.' },
  eventRemovedToast: { EN: 'Event removed from saved plans.', BM: 'Acara dibuang daripada rancangan disimpan.' },
  placeSavedToast: { EN: 'Destination saved to your bookmarks.', BM: 'Destinasi disimpan ke penanda buku anda.' },
  placeRemovedToast: { EN: 'Destination removed from bookmarks.', BM: 'Destinasi dibuang daripada penanda buku.' },
  noPassportProgressCopy: {
    EN: 'Passport stamps will appear here when your Firestore passport provider is connected.',
    BM: 'Cop pasport akan dipaparkan di sini apabila penyedia pasport Firestore anda disambungkan.',
  },
  noChallengeProgressCopy: {
    EN: 'Challenge progress will appear here when your Firestore rewards provider is connected.',
    BM: 'Kemajuan cabaran akan dipaparkan di sini apabila penyedia ganjaran Firestore anda disambungkan.',
  },
  notificationToast: { EN: 'Travel notices appear when available', BM: 'Notis perjalanan dipaparkan apabila tersedia' },
  verificationAwarded: { EN: 'Eco-Points earned. Thank you!', BM: 'Mata Eko diperoleh. Terima kasih!' },
  verificationDuplicate: { EN: 'You already completed this verification.', BM: 'Anda sudah menyelesaikan pengesahan ini.' },
  journeyCompleted: { EN: 'Journey completed.', BM: 'Perjalanan selesai.' },
  openNavigation: { EN: 'Open Navigation', BM: 'Buka Navigasi' },
  openProfile: { EN: 'Open Profile', BM: 'Buka Profil' },
  openCommunity: { EN: 'Open Community', BM: 'Buka Komuniti' },
  openVerificationPanel: { EN: 'Open MyTravel Verification panel', BM: 'Buka panel Pengesahan MyTravel' },
  openExplorePanel: { EN: 'Open Explore Malaysia destinations', BM: 'Buka destinasi Teroka Malaysia' },
  journeyRouteConnector: { EN: 'to', BM: 'ke' },
  activeJourneyKicker: { EN: 'LIVE JOURNEY TRACKER', BM: 'PENJEJAK PERJALANAN LANGSUNG' },
  activeJourneyDetailsCue: { EN: 'Tap for live steps ›', BM: 'Ketik untuk langkah langsung ›' },
  activeJourneyStepsTitle: { EN: 'Transit steps', BM: 'Langkah transit' },
  openInNavigation: { EN: 'Open in Navigation', BM: 'Buka dalam Navigasi' },
  openInGoogleMaps: { EN: 'Open directions in Google Maps', BM: 'Buka arah dalam Google Maps' },
  vm2026Tagline: {
    EN: 'Surreal Experiences · Visit Malaysia 2026–2027',
    BM: 'Pengalaman Luar Biasa · Tahun Melawat Malaysia 2026–2027',
  },
  nicheSectionTitle: { EN: 'Featured Niche Experiences', BM: 'Produk Pelancongan Khas' },
  nicheSectionAction: { EN: 'Explore all ›', BM: 'Teroka semua ›' },
  activitiesBannerTitle: { EN: 'Activities & Webinars', BM: 'Aktiviti & Webinar' },
  activitiesBannerCopy: {
    EN: 'Official Tourism Malaysia promotional programmes, forums, and virtual travel briefings.',
    BM: 'Program promosi rasmi Tourism Malaysia, forum, dan taklimat perjalanan maya.',
  },
  activitiesBannerAction: { EN: 'View schedule', BM: 'Lihat jadual' },
  eventsTabAll: { EN: 'All', BM: 'Semua' },
  eventsTabProgrammes: { EN: 'Promotional Programmes', BM: 'Program Promosi' },
  eventsTabWebinars: { EN: 'Activities & Webinars', BM: 'Aktiviti & Webinar' },
  eventsSearchPlaceholder: { EN: 'Search events, webinars, venues...', BM: 'Cari acara, webinar, lokasi...' },
  exploreSearchPlaceholder: { EN: 'Search attractions, cities, states...', BM: 'Cari tarikan, bandar, negeri...' },
  backToEvents: { EN: 'Back to events', BM: 'Kembali ke acara' },
  backToDestinations: { EN: 'Back to destinations', BM: 'Kembali ke destinasi' },
  eventOrganizerLabel: { EN: 'Organiser', BM: 'Penganjur' },
  eventDateLabel: { EN: 'Date', BM: 'Tarikh' },
  eventVenueLabel: { EN: 'Venue', BM: 'Lokasi' },
  eventTransitLabel: { EN: 'Transit & access', BM: 'Transit & akses' },
  webinarSessionLabel: { EN: 'Online session info', BM: 'Maklumat sesi dalam talian' },
  eventHighlightsTitle: { EN: 'Programme highlights', BM: 'Sorotan program' },
  rsvpWebinarAction: { EN: 'Save webinar reminder', BM: 'Simpan peringatan webinar' },
  rsvpedWebinarAction: { EN: 'Reminder saved', BM: 'Peringatan disimpan' },
  visitOfficialPortal: { EN: 'Official Tourism Malaysia page', BM: 'Laman rasmi Tourism Malaysia' },
  planDestinationVisit: { EN: 'Plan trip to', BM: 'Rancang lawatan ke' },
  openVenueMaps: { EN: 'Open in Google Maps', BM: 'Buka dalam Google Maps' },
  shareAction: { EN: 'Share', BM: 'Kongsi' },
  sharedToast: { EN: 'Details copied to clipboard.', BM: 'Butiran disalin ke papan keratan.' },
  noSearchResultsTitle: { EN: 'No matching results', BM: 'Tiada hasil yang sepadan' },
  noSearchResultsCopy: { EN: 'Try another keyword or clear your active filters.', BM: 'Cuba kata kunci lain atau kosongkan penapis aktif anda.' },
  clearFiltersAction: { EN: 'Clear filters', BM: 'Kosongkan penapis' },
  openHoursLabel: { EN: 'Opening hours', BM: 'Waktu operasi' },
  nearestHubLabel: { EN: 'Nearest transit hub', BM: 'Hab transit terdekat' },
  transitLineLabel: { EN: 'Public transport', BM: 'Pengangkutan awam' },
  accessibilityLabel: { EN: 'Accessibility', BM: 'Kebolehcapaian' },
  stepFreeVerified: { EN: 'Step-free route available', BM: 'Laluan bebas tangga tersedia' },
  standardTerrain: { EN: 'Check local terrain on arrival', BM: 'Semak rupa bumi setempat apabila tiba' },
  viewChallengesAction: { EN: 'View challenges', BM: 'Lihat cabaran' },
  viewCommunityAction: { EN: 'Open community meetup', BM: 'Buka perjumpaan komuniti' },
  spotlightKicker: { EN: 'TOURISM MALAYSIA · ALL 13 STATES & 3 FTs', BM: 'TOURISM MALAYSIA · 13 NEGERI & 3 WILAYAH' },
  spotlightTitle: { EN: 'Discover Malaysia by State', BM: 'Terokai Malaysia Mengikut Negeri' },
  spotlightViewAll: { EN: 'Browse all ›', BM: 'Lihat semua ›' },
  allStatesChip: { EN: 'All states', BM: 'Semua negeri' },
  storyBadge: { EN: 'Background story', BM: 'Kisah warisan' },
  backgroundStoryTitle: { EN: 'Background & heritage story', BM: 'Latar belakang & kisah warisan' },
  listenStory: { EN: 'Listen', BM: 'Dengar' },
  stopAudio: { EN: 'Stop audio', BM: 'Henti audio' },
  audioUnavailableToast: { EN: 'Audio playback is not supported on this browser.', BM: 'Main balik audio tidak disokong pada pelayar ini.' },
  newsMonthAll: { EN: 'All months', BM: 'Semua bulan' },
  highlightsTitle: { EN: 'Highlights & tips', BM: 'Sorotan & tip pelawat' },
  ticketInfoLabel: { EN: 'Admission & tickets', BM: 'Tiket & kemasukan' },
  bestTimeLabel: { EN: 'Best time to visit', BM: 'Masa terbaik melawat' },
  upcomingEventsKicker: { EN: 'VISIT MALAYSIA 2026 CALENDAR', BM: 'KALENDAR TAHUN MELAWAT MALAYSIA 2026' },
  upcomingEventsTitle: { EN: 'Upcoming events & festivals', BM: 'Acara & festival akan datang' },
  upcomingEventsAction: { EN: 'Full calendar ›', BM: 'Kalendar penuh ›' },
  newsSectionKicker: { EN: 'TOURISM MALAYSIA · WHAT’S NEW', BM: 'TOURISM MALAYSIA · TERKINI' },
  newsSectionTitle: { EN: 'News & Media releases', BM: 'Berita & Siaran Media' },
  newsSectionAction: { EN: 'All news ›', BM: 'Semua berita ›' },
  newsSheetKicker: { EN: 'NEWS & MEDIA', BM: 'BERITA & MEDIA' },
  newsSheetTitle: { EN: 'Tourism Malaysia News & Media', BM: 'Berita & Media Tourism Malaysia' },
  closeNewsSheet: { EN: 'Close News & Media panel', BM: 'Tutup panel Berita & Media' },
  newsTabAll: { EN: 'All', BM: 'Semua' },
  newsTabMedia: { EN: 'Media Releases', BM: 'Siaran Media' },
  newsTabTrade: { EN: 'Trade Friends', BM: 'Rakan Industri' },
  newsTabPublications: { EN: 'Publications', BM: 'Penerbitan' },
  newsSearchPlaceholder: { EN: 'Search press releases, states, topics...', BM: 'Cari siaran media, negeri, topik...' },
  backToNews: { EN: 'Back to news', BM: 'Kembali ke berita' },
  readArticle: { EN: 'Read more ›', BM: 'Baca lanjut ›' },
  exploreStateBtn: { EN: 'Explore places in', BM: 'Teroka destinasi di' },
  readOnOfficialSite: { EN: 'Read on Tourism Malaysia', BM: 'Baca di Tourism Malaysia' },
  trailsKicker: { EN: 'CAR-FREE MALAYSIA ITINERARIES', BM: 'ITINERARI MALAYSIA BEBAS KERETA' },
  trailsTitle: { EN: 'Curated Day-Trip Rail Trails', BM: 'Jejak Rel & Warisan Sehari' },
  trailsAction: { EN: 'Plan custom ›', BM: 'Rancang sendiri ›' },
  trailSheetKicker: { EN: 'CURATED TRANSIT TRAIL', BM: 'JEJAK TRANSIT PILIHAN' },
  closeTrailSheet: { EN: 'Close curated trail panel', BM: 'Tutup panel jejak pilihan' },
  trailStopsTitle: { EN: 'Stop-by-stop itinerary', BM: 'Itinerari hentian demi hentian' },
  trailStartFirstStop: { EN: 'Start Stop 1 in Navigation', BM: 'Mulakan Hentian 1 dalam Navigasi' },
  trailTransitPassLabel: { EN: 'Recommended transit pass', BM: 'Pas transit disyorkan' },
  galleryCarouselAria: { EN: 'Destination photo gallery', BM: 'Galeri foto destinasi' },
  galleryPrevSlide: { EN: 'Previous photo', BM: 'Foto sebelumnya' },
  galleryNextSlide: { EN: 'Next photo', BM: 'Foto seterusnya' },
  galleryChoosePhoto: { EN: 'Choose a photo', BM: 'Pilih foto' },
  galleryPhotoOf: { EN: 'Photo {n} of {total}', BM: 'Foto {n} daripada {total}' },
  passportCheckInBtn: { EN: 'Collect {state} stamp (+50 pts)', BM: 'Kumpul cop {state} (+50 mata)' },
  passportCollectedBtn: { EN: '{state} stamp collected ✓', BM: 'Cop {state} dikumpul ✓' },
  passportSignInPrompt: { EN: 'Sign in to collect your Digital Passport state stamps.', BM: 'Log masuk untuk mengumpul cop negeri Pasport Digital anda.' },
  passportUnlockedToast: { EN: '{state} Digital Passport stamp unlocked! +50 Eco-Points.', BM: 'Cop Pasport Digital {state} dibuka! +50 Mata Eko.' },
} as const;

@Component({
  selector: 'app-tab1',
  templateUrl: 'tab1.page.html',
  styleUrls: ['tab1.page.scss'],
  standalone: false,
})
export class Tab1Page implements OnDestroy {
  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly appStateService = inject(AppStateService);
  private readonly authService = inject(AuthService);
  private readonly passportService = inject(PassportService);
  private readonly tourismDataService = inject(TourismDataService);
  private readonly fb = inject(FirebaseService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authSubscription = new Subscription();
  private readonly uiTimeouts = new ManagedTimeouts();
  private heroCarouselTimer: ReturnType<typeof setInterval> | null = null;
  @ViewChild('verificationSheet') private verificationSheetRef?: ElementRef<HTMLElement>;
  @ViewChild('eventsSheet') private eventsSheetRef?: ElementRef<HTMLElement>;
  @ViewChild('exploreSheet') private exploreSheetRef?: ElementRef<HTMLElement>;
  @ViewChild('journeySheet') private journeySheetRef?: ElementRef<HTMLElement>;
  @ViewChild('newsSheet') private newsSheetRef?: ElementRef<HTMLElement>;
  @ViewChild('trailSheet') private trailSheetRef?: ElementRef<HTMLElement>;
  readonly copy = HOME_COPY;
  currentUser: UserProfile | null = this.authService.currentUser;

  get isAuthenticated(): boolean {
    return this.authService.isAuthenticated;
  }

  language: AppLanguage = 'EN';
  activeSheet: 'verification' | 'events' | 'explore' | 'journey' | 'news' | 'trail' | null = null;
  toast = '';
  verificationAnswer: 'yes' | 'no' | null = null;
  verificationNote = '';
  ecoPoints = 0;
  savedNoticeCount = 0;
  savedDestinationIds: string[] = [];
  savedEventIds: string[] = [];
  activeJourney: AppJourney | null = null;
  events: HomeEvent[] = [];
  eventsProviderConnected = false;
  verificationTask: VerificationTaskDefinition | null = null;
  passportCollectedCount = 0;
  passportTotalCount = 0;
  challengeCompletedSteps = 0;
  challengeTotalSteps = 0;
  verificationCompletedCount = 0;
  verificationTotalCount = 0;

  heroDestinations: TourismDestination[] = [];
  allDestinations: TourismDestination[] = [];
  tourismNews: TourismNewsItem[] = [];
  heroSlideIndex = 0;
  heroCarouselPaused = false;
  spotlightState = 'Penang';
  exploreStateFilter = 'All';
  exploreCategory: 'all' | DestinationCategory = 'all';
  exploreSearchQuery = '';
  eventsFilterTab: 'all' | 'events' | 'webinars' = 'all';
  eventsSearchQuery = '';
  newsFilterTab: 'all' | TourismNewsCategory = 'all';
  newsMonthFilter: 'all' | number = 'all';
  newsSearchQuery = '';
  selectedEvent: HomeEvent | null = null;
  selectedDestination: TourismDestination | null = null;
  gallerySlideIndex = 0;
  galleryStatusAnnouncement = '';
  private galleryScrollRaf = 0;
  selectedNews: TourismNewsItem | null = null;
  selectedTrail: CuratedRailTrail | null = null;
  isSpeakingStory = false;
  wiraBurstActive = false;
  wiraSpeechVisible = false;
  wiraSpeechIndex = 0;

  readonly newsMonths: Array<{ value: number; label: string }> = [
    { value: 11, label: 'NOV' },
    { value: 10, label: 'OCT' },
    { value: 9, label: 'SEP' },
  ];

  readonly spotlightStates: string[] = [
    'Penang',
    'Selangor',
    'Melaka',
    'Kuala Lumpur',
    'Perak',
    'Sabah',
    'Sarawak',
    'Johor',
    'All',
  ];
  readonly exploreStates: string[] = [
    'All',
    'Penang',
    'Selangor',
    'Melaka',
    'Kuala Lumpur',
    'Perak',
    'Sabah',
    'Sarawak',
    'Johor',
    'Kedah',
    'Pahang',
    'Terengganu',
    'Kelantan',
    'Negeri Sembilan',
    'Putrajaya',
    'Perlis',
    'Labuan',
  ];

  curatedTrails: CuratedRailTrail[] = [
    {
      id: 'trail-penang-unesco',
      state: 'Penang',
      badge: { EN: 'Penang · 5 Stops', BM: 'Pulau Pinang · 5 Hentian' },
      title: { EN: 'George Town UNESCO & Penang Hill Car-Free Day', BM: 'Sehari Bebas Kereta UNESCO George Town & Bukit Bendera' },
      summary: {
        EN: 'Walk the historic waterfront jetties, Street of Harmony, and Armenian Street murals before riding Rapid Penang Bus 204 up to Penang Hill.',
        BM: 'Susuri jeti kaum bersejarah, Jalan Harmoni dan mural Lebuh Armenian sebelum menaiki Bas Rapid Penang 204 ke Bukit Bendera.',
      },
      durationLabel: '~6.5 hrs',
      ecoPoints: 60,
      image: 'assets/mytravel/george-town.png',
      transitPassHint: { EN: 'Free Rapid Penang CAT Shuttle + Rapid Penang Bus 204', BM: 'Bas Percuma Rapid Penang CAT + Bas Rapid Penang 204' },
      stops: [
        { name: 'Clan Jetties of Penang (Chew Jetty)', transitTip: { EN: '5 min walk from Penang Ferry & Weld Quay Terminal', BM: '5 minit berjalan kaki dari Feri Pulau Pinang & Pengkalan Weld' }, duration: '45 min' },
        { name: 'Armenian Street & George Town Street Art Trail', transitTip: { EN: '4 min level walk past heritage shophouses', BM: '4 minit berjalan kaki rata melalui rumah kedai warisan' }, duration: '60 min' },
        { name: 'Leong San Tong Khoo Kongsi', transitTip: { EN: '2 min walk into Cannon Square courtyard', BM: '2 minit berjalan kaki ke halaman Cannon Square' }, duration: '45 min' },
        { name: 'Kapitan Keling Mosque & Street of Harmony', transitTip: { EN: '5 min walk via Lebuh Pitt', BM: '5 minit berjalan kaki melalui Lebuh Pitt' }, duration: '45 min' },
        { name: 'Penang Hill & The Habitat Rainforest', transitTip: { EN: 'Rapid Penang Bus 204 from KOMTAR → Funicular Railway', BM: 'Bas Rapid Penang 204 dari KOMTAR → Kereta Api Funikular' }, duration: '2.5 hrs' },
      ],
    },
    {
      id: 'trail-selangor-rail-nature',
      state: 'Selangor',
      badge: { EN: 'Selangor · 4 Stops', BM: 'Selangor · 4 Hentian' },
      title: { EN: 'Selangor Rail-to-Nature & Royal Heritage Loop', BM: 'Jejak Rel-ke-Alam & Warisan Diraja Selangor' },
      summary: {
        EN: 'Ride KTM Komuter and MRT Putrajaya Line from Batu Caves limestone shrines to FRIM UNESCO Rainforest, Shah Alam Blue Mosque, and Royal Klang.',
        BM: 'Naiki KTM Komuter dan MRT Laluan Putrajaya dari gua batu kapur Batu Caves ke Hutan FRIM UNESCO, Masjid Biru Shah Alam dan Bandar Diraja Klang.',
      },
      durationLabel: '~7 hrs',
      ecoPoints: 80,
      image: 'assets/Thean-ho-temple.png',
      transitPassHint: { EN: 'MyCity Pass (LRT/MRT/BRT) + KTM Komuter Klang Valley', BM: 'Pas MyCity (LRT/MRT/BRT) + KTM Komuter Lembah Klang' },
      stops: [
        { name: 'Batu Caves & Lord Murugan Temple', transitTip: { EN: 'Direct KTM Komuter from KL Sentral to KTM Batu Caves', BM: 'KTM Komuter terus dari KL Sentral ke KTM Batu Caves' }, duration: '90 min' },
        { name: 'FRIM Forest Skywalk & Botanical Park (Kepong)', transitTip: { EN: 'MRT Putrajaya Line (Metro Prima) + Feeder Bus T113', BM: 'MRT Laluan Putrajaya (Metro Prima) + Bas Pengantara T113' }, duration: '2 hrs' },
        { name: 'Sultan Salahuddin Abdul Aziz Shah Mosque (Blue Mosque)', transitTip: { EN: 'Rapid KL 750 / Smart Selangor SA01 to Shah Alam', BM: 'Rapid KL 750 / Bas Smart Selangor SA01 ke Shah Alam' }, duration: '75 min' },
        { name: 'Royal Town of Klang Heritage Walk & Little India', transitTip: { EN: 'KTM Komuter Port Klang Line straight to KTM Klang', BM: 'KTM Komuter Laluan Pelabuhan Klang terus ke KTM Klang' }, duration: '2 hrs' },
      ],
    },
    {
      id: 'trail-melaka-heritage-river',
      state: 'Melaka',
      badge: { EN: 'Melaka · 5 Stops', BM: 'Melaka · 5 Hentian' },
      title: { EN: 'Melaka 500-Year UNESCO River & Sunset Walk', BM: 'Jejak Warisan 500 Tahun Sungai & Senja Melaka' },
      summary: {
        EN: 'Explore Dutch Square, Portuguese A Famosa, Peranakan mansions on Heeren Street, and finish with an illuminated Melaka River Cruise & Straits Mosque sunset.',
        BM: 'Terokai Dataran Belanda, Kota A Famosa, rumah Peranakan Jalan Heeren dan akhiri dengan Pelayaran Sungai Melaka serta senja Masjid Selat.',
      },
      durationLabel: '~5.5 hrs',
      ecoPoints: 60,
      image: 'assets/mytravel/melaka.png',
      transitPassHint: { EN: 'Panorama Melaka Bus 17 from Melaka Sentral + Level Heritage Walk', BM: 'Bas Panorama Melaka 17 dari Melaka Sentral + Laluan Jalan Kaki Rata' },
      stops: [
        { name: 'Christ Church & The Stadthuys Ethnography Museum', transitTip: { EN: 'Panorama Melaka Bus 17 direct to Red Square', BM: 'Bas Panorama Melaka 17 terus ke Dataran Merah' }, duration: '45 min' },
        { name: "A Famosa Fortress & St. Paul's Hill", transitTip: { EN: '4 min walk uphill behind Stadthuys', BM: '4 minit berjalan kaki di belakang Stadthuys' }, duration: '50 min' },
        { name: 'Baba & Nyonya Heritage Museum', transitTip: { EN: 'Cross Tan Kim Seng Bridge into Heeren Street', BM: 'Seberangi Jambatan Tan Kim Seng ke Jalan Heeren' }, duration: '60 min' },
        { name: 'Melaka River Cruise & Mural Boardwalk', transitTip: { EN: 'Board 45-min riverboat at Muara Jetty', BM: 'Naiki bot 45 minit di Jeti Muara' }, duration: '60 min' },
        { name: 'Melaka Straits Mosque (Masjid Selat Melaka)', transitTip: { EN: 'Short shuttle ride to Pulau Melaka for 18:30 sunset', BM: 'Perjalanan singkat ke Pulau Melaka untuk senja 18:30' }, duration: '60 min' },
      ],
    },
    {
      id: 'trail-kl-heritage-skyline',
      state: 'Kuala Lumpur',
      badge: { EN: 'Kuala Lumpur · 5 Stops', BM: 'Kuala Lumpur · 5 Hentian' },
      title: { EN: 'Kuala Lumpur Heritage & Skyscraper Rail Loop', BM: 'Jejak Rel Warisan & Pencakar Langit Kuala Lumpur' },
      summary: {
        EN: 'Connect Merdeka Square, Chinatown’s Kwai Chai Hong, Islamic Arts Museum, Petronas Twin Towers, and Saloma Link entirely by LRT & MRT.',
        BM: 'Hubungkan Dataran Merdeka, Kwai Chai Hong, Muzium Kesenian Islam, Menara Berkembar Petronas dan Pintasan Saloma sepenuhnya dengan LRT & MRT.',
      },
      durationLabel: '~6 hrs',
      ecoPoints: 80,
      image: 'assets/home_1.png',
      transitPassHint: { EN: 'Rapid KL MyCity 1-Day Unlimited Pass (LRT, MRT & Monorail)', BM: 'Pas MyCity 1 Hari Rapid KL (LRT, MRT & Monorel)' },
      stops: [
        { name: 'Dataran Merdeka & Sultan Abdul Samad Building', transitTip: { EN: 'LRT Masjid Jamek (5 min walk across River of Life)', BM: 'LRT Masjid Jamek (5 minit berjalan melintasi River of Life)' }, duration: '45 min' },
        { name: 'Kwai Chai Hong & Petaling Street Heritage Lanes', transitTip: { EN: 'LRT/MRT Pasar Seni (4 min walk to Lorong Panggung)', BM: 'LRT/MRT Pasar Seni (4 minit berjalan ke Lorong Panggung)' }, duration: '50 min' },
        { name: 'Islamic Arts Museum Malaysia & National Mosque', transitTip: { EN: 'MRT Muzium Negara / KTM Kuala Lumpur (7 min walk)', BM: 'MRT Muzium Negara / KTM Kuala Lumpur (7 minit berjalan)' }, duration: '75 min' },
        { name: 'Petronas Twin Towers & KLCC Park', transitTip: { EN: 'LRT Kelana Jaya Line direct to LRT KLCC', BM: 'LRT Laluan Kelana Jaya terus ke LRT KLCC' }, duration: '90 min' },
        { name: 'Kampung Baru Heritage Village & Saloma Link', transitTip: { EN: '10 min walk across illuminated Saloma Link from KLCC', BM: '10 minit berjalan merentasi Pintasan Saloma dari KLCC' }, duration: '60 min' },
      ],
    },
    {
      id: 'trail-perak-ets-limestone',
      state: 'Perak',
      badge: { EN: 'Perak · 4 Stops', BM: 'Perak · 4 Hentian' },
      title: { EN: 'Perak ETS Heritage, Limestone Caves & Royal Town', BM: 'Jejak ETS Warisan Ipoh, Gua Batu Kapur & Bandar Diraja' },
      summary: {
        EN: 'Board KTM ETS from KL Sentral to Ipoh Old Town’s white coffee lanes, Kek Lok Tong zen cavern, and golden-domed Ubudiah Mosque in Kuala Kangsar.',
        BM: 'Naiki KTM ETS dari KL Sentral ke Bandar Lama Ipoh, gua zen Kek Lok Tong dan Masjid Ubudiah berkubah emas di Kuala Kangsar.',
      },
      durationLabel: '~8 hrs',
      ecoPoints: 90,
      image: 'assets/mytravel/raban-lake.png',
      transitPassHint: { EN: 'KTM ETS Northern Line (Ipoh & Kuala Kangsar) + Bas.My Ipoh', BM: 'KTM ETS Laluan Utara (Ipoh & Kuala Kangsar) + Bas.My Ipoh' },
      stops: [
        { name: 'Ipoh Old Town & Concubine Lane (Lorong Panglima)', transitTip: { EN: '5 min walk straight out of KTM ETS Ipoh Station', BM: '5 minit berjalan terus dari Stesen KTM ETS Ipoh' }, duration: '90 min' },
        { name: 'Kek Lok Tong Cave Temple & Zen Gardens', transitTip: { EN: 'Bas.My Ipoh A31 to Gunung Rapat limestone cliffs', BM: 'Bas.My Ipoh A31 ke bukit batu kapur Gunung Rapat' }, duration: '75 min' },
        { name: "Kellie's Castle (Batu Gajah)", transitTip: { EN: 'KTM ETS 1 stop to Batu Gajah + 10 min shuttle', BM: 'KTM ETS 1 hentian ke Batu Gajah + 10 minit ulang-alik' }, duration: '75 min' },
        { name: 'Ubudiah Royal Mosque & Istana Kenangan (Kuala Kangsar)', transitTip: { EN: 'KTM ETS Northern Line to Kuala Kangsar Royal Town', BM: 'KTM ETS Laluan Utara ke Bandar Diraja Kuala Kangsar' }, duration: '90 min' },
      ],
    },
    {
      id: 'trail-sabah-borneo-eco',
      state: 'Sabah',
      badge: { EN: 'Sabah · 3 Stops', BM: 'Sabah · 3 Hentian' },
      title: { EN: 'Kota Kinabalu Marine, Cultural Village & Sunset Trail', BM: 'Jejak Marin, Kampung Budaya & Senja Kota Kinabalu' },
      summary: {
        EN: 'Snorkel Manukan coral reefs from Jesselton Point, experience five indigenous Borneo cultures at Mari Mari, and catch Tanjung Aru’s legendary sunset.',
        BM: 'Snorkeling terumbu Manukan dari Jesselton Point, hayati lima budaya Borneo di Mari Mari dan saksikan senja legenda Tanjung Aru.',
      },
      durationLabel: '~7 hrs',
      ecoPoints: 70,
      image: 'assets/Mount_kinabalu.png',
      transitPassHint: { EN: 'Jesselton Point Marine Ferry + KK City Bus 16A & Eco-Shuttle', BM: 'Feri Marin Jesselton Point + Bas Bandar KK 16A' },
      stops: [
        { name: 'Tunku Abdul Rahman Marine Park (Manukan & Sapi Islands)', transitTip: { EN: '15-min boat hop from Jesselton Point Waterfront', BM: '15 minit menaiki bot dari Jeti Jesselton Point' }, duration: '3 hrs' },
        { name: 'Mari Mari Cultural Village (Inanam)', transitTip: { EN: 'Scheduled cultural eco-shuttle from KK city centre', BM: 'Bas ulang-alik budaya dari pusat bandar KK' }, duration: '2.5 hrs' },
        { name: 'Tanjung Aru Beach & Sunset Promenade', transitTip: { EN: 'City Bus 16A to Tanjung Aru before 17:45 sunset', BM: 'Bas Bandar 16A ke Tanjung Aru sebelum senja 17:45' }, duration: '90 min' },
      ],
    },
  ];

  readonly wiraGreetings: LocalizedText[] = [
    { EN: 'Jom explore all 13 states & 3 federal territories!', BM: 'Jom terokai semua 13 negeri & 3 wilayah persekutuan!' },
    { EN: 'Tap any landmark to read or listen to its heritage story.', BM: 'Ketik mana-mana mercu tanda untuk baca atau dengar kisahnya.' },
    { EN: 'Ride LRT, MRT or ETS to earn +20 Eco-Points!', BM: 'Naiki LRT, MRT atau ETS untuk raih +20 Mata Eko!' },
  ];

  nicheExperiences: NicheExperienceCard[] = [
    {
      id: 'niche-heritage-rail',
      icon: 'train-outline',
      category: 'heritage',
      title: { EN: 'Heritage & Rail Trails', BM: 'Jejak Warisan & Rel' },
      quote: { EN: 'UNESCO George Town, Melaka & historic ETS towns', BM: 'Tapak UNESCO George Town, Melaka & bandar ETS' },
    },
    {
      id: 'niche-islands-diving',
      icon: 'boat-outline',
      category: 'nature',
      title: { EN: 'Islands & Eco-Parks', BM: 'Pulau & Taman Eko' },
      quote: { EN: 'Kinabalu Geopark, Timah Tasoh & marine sanctuaries', BM: 'Geopark Kinabalu, Timah Tasoh & taman laut' },
    },
    {
      id: 'niche-gastronomy',
      icon: 'restaurant-outline',
      category: 'food',
      title: { EN: 'Kopitiam & Gastronomy', BM: 'Kopitiam & Gastronomi' },
      quote: { EN: 'Pasar Seni kopitiams, hawker lanes & halal trails', BM: 'Kopitiam Pasar Seni, lorong penjaja & jejak halal' },
    },
    {
      id: 'niche-homestay-culture',
      icon: 'color-palette-outline',
      category: 'culture',
      title: { EN: 'Homestay & Culture', BM: 'Inap Desa & Budaya' },
      quote: { EN: 'Living heritage crafts, temples & cultural villages', BM: 'Kraf warisan hidup, kuil & kampung budaya' },
    },
  ];

  private previousFocusedElement: HTMLElement | null = null;

  constructor() {
    this.language = this.accessibilityPreferencesService.getPreferences().language;
    this.heroDestinations = this.tourismDataService.getHeroDestinations();
    this.allDestinations = this.tourismDataService.getAllDestinations();
    this.tourismNews = this.tourismDataService.getNews();
    this.refreshState();
    this.authSubscription.add(
      this.authService.currentUser$?.pipe(skip(1)).subscribe(() => this.refreshState()),
    );
    this.authSubscription.add(
      this.passportService.stamps$?.pipe(skip(1)).subscribe(() => this.refreshState()),
    );
    this.authSubscription.add(
      this.tourismDataService.destinations$?.pipe(skip(1)).subscribe((destinations) => {
        this.allDestinations = destinations;
        this.heroDestinations = destinations.filter((d) => d.featuredInHero);
      }),
    );
    this.authSubscription.add(
      this.tourismDataService.events$?.pipe(skip(1)).subscribe(() => this.refreshState()),
    );
    this.authSubscription.add(
      this.tourismDataService.news$?.pipe(skip(1)).subscribe((items) => {
        this.tourismNews = items;
      }),
    );
    this.authSubscription.add(
      this.route.queryParamMap?.subscribe((params) => {
        if (params.get('sheet') === 'news') {
          this.openNewsSheet();
        }
        const targetState = params.get('state');
        if (targetState) {
          this.openExploreForState(targetState);
        }
      }),
    );
    this.startHeroCarousel();
    void this.syncExploreCatalogsFromFirestore();
  }

  private async syncExploreCatalogsFromFirestore(): Promise<void> {
    if (!this.fb?.db) return;
    try {
      const [trailsSnap, nicheSnap] = await Promise.allSettled([
        getDocs(collection(this.fb.db, 'curated_trails')),
        getDocs(collection(this.fb.db, 'niche_experiences')),
      ]);
      if (trailsSnap.status === 'fulfilled' && !trailsSnap.value.empty) {
        const trails: CuratedRailTrail[] = [];
        trailsSnap.value.forEach((docSnap) => {
          const data = docSnap.data() as Partial<CuratedRailTrail>;
          if (data.title && Array.isArray(data.stops)) {
            trails.push({ ...data, id: data.id ?? docSnap.id } as CuratedRailTrail);
          }
        });
        if (trails.length > 0) this.curatedTrails = trails;
      }
      if (nicheSnap.status === 'fulfilled' && !nicheSnap.value.empty) {
        const niches: NicheExperienceCard[] = [];
        nicheSnap.value.forEach((docSnap) => {
          const data = docSnap.data() as Partial<NicheExperienceCard>;
          if (data.title && data.category) {
            niches.push({ ...data, id: data.id ?? docSnap.id } as NicheExperienceCard);
          }
        });
        if (niches.length > 0) this.nicheExperiences = niches;
      }
    } catch {
      // Offline / rules fallback keeps local arrays intact.
    }
  }

  private hasEnteredOnce = false;
  tabReentering = false;

  ionViewWillEnter(): void {
    this.language = this.accessibilityPreferencesService.getPreferences().language;
    this.refreshState();
    this.startHeroCarousel();
    if (this.hasEnteredOnce) {
      this.tabReentering = true;
    } else {
      this.hasEnteredOnce = true;
    }
  }

  ionViewWillLeave(): void {
    this.tabReentering = false;
    this.stopHeroCarousel();
    this.closeActiveSheet();
  }

  ngOnDestroy(): void {
    this.stopStoryAudio();
    this.stopHeroCarousel();
    this.authSubscription.unsubscribe();
    this.uiTimeouts.clearAll();
  }

  get activeHeroDestination(): TourismDestination {
    return this.heroDestinations[this.heroSlideIndex] ?? this.heroDestinations[0];
  }

  private _filteredDestCache: { key: string; ref: TourismDestination[]; result: TourismDestination[] } | null = null;
  private _spotlightDestCache: { key: string; ref: TourismDestination[]; result: TourismDestination[] } | null = null;
  private _upcomingEventsCache: { len: number; ref: HomeEvent[]; result: HomeEvent[] } | null = null;
  private _filteredNewsCache: { key: string; ref: TourismNewsItem[]; result: TourismNewsItem[] } | null = null;
  private _filteredEventsCache: { key: string; ref: HomeEvent[]; result: HomeEvent[] } | null = null;

  trackById(_index: number, item: { id: string }): string {
    return item.id;
  }

  trackByIndex(index: number): number {
    return index;
  }

  trackByText(_index: number, value: string): string {
    return value;
  }

  get filteredDestinations(): TourismDestination[] {
    const query = this.exploreSearchQuery.trim().toLowerCase();
    const key = `${this.allDestinations.length}|${this.exploreStateFilter}|${this.exploreCategory}|${query}`;
    if (this._filteredDestCache && this._filteredDestCache.ref === this.allDestinations && this._filteredDestCache.key === key) {
      return this._filteredDestCache.result;
    }
    const result = this.allDestinations
      .filter((d) => this.exploreStateFilter === 'All' || d.state.toLowerCase() === this.exploreStateFilter.toLowerCase())
      .filter((d) => this.exploreCategory === 'all' || d.category === this.exploreCategory)
      .filter((d) => {
        if (!query) return true;
        const haystack = [
          d.name,
          d.state,
          d.nearestHub,
          d.description.EN,
          d.description.BM,
          d.backgroundStory?.EN ?? '',
          d.backgroundStory?.BM ?? '',
        ].join(' ').toLowerCase();
        return haystack.includes(query);
      });
    this._filteredDestCache = { key, ref: this.allDestinations, result };
    return result;
  }

  get spotlightDestinations(): TourismDestination[] {
    const key = `${this.allDestinations.length}|${this.spotlightState}`;
    if (this._spotlightDestCache && this._spotlightDestCache.ref === this.allDestinations && this._spotlightDestCache.key === key) {
      return this._spotlightDestCache.result;
    }
    const pool = this.spotlightState === 'All'
      ? this.allDestinations
      : this.allDestinations.filter((d) => d.state.toLowerCase() === this.spotlightState.toLowerCase());
    const prioritized = [...pool].sort((a, b) => {
      const scoreA = (a.backgroundStory ? 4 : 0) + (a.curatedVM2026 ? 2 : 0) + (a.image.startsWith('https://') ? 1 : 0);
      const scoreB = (b.backgroundStory ? 4 : 0) + (b.curatedVM2026 ? 2 : 0) + (b.image.startsWith('https://') ? 1 : 0);
      return scoreB - scoreA;
    });
    const result = prioritized.slice(0, 6);
    this._spotlightDestCache = { key, ref: this.allDestinations, result };
    return result;
  }

  get upcomingPreviewEvents(): HomeEvent[] {
    if (this._upcomingEventsCache && this._upcomingEventsCache.ref === this.events && this._upcomingEventsCache.len === this.events.length) {
      return this._upcomingEventsCache.result;
    }
    const result = this.events.slice(0, 4);
    this._upcomingEventsCache = { len: this.events.length, ref: this.events, result };
    return result;
  }

  get filteredNews(): TourismNewsItem[] {
    const query = this.newsSearchQuery.trim().toLowerCase();
    const key = `${this.tourismNews.length}|${this.newsFilterTab}|${this.newsMonthFilter}|${query}`;
    if (this._filteredNewsCache && this._filteredNewsCache.ref === this.tourismNews && this._filteredNewsCache.key === key) {
      return this._filteredNewsCache.result;
    }
    const result = this.tourismNews
      .filter((item) => this.newsFilterTab === 'all' || item.category === this.newsFilterTab)
      .filter((item) => this.newsMonthFilter === 'all' || item.month === this.newsMonthFilter)
      .filter((item) => {
        if (!query) return true;
        const haystack = [
          item.title.EN,
          item.title.BM,
          item.excerpt.EN,
          item.excerpt.BM,
          item.datelineCity,
          item.relatedState ?? '',
        ].join(' ').toLowerCase();
        return haystack.includes(query);
      });
    this._filteredNewsCache = { key, ref: this.tourismNews, result };
    return result;
  }

  get wiraSpeechText(): string {
    return this.t(this.wiraGreetings[this.wiraSpeechIndex % this.wiraGreetings.length]);
  }

  stateCount(state: string): number {
    if (state === 'All') {
      return this.allDestinations.length;
    }
    return this.allDestinations.filter((d) => d.state.toLowerCase() === state.toLowerCase()).length;
  }

  selectSpotlightState(state: string): void {
    this.spotlightState = state;
  }

  openExploreForState(state: string): void {
    this.exploreStateFilter = state;
    this.exploreCategory = 'all';
    this.exploreSearchQuery = '';
    this.selectedDestination = null;
    this.openSheet('explore');
  }

  openEventFromHome(event: HomeEvent): void {
    this.selectedEvent = event;
    this.openSheet('events');
  }

  openNewsSheet(article?: TourismNewsItem): void {
    this.newsFilterTab = 'all';
    this.newsMonthFilter = 'all';
    this.newsSearchQuery = '';
    this.selectedNews = article ?? null;
    this.openSheet('news');
  }

  openTrailSheet(trail: CuratedRailTrail): void {
    this.selectedTrail = trail;
    this.openSheet('trail');
  }

  openTrailStop(stopName: string): void {
    const match = this.allDestinations.find((d) => d.name.toLowerCase() === stopName.toLowerCase());
    if (match) {
      this.selectedTrail = null;
      this.openDestinationDetail(match);
      return;
    }
    this.planRouteToDestination(stopName);
  }

  openNewsArticle(article: TourismNewsItem): void {
    this.selectedNews = article;
  }

  backToNewsList(): void {
    this.selectedNews = null;
  }

  clearNewsFilters(): void {
    this.newsFilterTab = 'all';
    this.newsMonthFilter = 'all';
    this.newsSearchQuery = '';
  }

  toggleStoryAudio(destination: TourismDestination): void {
    if (this.isSpeakingStory) {
      this.stopStoryAudio();
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.notify(this.t(this.copy.audioUnavailableToast));
      return;
    }
    const text = destination.backgroundStory
      ? `${destination.name}. ${this.t(destination.backgroundStory)}`
      : `${destination.name}. ${this.t(destination.description)}`;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = this.language === 'BM' ? 'ms-MY' : 'en-MY';
      utterance.rate = 0.98;
      utterance.onend = () => {
        this.isSpeakingStory = false;
      };
      utterance.onerror = () => {
        this.isSpeakingStory = false;
      };
      this.isSpeakingStory = true;
      window.speechSynthesis.speak(utterance);
    } catch {
      this.isSpeakingStory = false;
      this.notify(this.t(this.copy.audioUnavailableToast));
    }
  }

  stopStoryAudio(): void {
    this.isSpeakingStory = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech cleanup errors
      }
    }
  }

  newsParagraphs(article: TourismNewsItem): string[] {
    return this.t(article.body).split(/\n\n+/).filter(Boolean);
  }

  shareNews(article: TourismNewsItem): void {
    const title = this.t(article.title);
    const text = `${title} (${article.datelineCity}) — Tourism Malaysia`;
    this.shareText(title, text, article.officialUrl);
  }

  formatNewsDate(rawDate: string): string {
    const locale = this.language === 'BM' ? 'ms-MY' : 'en-MY';
    return this.formatFullEventDate(rawDate, locale);
  }

  triggerWiraGreeting(): void {
    this.wiraBurstActive = false;
    this.wiraSpeechIndex = (this.wiraSpeechIndex + 1) % this.wiraGreetings.length;
    this.wiraSpeechVisible = true;
    this.uiTimeouts.schedule('wira-burst-start', () => {
      this.wiraBurstActive = true;
    }, 10);
    this.uiTimeouts.schedule('wira-burst-end', () => {
      this.wiraBurstActive = false;
    }, 950);
    this.uiTimeouts.schedule('wira-speech-hide', () => {
      this.wiraSpeechVisible = false;
    }, 4200);
  }

  get filteredEvents(): HomeEvent[] {
    const query = this.eventsSearchQuery.trim().toLowerCase();
    const key = `${this.events.length}|${this.eventsFilterTab}|${query}`;
    if (this._filteredEventsCache && this._filteredEventsCache.ref === this.events && this._filteredEventsCache.key === key) {
      return this._filteredEventsCache.result;
    }
    const result = this.events
      .filter((e) => {
        if (this.eventsFilterTab === 'webinars') return e.eventType === 'webinar';
        if (this.eventsFilterTab === 'events') return e.eventType !== 'webinar';
        return true;
      })
      .filter((e) => {
        if (!query) return true;
        const haystack = [e.title.EN, e.title.BM, e.description.EN, e.description.BM, e.venue, e.state, e.organizer ?? ''].join(' ').toLowerCase();
        return haystack.includes(query);
      });
    this._filteredEventsCache = { key, ref: this.events, result };
    return result;
  }

  openNicheExperience(niche: NicheExperienceCard): void {
    this.exploreCategory = niche.category;
    this.exploreSearchQuery = '';
    this.selectedDestination = null;
    this.openSheet('explore');
  }

  openActivitiesAndWebinars(): void {
    if (!this.eventsProviderConnected) {
      return;
    }
    this.eventsFilterTab = 'webinars';
    this.eventsSearchQuery = '';
    this.selectedEvent = null;
    this.openSheet('events');
  }

  openEventDetail(event: HomeEvent): void {
    this.selectedEvent = event;
  }

  backToEventsList(): void {
    this.selectedEvent = null;
  }

  clearEventsFilters(): void {
    this.eventsFilterTab = 'all';
    this.eventsSearchQuery = '';
  }

  openDestinationDetail(destination: TourismDestination): void {
    this.selectedDestination = destination;
    this.gallerySlideIndex = 0;
    this.galleryStatusAnnouncement = '';
    if (this.activeSheet !== 'explore') {
      this.openSheet('explore');
    }
  }

  backToDestinationsList(): void {
    this.stopStoryAudio();
    this.selectedDestination = null;
    this.gallerySlideIndex = 0;
    this.galleryStatusAnnouncement = '';
  }

  getDestinationGallery(destination: TourismDestination): string[] {
    if (destination.galleryImages && destination.galleryImages.length > 1) {
      return destination.galleryImages;
    }
    return [destination.image];
  }

  gallerySlideLabel(index: number, total: number): string {
    return this.t(this.copy.galleryPhotoOf)
      .replace('{n}', String(index + 1))
      .replace('{total}', String(total));
  }

  stepDestinationGallery(track: HTMLElement, delta: number, total: number): void {
    if (total <= 1) return;
    const nextIndex = (this.gallerySlideIndex + delta + total) % total;
    this.scrollDestinationGalleryTo(track, nextIndex, total);
  }

  scrollDestinationGalleryTo(track: HTMLElement, index: number, total: number): void {
    const safeIndex = Math.max(0, Math.min(index, total - 1));
    this.gallerySlideIndex = safeIndex;
    this.galleryStatusAnnouncement = this.gallerySlideLabel(safeIndex, total);
    const slide = track.children.item(safeIndex) as HTMLElement | null;
    if (!slide) return;
    const prefersReduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({
      left: slide.offsetLeft - track.offsetLeft,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }

  onDestinationGalleryScroll(track: HTMLElement, total: number): void {
    if (total <= 1 || this.galleryScrollRaf) return;
    this.galleryScrollRaf = requestAnimationFrame(() => {
      this.galleryScrollRaf = 0;
      const width = track.clientWidth || 1;
      const nearest = Math.round(track.scrollLeft / width);
      const clamped = Math.max(0, Math.min(nearest, total - 1));
      if (clamped !== this.gallerySlideIndex) {
        this.gallerySlideIndex = clamped;
        this.galleryStatusAnnouncement = this.gallerySlideLabel(clamped, total);
      }
    });
  }

  isStateStampCollected(stateName: string): boolean {
    return Boolean(this.passportService.getStampByState(stateName)?.active);
  }

  hasStateStampFor(stateName: string): boolean {
    return Boolean(this.passportService.getStampByState(stateName));
  }

  async collectDestinationStateStamp(destination: TourismDestination): Promise<void> {
    if (!this.isAuthenticated) {
      this.notify(this.t(this.copy.passportSignInPrompt));
      return;
    }
    const unlocked = await this.passportService.unlockStampForState(destination.state);
    if (unlocked) {
      this.refreshState();
      this.notify(this.t(this.copy.passportUnlockedToast).replace('{state}', unlocked.name));
    }
  }

  clearExploreFilters(): void {
    this.exploreStateFilter = 'All';
    this.exploreCategory = 'all';
    this.exploreSearchQuery = '';
  }

  onDestinationImageError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (!img || img.dataset['fallbackApplied']) {
      return;
    }
    img.dataset['fallbackApplied'] = '1';
    img.src = 'assets/mytravel/timah-tasoh-hero.png';
  }

  openOfficialPortal(url?: string): void {
    if (typeof window === 'undefined') {
      return;
    }
    window.open(url || 'https://www.tourism.gov.my/events', '_blank', 'noopener,noreferrer');
  }

  openEventInGoogleMaps(event: HomeEvent): void {
    if (typeof window === 'undefined') {
      return;
    }
    const query = encodeURIComponent(`${event.venue}, ${event.state}, Malaysia`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener,noreferrer');
  }

  openDestinationInGoogleMaps(destination: TourismDestination): void {
    if (typeof window === 'undefined') {
      return;
    }
    const query = encodeURIComponent(`${destination.name}, ${destination.state}, Malaysia`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener,noreferrer');
  }

  shareEvent(event: HomeEvent): void {
    const title = this.t(event.title);
    const text = `${title} · ${event.fullDateLabel} · ${event.venue}, ${event.state}`;
    this.shareText(title, text, event.officialUrl);
  }

  shareDestination(destination: TourismDestination): void {
    const text = `${destination.name} (${destination.state}) · ${destination.nearestHub}`;
    this.shareText(destination.name, text);
  }

  private shareText(title: string, text: string, url?: string): void {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      void navigator.share({ title, text, ...(url ? { url } : {}) }).catch(() => {
        this.copyToClipboard(url ? `${text} ${url}` : text);
      });
      return;
    }
    this.copyToClipboard(url ? `${text} ${url}` : text);
  }

  private copyToClipboard(value: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    this.notify(this.t(this.copy.sharedToast));
  }

  eventPrimaryActionLabel(event: HomeEvent): string {
    if (event.targetPath === '/tabs/tab3') {
      return this.t(this.copy.viewCommunityAction);
    }
    if (event.targetPath === '/tabs/tab4') {
      return this.t(this.copy.viewChallengesAction);
    }
    return this.t(this.copy.planTransitRoute);
  }

  private heroSwipeStartX = 0;
  private heroSwipeStartY = 0;
  private heroSwipeActive = false;

  onHeroTouchStart(event: TouchEvent): void {
    const touch = event.touches?.[0];
    if (!touch) return;
    this.heroSwipeStartX = touch.clientX;
    this.heroSwipeStartY = touch.clientY;
    this.heroSwipeActive = true;
  }

  onHeroTouchEnd(event: TouchEvent): void {
    if (!this.heroSwipeActive) return;
    this.heroSwipeActive = false;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    this.commitHeroSwipe(touch.clientX - this.heroSwipeStartX, touch.clientY - this.heroSwipeStartY);
  }

  onHeroPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    this.heroSwipeStartX = event.clientX;
    this.heroSwipeStartY = event.clientY;
    this.heroSwipeActive = true;
  }

  onHeroPointerUp(event: PointerEvent): void {
    if (event.pointerType === 'touch' || !this.heroSwipeActive) return;
    this.heroSwipeActive = false;
    this.commitHeroSwipe(event.clientX - this.heroSwipeStartX, event.clientY - this.heroSwipeStartY);
  }

  private commitHeroSwipe(dx: number, dy: number): void {
    if (this.heroDestinations.length < 2) return;
    if (Math.abs(dx) < 36 || Math.abs(dx) <= Math.abs(dy)) return;
    const total = this.heroDestinations.length;
    const nextIdx = dx < 0
      ? (this.heroSlideIndex + 1) % total
      : (this.heroSlideIndex - 1 + total) % total;
    triggerGlassHaptic('selection');
    this.selectHeroSlide(nextIdx);
  }

  selectHeroSlide(index: number): void {
    if (index < 0 || index >= this.heroDestinations.length) {
      return;
    }
    this.heroSlideIndex = index;
    this.startHeroCarousel();
  }

  go(path: string, queryParams?: Record<string, string>): void {
    if (queryParams) {
      void this.router.navigate([path], { queryParams });
      return;
    }
    void this.router.navigate([path]);
  }

  planRouteToDestination(destinationName: string): void {
    this.closeActiveSheet();
    void this.router.navigate(['/tabs/tab2'], {
      queryParams: { to: destinationName },
    });
  }

  openNotifications(): void {
    void this.router.navigate(['/tabs/tab3'], { queryParams: { view: 'notices' } });
  }

  openEventTarget(event: HomeEvent): void {
    this.closeActiveSheet();
    if (event.destinationQuery) {
      void this.router.navigate([event.targetPath], {
        queryParams: { to: event.destinationQuery },
      });
      return;
    }
    this.go(event.targetPath);
  }

  isEventSaved(eventId: string): boolean {
    return this.savedEventIds.includes(eventId);
  }

  toggleSaveEvent(eventId: string, clickEvent: Event): void {
    clickEvent.stopPropagation();
    const saved = this.appStateService.toggleSavedEvent?.(eventId) ?? false;
    this.refreshState();
    this.notify(saved ? this.t(this.copy.eventSavedToast) : this.t(this.copy.eventRemovedToast));
  }

  isDestinationSaved(destinationId: string): boolean {
    return this.savedDestinationIds.includes(destinationId);
  }

  toggleSaveDestination(destinationId: string): void {
    const saved = this.appStateService.toggleSavedDestination?.(destinationId) ?? false;
    this.refreshState();
    this.notify(saved ? this.t(this.copy.placeSavedToast) : this.t(this.copy.placeRemovedToast));
  }

  t(text?: LocalizedText): string {
    return text ? text[this.language] : '';
  }

  formatCompactEventDate(label: string): string {
    const clean = (label || '').trim().toUpperCase();
    if (!clean) {
      return 'VM2026';
    }
    // Same-month range: "15 JULY 2026 - 30 JULY 2026" -> "15–30 JUL"
    const sameMonthRange = clean.match(/^(\d{1,2})\s+([A-Z]{3})[A-Z]*\s*(?:\d{4})?\s*[-–]\s*(\d{1,2})\s+([A-Z]{3})[A-Z]*/);
    if (sameMonthRange) {
      const [, d1, m1, d2, m2] = sameMonthRange;
      return m1 === m2 ? `${d1}–${d2} ${m1}` : `${d1} ${m1}–${d2} ${m2}`;
    }
    // Single date with year: "16 SEPTEMBER 2026" -> "16 SEP"
    const singleDate = clean.match(/^(\d{1,2})\s+([A-Z]{3})[A-Z]*/);
    if (singleDate) {
      return `${singleDate[1]} ${singleDate[2]}`;
    }
    return clean.length > 10 ? `${clean.slice(0, 9)}…` : clean;
  }

  updateLanguage(language: AppLanguage): void {
    this.language = this.accessibilityPreferencesService.setLanguage(language).language;
    this.loadHomeEvents();
  }

  verificationAnswerAriaLabel(answer: 'yes' | 'no'): string {
    const label = answer === 'yes'
      ? this.t(this.copy.answerYes)
      : this.t(this.copy.answerNo);
    return `${this.t(this.copy.verificationAnswerPrefix)} ${label}`;
  }

  destinationPillAriaLabel(): string {
    const label = this.activeHeroDestination ? this.t(this.activeHeroDestination.tagline) : this.t(this.copy.destination);
    return `${label}. ${this.t(this.copy.openExplorePanel)}.`;
  }

  ecoPointsSummaryAriaLabel(): string {
    return `${this.ecoPoints.toLocaleString()} ${this.t(this.copy.ecoPoints)}. ${this.t(this.copy.openProfile)}.`;
  }

  passportSummaryAriaLabel(): string {
    return `${this.t(this.copy.digitalPassport)}. ${this.sentenceText(this.passportProgressSummary())}. ${this.t(this.copy.openProfile)}.`;
  }

  quickExploreAriaLabel(): string {
    return `${this.singleLineText(this.t(this.copy.quickExplore))}. ${this.t(this.copy.openExplorePanel)}.`;
  }

  quickVerificationAriaLabel(): string {
    return `${this.singleLineText(this.t(this.copy.quickVerification))}. ${this.t(this.copy.openVerificationPanel)}.`;
  }

  quickNoticesAriaLabel(): string {
    return `${this.singleLineText(this.t(this.copy.quickNotices))}. ${this.t(this.copy.openCommunity)}.`;
  }

  planJourneyAriaLabel(): string {
    return `${this.t(this.copy.planJourneyTitle)}. ${this.sentenceText(this.t(this.copy.planJourneyPrompt))}. ${this.t(this.copy.openNavigation)}.`;
  }

  completeJourneyAriaLabel(): string {
    if (!this.activeJourney) {
      return this.t(this.copy.completeJourney);
    }

    return `${this.t(this.copy.completeJourney)}. ${this.activeJourney.from} ${this.t(this.copy.journeyRouteConnector)} ${this.activeJourney.to}. ${this.activeJourneyModeLabel()}.`;
  }

  verificationCardAriaLabel(): string {
    return `${this.t(this.copy.verificationCardTitle)}. ${this.sentenceText(this.verificationCardSummary())}. ${this.sentenceText(this.verificationCardBadge())}. ${this.t(this.copy.openVerificationPanel)}.`;
  }

  weeklyMissionAriaLabel(): string {
    return `${this.sentenceText(this.weeklyMissionTitleLabel)}. ${this.sentenceText(this.weeklyMissionSummary())}. ${this.sentenceText(this.weeklyMissionActionLabel)}. ${this.t(this.copy.openProfile)}.`;
  }

  notify(message: string): void {
    this.toast = message;
    this.uiTimeouts.schedule('toast', () => this.toast = '', 2200);
  }

  openEventsSheet(): void {
    if (!this.eventsProviderConnected) {
      return;
    }

    this.eventsFilterTab = 'all';
    this.eventsSearchQuery = '';
    this.selectedEvent = null;
    this.openSheet('events');
  }

  openExploreSheet(): void {
    this.exploreStateFilter = 'All';
    this.exploreCategory = 'all';
    this.exploreSearchQuery = '';
    this.selectedDestination = null;
    this.openSheet('explore');
  }

  openVerificationSheet(): void {
    this.openSheet('verification');
  }

  openActiveJourneySheet(): void {
    if (!this.activeJourney) {
      return;
    }
    this.openSheet('journey');
  }

  onActiveJourneyCardKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openActiveJourneySheet();
    }
  }

  openActiveJourneyInNavigation(): void {
    if (!this.activeJourney) {
      return;
    }
    const { from, to } = this.activeJourney;
    this.closeActiveSheet();
    void this.router.navigate(['/tabs/tab2'], {
      queryParams: { from, to },
    });
  }

  openActiveJourneyInGoogleMaps(): void {
    if (!this.activeJourney || typeof window === 'undefined') {
      return;
    }
    const origin = encodeURIComponent(this.activeJourney.from);
    const destination = encodeURIComponent(this.activeJourney.to);
    window.open(
      `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=transit`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  closeActiveSheet(): void {
    if (!this.activeSheet) {
      return;
    }

    this.stopStoryAudio();
    this.activeSheet = null;
    this.selectedEvent = null;
    this.selectedDestination = null;
    this.selectedNews = null;
    this.selectedTrail = null;
    this.verificationAnswer = null;
    this.verificationNote = '';
    this.restoreFocus();
  }

  handleSheetBackdropClick(): void {
    this.closeActiveSheet();
  }

  handleSheetKeydown(event: KeyboardEvent, sheet: HTMLElement): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeActiveSheet();
      return;
    }

    if (event.key === 'Tab') {
      this.trapSheetFocus(event, sheet);
    }
  }

  submitVerification(): void {
    if (!this.verificationTask) {
      return;
    }

    const submittedTask = this.verificationTask;
    const answer = this.verificationAnswer ?? 'yes';
    const note = this.verificationNote.trim();
    const awarded = this.appStateService.submitVerification(
      submittedTask.id,
      submittedTask.title,
      { answer, note: note || undefined },
    );

    if (awarded) {
      void this.tourismDataService.submitVerificationRecord({
        taskId: submittedTask.id,
        title: submittedTask.title,
        answer,
        note: note || undefined,
        submittedBy: this.currentUser?.displayName || 'Guest Traveler',
      });
    }

    this.closeActiveSheet();
    this.refreshState();
    this.notify(awarded ? `+${submittedTask.points} ${this.t(this.copy.verificationAwarded)}` : this.t(this.copy.verificationDuplicate));
  }

  completeJourney(): void {
    const completedJourney = this.appStateService.completeActiveJourney();

    if (!completedJourney) {
      return;
    }

    if (this.isAuthenticated) {
      void this.passportService.unlockStampForState(completedJourney.to).then((unlocked) => {
        if (unlocked) {
          this.refreshState();
          this.notify(this.t(this.copy.passportUnlockedToast).replace('{state}', unlocked.name));
        }
      });
    }

    this.refreshState();
    this.notify(`${this.t(this.copy.journeyCompleted)} +${completedJourney.points} ${this.t(this.copy.ecoPoints).toLowerCase()} ${this.language === 'EN' ? 'earned.' : 'diperoleh.'}`);
  }

  activeJourneyIconName(): string {
    return getTransportModeIconName(this.activeJourney?.mode ?? '');
  }

  activeJourneyColor(): string {
    if (this.activeJourney?.color) return this.activeJourney.color;
    return resolveRapidKlLineColor(`${this.activeJourney?.mode ?? ''} ${this.activeJourney?.detail ?? ''}`);
  }

  transitBadgeTextColor(bgColor?: string): string {
    return getTransitBadgeTextColor(bgColor);
  }

  transitColorFor(lineOrHub?: string, explicitColor?: string): string {
    return getTransitReadableTextColor(explicitColor || resolveRapidKlLineColor(lineOrHub || ''));
  }

  activeJourneyModeLabel(): string {
    return getTransportModeLabel(this.language, this.activeJourney?.mode ?? '');
  }

  passportProgressSummary(): string {
    if (this.passportTotalCount === 0) {
      return this.t(this.copy.noPassportProgressCopy);
    }

    return this.language === 'EN'
      ? `${this.passportCollectedCount}/${this.passportTotalCount} stamps unlocked`
      : `${this.passportCollectedCount}/${this.passportTotalCount} cop dibuka`;
  }

  weeklyMissionSummary(): string {
    if (this.challengeTotalSteps === 0) {
      return this.t(this.copy.noChallengeProgressCopy);
    }

    return this.language === 'EN'
      ? `${this.challengeCompletedSteps} of ${this.challengeTotalSteps} challenge steps completed this season.`
      : `${this.challengeCompletedSteps} daripada ${this.challengeTotalSteps} langkah cabaran selesai musim ini.`;
  }

  get challengeProgressWidth(): string {
    if (this.challengeTotalSteps === 0) {
      return '0%';
    }

    return `${Math.round((this.challengeCompletedSteps / this.challengeTotalSteps) * 100)}%`;
  }

  get weeklyMissionTitleLabel(): string {
    return this.challengeTotalSteps === 0
      ? this.t(this.copy.weeklyMissionPendingTitle)
      : this.t(this.copy.weeklyMission);
  }

  get weeklyMissionActionLabel(): string {
    return this.challengeTotalSteps === 0
      ? this.t(this.copy.weeklyMissionPendingAction)
      : this.t(this.copy.weeklyMissionAction);
  }

  verificationCardSummary(): string {
    if (!this.verificationTask) {
      if (this.verificationTotalCount === 0) {
        return this.t(this.copy.noVerificationCopy);
      }

      return this.language === 'EN'
        ? `All ${this.verificationTotalCount} nearby checkpoints are completed.`
        : `Semua ${this.verificationTotalCount} pusat semakan berdekatan telah selesai.`;
    }

    return this.language === 'EN'
      ? `Next checkpoint: ${this.t(this.verificationTask.place)}. ${this.verificationCompletedCount}/${this.verificationTotalCount} completed.`
      : `Pusat semakan seterusnya: ${this.t(this.verificationTask.place)}. ${this.verificationCompletedCount}/${this.verificationTotalCount} selesai.`;
  }

  verificationCardBadge(): string {
    return this.verificationTask
      ? `+${this.verificationTask.points}\n${this.t(this.copy.ecoPoints)}`
      : this.verificationTotalCount === 0
        ? this.t(this.copy.verificationCardEmptyBadge)
      : this.language === 'EN'
        ? 'All\ndone'
        : 'Selesai';
  }

  eventsEmptyStateTitle(): string {
    return this.eventsProviderConnected
      ? this.t(this.copy.noEventsTitle)
      : this.t(this.copy.eventsProviderPendingTitle);
  }

  eventsEmptyStateCopy(): string {
    return this.eventsProviderConnected
      ? this.t(this.copy.noEventsAvailableCopy)
      : this.t(this.copy.eventsProviderPendingCopy);
  }

  private refreshState(): void {
    const state = this.appStateService.getSnapshot();
    this.currentUser = this.authService.currentUser;
    const progress = buildTravelProgress(state);
    const stamps = this.passportService.getStamps();
    const passportSummary = buildPassportSummary(progress);
    const collectedStamps = this.authService.isAuthenticated
      ? stamps.filter((s) => s.active).length
      : 0;
    const totalStamps = stamps.length || passportSummary.totalCount;
    const challengeSummary = buildChallengeProgress(progress, collectedStamps);
    const verificationProgress = buildVerificationProgress(state.completedVerificationIds);
    this.ecoPoints = this.authService.isAuthenticated
      ? Math.max(state.ecoPoints, this.currentUser?.ecoPoints ?? 0)
      : 0;
    this.savedNoticeCount = this.authService.isAuthenticated ? state.savedNoticeIds.length : 0;
    this.savedDestinationIds = this.authService.isAuthenticated ? (state.savedDestinationIds ?? []) : [];
    this.savedEventIds = this.authService.isAuthenticated ? (state.savedEventIds ?? []) : [];
    this.activeJourney = state.activeJourney;
    this.passportCollectedCount = collectedStamps;
    this.passportTotalCount = totalStamps;
    this.challengeCompletedSteps = this.authService.isAuthenticated ? challengeSummary.completedSteps : 0;
    this.challengeTotalSteps = challengeSummary.totalSteps;
    this.verificationCompletedCount = this.authService.isAuthenticated ? verificationProgress.completedCount : 0;
    this.verificationTotalCount = verificationProgress.totalCount;
    this.loadHomeEvents();
    this.verificationTask = this.authService.isAuthenticated
      ? verificationProgress.nextTask
      : buildVerificationProgress([]).nextTask;
  }

  private formatEventDateLabel(rawDate: string, locale: string): string {
    const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())
      ? `${rawDate.trim()}T00:00:00`
      : rawDate.trim();
    const parsed = new Date(isoCandidate);
    if (Number.isNaN(parsed.getTime())) {
      return rawDate.trim().toUpperCase();
    }
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
    })
      .format(parsed)
      .toUpperCase();
  }

  private formatFullEventDate(rawDate: string, locale: string): string {
    const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())
      ? `${rawDate.trim()}T00:00:00`
      : rawDate.trim();
    const parsed = new Date(isoCandidate);
    if (Number.isNaN(parsed.getTime())) {
      return rawDate.trim();
    }
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(parsed);
  }

  private loadHomeEvents(): void {
    this.eventsProviderConnected = true;
    const locale = this.language === 'BM' ? 'ms-MY' : 'en-MY';
    const rawEvents: TourismEvent[] = this.tourismDataService.getEvents();
    this.events = rawEvents.map((event) => ({
      id: event.id,
      rawDate: event.date,
      dateLabel: this.formatEventDateLabel(event.date, locale),
      fullDateLabel: this.formatFullEventDate(event.date, locale),
      venue: event.venue,
      state: event.state,
      transitHint: event.transitHint,
      title: event.title,
      description: event.description,
      targetPath: event.targetPath,
      destinationQuery: event.destinationQuery,
      eventType: event.eventType ?? 'event',
      categoryBadge: event.categoryBadge,
      organizer: event.organizer,
      officialUrl: event.officialUrl,
      highlights: event.highlights,
    }));
    if (this.selectedEvent) {
      this.selectedEvent = this.events.find((e) => e.id === this.selectedEvent?.id) ?? null;
    }
  }

  toggleHeroCarousel(): void {
    this.heroCarouselPaused = !this.heroCarouselPaused;
    if (this.heroCarouselPaused) {
      this.stopHeroCarousel();
    } else {
      this.startHeroCarousel();
    }
  }

  heroCarouselControlAriaLabel(): string {
    if (this.heroCarouselPaused) {
      return this.language === 'BM' ? 'Mainkan destinasi pilihan' : 'Play featured destinations';
    }
    return this.language === 'BM' ? 'Jeda destinasi pilihan' : 'Pause featured destinations';
  }

  private startHeroCarousel(): void {
    this.stopHeroCarousel();
    const osReducedMotion =
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const reducedMotion = this.accessibilityPreferencesService.getPreferences().settings.motion || osReducedMotion;
    if (this.heroCarouselPaused || reducedMotion || this.heroDestinations.length <= 1) {
      return;
    }
    this.heroCarouselTimer = setInterval(() => {
      this.heroSlideIndex = (this.heroSlideIndex + 1) % this.heroDestinations.length;
    }, 6500);
  }

  private stopHeroCarousel(): void {
    if (this.heroCarouselTimer) {
      clearInterval(this.heroCarouselTimer);
      this.heroCarouselTimer = null;
    }
  }

  private singleLineText(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  private sentenceText(text: string): string {
    return this.singleLineText(text).replace(/[.!?]+$/, '');
  }

  private openSheet(sheet: 'verification' | 'events' | 'explore' | 'journey' | 'news' | 'trail'): void {
    this.previousFocusedElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    this.activeSheet = sheet;
    this.uiTimeouts.schedule('sheet-focus', () => {
      const target = sheet === 'verification'
        ? this.verificationSheetRef?.nativeElement
        : sheet === 'events'
          ? this.eventsSheetRef?.nativeElement
          : sheet === 'explore'
            ? this.exploreSheetRef?.nativeElement
            : sheet === 'news'
              ? this.newsSheetRef?.nativeElement
              : sheet === 'trail'
                ? this.trailSheetRef?.nativeElement
                : this.journeySheetRef?.nativeElement;
      target?.focus();
    }, 0);
  }

  private restoreFocus(): void {
    const previousFocusedElement = this.previousFocusedElement;
    this.previousFocusedElement = null;
    this.uiTimeouts.schedule('sheet-focus-restore', () => previousFocusedElement?.focus(), 0);
  }

  private trapSheetFocus(event: KeyboardEvent, sheet: HTMLElement): void {
    const focusableElements = this.getFocusableElements(sheet);

    if (focusableElements.length === 0) {
      event.preventDefault();
      sheet.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    const activeElement = document.activeElement;

    if (event.shiftKey && activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
      return;
    }

    if (!event.shiftKey && activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  private getFocusableElements(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )).filter((element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true');
  }
}
