import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { doc, setDoc } from 'firebase/firestore';
import { Subscription } from 'rxjs';
import { AccessibilityPreferencesService, AppLanguage } from '../services/accessibility-preferences.service';
import { AppStateService, SavedCommunityTip, VerificationSubmission } from '../services/app-state.service';
import { FirebaseService } from '../services/firebase.service';
import {
  TourismDataService,
  TourismDestination,
  TourismNewsCategory,
  TourismNewsItem,
} from '../services/tourism-data.service';

export type AdminSection = 'locations' | 'news' | 'stories' | 'community' | 'verifications';
export type LocationRecordStatus = 'Needs Review' | 'Verified' | 'Conflict' | 'Rejected';

export interface AdminLocationRecord {
  id: string;
  name: string;
  category: string;
  state: string;
  source: 'AI Auto-Crawler' | 'Community Scout' | 'Tourism Malaysia';
  confidence: number;
  hours: string;
  coords: string;
  transitHub: string;
  updatedAt: string;
  status: LocationRecordStatus;
  notes: string;
}

const INITIAL_ADMIN_LOCATIONS: AdminLocationRecord[] = [
  {
    id: 'loc-pasar-seni',
    name: 'Pasar Seni Station & Central Market',
    category: 'Transit & Heritage',
    state: 'Kuala Lumpur',
    source: 'Community Scout',
    confidence: 96,
    hours: '06:00 AM – 11:30 PM',
    coords: '3.1424° N, 101.6956° E',
    transitHub: 'LRT Kelana Jaya / MRT Kajang',
    updatedAt: 'Today, 09:15 AM',
    status: 'Needs Review',
    notes: 'Community scout reported Gate B lift indicator updated; operating hours match GTFS Static feed.',
  },
  {
    id: 'loc-kl-sentral',
    name: 'KL Sentral Main Concourse',
    category: 'Transit Hub',
    state: 'Kuala Lumpur',
    source: 'AI Auto-Crawler',
    confidence: 98,
    hours: '05:30 AM – 12:00 AM',
    coords: '3.1342° N, 101.6861° E',
    transitHub: 'KL Sentral Interchange',
    updatedAt: 'Today, 08:40 AM',
    status: 'Verified',
    notes: 'All 4 rail lines & ERL accessibility signage verified by 12 scouts.',
  },
  {
    id: 'loc-george-town',
    name: 'George Town Clan Jetties',
    category: 'UNESCO Heritage',
    state: 'Penang',
    source: 'AI Auto-Crawler',
    confidence: 89,
    hours: '09:00 AM – 09:00 PM',
    coords: '5.4126° N, 100.3401° E',
    transitHub: 'Rapid Penang CAT Weld Quay',
    updatedAt: 'Yesterday',
    status: 'Conflict',
    notes: 'AI crawler detected 08:30 AM opening while community tip states 09:00 AM. Requires admin confirmation.',
  },
  {
    id: 'loc-melaka-stadthuys',
    name: 'Dutch Square & Stadthuys',
    category: 'Heritage Museum',
    state: 'Melaka',
    source: 'Tourism Malaysia',
    confidence: 99,
    hours: '09:00 AM – 05:30 PM',
    coords: '2.1944° N, 102.2491° E',
    transitHub: 'Panorama Melaka Bus 17',
    updatedAt: '2 days ago',
    status: 'Verified',
    notes: 'Official Visit Malaysia 2026 heritage zone with ramp access verified.',
  },
  {
    id: 'loc-timah-tasoh',
    name: 'Timah Tasoh Lake Eco Jetty',
    category: 'Nature & Eco',
    state: 'Perlis',
    source: 'AI Auto-Crawler',
    confidence: 84,
    hours: '07:00 AM – 07:00 PM',
    coords: '6.5553° N, 100.2179° E',
    transitHub: 'KTM ETS Arau + Bas.My',
    updatedAt: '3 days ago',
    status: 'Needs Review',
    notes: 'New eco-boat jetty schedule discovered from Perlis Tourism portal.',
  },
];

