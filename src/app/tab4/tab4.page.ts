import { Component, OnDestroy, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { collection, getDocs } from 'firebase/firestore';
import { Subscription } from 'rxjs';
import {
  AccessibilityPreferences,
  AccessibilityPreferencesService,
  AccessibilitySettingKey,
  AppLanguage,
  TextSize,
  createDefaultAccessibilityPreferences,
} from '../services/accessibility-preferences.service';
import { AppStateService, PointTransaction } from '../services/app-state.service';
import { AuthService, UserProfile } from '../services/auth.service';
import { FirebaseService } from '../services/firebase.service';
import { PassportService, ProfileStamp } from '../services/passport.service';
import { TourismDataService } from '../services/tourism-data.service';
import { ManagedTimeouts } from '../shared/utils/managed-timeouts';
import {
  buildChallengeProgress,
  buildTravelProgress,
} from '../shared/utils/travel-progress';

type LocalizedText = Record<AppLanguage, string>;
type ProfileView = 'profile' | 'points' | 'passport' | 'accessibility' | 'challenges' | 'reward';
type TransactionFilter = 'All' | 'Earned' | 'Pending';
type PassportFilter = 'All' | 'States' | 'Federal Territories';
type ProfileMenuItemId =
  | 'community-profile'
  | 'contributions'
  | 'journey-history'
  | 'saved-destinations'
  | 'settings'
  | 'accessibility'
  | 'privacy'
  | 'help'
  | 'admin'
  | 'signout'
  | 'signin';

const REWARD_PROGRESS_TARGET_POINTS = 1000;

const PROFILE_COPY = {
  pageTitle: { EN: 'Profile', BM: 'Profil' },
  pageSubtitle: { EN: 'Manage your account, rewards and digital passport.', BM: 'Urus akaun, ganjaran dan pasport digital anda.' },
  profileProviderBadge: { EN: '--', BM: '--' },
  profileProviderTitle: { EN: 'Profile provider pending', BM: 'Penyedia profil belum disambungkan' },
  profileProviderCopy: {
    EN: 'Name and identity details will appear here when your Firestore profile provider is connected.',
    BM: 'Butiran nama dan identiti akan dipaparkan di sini apabila penyedia profil Firestore anda disambungkan.',
  },
  profileProviderStatus: { EN: 'Awaiting profile identity', BM: 'Menunggu identiti profil' },
  wiraMascotAlt: { EN: 'Wira travel guide mascot', BM: 'Maskot panduan perjalanan Wira' },
  manjaMascotAlt: { EN: 'Manja travel companion mascot', BM: 'Maskot teman perjalanan Manja' },
  challengeMascotAltSuffix: { EN: 'challenge mascot', BM: 'maskot cabaran' },
  ecoPoints: { EN: 'Eco-Points', BM: 'Mata Eko' },
  digitalPassport: { EN: 'Digital Passport', BM: 'Pasport Digital' },
  passportFiveOfSixteen: { EN: '5 of 16', BM: '5 daripada 16' },
  passportProviderPendingLabel: { EN: 'Provider pending', BM: 'Penyedia belum sedia' },
  challengeBannerTitle: { EN: 'VM2026 challenges & rewards', BM: 'Cabaran & ganjaran VM2026' },
  challengeBannerCopy: { EN: 'Complete verified travel, community\nand passport missions.', BM: 'Lengkapkan misi perjalanan, komuniti\ndan pasport yang disahkan.' },
  challengeBannerTitlePending: { EN: 'Rewards provider pending', BM: 'Penyedia ganjaran belum disambungkan' },
  challengeBannerCopyPending: {
    EN: 'Challenge and reward details will appear here when your Firestore rewards provider is connected.',
    BM: 'Butiran cabaran dan ganjaran akan dipaparkan di sini apabila penyedia ganjaran Firestore anda disambungkan.',
  },
  openPrefix: { EN: 'Open', BM: 'Buka' },
  accountSettings: { EN: 'Account & settings', BM: 'Akaun & tetapan' },
  menuContributions: { EN: 'My contributions', BM: 'Sumbangan saya' },
  menuContributionsCopy: { EN: 'Tips, verifications & shared information', BM: 'Tip, pengesahan & maklumat yang dikongsi' },
  menuJourneyHistory: { EN: 'Journey history', BM: 'Sejarah perjalanan' },
  menuJourneyHistoryCopy: { EN: 'Recent journeys & activities', BM: 'Perjalanan & aktiviti terkini' },
  menuSavedDestinations: { EN: 'Saved destinations', BM: 'Destinasi tersimpan' },
  menuSavedDestinationsCopy: { EN: 'Saved notices & destination reminders', BM: 'Notis tersimpan & peringatan destinasi' },
  menuSettings: { EN: 'Settings', BM: 'Tetapan' },
  menuSettingsCopy: { EN: 'Language, alerts & account preferences', BM: 'Bahasa, amaran & pilihan akaun' },
  menuAccessibility: { EN: 'Accessibility', BM: 'Kebolehcapaian' },
  menuAccessibilityCopy: { EN: 'Text size, contrast & accessibility support', BM: 'Saiz teks, kontras & sokongan kebolehcapaian' },
  menuPrivacy: { EN: 'Privacy & data', BM: 'Privasi & data' },
  menuPrivacyCopy: { EN: 'Permissions, privacy & data protection', BM: 'Kebenaran, privasi & perlindungan data' },
  menuHelp: { EN: 'Help', BM: 'Bantuan' },
  menuHelpCopy: { EN: 'FAQs, contact us & guides', BM: 'Soalan lazim, hubungi kami & panduan' },
  menuAdmin: { EN: 'Admin dashboard', BM: 'Papan pemuka pentadbir' },
  menuAdminCopy: { EN: 'Locations, News CMS, heritage stories & moderation', BM: 'Lokasi, CMS Berita, kisah warisan & moderasi' },
  menuSignIn: { EN: 'Sign in', BM: 'Log masuk' },
  menuSignInCopy: { EN: 'Sync your Digital Passport & Eco-Points across devices', BM: 'Segerakkan Pasport Digital & Mata Eko merentas peranti' },
  menuSignOut: { EN: 'Sign out', BM: 'Log keluar' },
  menuSignOutCopy: { EN: 'Sign out of your MyTravel account', BM: 'Log keluar daripada akaun MyTravel anda' },
  rewardsCatalogTitle: { EN: 'VM2026 rewards catalogue', BM: 'Katalog ganjaran VM2026' },
  redeemNow: { EN: 'Redeem', BM: 'Tebus' },
  redeemedLabel: { EN: 'Redeemed ✓', BM: 'Ditebus ✓' },
  needMorePoints: { EN: 'Need {pts} more pts', BM: 'Perlu {pts} mata lagi' },
  rewardRedeemedToast: { EN: 'Reward redeemed! Code: {code}', BM: 'Ganjaran ditebus! Kod: {code}' },
  ecoPointsTitle: { EN: 'Eco-Points', BM: 'Mata Eko' },
  accessibilityLanguageTitle: { EN: 'Accessibility & language', BM: 'Kebolehcapaian & bahasa' },
  challengesTitle: { EN: 'MyTravel Challenges', BM: 'Cabaran MyTravel' },
  rewardTitle: { EN: 'VM2026 Reward', BM: 'Ganjaran VM2026' },
  rewardStatusTitle: { EN: 'Rewards status', BM: 'Status ganjaran' },
  backToProfile: { EN: 'Back to profile', BM: 'Kembali ke profil' },
  currentBalance: { EN: 'Current balance', BM: 'Baki semasa' },
  pointsLabel: { EN: 'points', BM: 'mata' },
  balanceCardCopy: { EN: 'Thank you!\nYour points support sustainable tourism in Malaysia.', BM: 'Terima kasih!\nMata anda menyokong pelancongan lestari di Malaysia.' },
  seasonTitle: { EN: 'VM2026 Challenge Season', BM: 'Musim Cabaran VM2026' },
  seasonTitlePending: { EN: 'Rewards provider pending', BM: 'Penyedia ganjaran belum disambungkan' },
  viewAllMissions: { EN: 'View all missions', BM: 'Lihat semua misi' },
  viewStatus: { EN: 'View status', BM: 'Lihat status' },
  filterAll: { EN: 'All', BM: 'Semua' },
  filterEarned: { EN: 'Earned', BM: 'Diperoleh' },
  filterPending: { EN: 'Pending', BM: 'Menunggu' },
  transactionFiltersAria: { EN: 'Point transaction filters', BM: 'Penapis transaksi mata' },
  transactionFilterPrefix: { EN: 'Filter transactions by', BM: 'Tapis transaksi mengikut' },
  transactionHistory: { EN: 'Transaction history', BM: 'Sejarah transaksi' },
  noTransactions: { EN: 'No {filter} transactions yet.', BM: 'Belum ada transaksi {filter}.' },
  howToEarn: { EN: 'How to earn points', BM: 'Cara mendapatkan mata' },
  earnTransit: { EN: 'Use public transport', BM: 'Gunakan pengangkutan awam' },
  earnTransitCopy: { EN: 'Earn points for verified journeys.', BM: 'Raih mata untuk perjalanan yang disahkan.' },
  earnVisits: { EN: 'Verified visits', BM: 'Lawatan disahkan' },
  earnVisitsCopy: { EN: 'Share and verify places you visit.', BM: 'Kongsi dan sahkan tempat yang anda lawati.' },
  earnCommunity: { EN: 'Community contributions', BM: 'Sumbangan komuniti' },
  earnCommunityCopy: { EN: 'Share useful tips and information.', BM: 'Kongsi tip dan maklumat yang berguna.' },
  earnVerification: { EN: 'Information verification', BM: 'Pengesahan maklumat' },
  earnVerificationCopy: { EN: 'Confirm locations and services.', BM: 'Sahkan lokasi dan perkhidmatan.' },
  menuCommunityProfile: { EN: 'Community Profile & Posts', BM: 'Profil & Kiriman Komuniti' },
  menuCommunityProfileCopy: { EN: 'Manage your travel notes, bio, followers & saved posts', BM: 'Urus nota perjalanan, bio, pengikut & kiriman disimpan' },
  viewRewards: { EN: 'View rewards', BM: 'Lihat ganjaran' },
  passportAll: { EN: 'All', BM: 'Semua' },
  passportStates: { EN: 'States', BM: 'Negeri' },
  passportFederal: { EN: 'Federal Territories', BM: 'Wilayah Persekutuan' },
  passportFiltersAria: { EN: 'Passport region filters', BM: 'Penapis wilayah pasport' },
  passportFilterPrefix: { EN: 'Filter passport stamps by', BM: 'Tapis cop pasport mengikut' },
  passportStampPrefix: { EN: 'Passport stamp', BM: 'Cop pasport' },
  passportStampSelectedState: { EN: 'selected', BM: 'dipilih' },
  passportStampLockedState: { EN: 'locked', BM: 'dikunci' },
  passportStampUnlockedState: { EN: 'unlocked', BM: 'dibuka' },
  passportAllDestinations: { EN: 'All destinations (16)', BM: 'Semua destinasi (16)' },
  passportStateDestinations: { EN: 'States (13)', BM: 'Negeri (13)' },
  passportFederalDestinations: { EN: 'Federal Territories (3)', BM: 'Wilayah Persekutuan (3)' },
  noPassportData: { EN: 'No passport stamps yet.', BM: 'Belum ada cop pasport.' },
  noPassportCopy: {
    EN: 'Passport stamps will appear here when your Firestore passport provider is connected.',
    BM: 'Cop pasport akan dipaparkan di sini apabila penyedia pasport Firestore anda disambungkan.',
  },
  noPassportCopyWithActivity: {
    EN: 'You already have {count} completed local journeys. Passport stamps will appear here when your Firestore passport provider is connected.',
    BM: 'Anda sudah mempunyai {count} perjalanan setempat yang selesai. Cop pasport akan dipaparkan di sini apabila penyedia pasport Firestore anda disambungkan.',
  },
  noChallengeData: { EN: 'No active missions yet.', BM: 'Belum ada misi aktif.' },
  noChallengeCopy: {
    EN: 'Challenge missions will appear here when your Firestore rewards provider is connected.',
    BM: 'Misi cabaran akan dipaparkan di sini apabila penyedia ganjaran Firestore anda disambungkan.',
  },
  noChallengeCopyWithPoints: {
    EN: 'You already have {points} local Eco-Points. Challenge missions will appear here when your Firestore rewards provider is connected.',
    BM: 'Anda sudah mempunyai {points} Mata Eko setempat. Misi cabaran akan dipaparkan di sini apabila penyedia ganjaran Firestore anda disambungkan.',
  },
  noRewardData: { EN: 'No reward progress yet.', BM: 'Belum ada kemajuan ganjaran.' },
  noRewardCopy: {
    EN: 'Reward details will appear here when your Firestore rewards provider is connected.',
    BM: 'Butiran ganjaran akan dipaparkan di sini apabila penyedia ganjaran Firestore anda disambungkan.',
  },
  noRewardCopyWithPoints: {
    EN: 'You already have {points} of {target} local Eco-Points recorded. Reward details will appear here when your Firestore rewards provider is connected.',
    BM: 'Anda sudah mempunyai {points} daripada {target} Mata Eko setempat direkodkan. Butiran ganjaran akan dipaparkan di sini apabila penyedia ganjaran Firestore anda disambungkan.',
  },
  manjaGuide: { EN: 'Manja guide', BM: 'Panduan Manja' },
  manjaGuideCopy: { EN: 'Verified stamps unlock regional badges and rewards.', BM: 'Cop yang disahkan membuka lencana dan ganjaran serantau.' },
  appLanguage: { EN: 'App language', BM: 'Bahasa aplikasi' },
  appLanguageOptionsAria: { EN: 'App language options', BM: 'Pilihan bahasa aplikasi' },
  malay: { EN: 'Malay (BM)', BM: 'Bahasa Melayu (BM)' },
  english: { EN: 'English (EN)', BM: 'Bahasa Inggeris (EN)' },
  textSize: { EN: 'Text size', BM: 'Saiz teks' },
  textSizePrefix: { EN: 'Set text size to', BM: 'Tetapkan saiz teks kepada' },
  languagePrefix: { EN: 'Switch app language to', BM: 'Tukar bahasa aplikasi kepada' },
  textStandard: { EN: 'Standard', BM: 'Standard' },
  textLarge: { EN: 'Large', BM: 'Besar' },
  textExtraLarge: { EN: 'Extra large', BM: 'Sangat besar' },
  accessibilitySettings: { EN: 'Accessibility settings', BM: 'Tetapan kebolehcapaian' },
  accessibilityTogglePrefix: { EN: 'Toggle', BM: 'Togol' },
  highContrast: { EN: 'High contrast', BM: 'Kontras tinggi' },
  highContrastCopy: { EN: 'Increase color contrast for readability.', BM: 'Tingkatkan kontras warna untuk kebolehbacaan.' },
  reduceMotion: { EN: 'Reduce motion', BM: 'Kurangkan pergerakan' },
  reduceMotionCopy: { EN: 'Limit animations and screen transitions.', BM: 'Hadkan animasi dan peralihan skrin.' },
  underlineLinks: { EN: 'Underline links', BM: 'Gariskan pautan' },
  underlineLinksCopy: { EN: 'Always underline links and actions.', BM: 'Sentiasa gariskan pautan dan tindakan.' },
  screenReader: { EN: 'Enhanced screen reader', BM: 'Pembaca skrin dipertingkat' },
  screenReaderCopy: { EN: 'Improve screen reader compatibility.', BM: 'Tingkatkan keserasian pembaca skrin.' },
  voiceGuidance: { EN: 'Voice guidance', BM: 'Panduan suara' },
  voiceGuidanceCopy: { EN: 'Get voice guidance while navigating.', BM: 'Dapatkan panduan suara semasa bernavigasi.' },
  wheelchairRoutes: { EN: 'Wheelchair-accessible routes', BM: 'Laluan mesra kerusi roda' },
  wheelchairRoutesCopy: { EN: 'Prioritize wheelchair-accessible routes.', BM: 'Utamakan laluan mesra kerusi roda.' },
  preview: { EN: 'Preview', BM: 'Pratonton' },
  previewTitle: { EN: 'Public transport journey', BM: 'Perjalanan pengangkutan awam' },
  previewCopy: { EN: 'Easily plan journeys using public transport across Malaysia.', BM: 'Rancang perjalanan dengan mudah menggunakan pengangkutan awam di seluruh Malaysia.' },
  savedPreferenceEffects: { EN: 'Saved preference effects', BM: 'Kesan pilihan tersimpan' },
  savedPreferenceEffectsCopy: { EN: 'High contrast, reduced motion, underline support, and accessible-route defaults apply across the app when enabled.', BM: 'Kontras tinggi, gerakan dikurangkan, sokongan garis bawah dan laluan mesra akses digunakan di seluruh aplikasi apabila diaktifkan.' },
  accessibilityStatusDefaultTitle: { EN: 'Default preferences active', BM: 'Pilihan lalai sedang digunakan' },
  accessibilityStatusDefaultCopy: {
    EN: 'This device is currently using the default accessibility preferences.',
    BM: 'Peranti ini sedang menggunakan pilihan kebolehcapaian lalai.',
  },
  accessibilityStatusSavedTitle: { EN: 'Custom preferences active', BM: 'Pilihan tersuai sedang digunakan' },
  accessibilityStatusSavedCopy: {
    EN: 'Your saved accessibility preferences are active. Reset to return to the app defaults.',
    BM: 'Pilihan kebolehcapaian tersimpan anda sedang digunakan. Tetapkan semula untuk kembali ke lalai aplikasi.',
  },
  accessibilityStatusUnsavedTitle: { EN: 'Changes ready to save', BM: 'Perubahan sedia untuk disimpan' },
  accessibilityStatusUnsavedCopy: {
    EN: 'Save to apply your latest accessibility updates across the app.',
    BM: 'Simpan untuk menggunakan kemas kini kebolehcapaian terkini anda di seluruh aplikasi.',
  },
  saveSettings: { EN: 'Save settings', BM: 'Simpan tetapan' },
  resetDefaults: { EN: 'Reset to defaults', BM: 'Tetapkan semula ke lalai' },
  challengeHeroTitle: { EN: 'Explore Malaysia.\nCreate positive impact.', BM: 'Terokai Malaysia.\nCipta impak positif.' },
  challengeHeroPendingTitle: { EN: 'Rewards provider pending', BM: 'Penyedia ganjaran belum disambungkan' },
  seasonProgress: { EN: 'Season progress', BM: 'Kemajuan musim' },
  seasonProgressPending: { EN: 'Waiting for rewards data', BM: 'Menunggu data ganjaran' },
  localPointsProgress: { EN: 'Local points progress', BM: 'Kemajuan mata setempat' },
  activeMissions: { EN: 'Active missions', BM: 'Misi aktif' },
  activeMissionsPending: { EN: 'Rewards status', BM: 'Status ganjaran' },
  missionHeritage: { EN: 'Heritage by public transport', BM: 'Warisan dengan pengangkutan awam' },
  missionHeritageCopy: { EN: 'Visit 3 heritage sites using MRT, LRT, KTM or bus.', BM: 'Lawati 3 lokasi warisan menggunakan MRT, LRT, KTM atau bas.' },
  missionCommunity: { EN: 'Community supports community', BM: 'Komuniti menyokong komuniti' },
  missionCommunityCopy: { EN: 'Share 2 useful tips approved by the community.', BM: 'Kongsi 2 tip berguna yang diluluskan oleh komuniti.' },
  missionExplore: { EN: 'Explore new states', BM: 'Teroka negeri baharu' },
  missionExploreCopy: { EN: 'Earn 2 Digital Passport stamps from new states.', BM: 'Raih 2 cop Pasport Digital dari negeri baharu.' },
  nextReward: { EN: 'Next reward', BM: 'Ganjaran seterusnya' },
  nextRewardTitle: { EN: 'Wira & Manja Badge', BM: 'Lencana Wira & Manja' },
  nextRewardCopy: { EN: 'Reach 1,000 season points to unlock the VM2026 collectible badge.', BM: 'Capai 1,000 mata musim untuk membuka lencana koleksi VM2026.' },
  collectibleBadge: { EN: 'Collectible Badge', BM: 'Lencana Koleksi' },
  rewardHeroCopy: { EN: 'Official digital badge for your MyTravel profile and Digital Passport collection.', BM: 'Lencana digital rasmi untuk profil MyTravel dan koleksi Pasport Digital anda.' },
  yourProgress: { EN: 'Your progress', BM: 'Kemajuan anda' },
  howToUnlock: { EN: 'How to unlock', BM: 'Cara membuka' },
  unlockOne: { EN: 'Complete missions', BM: 'Lengkapkan misi' },
  unlockOneCopy: { EN: 'Tourism, travel, community or passport missions.', BM: 'Misi pelancongan, perjalanan, komuniti atau pasport.' },
  unlockTwo: { EN: 'Wait for verification', BM: 'Tunggu pengesahan' },
  unlockTwoCopy: { EN: 'Points are credited after review.', BM: 'Mata dikreditkan selepas semakan.' },
  unlockThree: { EN: 'Redeem securely', BM: 'Tebus dengan selamat' },
  unlockThreeCopy: { EN: 'Rewards are recorded in account history.', BM: 'Ganjaran direkodkan dalam sejarah akaun.' },
  digitalRewardsFirst: { EN: 'Digital rewards first', BM: 'Ganjaran digital diutamakan' },
  digitalRewardsFirstCopy: { EN: 'No purchase required. Physical rewards, if offered, will show clear stock and terms.', BM: 'Tiada pembelian diperlukan. Ganjaran fizikal, jika ditawarkan, akan memaparkan stok dan terma yang jelas.' },
  backToChallenges: { EN: 'Back to challenges', BM: 'Kembali ke cabaran' },
  signOutComplete: {
    EN: 'Signed out on this device. Offline travel activity was cleared.',
    BM: 'Log keluar pada peranti ini. Aktiviti perjalanan luar talian telah dipadamkan.',
  },
  accessibilitySaved: { EN: 'Accessibility settings saved and applied', BM: 'Tetapan kebolehcapaian disimpan dan digunakan' },
  accessibilityReset: { EN: 'Accessibility settings reset to defaults', BM: 'Tetapan kebolehcapaian ditetapkan semula ke lalai' },
  stampSelected: { EN: '{name} stamp selected', BM: 'Cop {name} dipilih' },
  stampLocked: { EN: '{name} stamp is still locked', BM: 'Cop {name} masih dikunci' },
  transactionPublicTransport: { EN: 'Public transport journey', BM: 'Perjalanan pengangkutan awam' },
  transactionVerifiedTip: { EN: 'Verified travel tip', BM: 'Tip perjalanan disahkan' },
  transactionVerification: { EN: 'MyTravel Verification', BM: 'Pengesahan MyTravel' },
  transactionTipSubmitted: { EN: 'Travel tip submitted', BM: 'Tip perjalanan dihantar' },
  approvedContributionSingular: { EN: 'approved contribution', BM: 'sumbangan diluluskan' },
  approvedContributionPlural: { EN: 'approved contributions', BM: 'sumbangan diluluskan' },
  pendingReviewSingular: { EN: 'pending review', BM: 'menunggu semakan' },
  pendingReviewPlural: { EN: 'pending reviews', BM: 'menunggu semakan' },
  completedJourneySingular: { EN: 'completed journey', BM: 'perjalanan selesai' },
  completedJourneyPlural: { EN: 'completed journeys', BM: 'perjalanan selesai' },
  savedNoticeSingular: { EN: 'saved notice', BM: 'notis tersimpan' },
  savedNoticePlural: { EN: 'saved notices', BM: 'notis tersimpan' },
  savedNoticeReadyCopy: { EN: 'ready to revisit', BM: 'sedia untuk disemak semula' },
  savedNoticeEmptyCopy: { EN: 'Save travel notices in Community for quick access here.', BM: 'Simpan notis perjalanan di Komuniti untuk akses pantas di sini.' },
  activeHelperSingular: { EN: 'accessibility helper active', BM: 'bantuan kebolehcapaian aktif' },
  activeHelperPlural: { EN: 'accessibility helpers active', BM: 'bantuan kebolehcapaian aktif' },
  ecoPointsEarnedSummary: { EN: 'Eco-Points earned', BM: 'Mata Eko diperoleh' },
} as const;

interface AccessibilityOption {
  key: AccessibilitySettingKey;
  title: LocalizedText;
  description: LocalizedText;
}

interface ProfileMenuItem {
  id: ProfileMenuItemId;
  title: LocalizedText;
  description: LocalizedText;
  icon: string;
  action: 'route' | 'view' | 'signout';
  target: string;
}



interface ProfileTransaction {
  title: LocalizedText;
  subtitle: LocalizedText;
  points: string;
  accent: string;
  status: 'Earned' | 'Pending';
}

interface ChallengeMission {
  title: LocalizedText;
  description: LocalizedText;
  progress: string;
  reward: LocalizedText;
  image: string;
  progressWidth: string;
}

interface UnlockStep {
  number: string;
  title: LocalizedText;
  description: LocalizedText;
}

interface RedeemableReward {
  id: string;
  cost: number;
  code: string;
  image: string;
  title: LocalizedText;
  subtitle: LocalizedText;
}

const VM2026_REWARDS_CATALOG: RedeemableReward[] = [
  {
    id: 'reward-wira-manja-badge',
    cost: 80,
    code: 'VM26-WIRA-01',
    image: 'assets/mytravel/wira-wave.webp',
    title: { EN: 'Wira & Manja Digital Badge', BM: 'Lencana Digital Wira & Manja' },
    subtitle: { EN: 'Official VM2026 profile seal & digital passport frame.', BM: 'Mohor profil VM2026 rasmi & bingkai pasport digital.' },
  },
  {
    id: 'reward-rapidkl-eco-pass',
    cost: 200,
    code: 'MYT-ECO-KL26',
    image: 'assets/mytravel/transit-map.png',
    title: { EN: 'Rapid KL Eco-Commuter Voucher', BM: 'Baucar Komuter Eko Rapid KL' },
    subtitle: { EN: 'RM5 transit credit rebate for verified rail & bus journeys.', BM: 'Rebat kredit transit RM5 untuk perjalanan rel & bas disahkan.' },
  },
  {
    id: 'reward-heritage-museum-pass',
    cost: 350,
    code: 'MYT-HERIT-26',
    image: 'assets/mytravel/melaka.png',
    title: { EN: 'Heritage Museum Priority Entry', BM: 'Kemasukan Keutamaan Muzium Warisan' },
    subtitle: { EN: 'Complimentary entry pass for Melaka & Penang heritage galleries.', BM: 'Pas masuk percuma untuk galeri warisan Melaka & Pulau Pinang.' },
  },
  {
    id: 'reward-vm2026-ambassador',
    cost: 1000,
    code: 'VM26-AMB-PRO',
    image: 'assets/mytravel/manja-cheer.webp',
    title: { EN: 'VM2026 Sustainable Ambassador', BM: 'Duta Lestari VM2026' },
    subtitle: { EN: 'Exclusive national tourism ambassador badge & partner perks.', BM: 'Lencana duta pelancongan negara eksklusif & ganjaran rakan kongsi.' },
  },
];

interface ProviderCollection<T> {
  connected: boolean;
  items: T[];
}

interface RewardsProgressData {
  connected: boolean;
  missions: ChallengeMission[];
  unlockSteps: UnlockStep[];
}

@Component({
  selector: 'app-tab4',
  templateUrl: 'tab4.page.html',
  styleUrls: ['tab4.page.scss'],
  standalone: false,
})
export class Tab4Page implements OnDestroy {
  @ViewChild('profileContent') private profileContent?: any;

  private readonly accessibilityPreferencesService = inject(AccessibilityPreferencesService);
  private readonly appStateService = inject(AppStateService);
  private readonly authService = inject(AuthService);
  private readonly fb = inject(FirebaseService);
  private readonly passportService = inject(PassportService);
  private readonly tourismDataService = inject(TourismDataService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly routeSubscription = new Subscription();
  private readonly uiTimeouts = new ManagedTimeouts();
  private readonly defaultAccessibilityPreferences = createDefaultAccessibilityPreferences();
  readonly copy = PROFILE_COPY;
  readonly textSizes: TextSize[] = ['Standard', 'Large', 'Extra large'];
  readonly accessibilityOptions: AccessibilityOption[] = [
    { key: 'contrast', title: this.copy.highContrast, description: this.copy.highContrastCopy },
    { key: 'motion', title: this.copy.reduceMotion, description: this.copy.reduceMotionCopy },
    { key: 'underline', title: this.copy.underlineLinks, description: this.copy.underlineLinksCopy },
    { key: 'reader', title: this.copy.screenReader, description: this.copy.screenReaderCopy },
    { key: 'voice', title: this.copy.voiceGuidance, description: this.copy.voiceGuidanceCopy },
    { key: 'wheelchair', title: this.copy.wheelchairRoutes, description: this.copy.wheelchairRoutesCopy },
  ];

  currentUser: UserProfile | null = this.authService.currentUser;

  get isAuthenticated(): boolean {
    return this.authService.isAuthenticated;
  }

  get isAdmin(): boolean {
    return this.authService.isAdmin;
  }

  get menuItems(): ProfileMenuItem[] {
    const items: ProfileMenuItem[] = [
      { id: 'community-profile', title: this.copy.menuCommunityProfile, description: this.copy.menuCommunityProfileCopy, icon: 'person-circle-outline', action: 'route', target: '/tabs/tab3?view=creator' },
      { id: 'contributions', title: this.copy.menuContributions, description: this.copy.menuContributionsCopy, icon: 'chatbubbles-outline', action: 'route', target: '/tabs/profile/my-contributions' },
      { id: 'journey-history', title: this.copy.menuJourneyHistory, description: this.copy.menuJourneyHistoryCopy, icon: 'time-outline', action: 'route', target: '/tabs/profile/journey-history' },
      { id: 'saved-destinations', title: this.copy.menuSavedDestinations, description: this.copy.menuSavedDestinationsCopy, icon: 'bookmark-outline', action: 'route', target: '/tabs/profile/saved-destinations' },
      { id: 'settings', title: this.copy.menuSettings, description: this.copy.menuSettingsCopy, icon: 'settings-outline', action: 'route', target: '/tabs/profile/settings' },
      { id: 'accessibility', title: this.copy.menuAccessibility, description: this.copy.menuAccessibilityCopy, icon: 'accessibility-outline', action: 'view', target: 'accessibility' },
      { id: 'privacy', title: this.copy.menuPrivacy, description: this.copy.menuPrivacyCopy, icon: 'shield-outline', action: 'route', target: '/tabs/profile/privacy' },
      { id: 'help', title: this.copy.menuHelp, description: this.copy.menuHelpCopy, icon: 'help-circle-outline', action: 'route', target: '/tabs/profile/help' },
    ];
    if (this.isAdmin) {
      items.push({ id: 'admin', title: this.copy.menuAdmin, description: this.copy.menuAdminCopy, icon: 'shield-checkmark-outline', action: 'route', target: '/admin' });
    }
    if (this.isAuthenticated) {
      items.push({ id: 'signout', title: this.copy.menuSignOut, description: this.copy.menuSignOutCopy, icon: 'log-out-outline', action: 'signout', target: '' });
    } else {
      items.push({ id: 'signin', title: this.copy.menuSignIn, description: this.copy.menuSignInCopy, icon: 'log-in-outline', action: 'route', target: '/login' });
    }
    return items;
  }
  rewardsCatalog: RedeemableReward[] = [...VM2026_REWARDS_CATALOG];
  private rewardsSyncedFromRemote = false;
  redeemedRewardIds: string[] = [];
  savedTotalCount = 0;
  stamps: ProfileStamp[] = [];
  challengeMissions: ChallengeMission[] = [];
  unlockSteps: UnlockStep[] = [];
  passportProviderConnected = false;
  rewardsProviderConnected = false;
  view: ProfileView = 'profile';
  language: AppLanguage = 'EN';
  selectedAppLanguage: AppLanguage = 'EN';
  toast = '';
  manjaBurstActive = false;
  textSize: TextSize = 'Standard';
  transactionFilter: TransactionFilter = 'All';
  passportFilter: PassportFilter = 'All';
  ecoPoints = 0;
  settings = createDefaultAccessibilityPreferences().settings;
  selectedStamp: ProfileStamp | null = null;
  transactions: ProfileTransaction[] = [];
  approvedContributionCount = 0;
  pendingContributionCount = 0;
  journeyHistoryCount = 0;
  journeyHistoryPoints = 0;
  savedNoticeCount = 0;
  private appliedAccessibilityPreferences = this.cloneAccessibilityPreferences(this.defaultAccessibilityPreferences);

  getProfileSubtitle(): string {
    if (!this.isAuthenticated || !this.currentUser) {
      return this.language === 'BM'
        ? 'Sambung akaun untuk segerakkan pasport & mata eko'
        : 'Connect account to sync passport & eco-points';
    }

    if (this.currentUser.travelerType === 'malaysian') {
      const state = this.currentUser.homeState || 'Malaysia';
      const method = this.currentUser.verificationMethod || 'MyKad';
      const masked = this.currentUser.maskedIdNumber ? ` · ${this.currentUser.maskedIdNumber}` : '';
      return this.language === 'BM'
        ? `${state} · Disahkan ${method}${masked}`
        : `${state} · ${method} Verified${masked}`;
    } else if (this.currentUser.travelerType === 'foreign') {
      const country = this.currentUser.nationality || 'International';
      const method = this.currentUser.verificationMethod || 'Passport';
      const masked = this.currentUser.maskedIdNumber ? ` · ${this.currentUser.maskedIdNumber}` : '';
      return this.language === 'BM'
        ? `${country} · Disahkan ${method}${masked}`
        : `${country} · ${method} Verified${masked}`;
    }

    return this.currentUser.email || (this.language === 'BM' ? 'Pengembara Disahkan' : 'Verified Traveler');
  }

  getUserTypeBadgeLabel(): string {
    if (!this.currentUser) return '';
    if (this.currentUser.travelerType === 'malaysian') {
      return this.language === 'BM' ? '🇲🇾 Warganegara Malaysia · Disahkan' : '🇲🇾 Malaysian Citizen · Verified';
    }
    if (this.currentUser.travelerType === 'foreign') {
      return this.language === 'BM' ? '🌐 Pelancong Luar Negara · Disahkan' : '🌐 Foreign Traveller · Verified';
    }
    return this.language === 'BM' ? 'Disahkan Firebase' : 'Firebase Verified';
  }

  private _filteredTxCache: { key: string; ref: ProfileTransaction[]; result: ProfileTransaction[] } | null = null;
  private _stateStampsCache: { key: string; ref: ProfileStamp[]; result: ProfileStamp[] } | null = null;
  private _federalStampsCache: { key: string; ref: ProfileStamp[]; result: ProfileStamp[] } | null = null;

  trackById(_index: number, item: { id: string }): string {
    return item.id;
  }

  trackByIndex(index: number): number {
    return index;
  }

  trackByText(_index: number, value: string): string {
    return value;
  }

  get filteredTransactions(): ProfileTransaction[] {
    if (this.transactionFilter === 'All') {
      return this.transactions;
    }
    const key = `${this.transactions.length}|${this.transactionFilter}`;
    if (this._filteredTxCache && this._filteredTxCache.ref === this.transactions && this._filteredTxCache.key === key) {
      return this._filteredTxCache.result;
    }
    const result = this.transactions.filter((transaction) => transaction.status === this.transactionFilter);
    this._filteredTxCache = { key, ref: this.transactions, result };
    return result;
  }

  private readonly federalOrder = ['kuala-lumpur', 'putrajaya', 'labuan'];

  get filteredStamps(): ProfileStamp[] {
    if (this.passportFilter === 'All') {
      return this.stamps;
    }

    return this.stamps.filter((stamp) => stamp.region === (this.passportFilter === 'States' ? 'state' : 'federal'));
  }

  get stateStamps(): ProfileStamp[] {
    const key = `${this.stamps.length}|${this.language}`;
    if (this._stateStampsCache && this._stateStampsCache.ref === this.stamps && this._stateStampsCache.key === key) {
      return this._stateStampsCache.result;
    }
    const result = this.stamps
      .filter((stamp) => stamp.region === 'state')
      .sort((a, b) => this.stampDisplayName(a).localeCompare(this.stampDisplayName(b)));
    this._stateStampsCache = { key, ref: this.stamps, result };
    return result;
  }

  get federalStamps(): ProfileStamp[] {
    const key = `${this.stamps.length}`;
    if (this._federalStampsCache && this._federalStampsCache.ref === this.stamps && this._federalStampsCache.key === key) {
      return this._federalStampsCache.result;
    }
    const result = this.stamps
      .filter((stamp) => stamp.region === 'federal')
      .sort((a, b) => {
        const ai = this.federalOrder.indexOf(a.id);
        const bi = this.federalOrder.indexOf(b.id);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
    this._federalStampsCache = { key, ref: this.stamps, result };
    return result;
  }

  get showStateSection(): boolean {
    return (this.passportFilter === 'All' || this.passportFilter === 'States') && this.stateStamps.length > 0;
  }

  get showFederalSection(): boolean {
    return (this.passportFilter === 'All' || this.passportFilter === 'Federal Territories') && this.federalStamps.length > 0;
  }

  get showFeatureAfterStates(): boolean {
    if (!this.showStateSection) {
      return false;
    }
    if (!this.showFederalSection) {
      return true;
    }
    return this.selectedStamp?.region !== 'federal';
  }

  stampDisplayName(stamp: ProfileStamp): string {
    if (stamp.id === 'penang' && this.language === 'BM') {
      return 'Pulau Pinang';
    }
    return stamp.name;
  }

  stampSealConfig(stamp: ProfileStamp): {
    color: string;
    topText: string;
    bottomText: string;
    emblem: 'fortress' | 'heritage' | 'towers' | 'mosque' | 'mountain' | 'palace' | 'nature';
  } {
    const configs: Record<string, { color: string; topText: string; bottomText: string; emblem: 'fortress' | 'heritage' | 'towers' | 'mosque' | 'mountain' | 'palace' | 'nature' }> = {
      melaka: { color: '#174ea6', topText: 'MELAKA', bottomText: 'WARISAN DUNIA', emblem: 'fortress' },
      penang: { color: '#6b21a8', topText: 'PULAU PINANG', bottomText: 'GEORGE TOWN', emblem: 'heritage' },
      perlis: { color: '#d92d20', topText: 'PERLIS', bottomText: 'NEGERI INDAH', emblem: 'mountain' },
      selangor: { color: '#ea8c00', topText: 'SELANGOR', bottomText: 'BERSEJARAH', emblem: 'mosque' },
      'kuala-lumpur': { color: '#d92d20', topText: 'KUALA LUMPUR', bottomText: 'WILAYAH PERSEKUTUAN', emblem: 'towers' },
      johor: { color: '#1d4ed8', topText: 'JOHOR', bottomText: 'DARUL TAZIM', emblem: 'palace' },
      kedah: { color: '#15803d', topText: 'KEDAH', bottomText: 'JELAPANG PADI', emblem: 'nature' },
      kelantan: { color: '#b45309', topText: 'KELANTAN', bottomText: 'SERAMBI MEKAH', emblem: 'palace' },
      'negeri-sembilan': { color: '#b91c1c', topText: 'N. SEMBILAN', bottomText: 'ADAT PERPATIH', emblem: 'palace' },
      pahang: { color: '#0f766e', topText: 'PAHANG', bottomText: 'TAMAN NEGARA', emblem: 'nature' },
      perak: { color: '#0369a1', topText: 'PERAK', bottomText: 'DARUL RIDZUAN', emblem: 'heritage' },
      sabah: { color: '#0284c7', topText: 'SABAH', bottomText: 'NEGERI DI BAWAH BAYU', emblem: 'mountain' },
      sarawak: { color: '#c2410c', topText: 'SARAWAK', bottomText: 'BUMI KENYALANG', emblem: 'nature' },
      terengganu: { color: '#0e7490', topText: 'TERENGGANU', bottomText: 'PESISIR INDAH', emblem: 'mosque' },
      putrajaya: { color: '#be185d', topText: 'PUTRAJAYA', bottomText: 'BANDAR PINTAR', emblem: 'mosque' },
      labuan: { color: '#1e40af', topText: 'LABUAN', bottomText: 'MUTIARA LAUT', emblem: 'heritage' },
    };
    return configs[stamp.id] ?? {
      color: '#174ea6',
      topText: stamp.name.toUpperCase(),
      bottomText: 'MALAYSIA',
      emblem: 'heritage',
    };
  }

  formatStampEarnedDate(unlockedAt?: string): string {
    if (!unlockedAt) {
      return this.language === 'BM' ? 'Cop dikumpul' : 'Stamp collected';
    }
    const parsed = new Date(`${unlockedAt}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
      return this.language === 'BM' ? `Diperoleh pada ${unlockedAt}` : `Earned on ${unlockedAt}`;
    }
    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthsBm = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
    const day = parsed.getDate();
    const month = (this.language === 'BM' ? monthsBm : monthsEn)[parsed.getMonth()];
    const year = parsed.getFullYear();
    return this.language === 'BM'
      ? `Diperoleh pada ${day} ${month} ${year}`
      : `Earned on ${day} ${month} ${year}`;
  }

  get passportTotalCount(): number {
    return this.stamps.length;
  }

  get passportCollectedCount(): number {
    return this.stamps.filter((stamp) => stamp.active).length;
  }

  get passportStateCount(): number {
    return this.stamps.filter((stamp) => stamp.region === 'state').length;
  }

  get passportFederalCount(): number {
    return this.stamps.filter((stamp) => stamp.region === 'federal').length;
  }

  get passportProgressWidth(): string {
    if (!this.passportProviderConnected || this.passportTotalCount === 0) {
      return '0%';
    }

    return `${Math.round((this.passportCollectedCount / this.passportTotalCount) * 100)}%`;
  }

  get passportStatusLabel(): string {
    if (!this.passportProviderConnected || this.passportTotalCount === 0) {
      return this.t(this.copy.passportProviderPendingLabel);
    }

    return `${this.passportCollectedCount}/${this.passportTotalCount}`;
  }

  get seasonProgressWidth(): string {
    return this.progressWidth(this.ecoPoints, REWARD_PROGRESS_TARGET_POINTS);
  }

  get challengeBannerTitleLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.challengeBannerTitle)
      : this.t(this.copy.challengeBannerTitlePending);
  }

  get challengeBannerCopyLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.challengeBannerCopy)
      : this.t(this.copy.challengeBannerCopyPending);
  }

  get seasonCardTitleLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.seasonTitle)
      : this.t(this.copy.seasonTitlePending);
  }

  get seasonCardActionLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.viewAllMissions)
      : this.t(this.copy.viewStatus);
  }

  get challengeHeroTitleLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.challengeHeroTitle)
      : this.t(this.copy.challengeHeroPendingTitle);
  }

  get challengeHeroStatusLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.seasonProgress)
      : this.ecoPoints > 0
        ? this.t(this.copy.localPointsProgress)
        : this.t(this.copy.seasonProgressPending);
  }

  get challengeSectionLabel(): string {
    return this.rewardsProviderConnected
      ? this.t(this.copy.activeMissions)
      : this.t(this.copy.activeMissionsPending);
  }

  get passportEmptyStateCopyLabel(): string {
    if (this.journeyHistoryCount === 0) {
      return this.t(this.copy.noPassportCopy);
    }

    return this.t(this.copy.noPassportCopyWithActivity).replace(
      '{count}',
      String(this.journeyHistoryCount),
    );
  }

  get challengeEmptyStateCopyLabel(): string {
    if (this.ecoPoints === 0) {
      return this.t(this.copy.noChallengeCopy);
    }

    return this.t(this.copy.noChallengeCopyWithPoints).replace(
      '{points}',
      this.ecoPoints.toLocaleString(),
    );
  }

  get rewardEmptyStateCopyLabel(): string {
    if (this.ecoPoints === 0) {
      return this.t(this.copy.noRewardCopy);
    }

    return this.t(this.copy.noRewardCopyWithPoints)
      .replace('{points}', this.ecoPoints.toLocaleString())
      .replace('{target}', REWARD_PROGRESS_TARGET_POINTS.toLocaleString());
  }

  get rewardProgressSummaryLabel(): string {
    return `${this.ecoPoints.toLocaleString()}/${REWARD_PROGRESS_TARGET_POINTS.toLocaleString()} ${this.t(this.copy.pointsLabel)}`;
  }

  get viewTitle(): string {
    switch (this.view) {
      case 'points':
        return this.t(this.copy.ecoPointsTitle);
      case 'passport':
        return this.t(this.copy.digitalPassport);
      case 'accessibility':
        return this.t(this.copy.accessibilityLanguageTitle);
      case 'challenges':
        return this.t(this.copy.challengesTitle);
      case 'reward':
        return this.rewardsProviderConnected
          ? this.t(this.copy.rewardTitle)
          : this.t(this.copy.rewardStatusTitle);
      default:
        return this.t(this.copy.pageTitle);
    }
  }

  get passportSectionLabel(): string {
    switch (this.passportFilter) {
      case 'States':
        return `${this.t(this.copy.passportStates)} (${this.passportStateCount})`;
      case 'Federal Territories':
        return `${this.t(this.copy.passportFederal)} (${this.passportFederalCount})`;
      default:
        return `${this.t(this.copy.passportAll)} (${this.passportTotalCount})`;
    }
  }

  get hasPendingAccessibilityChanges(): boolean {
    return !this.accessibilityPreferencesEqual(this.buildAccessibilityPreferences(), this.appliedAccessibilityPreferences);
  }

  get canResetAccessibilitySettings(): boolean {
    return !this.accessibilityPreferencesEqual(this.buildAccessibilityPreferences(), this.defaultAccessibilityPreferences);
  }

  get accessibilityStatusTitleLabel(): string {
    if (this.hasPendingAccessibilityChanges) {
      return this.t(this.copy.accessibilityStatusUnsavedTitle);
    }

    if (this.canResetAccessibilitySettings) {
      return this.t(this.copy.accessibilityStatusSavedTitle);
    }

    return this.t(this.copy.accessibilityStatusDefaultTitle);
  }

  get accessibilityStatusCopyLabel(): string {
    if (this.hasPendingAccessibilityChanges) {
      return this.t(this.copy.accessibilityStatusUnsavedCopy);
    }

    if (this.canResetAccessibilitySettings) {
      return this.t(this.copy.accessibilityStatusSavedCopy);
    }

    return this.t(this.copy.accessibilityStatusDefaultCopy);
  }

  get previewCardHeadingLabel(): string {
    return this.translateFor(this.copy.preview, this.selectedAppLanguage);
  }

  get previewCardTitleLabel(): string {
    return this.translateFor(this.copy.previewTitle, this.selectedAppLanguage);
  }

  get previewCardCopyLabel(): string {
    return this.translateFor(this.copy.previewCopy, this.selectedAppLanguage);
  }

  constructor() {
    this.applyAccessibilityPreferences(this.accessibilityPreferencesService.getPreferences());
    this.refreshAppState();

    this.routeSubscription.add(
      this.authService.currentUser$.subscribe((user) => {
        this.currentUser = user;
        this.refreshAppState();
      })
    );

    this.routeSubscription.add(
      this.passportService.stamps$.subscribe((stamps) => {
        this.stamps = stamps;
        this.passportProviderConnected = true;
        this.syncSelectedStamp();
      })
    );

    this.routeSubscription.add(this.route.queryParamMap.subscribe((params) => {
      const rawView = params.get('view');
      const requestedView = rawView === 'eco' ? 'points' : rawView;

      if (requestedView && this.isProfileView(requestedView)) {
        this.view = requestedView;
      } else if (!rawView) {
        this.view = 'profile';
      }
    }));
  }

  ionViewWillEnter(): void {
    this.applyAccessibilityPreferences(this.accessibilityPreferencesService.getPreferences());
    this.refreshAppState();
    void this.syncRewardsFromFirestore();
    const queryMap = this.route.snapshot?.queryParamMap;
    if (queryMap) {
      const rawView = queryMap.get('view');
      const requestedView = rawView === 'eco' ? 'points' : rawView;
      if (requestedView && this.isProfileView(requestedView)) {
        this.view = requestedView;
      } else {
        this.view = 'profile';
      }
    }
  }

  private async syncRewardsFromFirestore(): Promise<void> {
    if (this.rewardsSyncedFromRemote || !this.fb?.db) return;
    this.rewardsSyncedFromRemote = true;
    try {
      const snap = await getDocs(collection(this.fb.db, 'rewards'));
      if (snap.empty) return;
      const items: RedeemableReward[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<RedeemableReward>;
        if (data.title && data.cost && data.code) {
          items.push({ ...data, id: data.id ?? docSnap.id } as RedeemableReward);
        }
      });
      if (items.length > 0) {
        this.rewardsCatalog = items.sort((a, b) => a.cost - b.cost);
      }
    } catch {
      // Offline / rules fallback keeps VM2026_REWARDS_CATALOG active.
    }
  }

  ionViewWillLeave(): void {
    this.view = 'profile';
  }

  ngOnDestroy(): void {
    this.routeSubscription.unsubscribe();
    this.uiTimeouts.clearAll();
  }

  t(text: LocalizedText): string {
    return this.translateFor(text, this.language);
  }

  open(view: ProfileView): void {
    this.view = view;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'profile' ? null : view },
      queryParamsHandling: 'merge',
    });
    void this.profileContent?.scrollToTop(this.settings.motion ? 0 : 260);
  }

  updateLanguage(language: AppLanguage): void {
    const preferences = this.accessibilityPreferencesService.setLanguage(language);
    this.applyAccessibilityPreferences(preferences);
    this.refreshAppState();
  }

  handleMenu(item: ProfileMenuItem): void {
    if (item.id === 'admin' && !this.isAdmin) {
      return;
    }

    if (item.action === 'view') {
      this.open(item.target as ProfileView);
      return;
    }

    if (item.action === 'signout') {
      void this.authService.logout();
      this.appStateService.resetState();
      this.refreshAppState();
      this.view = 'profile';
      this.showToast(this.t(this.copy.signOutComplete));
      void this.router.navigate(['/tabs/tab1']);
      return;
    }

    if (item.target.includes('?')) {
      void this.router.navigateByUrl(item.target);
      return;
    }
    void this.router.navigate([item.target]);
  }

  goToLogin(): void {
    void this.router.navigate(['/login']);
  }

  triggerManjaCheer(): void {
    this.manjaBurstActive = false;
    this.uiTimeouts.schedule('manja-burst-start', () => {
      this.manjaBurstActive = true;
    }, 10);
    this.uiTimeouts.schedule('manja-burst-end', () => {
      this.manjaBurstActive = false;
    }, 950);
    this.showToast(
      this.language === 'BM'
        ? 'Manja: Kumpul cop Pulau Pinang, Selangor & Melaka untuk ganjaran VM2026!'
        : 'Manja: Collect Penang, Selangor & Melaka stamps to unlock VM2026 rewards!',
    );
  }

  onProfileCardKeydown(event: KeyboardEvent): void {
    if (this.isAuthenticated) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.goToLogin();
    }
  }

  openIdentityVerification(): void {
    void this.router.navigate(['/login'], { queryParams: { mode: 'verify-identity' } });
  }

  async unlockSelectedStamp(): Promise<void> {
    if (!this.isAuthenticated) {
      this.showToast(
        this.language === 'BM'
          ? 'Sila log masuk untuk membuka cop pasport.'
          : 'Please sign in to unlock passport stamps.'
      );
      this.goToLogin();
      return;
    }

    if (!this.selectedStamp || this.selectedStamp.active) {
      return;
    }

    const success = await this.passportService.unlockStamp(this.selectedStamp.id);
    if (success) {
      this.refreshAppState();
      const msg = this.language === 'BM'
        ? `Tahniah! Cop ${this.selectedStamp.name} berjaya dibuka (+50 Mata Eko)!`
        : `Congratulations! ${this.selectedStamp.name} stamp unlocked (+50 Eco-Points)!`;
      this.showToast(msg);
    }
  }

  stateDestinationCount(stateName: string): number {
    const normalized = stateName.trim().toLowerCase();
    return this.tourismDataService
      .getAllDestinations()
      .filter((dest) => dest.state.trim().toLowerCase() === normalized).length;
  }

  explorePassportState(stamp: ProfileStamp): void {
    void this.router.navigate(['/tabs/tab1'], { queryParams: { state: stamp.name } });
  }

  isRewardRedeemed(rewardId: string): boolean {
    return this.redeemedRewardIds.includes(rewardId);
  }

  redeemReward(reward: RedeemableReward): void {
    if (this.isRewardRedeemed(reward.id) || this.ecoPoints < reward.cost) {
      return;
    }
    const ok = this.appStateService.redeemReward?.(reward.id, reward.title[this.language], reward.cost) ?? false;
    if (ok) {
      if (this.isAuthenticated) {
        void this.authService.updateEcoPoints(Math.max(0, this.ecoPoints - reward.cost));
      }
      this.refreshAppState();
      this.showToast(this.t(this.copy.rewardRedeemedToast).replace('{code}', reward.code));
    }
  }

  selectTransactionFilter(filter: TransactionFilter): void {
    this.transactionFilter = filter;
  }

  menuDescription(item: ProfileMenuItem): string {
    switch (item.id) {
      case 'contributions':
        return this.approvedContributionCount || this.pendingContributionCount
          ? `${this.approvedContributionCount} ${this.countLabel(this.approvedContributionCount, this.copy.approvedContributionSingular, this.copy.approvedContributionPlural)} · ${this.pendingContributionCount} ${this.countLabel(this.pendingContributionCount, this.copy.pendingReviewSingular, this.copy.pendingReviewPlural)}`
          : this.t(item.description);
      case 'journey-history':
        return this.journeyHistoryCount
          ? `${this.journeyHistoryCount} ${this.countLabel(this.journeyHistoryCount, this.copy.completedJourneySingular, this.copy.completedJourneyPlural)} · ${this.journeyHistoryPoints} ${this.t(this.copy.ecoPointsEarnedSummary)}`
          : this.t(item.description);
      case 'saved-destinations': {
        if (!this.savedTotalCount) {
          return this.t(this.copy.savedNoticeEmptyCopy);
        }
        const onlyNotices = this.savedTotalCount === this.savedNoticeCount;
        const unit = onlyNotices
          ? this.countLabel(this.savedTotalCount, this.copy.savedNoticeSingular, this.copy.savedNoticePlural)
          : this.language === 'BM'
            ? 'item tersimpan'
            : this.savedTotalCount === 1
              ? 'saved item'
              : 'saved items';
        return `${this.savedTotalCount} ${unit} · ${this.t(this.copy.savedNoticeReadyCopy)}`;
      }
      case 'settings':
        return `${this.languageLabel(this.selectedAppLanguage)} · ${this.activeHelperSummary(this.settings)}`;
      default:
        return this.t(item.description);
    }
  }

  profilePointsCardAriaLabel(): string {
    return `${this.t(this.copy.openPrefix)} ${this.t(this.copy.ecoPoints)}. ${this.ecoPoints} ${this.t(this.copy.pointsLabel)}`;
  }

  profilePassportCardAriaLabel(): string {
    return `${this.t(this.copy.openPrefix)} ${this.t(this.copy.digitalPassport)}. ${this.passportStatusLabel}`;
  }

  profileChallengeBannerAriaLabel(): string {
    return `${this.t(this.copy.openPrefix)} ${this.singleLineText(this.challengeBannerTitleLabel)}. ${this.singleLineText(this.challengeBannerCopyLabel)}`;
  }

  profileMenuItemAriaLabel(item: ProfileMenuItem): string {
    const labelPrefix = item.action === 'signout' ? this.t(item.title) : `${this.t(this.copy.openPrefix)} ${this.t(item.title)}`;
    return `${labelPrefix}. ${this.singleLineText(this.menuDescription(item))}`;
  }

  seasonCardButtonAriaLabel(): string {
    return `${this.singleLineText(this.seasonCardActionLabel)}. ${this.singleLineText(this.seasonCardTitleLabel)}.`;
  }

  passportRewardsButtonAriaLabel(): string {
    return `${this.t(this.copy.viewRewards)}. ${this.t(this.copy.digitalPassport)}. ${this.passportStatusLabel}.`;
  }

  nextRewardButtonAriaLabel(): string {
    return `${this.t(this.copy.viewRewards)}. ${this.t(this.copy.nextRewardTitle)}.`;
  }

  rewardBackButtonAriaLabel(): string {
    return `${this.t(this.copy.backToChallenges)}. ${this.singleLineText(this.challengeSectionLabel)}.`;
  }

  selectPassportFilter(filter: PassportFilter): void {
    this.passportFilter = filter;
  }

  selectStamp(stamp: ProfileStamp): void {
    this.selectedStamp = stamp;
    this.showToast(
      (stamp.active ? this.t(this.copy.stampSelected) : this.t(this.copy.stampLocked)).replace('{name}', stamp.name),
    );
  }

  transactionFilterAriaLabel(filter: TransactionFilter): string {
    return `${this.t(this.copy.transactionFilterPrefix)} ${this.transactionFilterLabel(filter)}`;
  }

  passportFilterAriaLabel(filter: PassportFilter): string {
    return `${this.t(this.copy.passportFilterPrefix)} ${this.passportFilterLabel(filter)}`;
  }

  passportStampAriaLabel(stamp: ProfileStamp): string {
    const states = [
      this.selectedStamp?.name === stamp.name ? this.t(this.copy.passportStampSelectedState) : null,
      stamp.active ? this.t(this.copy.passportStampUnlockedState) : this.t(this.copy.passportStampLockedState),
    ].filter((state): state is string => Boolean(state));

    return `${this.t(this.copy.passportStampPrefix)} ${stamp.name}, ${states.join(', ')}`;
  }

  challengeMissionAlt(mission: ChallengeMission): string {
    return `${this.t(mission.title)} ${this.t(this.copy.challengeMascotAltSuffix)}`;
  }

  textSizeLabel(size: TextSize): string {
    switch (size) {
      case 'Large':
        return this.t(this.copy.textLarge);
      case 'Extra large':
        return this.t(this.copy.textExtraLarge);
      default:
        return this.t(this.copy.textStandard);
    }
  }

  accessibilityLanguageAriaLabel(language: AppLanguage): string {
    return `${this.t(this.copy.languagePrefix)} ${this.languageLabel(language)}`;
  }

  textSizeAriaLabel(size: TextSize): string {
    return `${this.t(this.copy.textSizePrefix)} ${this.textSizeLabel(size)}`;
  }

  accessibilityOptionAriaLabel(option: AccessibilityOption): string {
    return `${this.t(this.copy.accessibilityTogglePrefix)} ${this.t(option.title)}`;
  }

  transactionFilterLabel(filter: TransactionFilter): string {
    switch (filter) {
      case 'Earned':
        return this.t(this.copy.filterEarned);
      case 'Pending':
        return this.t(this.copy.filterPending);
      default:
        return this.t(this.copy.filterAll);
    }
  }

  passportFilterLabel(filter: PassportFilter): string {
    switch (filter) {
      case 'States':
        return this.t(this.copy.passportStates);
      case 'Federal Territories':
        return this.t(this.copy.passportFederal);
      default:
        return this.t(this.copy.passportAll);
    }
  }

  saveAccessibilitySettings(): void {
    if (!this.hasPendingAccessibilityChanges) {
      return;
    }

    const preferences = this.accessibilityPreferencesService.savePreferences(this.buildAccessibilityPreferences());
    this.applyAccessibilityPreferences(preferences);
    this.refreshAppState();
    this.showToast(this.t(this.copy.accessibilitySaved));
  }

  resetAccessibilitySettings(): void {
    if (!this.canResetAccessibilitySettings) {
      return;
    }

    const preferences = this.accessibilityPreferencesService.resetPreferences();
    this.applyAccessibilityPreferences(preferences);
    this.refreshAppState();
    this.showToast(this.t(this.copy.accessibilityReset));
  }

  showToast(message: string): void {
    this.toast = message;
    this.uiTimeouts.schedule('toast', () => this.toast = '', 2200);
  }

  private singleLineText(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  private isProfileView(view: string): view is ProfileView {
    return ['profile', 'points', 'passport', 'accessibility', 'challenges', 'reward'].includes(view);
  }

  private buildAccessibilityPreferences(): AccessibilityPreferences {
    return {
      language: this.selectedAppLanguage,
      textSize: this.textSize,
      settings: { ...this.settings },
    };
  }

  private applyAccessibilityPreferences(preferences: AccessibilityPreferences): void {
    this.language = preferences.language;
    this.selectedAppLanguage = preferences.language;
    this.textSize = preferences.textSize;
    this.settings = { ...preferences.settings };
    this.appliedAccessibilityPreferences = this.cloneAccessibilityPreferences(preferences);
  }

  private refreshAppState(): void {
    const state = this.appStateService.getSnapshot();
    this.currentUser = this.authService.currentUser;
    const isAuth = this.isAuthenticated;
    this.ecoPoints = isAuth
      ? Math.max(state.ecoPoints, this.currentUser?.ecoPoints ?? 0)
      : 0;
    this.transactions = isAuth ? state.transactions.map((transaction) => this.mapTransaction(transaction)) : [];
    this.approvedContributionCount = isAuth ? state.contributions.filter((contribution) => contribution.status === 'Approved').length : 0;
    this.pendingContributionCount = isAuth ? state.contributions.filter((contribution) => contribution.status !== 'Approved').length : 0;
    this.journeyHistoryCount = isAuth ? state.journeyHistory.length : 0;
    this.journeyHistoryPoints = isAuth ? state.journeyHistory.reduce((total, journey) => total + journey.points, 0) : 0;
    this.savedNoticeCount = isAuth ? state.savedNoticeIds.length : 0;
    this.savedTotalCount = isAuth
      ? (
        state.savedNoticeIds.length
        + (state.savedDestinationIds?.length ?? 0)
        + (state.savedEventIds?.length ?? 0)
      )
      : 0;
    this.redeemedRewardIds = isAuth ? (state.redeemedRewardIds ?? []) : [];
    const passportData = this.loadPassportData();
    this.passportProviderConnected = passportData.connected;
    this.stamps = passportData.items;
    this.syncSelectedStamp();
    const rewardsData = this.loadRewardsProgressData(state, this.passportCollectedCount);
    this.rewardsProviderConnected = rewardsData.connected;
    this.challengeMissions = rewardsData.missions;
    this.unlockSteps = rewardsData.unlockSteps;
  }

  private countLabel(count: number, singular: LocalizedText, plural: LocalizedText): string {
    return count === 1 ? this.t(singular) : this.t(plural);
  }

  private activeHelperSummary(settings: AccessibilityPreferences['settings']): string {
    const activeHelpers = Object.values(settings).filter(Boolean).length;
    return `${activeHelpers} ${this.countLabel(activeHelpers, this.copy.activeHelperSingular, this.copy.activeHelperPlural)}`;
  }

  private languageLabel(language: AppLanguage): string {
    return language === 'BM' ? this.t(this.copy.malay) : this.t(this.copy.english);
  }

  private translateFor(text: LocalizedText, language: AppLanguage): string {
    return text[language];
  }

  private accessibilityPreferencesEqual(
    left: AccessibilityPreferences,
    right: AccessibilityPreferences,
  ): boolean {
    return left.language === right.language
      && left.textSize === right.textSize
      && left.settings.contrast === right.settings.contrast
      && left.settings.motion === right.settings.motion
      && left.settings.underline === right.settings.underline
      && left.settings.reader === right.settings.reader
      && left.settings.voice === right.settings.voice
      && left.settings.wheelchair === right.settings.wheelchair;
  }

  private cloneAccessibilityPreferences(preferences: AccessibilityPreferences): AccessibilityPreferences {
    return {
      language: preferences.language,
      textSize: preferences.textSize,
      settings: { ...preferences.settings },
    };
  }

  private loadPassportData(): ProviderCollection<ProfileStamp> {
    return {
      connected: true,
      items: this.passportService.getStamps(),
    };
  }

  private syncSelectedStamp(): void {
    const previousSelection = this.selectedStamp
      ? this.stamps.find((stamp) => stamp.name === this.selectedStamp?.name)
      : undefined;

    this.selectedStamp = previousSelection ?? this.stamps.find((stamp) => stamp.active) ?? this.stamps[0] ?? null;
  }

  private loadRewardsProgressData(
    state: ReturnType<AppStateService['getSnapshot']>,
    unlockedStampCount: number,
  ): RewardsProgressData {
    const progress = buildTravelProgress(
      this.isAuthenticated
        ? {
            ...state,
            ecoPoints: this.ecoPoints,
          }
        : {
            ...state,
            ecoPoints: 0,
            journeyHistory: [],
            contributions: [],
            completedVerificationIds: [],
          },
    );

    return {
      connected: true,
      missions: this.buildChallengeMissions(progress, unlockedStampCount),
      unlockSteps: [
        { number: '1', title: this.copy.unlockOne, description: this.copy.unlockOneCopy },
        { number: '2', title: this.copy.unlockTwo, description: this.copy.unlockTwoCopy },
        { number: '3', title: this.copy.unlockThree, description: this.copy.unlockThreeCopy },
      ],
    };
  }

  private buildChallengeMissions(
    progress: ReturnType<typeof buildTravelProgress>,
    unlockedStampCount: number,
  ): ChallengeMission[] {
    const challengeProgress = buildChallengeProgress(progress, unlockedStampCount);

    return [
      {
        title: this.copy.missionHeritage,
        description: this.copy.missionHeritageCopy,
        progress: this.progressLabel(challengeProgress.heritageProgress, challengeProgress.heritageTarget),
        reward: this.pointRewardLabel(120),
        image: 'assets/mytravel/wira-walk.webp',
        progressWidth: this.progressWidth(challengeProgress.heritageProgress, challengeProgress.heritageTarget),
      },
      {
        title: this.copy.missionCommunity,
        description: this.copy.missionCommunityCopy,
        progress: this.progressLabel(challengeProgress.communityProgress, challengeProgress.communityTarget),
        reward: this.pointRewardLabel(80),
        image: 'assets/mytravel/manja-cheer.webp',
        progressWidth: this.progressWidth(challengeProgress.communityProgress, challengeProgress.communityTarget),
      },
      {
        title: this.copy.missionExplore,
        description: this.copy.missionExploreCopy,
        progress: this.progressLabel(challengeProgress.passportProgress, challengeProgress.passportTarget),
        reward: this.pointRewardLabel(60),
        image: 'assets/mytravel/manja-guide.webp',
        progressWidth: this.progressWidth(challengeProgress.passportProgress, challengeProgress.passportTarget),
      },
    ];
  }

  private pointRewardLabel(points: number): LocalizedText {
    return {
      EN: `+${points} points`,
      BM: `+${points} mata`,
    };
  }

  private progressLabel(current: number, target: number): string {
    return this.language === 'BM'
      ? `${current} / ${target} selesai`
      : `${current} / ${target} complete`;
  }

  private progressWidth(current: number, target: number): string {
    if (target <= 0) {
      return '0%';
    }

    return `${Math.round((Math.min(current, target) / target) * 100)}%`;
  }

  private mapTransaction(transaction: PointTransaction): ProfileTransaction {
    const sign = transaction.points < 0 ? '' : (transaction.status === 'Earned' ? '+' : '');
    return {
      title: this.localizeTransactionTitle(transaction.title),
      subtitle: this.localizeTransactionSubtitle(transaction.subtitle),
      points: `${sign}${transaction.points} pts`,
      accent: transaction.points < 0 ? '#0d7a69' : (transaction.status === 'Pending' ? '#ff9800' : '#0754cc'),
      status: transaction.status,
    };
  }

  private localizeTransactionTitle(title: string): LocalizedText {
    switch (title) {
      case 'Public transport journey':
        return this.copy.transactionPublicTransport;
      case 'Verified travel tip':
        return this.copy.transactionVerifiedTip;
      case 'MyTravel Verification':
        return this.copy.transactionVerification;
      case 'Travel tip submitted':
        return this.copy.transactionTipSubmitted;
      default:
        return { EN: title, BM: title };
    }
  }

  private localizeTransactionSubtitle(subtitle: string): LocalizedText {
    return { EN: subtitle, BM: subtitle };
  }
}