@Component({
  selector: 'app-admin',
  templateUrl: './admin.page.html',
  styleUrls: ['./admin.page.scss'],
  standalone: false,
})
export class AdminPage implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly appState = inject(AppStateService);
  private readonly a11y = inject(AccessibilityPreferencesService);
  private readonly tourismData = inject(TourismDataService);
  private readonly fb = inject(FirebaseService);
  private readonly sub = new Subscription();

  language: AppLanguage = 'EN';
  activeSection: AdminSection = 'locations';
  searchQuery = '';
  statusFilter: 'All' | LocationRecordStatus = 'All';
  locations: AdminLocationRecord[] = [...INITIAL_ADMIN_LOCATIONS];
  selectedLocation: AdminLocationRecord = this.locations[0];
  communityTips: SavedCommunityTip[] = [];
  verificationSubmissions: VerificationSubmission[] = [];
  toast = '';

  // News & Media CMS state
  newsArticles: TourismNewsItem[] = [];
  editingNewsId: string | null = null;
  newsDraft = {
    titleEn: '',
    titleBm: '',
    category: 'media' as TourismNewsCategory,
    date: new Date().toISOString().slice(0, 10),
    datelineCity: 'PUTRAJAYA',
    relatedState: 'Penang',
    image: 'assets/mytravel/melaka.png',
    officialUrl: 'https://www.tourism.gov.my/media',
    excerptEn: '',
    excerptBm: '',
    bodyEn: '',
    bodyBm: '',
  };

  // Heritage Stories CMS state
  allDestinations: TourismDestination[] = [];
  storySearchQuery = '';
  storyStateFilter = 'All';
  selectedDestination: TourismDestination | null = null;
  storyDraft = {
    storyEn: '',
    storyBm: '',
    openHours: '',
    ticketInfo: '',
    nearestHub: '',
  };
  readonly malaysiaStates = [
    'All', 'Penang', 'Selangor', 'Melaka', 'Kuala Lumpur', 'Perak', 'Sabah',
    'Sarawak', 'Johor', 'Kedah', 'Pahang', 'Terengganu', 'Kelantan',
    'Negeri Sembilan', 'Putrajaya', 'Perlis', 'Labuan',
  ];

  ngOnInit(): void {
    this.language = this.a11y.getPreferences().language;
    this.newsArticles = this.tourismData.getNews();
    this.allDestinations = this.tourismData.getAllDestinations();
    if (this.allDestinations.length > 0) {
      this.selectDestinationForStory(this.allDestinations[0]);
    }
    this.sub.add(
      this.tourismData.news$.subscribe((items) => {
        this.newsArticles = items;
      }),
    );
    this.sub.add(
      this.tourismData.destinations$.subscribe((items) => {
        this.allDestinations = items;
        if (!this.selectedDestination && items.length > 0) {
          this.selectDestinationForStory(items[0]);
        }
      }),
    );
    this.refreshData();
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  ionViewWillEnter(): void {
    this.language = this.a11y.getPreferences().language;
    this.refreshData();
  }

  toggleLanguage(): void {
    const next: AppLanguage = this.language === 'EN' ? 'BM' : 'EN';
    this.language = this.a11y.setLanguage(next).language;
  }

  goBackToApp(): void {
    void this.router.navigate(['/tabs/tab4']);
  }

  get needsReviewCount(): number {
    return this.locations.filter((l) => l.status === 'Needs Review').length;
  }

  get verifiedCount(): number {
    return this.locations.filter((l) => l.status === 'Verified').length;
  }

  get conflictCount(): number {
    return this.locations.filter((l) => l.status === 'Conflict').length;
  }

  get aiDiscoveredCount(): number {
    return this.locations.filter((l) => l.source === 'AI Auto-Crawler').length;
  }

  get filteredLocations(): AdminLocationRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.locations.filter((loc) => {
      const matchesStatus = this.statusFilter === 'All' || loc.status === this.statusFilter;
      const matchesQuery = !q
        || loc.name.toLowerCase().includes(q)
        || loc.state.toLowerCase().includes(q)
        || loc.category.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }

  selectLocation(loc: AdminLocationRecord): void {
    this.selectedLocation = loc;
  }

  updateLocationStatus(loc: AdminLocationRecord, status: LocationRecordStatus): void {
    loc.status = status;
    loc.updatedAt = this.language === 'BM' ? 'Baru sahaja' : 'Just now';
    if (this.fb?.db) {
      void setDoc(
        doc(this.fb.db, 'attdatas', loc.id),
        {
          verified_status: status,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      ).catch(() => {
        // Offline / non-admin rules fallback keeps local state updated.
      });
    }
    this.notify(
      this.language === 'BM'
        ? `${loc.name} dikemas kini kepada ${status}.`
        : `${loc.name} marked as ${status}.`,
    );
  }

  approveTip(tip: SavedCommunityTip): void {
    this.appState.updateCommunityTipStatus(tip.id, 'Approved');
    this.refreshData();
    this.notify(
      this.language === 'BM'
        ? `Tip "${tip.location}" diluluskan (+20 Mata Eko diberikan).`
        : `Tip "${tip.location}" approved (+20 Eco-Points awarded).`,
    );
  }

  markTipInReview(tip: SavedCommunityTip): void {
    this.appState.updateCommunityTipStatus(tip.id, 'In review');
    this.refreshData();
    this.notify(
      this.language === 'BM'
        ? `Tip "${tip.location}" dikembalikan ke semakan.`
        : `Tip "${tip.location}" returned to review.`,
    );
  }

  get filteredStoryDestinations(): TourismDestination[] {
    const q = this.storySearchQuery.trim().toLowerCase();
    return this.allDestinations
      .filter((d) => this.storyStateFilter === 'All' || d.state.toLowerCase() === this.storyStateFilter.toLowerCase())
      .filter((d) => !q || d.name.toLowerCase().includes(q) || d.state.toLowerCase().includes(q) || d.nearestHub.toLowerCase().includes(q))
      .slice(0, 40);
  }

  get destinationsWithStoriesCount(): number {
    return this.allDestinations.filter((d) => Boolean(d.backgroundStory?.EN)).length;
  }

  selectDestinationForStory(dest: TourismDestination): void {
    this.selectedDestination = dest;
    this.storyDraft = {
      storyEn: dest.backgroundStory?.EN ?? '',
      storyBm: dest.backgroundStory?.BM ?? '',
      openHours: dest.openHours ?? '',
      ticketInfo: dest.ticketInfo ?? '',
      nearestHub: dest.nearestHub ?? '',
    };
  }

  async saveDestinationStory(): Promise<void> {
    if (!this.selectedDestination) return;
    const en = this.storyDraft.storyEn.trim();
    if (!en) {
      this.notify(this.language === 'BM' ? 'Sila masukkan kisah warisan (EN).' : 'Please enter the English heritage story.');
      return;
    }
    const bm = this.storyDraft.storyBm.trim() || en;
    const result = await this.tourismData.updateDestinationStory(this.selectedDestination.id, {
      backgroundStory: { EN: en, BM: bm },
      openHours: this.storyDraft.openHours,
      ticketInfo: this.storyDraft.ticketInfo,
      nearestHub: this.storyDraft.nearestHub,
    });
    const updated = this.allDestinations.find((d) => d.id === this.selectedDestination?.id);
    if (updated) {
      this.selectedDestination = updated;
    }
    this.notify(
      result.syncedToCloud
        ? (this.language === 'BM' ? 'Kisah warisan disegerakkan ke Firestore & Teroka.' : 'Heritage story synced to Firestore & Explore.')
        : (this.language === 'BM' ? 'Kisah warisan dikemas kini dalam aplikasi (mod setempat).' : 'Heritage story updated live in app (local cache).'),
    );
  }

  editNewsArticle(article: TourismNewsItem): void {
    this.editingNewsId = article.id;
    this.newsDraft = {
      titleEn: article.title.EN,
      titleBm: article.title.BM,
      category: article.category,
      date: article.date,
      datelineCity: article.datelineCity,
      relatedState: article.relatedState || 'Penang',
      image: article.image,
      officialUrl: article.officialUrl,
      excerptEn: article.excerpt.EN,
      excerptBm: article.excerpt.BM,
      bodyEn: article.body.EN,
      bodyBm: article.body.BM,
    };
  }

  resetNewsDraft(): void {
    this.editingNewsId = null;
    this.newsDraft = {
      titleEn: '',
      titleBm: '',
      category: 'media',
      date: new Date().toISOString().slice(0, 10),
      datelineCity: 'PUTRAJAYA',
      relatedState: 'Penang',
      image: 'assets/mytravel/melaka.png',
      officialUrl: 'https://www.tourism.gov.my/media',
      excerptEn: '',
      excerptBm: '',
      bodyEn: '',
      bodyBm: '',
    };
  }

  async publishNews(): Promise<void> {
    const titleEn = this.newsDraft.titleEn.trim();
    const excerptEn = this.newsDraft.excerptEn.trim();
    if (!titleEn || !excerptEn) {
      this.notify(this.language === 'BM' ? 'Tajuk dan ringkasan (EN) diperlukan.' : 'Title and excerpt (EN) are required.');
      return;
    }
    const parsedMonth = Number((this.newsDraft.date || '2026-11-01').split('-')[1]) || 11;
    const badgeMap: Record<TourismNewsCategory, { EN: string; BM: string }> = {
      media: { EN: 'Media Release', BM: 'Siaran Media' },
      trade: { EN: 'Trade Friends', BM: 'Rakan Industri' },
      publication: { EN: 'Official Report', BM: 'Laporan Rasmi' },
    };
    const article: TourismNewsItem = {
      id: this.editingNewsId || `news-cms-${Date.now()}`,
      category: this.newsDraft.category,
      date: this.newsDraft.date || '2026-11-15',
      month: parsedMonth,
      datelineCity: this.newsDraft.datelineCity.trim().toUpperCase() || 'PUTRAJAYA',
      title: { EN: titleEn, BM: this.newsDraft.titleBm.trim() || titleEn },
      excerpt: { EN: excerptEn, BM: this.newsDraft.excerptBm.trim() || excerptEn },
      body: {
        EN: this.newsDraft.bodyEn.trim() || excerptEn,
        BM: this.newsDraft.bodyBm.trim() || this.newsDraft.bodyEn.trim() || excerptEn,
      },
      badge: badgeMap[this.newsDraft.category],
      image: this.newsDraft.image.trim() || 'assets/mytravel/melaka.png',
      officialUrl: this.newsDraft.officialUrl.trim() || 'https://www.tourism.gov.my/media',
      relatedState: this.newsDraft.relatedState || undefined,
    };
    const result = await this.tourismData.publishNewsArticle(article);
    this.resetNewsDraft();
    this.notify(
      result.syncedToCloud
        ? (this.language === 'BM' ? 'Artikel berita diterbitkan ke Firestore & Tab Teroka!' : 'News article published to Firestore & Explore!')
        : (this.language === 'BM' ? 'Artikel berita diterbitkan secara langsung dalam aplikasi.' : 'News article published live in app.'),
    );
  }

  async deleteNews(article: TourismNewsItem): Promise<void> {
    await this.tourismData.deleteNewsArticle(article.id);
    if (this.editingNewsId === article.id) {
      this.resetNewsDraft();
    }
    this.notify(this.language === 'BM' ? 'Artikel berita dipadamkan.' : 'News article removed.');
  }

  private refreshData(): void {
    const state = this.appState.getSnapshot();
    this.communityTips = state.communityTips;
    this.verificationSubmissions = state.verificationSubmissions ?? [];
  }

  private notify(msg: string): void {
    this.toast = msg;
    setTimeout(() => (this.toast = ''), 2600);
  }
}
