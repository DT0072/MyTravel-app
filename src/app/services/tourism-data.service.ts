import { Injectable, NgZone, OnDestroy, inject } from '@angular/core';
import { onAuthStateChanged } from 'firebase/auth';
import { Unsubscribe, addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
import { BehaviorSubject } from 'rxjs';
import { AppLanguage } from './accessibility-preferences.service';
import { FirebaseService } from './firebase.service';

export interface RemoteCommunityPost {
  id: string;
  state: string;
  category: 'Heritage' | 'Nature' | 'Food';
  status: 'Verified' | 'In review';
  author: string;
  initials?: string;
  date: LocalizedText;
  place: LocalizedText;
  copy: LocalizedText;
  longCopy?: LocalizedText;
  images?: string[];
  tags?: string[];
  transitTip?: LocalizedText;
  openHours?: string;
  budget?: string;
  accessibilityTags?: string[];
  points: number;
  helpful: number;
  image?: string | null;
  createdAt: number;
}

export interface RemoteTravelNotice {
  id: string;
  level: 'CRITICAL' | 'DISRUPTION' | 'ADVISORY';
  color: string;
  title: LocalizedText;
  place: LocalizedText;
  time: string;
  category: 'Transit' | 'Destinations' | 'Weather';
}

export type LocalizedText = Record<AppLanguage, string>;

export type DestinationCategory = 'heritage' | 'nature' | 'food' | 'culture';

export interface TourismDestination {
  id: string;
  name: string;
  state: string;
  category: DestinationCategory;
  image: string;
  galleryImages?: string[];
  nearestHub: string;
  transitLine: string;
  lat: number;
  lng: number;
  wheelchairFriendly: boolean;
  featuredInHero?: boolean;
  tagline: LocalizedText;
  description: LocalizedText;
  openHours: string;
  backgroundStory?: LocalizedText;
  highlights?: LocalizedText[];
  ticketInfo?: string;
  bestTimeToVisit?: LocalizedText;
  curatedVM2026?: boolean;
}

export type TourismNewsCategory = 'media' | 'trade' | 'publication';

export interface TourismNewsItem {
  id: string;
  category: TourismNewsCategory;
  date: string;
  month: number; // 1–12
  datelineCity: string;
  title: LocalizedText;
  excerpt: LocalizedText;
  body: LocalizedText;
  badge: LocalizedText;
  image: string;
  officialUrl: string;
  relatedState?: string;
}

export interface TourismEvent {
  id: string;
  date: string;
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

export const MALAYSIA_DESTINATIONS: TourismDestination[] = [
  {
    id: 'timah-tasoh',
    name: 'Timah Tasoh Lake',
    state: 'Perlis',
    category: 'nature',
    image: 'assets/mytravel/timah-tasoh-hero.png',
    nearestHub: 'ETS Arau',
    transitLine: 'KTM ETS Northern Line + Bas.My Perlis',
    lat: 6.5553,
    lng: 100.2179,
    wheelchairFriendly: true,
    featuredInHero: true,
    tagline: {
      EN: 'Timah Tasoh, Perlis',
      BM: 'Tasik Timah Tasoh, Perlis',
    },
    description: {
      EN: 'Tranquil northern mirror lake framed by Nakawan limestone hills, ideal for sunrise viewing and eco-boat rides.',
      BM: 'Tasik tenang di utara berlatarbelakangkan bukit batu kapur Nakawan, sesuai untuk matahari terbit dan bot eko.',
    },
    openHours: '07:00 – 19:00',
    ticketInfo: 'Free lakeside park · Eco-boat from RM40',
    bestTimeToVisit: { EN: '06:45 AM misty sunrise over Nakawan Range', BM: '06:45 pagi matahari terbit berkabus di Banjaran Nakawan' },
    backgroundStory: {
      EN: 'Completed in 1992 where the Timah and Tasoh rivers converge in northern Perlis, Timah Tasoh Lake sits along the ancient Nakawan limestone range — the longest continuous limestone spine in Malaysia. Every November to March, thousands of migratory birds pause along its glassy shallows en route across Asia.',
      BM: 'Siap dibina pada 1992 di pertemuan Sungai Timah dan Sungai Tasoh di utara Perlis, Tasik Timah Tasoh berlatarbelakangkan Banjaran Nakawan — banjaran batu kapur berterusan terpanjang di Malaysia. Setiap November hingga Mac, ribuan burung hijrah singgah di permukaannya yang tenang.',
    },
    highlights: [
      { EN: 'Mirror-calm sunrise reflections of the 500-million-year-old Nakawan hills', BM: 'Pantulan matahari terbit bagai cermin di Banjaran Nakawan berusia 500 juta tahun' },
      { EN: 'Accessible via KTM ETS Arau plus Bas.My Perlis feeder service', BM: 'Boleh diakses melalui KTM ETS Arau serta bas pengantara Bas.My Perlis' },
    ],
    curatedVM2026: true,
  },
  {
    id: 'george-town',
    name: 'George Town Heritage Core',
    state: 'Penang',
    category: 'heritage',
    image: 'assets/mytravel/george-town.png',
    nearestHub: 'KOMTAR Terminal',
    transitLine: 'Rapid Penang CAT Free Shuttle & Ferry',
    lat: 5.4141,
    lng: 100.3288,
    wheelchairFriendly: true,
    featuredInHero: true,
    tagline: {
      EN: 'George Town, Penang',
      BM: 'George Town, Pulau Pinang',
    },
    description: {
      EN: 'UNESCO World Heritage shophouses, vibrant street murals, clan jetties, and iconic Penang hawker cuisine.',
      BM: 'Rumah kedai Warisan Dunia UNESCO, mural jalanan, jeti kaum, dan kulinari penjaja Pulau Pinang yang ikonik.',
    },
    openHours: '24 Hours (Museums 09:00 – 17:00)',
    ticketInfo: 'Free heritage walks · Rapid Penang CAT Shuttle free',
    bestTimeToVisit: { EN: '08:00 AM mural walk or 18:30 evening hawker trail', BM: '08:00 pagi jejak mural atau 18:30 petang laluan makanan penjaja' },
    backgroundStory: {
      EN: 'Founded in 1786 by Captain Francis Light as the first British trading port in the Straits of Melaka and inscribed as a UNESCO World Heritage Site in 2008, George Town preserves over 4,600 historic shophouses, ancestral clanhouses, and the celebrated Street of Harmony where Malay, Chinese, Indian, and European heritage intertwine.',
      BM: 'Diasaskan pada 1786 oleh Kapten Francis Light sebagai pelabuhan dagang terawal di Selat Melaka dan diisytiharkan Tapak Warisan Dunia UNESCO pada 2008, George Town memelihara lebih 4,600 rumah kedai bersejarah, rumah kaum dan Jalan Harmoni yang menyatukan warisan pelbagai bangsa.',
    },
    highlights: [
      { EN: 'UNESCO World Heritage shophouses with shaded five-foot ways', BM: 'Rumah kedai Warisan Dunia UNESCO dengan kaki lima berbumbung' },
      { EN: 'Free Rapid Penang CAT Shuttle connects ferry jetty, murals & museums', BM: 'Bas ulang-alik percuma Rapid Penang CAT menyambungkan feri, mural & muzium' },
    ],
    curatedVM2026: true,
  },
  {
    id: 'melaka-red-square',
    name: 'Dutch Square & Jonker Walk',
    state: 'Melaka',
    category: 'heritage',
    image: 'assets/mytravel/melaka.png',
    nearestHub: 'Melaka Sentral',
    transitLine: 'Panorama Melaka Bus 17 & River Cruise',
    lat: 2.1944,
    lng: 102.2491,
    wheelchairFriendly: true,
    featuredInHero: true,
    tagline: {
      EN: 'Dutch Square, Melaka',
      BM: 'Dataran Belanda, Melaka',
    },
    description: {
      EN: 'Historic terracotta Stadthuys, A Famosa fortress trail, Melaka River boardwalk, and Baba Nyonya heritage.',
      BM: 'Bangunan Stadthuys bersejarah, laluan Kota A Famosa, persiaran Sungai Melaka, dan warisan Baba Nyonya.',
    },
    openHours: '08:00 – 22:00',
    ticketInfo: 'Free square & river walk · Stadthuys Museum RM10',
    bestTimeToVisit: { EN: '08:30 AM heritage stroll or Fri–Sun 18:00 Jonker Night Market', BM: '08:30 pagi bersiar warisan atau Jum–Ahd 18:00 Pasar Malam Jonker' },
    backgroundStory: {
      EN: 'Built in 1650 as the administrative headquarters of the Dutch East India Company (VOC), The Stadthuys is the oldest surviving Dutch colonial building in Southeast Asia. Painted its signature salmon-terracotta red in the early 20th century alongside Christ Church (1753), it faces directly across the Melaka River into Jonker Street — the heart of Melaka’s UNESCO World Heritage zone.',
      BM: 'Dibina pada 1650 sebagai pusat pentadbiran Syarikat Hindia Timur Belanda (VOC), Bangunan Stadthuys merupakan bangunan kolonial Belanda tertua yang masih wujud di Asia Tenggara. Dicat merah terakota bersama Gereja Christ (1753), ia menghadap terus Sungai Melaka ke Jalan Jonker — nadi zon Warisan Dunia UNESCO Melaka.',
    },
    highlights: [
      { EN: '1650 Stadthuys, 1753 Christ Church & Queen Victoria Fountain', BM: 'Stadthuys 1650, Gereja Christ 1753 & Air Pancut Ratu Victoria' },
      { EN: 'Steps across Tan Kim Seng Bridge to Jonker Walk & Nyonya cafes', BM: 'Hanya menyeberangi Jambatan Tan Kim Seng ke Jonker Walk & kafe Nyonya' },
    ],
    curatedVM2026: true,
  },
  {
    id: 'thean-hou-temple',
    name: 'Thean Hou Temple',
    state: 'Kuala Lumpur',
    category: 'culture',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Thean_Hou_Temple%2C_Kuala_Lumpur-1.jpg/960px-Thean_Hou_Temple%2C_Kuala_Lumpur-1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    nearestHub: 'KL Sentral',
    transitLine: 'LRT Kelana Jaya / MRT Kajang + Rapid KL',
    lat: 3.1219,
    lng: 101.6876,
    wheelchairFriendly: true,
    featuredInHero: true,
    tagline: {
      EN: 'Thean Hou Temple, KL',
      BM: 'Tokong Thean Hou, KL',
    },
    description: {
      EN: 'Six-tiered hilltop temple overlooking Kuala Lumpur skyline with red lanterns, medicinal herb garden, and step-free lifts.',
      BM: 'Tokong enam tingkat di puncak bukit menghadap latar langit Kuala Lumpur dengan tanglung merah dan lif mesra akses.',
    },
    openHours: '08:00 – 20:00',
  },
  {
    id: 'mount-kinabalu',
    name: 'Kinabalu Park & Kundasang',
    state: 'Sabah',
    category: 'nature',
    image: 'assets/Mount_kinabalu.png',
    nearestHub: 'Kota Kinabalu Bus Terminal',
    transitLine: 'Sabah Park Express Shuttle',
    lat: 6.0033,
    lng: 116.5425,
    wheelchairFriendly: false,
    featuredInHero: true,
    tagline: {
      EN: 'Kinabalu Park, Sabah',
      BM: 'Taman Kinabalu, Sabah',
    },
    description: {
      EN: 'Malaysia’s first UNESCO World Heritage Site featuring highland botanical trails and panoramic Mount Kinabalu views.',
      BM: 'Tapak Warisan Dunia UNESCO pertama Malaysia dengan denai botani tanah tinggi dan pemandangan Gunung Kinabalu.',
    },
    openHours: '07:00 – 17:00',
  },
  {
    id: 'pasar-seni-central-market',
    name: 'Pasar Seni & Petaling Street',
    state: 'Kuala Lumpur',
    category: 'food',
    image: 'assets/home_1.png',
    nearestHub: 'Pasar Seni',
    transitLine: 'LRT Kelana Jaya & MRT Kajang Interchange',
    lat: 3.1424,
    lng: 101.6956,
    wheelchairFriendly: true,
    tagline: {
      EN: 'Pasar Seni, Kuala Lumpur',
      BM: 'Pasar Seni, Kuala Lumpur',
    },
    description: {
      EN: 'Art-deco heritage market, local craft stalls, kopitiams, and direct sheltered walkway from Pasar Seni station.',
      BM: 'Pasar warisan art-deco, gerai kraf tempatan, kopitiam, dan laluan berbumbung terus dari stesen Pasar Seni.',
    },
    openHours: '10:00 – 21:30',
  },
  {
    id: 'raban-lake-perak',
    name: 'Tasik Raban Lenggong',
    state: 'Perak',
    category: 'food',
    image: 'assets/mytravel/raban-lake.png',
    nearestHub: 'ETS Kuala Kangsar',
    transitLine: 'KTM ETS + Perak Transit Feeder',
    lat: 5.0124,
    lng: 100.9462,
    wheelchairFriendly: true,
    tagline: {
      EN: 'Tasik Raban, Perak',
      BM: 'Tasik Raban, Perak',
    },
    description: {
      EN: 'Scenic freshwater lake near Lenggong Valley UNESCO archaeological site, famous for traditional ikan pekasam.',
      BM: 'Tasik air tawar indah berdekatan tapak arkeologi UNESCO Lembah Lenggong, terkenal dengan ikan pekasam tradisi.',
    },
    openHours: '08:00 – 19:00',
  },
];

export const SEEDED_TOURISM_EVENTS: TourismEvent[] = [
  {
    id: 'evt-car-free-merdeka',
    date: '2026-07-05',
    venue: 'Dataran Merdeka',
    state: 'Kuala Lumpur',
    transitHint: 'LRT Masjid Jamek (4 min walk)',
    title: {
      EN: 'Car-Free Morning at Dataran Merdeka',
      BM: 'Pagi Tanpa Kenderaan di Dataran Merdeka',
    },
    description: {
      EN: 'Join a guided heritage walk and earn bonus eco-points for arriving by train.',
      BM: 'Sertai berjalan kaki warisan berpandu dan kumpul mata eko bonus apabila tiba dengan tren.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'Dataran Merdeka',
    eventType: 'event',
    categoryBadge: { EN: 'Promotional Programme', BM: 'Program Promosi' },
    organizer: 'DBKL & Tourism Malaysia',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: 'Free guided heritage trail around Sultan Abdul Samad Building & River of Life', BM: 'Jejak warisan berpandu percuma sekitar Bangunan Sultan Abdul Samad & River of Life' },
      { EN: 'Earn +20 Eco-Points when arriving via LRT Masjid Jamek or Pasar Seni', BM: 'Raih +20 Mata Eko apabila tiba melalui LRT Masjid Jamek atau Pasar Seni' },
    ],
  },
  {
    id: 'evt-wira-accessible-meetup',
    date: '2026-07-12',
    venue: 'Pasar Seni',
    state: 'Kuala Lumpur',
    transitHint: 'LRT/MRT Pasar Seni (Step-free)',
    title: {
      EN: 'Accessible Travel Meetup with Wira',
      BM: 'Perjumpaan Perjalanan Mesra Akses bersama Wira',
    },
    description: {
      EN: 'Share route tips, accessibility feedback, and community travel stories.',
      BM: 'Kongsi tip laluan, maklum balas kebolehcapaian, dan cerita perjalanan komuniti.',
    },
    targetPath: '/tabs/tab3',
    destinationQuery: 'Pasar Seni',
    eventType: 'event',
    categoryBadge: { EN: 'Community Activity', BM: 'Aktiviti Komuniti' },
    organizer: 'MyTravel Community & Prasarana',
    highlights: [
      { EN: 'Step-free station audit walk and kopitiam networking at Central Market', BM: 'Lawatan audit stesen bebas tangga dan sesi komuniti di Pasar Seni' },
      { EN: 'Meet fellow MyTravel scouts and unlock community verification badges', BM: 'Temui pengakap MyTravel lain dan buka lencana pengesahan komuniti' },
    ],
  },
  {
    id: 'evt-vm2026-weekend-challenge',
    date: '2026-07-19',
    venue: 'KL Sentral',
    state: 'Kuala Lumpur',
    transitHint: 'All KL Rail Lines Interchange',
    title: {
      EN: 'Explore Malaysia Weekend Challenge',
      BM: 'Cabaran Hujung Minggu Teroka Malaysia',
    },
    description: {
      EN: 'Complete one rail journey and one community contribution to unlock a new stamp.',
      BM: 'Lengkapkan satu perjalanan rel dan satu sumbangan komuniti untuk membuka cop baharu.',
    },
    targetPath: '/tabs/tab4',
    destinationQuery: 'KL Sentral',
    eventType: 'event',
    categoryBadge: { EN: 'VM2026 Challenge', BM: 'Cabaran VM2026' },
    organizer: 'Tourism Malaysia VM2026 Secretariat',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: 'Bonus Digital Passport stamp progress for verified public-transit journeys', BM: 'Kemajuan cop Pasport Digital bonus untuk perjalanan transit awam disahkan' },
      { EN: 'Redeem Wira & Manja rewards directly in your Profile tab', BM: 'Tebus ganjaran Wira & Manja terus dalam tab Profil anda' },
    ],
  },
  {
    id: 'evt-george-town-festival',
    date: '2026-08-08',
    venue: 'George Town Heritage Core',
    state: 'Penang',
    transitHint: 'Rapid Penang CAT Free Shuttle',
    title: {
      EN: 'Visit Malaysia 2026 Heritage Walk',
      BM: 'Jalan Warisan Tahun Melawat Malaysia 2026',
    },
    description: {
      EN: 'Evening lantern trail, cultural performances, and eco-commuter stamp checkpoint in Penang.',
      BM: 'Laluan tanglung malam, persembahan budaya, dan pusat cop pengembara eko di Pulau Pinang.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'George Town',
    eventType: 'event',
    categoryBadge: { EN: 'Promotional Programme', BM: 'Program Promosi' },
    organizer: 'Tourism Malaysia',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: 'Evening lantern walk through Armenian Street, Clan Jetties, and Esplanade', BM: 'Laluan tanglung malam melalui Lebuh Armenian, Jeti Kaum, dan Padang Kota Lama' },
      { EN: 'Free Rapid Penang CAT shuttle loop connects Weld Quay & KOMTAR', BM: 'Bas ulang-alik percuma Rapid Penang CAT menghubungkan Weld Quay & KOMTAR' },
    ],
  },
  {
    id: 'evt-maef-art-kl-2026',
    date: '2026-11-27',
    venue: 'World Trade Centre (WTC), Kuala Lumpur',
    state: 'Kuala Lumpur',
    transitHint: 'LRT PWTC Station (3 min sheltered walk)',
    title: {
      EN: 'Malaysia Art Ecosystem Fair (MAEF) 2026 "ART KL"',
      BM: 'Pameran Ekosistem Seni Malaysia (MAEF) 2026 "ART KL"',
    },
    description: {
      EN: 'National contemporary art exhibition and cultural showcase at Dewan Tun Razak 3 & 4, WTC Kuala Lumpur.',
      BM: 'Pameran seni kontemporari kebangsaan dan pertunjukan budaya di Dewan Tun Razak 3 & 4, WTC Kuala Lumpur.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'PWTC',
    eventType: 'event',
    categoryBadge: { EN: 'Exhibitions & Fairs', BM: 'Pameran & Ekspo' },
    organizer: 'Tourism Malaysia Domestic Division',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: '27–29 November 2026 · 10:00 AM – 8:00 PM at Dewan Tun Razak 3 & 4', BM: '27–29 November 2026 · 10:00 pagi – 8:00 malam di Dewan Tun Razak 3 & 4' },
      { EN: 'Direct sheltered walkway from LRT PWTC Station (Ampang & Sri Petaling Lines)', BM: 'Laluan berbumbung terus dari Stesen LRT PWTC (Laluan Ampang & Sri Petaling)' },
    ],
  },
  {
    id: 'webinar-desaru-coast-update',
    date: '2026-11-18',
    venue: 'Tourism Malaysia Webinar Portal · Desaru Coast',
    state: 'Johor',
    transitHint: 'Online Webinar + Desaru Coast Ferry & Shuttle Guide',
    title: {
      EN: 'Tourism Malaysia Webinar: Introduction to Desaru Coast & Eco-Trails',
      BM: 'Webinar Tourism Malaysia: Pengenalan Desaru Coast & Denai Eko',
    },
    description: {
      EN: 'Interactive webinar covering coastal resort connectivity, public ferry links, and family eco-attractions in Johor.',
      BM: 'Webinar interaktif merangkumi sambungan resort pantai, feri awam, dan tarikan eko keluarga di Johor.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'Desaru Coast',
    eventType: 'webinar',
    categoryBadge: { EN: 'Official Webinar', BM: 'Webinar Rasmi' },
    organizer: 'Tourism Malaysia',
    officialUrl: 'https://www.tourism.gov.my/activities',
    highlights: [
      { EN: 'Live Q&A with Johor tourism specialists and ferry/shuttle planners', BM: 'Sesi soal jawab langsung bersama pakar pelancongan Johor dan perancang feri' },
      { EN: 'Covers Tanah Merah–Desaru ferry schedules and mangrove eco-tours', BM: 'Merangkumi jadual feri Tanah Merah–Desaru dan lawatan eko paya bakau' },
    ],
  },
  {
    id: 'webinar-sustainable-islands-parks',
    date: '2026-11-30',
    venue: 'Tourism Malaysia Virtual Studio · Sabah & Terengganu',
    state: 'Sabah',
    transitHint: 'Online Session (10:00 – 11:00) + Kinabalu Shuttle Info',
    title: {
      EN: 'Sustainable Islands & National Parks Webinar (VM2026–2027)',
      BM: 'Webinar Pulau Lestari & Taman Negara (VM2026–2027)',
    },
    description: {
      EN: 'Discover low-carbon island hopping, marine conservation parks, and UNESCO geopark trails across Malaysia.',
      BM: 'Terokai lawatan pulau rendah karbon, taman pemuliharaan marin, dan denai geopark UNESCO di seluruh Malaysia.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'Kinabalu Park',
    eventType: 'webinar',
    categoryBadge: { EN: 'Official Webinar', BM: 'Webinar Rasmi' },
    organizer: 'Tourism Malaysia Sustainability Unit',
    officialUrl: 'https://www.tourism.gov.my/activities',
    highlights: [
      { EN: 'Live online briefing · 10:00 AM – 11:00 AM MYT via Tourism Malaysia portal', BM: 'Taklimat dalam talian · 10:00 – 11:00 pagi MYT melalui portal Tourism Malaysia' },
      { EN: 'Low-carbon ferry routes, marine park conservation fees & Kinabalu Park shuttles', BM: 'Laluan feri rendah karbon, yuran pemuliharaan taman laut & ulang-alik Taman Kinabalu' },
    ],
  },
  {
    id: 'act-apec-tourism-working-group',
    date: '2026-10-15',
    venue: 'Pulau Langkawi, Kedah',
    state: 'Kedah',
    transitHint: 'Kuala Perlis Jetty Ferry + Langkawi Eco-Shuttle',
    title: {
      EN: 'APEC Tourism Working Group & Sustainable Geopark Forum',
      BM: 'Kumpulan Kerja Pelancongan APEC & Forum Geopark Lestari',
    },
    description: {
      EN: 'Regional sustainable tourism forum and Langkawi UNESCO Global Geopark field showcase.',
      BM: 'Forum pelancongan lestari serantau dan pameran lapangan Geopark Global UNESCO Langkawi.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'Langkawi',
    eventType: 'webinar',
    categoryBadge: { EN: 'Activity & Forum', BM: 'Aktiviti & Forum' },
    organizer: 'MOTAC & Tourism Malaysia',
    officialUrl: 'https://www.tourism.gov.my/activities',
    highlights: [
      { EN: 'Hybrid regional forum featuring UNESCO Global Geopark conservation sessions', BM: 'Forum serantau hibrid menampilkan sesi pemuliharaan Geopark Global UNESCO' },
      { EN: 'Accessible via KTM ETS Arau + Kuala Perlis Jetty Ferry to Kuah Jetty', BM: 'Boleh diakses melalui KTM ETS Arau + Feri Jeti Kuala Perlis ke Jeti Kuah' },
    ],
  },
  {
    id: 'evt-pesta-gendang-melaka-2026',
    date: '2026-09-19',
    venue: 'Ayer Keroh & Banda Hilir, Melaka',
    state: 'Melaka',
    transitHint: 'Melaka Sentral + Panorama Melaka Bus 17',
    title: {
      EN: 'Pesta Gendang Nusantara & Straits of Melaka Arts Festival',
      BM: 'Pesta Gendang Nusantara & Festival Seni Selat Melaka',
    },
    description: {
      EN: 'Regional traditional percussion showcase, heritage dance nights, and Melaka River waterfront cultural performances.',
      BM: 'Pertunjukan gendang tradisi serantau, malam tarian warisan dan persembahan budaya di persiaran Sungai Melaka.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'Dutch Square & Jonker Walk',
    eventType: 'event',
    categoryBadge: { EN: 'Cultural Festival', BM: 'Festival Budaya' },
    organizer: 'Tourism Melaka & MOTAC',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: 'Traditional Malay, Nusantara, and Peranakan percussion ensembles', BM: 'Kumpulan gendang tradisional Melayu, Nusantara dan Peranakan' },
      { EN: 'Evening cultural procession linking Stadthuys, A Famosa & Melaka River', BM: 'Perarakan budaya malam menyambungkan Stadthuys, A Famosa & Sungai Melaka' },
    ],
  },
  {
    id: 'evt-selangor-motogp-sepang-2026',
    date: '2026-11-01',
    venue: 'PETRONAS Sepang International Circuit, Selangor',
    state: 'Selangor',
    transitHint: 'ERL KLIA Ekspres / Transit to KLIA + Official Circuit Shuttle',
    title: {
      EN: 'PETRONAS Grand Prix of Malaysia (MotoGP) & Selangor Food Expo',
      BM: 'PETRONAS Grand Prix Malaysia (MotoGP) & Ekspo Makanan Selangor',
    },
    description: {
      EN: 'World-class motorsport spectacle at Sepang paired with Selangor’s Traditional Food Festival and VM2026 fan village.',
      BM: 'Acara sukan permotoran bertaraf dunia di Sepang bersama Festival Makanan Tradisional Selangor dan perkampungan peminat VM2026.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'KLIA',
    eventType: 'event',
    categoryBadge: { EN: 'Sports Tourism', BM: 'Pelancongan Sukan' },
    organizer: 'Tourism Selangor & SIC',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: 'Direct ERL rail + official shuttle transfer from KL Sentral to Sepang', BM: 'Sambungan rel ERL terus + bas ulang-alik rasmi dari KL Sentral ke Sepang' },
      { EN: 'Showcases Selangor traditional cuisine & Visit Malaysia 2026 pavilions', BM: 'Mempamerkan masakan tradisi Selangor & astaka Tahun Melawat Malaysia 2026' },
    ],
  },
  {
    id: 'evt-star-karnival-ccm-2026',
    date: '2026-12-06',
    venue: 'Queensbay Mall & George Town, Penang',
    state: 'Penang',
    transitHint: 'Rapid Penang Bus 308 / 401E & CAT Heritage Loop',
    title: {
      EN: 'Star Karnival Cuti-Cuti Malaysia 2026 · Penang Edition',
      BM: 'Star Karnival Cuti-Cuti Malaysia 2026 · Edisi Pulau Pinang',
    },
    description: {
      EN: 'Tourism Malaysia roadshow featuring domestic holiday packages, craft demonstrations, and Penang–Selangor–Melaka eco-trail deals.',
      BM: 'Jerayawara Tourism Malaysia menawarkan pakej percutian domestik, demonstrasi kraf dan tawaran jejak eko Pulau Pinang–Selangor–Melaka.',
    },
    targetPath: '/tabs/tab2',
    destinationQuery: 'George Town Heritage Core',
    eventType: 'event',
    categoryBadge: { EN: 'Promotional Programme', BM: 'Program Promosi' },
    organizer: 'Tourism Malaysia',
    officialUrl: 'https://www.tourism.gov.my/events',
    highlights: [
      { EN: 'Exclusive VM2026 “Destinasi Indah, Harga Rahmah” domestic travel deals', BM: 'Tawaran pelancongan domestik eksklusif VM2026 “Destinasi Indah, Harga Rahmah”' },
      { EN: 'Live batik painting, Nyonya kuih tastings & Wira/Manja meet-and-greet', BM: 'Lukisan batik langsung, rasa kuih Nyonya & sesi bersama Wira dan Manja' },
    ],
  },
];

export const SEEDED_TOURISM_NEWS: TourismNewsItem[] = [
  {
    id: 'news-vm2026-melaka-launch',
    category: 'media',
    date: '2026-11-26',
    month: 11,
    datelineCity: 'MELAKA',
    badge: { EN: 'Media Release', BM: 'Siaran Media' },
    title: {
      EN: 'Visit Malaysia 2026 Unfolds Over 300 Cultural & Heritage Events Nationwide',
      BM: 'Tahun Melawat Malaysia 2026 Lancar Lebih 300 Acara Budaya & Warisan Seluruh Negara',
    },
    excerpt: {
      EN: 'Building on the national VM2026 launch at Encore Melaka, Tourism Malaysia unveils curated heritage rail trails across Melaka, Penang, and Selangor.',
      BM: 'Susulan pelancaran kebangsaan VM2026 di Encore Melaka, Tourism Malaysia memperkenalkan jejak warisan rel di Melaka, Pulau Pinang dan Selangor.',
    },
    body: {
      EN: 'MELAKA — Following the official national launch of Visit Malaysia 2026 (VM2026) at Encore Melaka, the Ministry of Tourism, Arts and Culture (MOTAC) and Tourism Malaysia have confirmed a calendar of more than 300 signature festivals, cultural showcases, and eco-tourism events across all 13 states and 3 federal territories.\n\nPriority transit-accessible trails connect UNESCO World Heritage zones in Melaka and George Town (Penang) with Selangor’s cultural and natural landmarks including Batu Caves, Shah Alam’s Blue Mosque, FRIM Rainforest, and Kuala Selangor’s eco-sanctuaries.\n\nTravellers using public transport can collect Digital Passport stamps and Eco-Points inside MyTravel while exploring sustainable Malaysian heritage.',
      BM: 'MELAKA — Susulan pelancaran rasmi Tahun Melawat Malaysia 2026 (VM2026) di Encore Melaka, Kementerian Pelancongan, Seni dan Budaya (MOTAC) bersama Tourism Malaysia mengesahkan lebih 300 festival, pertunjukan budaya dan acara ekopelancongan di seluruh 13 negeri dan 3 wilayah persekutuan.\n\nJejak keutamaan mesra pengangkutan awam menghubungkan zon Warisan Dunia UNESCO di Melaka dan George Town (Pulau Pinang) dengan mercu tanda budaya dan alam semula jadi Selangor termasuk Batu Caves, Masjid Biru Shah Alam, Hutan FRIM dan Kuala Selangor.\n\nPengembara yang menggunakan pengangkutan awam boleh mengumpul cop Pasport Digital serta Mata Eko dalam MyTravel sepanjang penerokaan lestari.',
    },
    image: 'assets/mytravel/melaka.png',
    officialUrl: 'https://www.tourism.gov.my/media',
    relatedState: 'Melaka',
  },
  {
    id: 'news-penang-connectivity-2026',
    category: 'media',
    date: '2026-11-19',
    month: 11,
    datelineCity: 'GEORGE TOWN',
    badge: { EN: 'Media Release', BM: 'Siaran Media' },
    title: {
      EN: 'Penang Expands International Flights & Seamless MyNIISe Autogates for VM2026',
      BM: 'Pulau Pinang Perluas Penerbangan Antarabangsa & Autogate MyNIISe bagi VM2026',
    },
    excerpt: {
      EN: 'Direct regional routes and upgraded Rapid Penang CAT heritage shuttles make car-free exploration of George Town and Penang Hill faster than ever.',
      BM: 'Laluan terus serantau dan bas ulang-alik warisan Rapid Penang CAT memudahkan penerokaan bebas kereta di George Town dan Bukit Bendera.',
    },
    body: {
      EN: 'GEORGE TOWN — Penang continues to strengthen its position as a premier northern cultural gateway for Visit Malaysia 2026 with expanded direct air connectivity across Asia and upgraded MyNIISe immigration autogates at Penang International Airport.\n\nOn the island, visitors can connect seamlessly from the airport and Penang Ferry terminal to George Town’s UNESCO World Heritage core, Clan Jetties, Kek Lok Si Temple, and the Penang Hill Funicular via Rapid Penang buses and the complimentary CAT Heritage Shuttle.',
      BM: 'GEORGE TOWN — Pulau Pinang terus memperkukuh kedudukannya sebagai pintu masuk budaya utama utara bagi Tahun Melawat Malaysia 2026 dengan penambahan penerbangan terus serantau dan autogate imigresen MyNIISe di Lapangan Terbang Antarabangsa Pulau Pinang.\n\nDi pulau ini, pelawat boleh berhubung dengan mudah dari lapangan terbang dan terminal Feri Pulau Pinang ke teras Warisan Dunia UNESCO George Town, Jeti Kaum, Tokong Kek Lok Si dan Funikular Bukit Bendera melalui bas Rapid Penang serta Bas Percuma CAT.',
    },
    image: 'assets/mytravel/george-town.png',
    officialUrl: 'https://www.tourism.gov.my/media',
    relatedState: 'Penang',
  },
  {
    id: 'news-selangor-eco-heritage-trade',
    category: 'trade',
    date: '2026-11-12',
    month: 11,
    datelineCity: 'SHAH ALAM',
    badge: { EN: 'Trade Friends', BM: 'Berita Rakan Industri' },
    title: {
      EN: 'Tourism Selangor Spotlights Rail-to-Nature Trails: Klang, FRIM & Kuala Selangor',
      BM: 'Tourism Selangor Ketengahkan Jejak Rel-ke-Alam: Klang, FRIM & Kuala Selangor',
    },
    excerpt: {
      EN: 'New domestic trade itineraries link KTM Komuter Royal Klang walks, MRT-connected FRIM Skywalk, and Sekinchan agro-tourism.',
      BM: 'Itinerari industri baharu menghubungkan Jejak Warisan Diraja Klang KTM Komuter, Jambatan Langit FRIM dan agropelancongan Sekinchan.',
    },
    body: {
      EN: 'SHAH ALAM — Industry partners and Tourism Selangor have unveiled a refreshed collection of low-carbon day-trip trails designed around Klang Valley’s expanding rail and electric BRT network.\n\nHighlights include the KTM Klang Royal Town Heritage Walk, MRT Putrajaya Line access to the UNESCO-inscribed FRIM Forest Skywalk in Kepong, electric BRT Sunway connections, and weekend coastal eco-tours to Bukit Melawati, Sky Mirror Sasaran, and Sekinchan’s golden paddy fields.',
      BM: 'SHAH ALAM — Rakan industri bersama Tourism Selangor melancarkan koleksi baharu jejak pelancongan rendah karbon berasaskan rangkaian rel Lembah Klang dan BRT elektrik.\n\nAntara tarikan utama termasuk Jejak Warisan Bandar Diraja Klang melalui KTM, akses MRT Laluan Putrajaya ke Jambatan Langit Hutan FRIM di Kepong, sambungan BRT elektrik Sunway, serta lawatan eko hujung minggu ke Bukit Melawati, Cermin Langit Sasaran dan sawah padi Sekinchan.',
    },
    image: 'assets/mytravel/timah-tasoh-hero.png',
    officialUrl: 'https://www.tourism.gov.my/news/trade',
    relatedState: 'Selangor',
  },
  {
    id: 'news-star-karnival-ccm-2026',
    category: 'media',
    date: '2026-10-28',
    month: 10,
    datelineCity: 'PUTRAJAYA',
    badge: { EN: 'Media Release', BM: 'Siaran Media' },
    title: {
      EN: 'Star Karnival Cuti-Cuti Malaysia 2026 Drives Domestic Travel & Rahmah Deals',
      BM: 'Star Karnival Cuti-Cuti Malaysia 2026 Pacu Pelancongan Domestik & Pakej Rahmah',
    },
    excerpt: {
      EN: 'Nationwide tourism roadshows bring curated heritage stays, cultural craft showcases, and sustainable rail-pass discounts to families.',
      BM: 'Jerayawara pelancongan seluruh negara membawakan penginapan warisan, pameran kraf budaya dan diskaun pas rel lestari untuk seisi keluarga.',
    },
    body: {
      EN: 'PUTRAJAYA — Tourism Malaysia’s Star Karnival Cuti-Cuti Malaysia 2026 roadshow series continues to energize domestic tourism across Penang, Selangor, Melaka, and Pahang.\n\nUnder the “Destinasi Indah, Harga Rahmah” initiative, travellers enjoy verified local homestay deals, community-led culinary tours, and family-friendly public transport passes supporting Visit Malaysia 2026 sustainability goals.',
      BM: 'PUTRAJAYA — Siri jerayawara Star Karnival Cuti-Cuti Malaysia 2026 oleh Tourism Malaysia terus merancakkan pelancongan domestik merentas Pulau Pinang, Selangor, Melaka dan Pahang.\n\nDi bawah inisiatif “Destinasi Indah, Harga Rahmah”, pelawat menikmati pakej inap desa disahkan, jelajah kulinari komuniti dan pas pengangkutan awam mesra keluarga menyokong matlamat kelestarian Tahun Melawat Malaysia 2026.',
    },
    image: 'assets/home_1.png',
    officialUrl: 'https://www.tourism.gov.my/media',
  },
  {
    id: 'news-borneo-sunbear-eco-2026',
    category: 'trade',
    date: '2026-10-14',
    month: 10,
    datelineCity: 'KOTA KINABALU',
    badge: { EN: 'Trade Friends', BM: 'Berita Rakan Industri' },
    title: {
      EN: 'Borneo Eco-Corridor Links Sepilok Sun Bear Sanctuary, Kinabalu & Mulu UNESCO',
      BM: 'Koridor Eko Borneo Hubungkan Santuari Beruang Matahari Sepilok, Kinabalu & Mulu UNESCO',
    },
    excerpt: {
      EN: 'Sabah and Sarawak eco-operators launch low-impact wildlife and indigenous homestay packages spotlighting Wira & Manja’s real-life rainforest habitat.',
      BM: 'Pengendali eko Sabah dan Sarawak melancarkan pakej hidupan liar dan inap desa peribumi menonjolkan habitat sebenar maskot Wira & Manja.',
    },
    body: {
      EN: 'KOTA KINABALU — Ahead of peak Visit Malaysia 2026 arrivals, Sabah and Sarawak tourism partners have introduced unified Borneo eco-trails connecting Kinabalu Park, Sandakan’s Sepilok Orangutan & Bornean Sun Bear Conservation Centre, Kuching’s Borneo Cultures Museum, and Gunung Mulu UNESCO Caves.\n\nVisitors can learn firsthand about Malayan Sun Bear conservation — the endangered native species represented by Visit Malaysia 2026 mascots Wira and Manja.',
      BM: 'KOTA KINABALU — Menjelang kemuncak Tahun Melawat Malaysia 2026, rakan pelancongan Sabah dan Sarawak memperkenalkan jejak eko Borneo bersepadu menghubungkan Taman Kinabalu, Pusat Konservasi Beruang Matahari Sepilok, Muzium Budaya Borneo Kuching dan Gua Gunung Mulu UNESCO.\n\nPelawat dapat mengenali pemuliharaan Beruang Matahari — spesies terancam tempatan yang diwakili maskot VM2026 Wira dan Manja.',
    },
    image: 'assets/Mount_kinabalu.png',
    officialUrl: 'https://www.tourism.gov.my/news/trade',
    relatedState: 'Sabah',
  },
  {
    id: 'pub-vm2026-sustainable-guide',
    category: 'publication',
    date: '2026-09-15',
    month: 9,
    datelineCity: 'PUTRAJAYA',
    badge: { EN: 'Official Report', BM: 'Laporan Rasmi' },
    title: {
      EN: 'Tourism Malaysia Annual Report & VM2026 Sustainable Travel Blueprint',
      BM: 'Laporan Tahunan Tourism Malaysia & Pelan Pelancongan Lestari VM2026',
    },
    excerpt: {
      EN: 'Official performance highlights, international arrival targets, and eco-mobility guidelines across Malaysia’s heritage and nature corridors.',
      BM: 'Sorotan prestasi rasmi, sasaran ketibaan antarabangsa dan garis panduan mobiliti eko di koridor warisan dan alam Malaysia.',
    },
    body: {
      EN: 'PUTRAJAYA — Tourism Malaysia’s official publication outlines strategic milestones for Visit Malaysia 2026–2027, spotlighting digital accessibility, low-carbon public transit integration, UNESCO site conservation, and community-based homestay tourism.\n\nAccess full downloadable annual reports and official industry statistics directly on the Tourism Malaysia corporate portal.',
      BM: 'PUTRAJAYA — Penerbitan rasmi Tourism Malaysia menggariskan pencapaian strategik Tahun Melawat Malaysia 2026–2027 yang menekankan kebolehcapaian digital, integrasi transit awam rendah karbon, pemuliharaan tapak UNESCO dan pelancongan inap desa komuniti.\n\nAkses laporan tahunan penuh dan statistik industri rasmi terus di portal korporat Tourism Malaysia.',
    },
    image: 'assets/mytravel/raban-lake.png',
    officialUrl: 'https://www.tourism.gov.my/annual-reports',
  },
];

export const SEEDED_REMOTE_COMMUNITY_POSTS: RemoteCommunityPost[] = [
  {
    id: 'vm2026-melaka-jonker-river',
    state: 'Melaka',
    category: 'Heritage',
    status: 'Verified',
    author: 'Farah',
    initials: 'FA',
    date: { EN: '18 Nov 2026', BM: '18 Nov 2026' },
    place: {
      EN: 'Jonker Walk & Melaka River Sunset Loop',
      BM: 'Pusingan Senja Jonker Walk & Sungai Melaka',
    },
    copy: {
      EN: 'Catch the 6:15 PM river boat from Taman Rempah jetty to avoid the Dutch Square queue, then walk straight into Jonker for Nyonya cendol.',
      BM: 'Naiki bot sungai 6:15 petang dari Jeti Taman Rempah untuk elak beratur di Dataran Belanda, kemudian berjalan ke Jonker untuk cendol Nyonya.',
    },
    longCopy: {
      EN: 'Board the Melaka River Cruise from the quieter Taman Rempah jetty around 6:15 PM—you’ll glide past Kampung Morten’s illuminated traditional houses right as the lantern reflections appear on the water.\n\nDisembark near Stadthuys, cross Tan Kim Seng Bridge, and explore Jonker Street’s heritage antique rows and cendol stalls. The riverside boardwalk is paved and step-free all the way to the Dutch Square.',
      BM: 'Naiki Pelayaran Sungai Melaka dari Jeti Taman Rempah yang lebih tenang sekitar 6:15 petang—anda akan menyusuri rumah tradisional Kampung Morten yang bercahaya indah.\n\nTurun berhampiran Stadthuys, lintasi Jambatan Tan Kim Seng, dan terokai deretan kedai antik serta gerai cendol di Jalan Jonker. Laluan tepi sungai berturap dan mesra kerusi roda.',
    },
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Malacca-River-downtown-2335.jpg/960px-Malacca-River-downtown-2335.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Firstchurchmelaka.JPG/960px-Firstchurchmelaka.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Malacca_Malaysia_Pittoresque-houses-along-Sungai-Melaka-01.jpg/960px-Malacca_Malaysia_Pittoresque-houses-along-Sungai-Melaka-01.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    ],
    tags: ['#MelakaHeritage', '#JonkerWalk', '#MelakaRiver', '#WheelchairFriendly', '#VM2026'],
    transitTip: {
      EN: 'Panorama Melaka Bus 17 from Melaka Sentral (15 min) · Stop at Dutch Square',
      BM: 'Bas Panorama Melaka 17 dari Melaka Sentral (15 minit) · Hentian Dataran Belanda',
    },
    openHours: '09:00 – 23:00',
    budget: 'RM25 – RM45',
    accessibilityTags: ['Paved riverside boardwalk', 'Step-free Dutch Square'],
    points: 20,
    helpful: 27,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Malacca-River-downtown-2335.jpg/960px-Malacca-River-downtown-2335.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    createdAt: Date.parse('2026-11-18T10:15:00.000Z'),
  },
  {
    id: 'vm2026-selangor-batu-caves',
    state: 'Selangor',
    category: 'Heritage',
    status: 'Verified',
    author: 'Hafiz',
    initials: 'HF',
    date: { EN: '15 Nov 2026', BM: '15 Nov 2026' },
    place: {
      EN: 'Batu Caves Early KTM Komuter Tip',
      BM: 'Tip Awal KTM Komuter ke Batu Caves',
    },
    copy: {
      EN: 'Take the 7:15 AM KTM Komuter directly from KL Sentral—the station drops you right at the temple forecourt before tour buses arrive.',
      BM: 'Naiki KTM Komuter 7:15 pagi terus dari KL Sentral—stesen menurunkan anda betul-betul di perkarangan kuil sebelum bas pelancong tiba.',
    },
    longCopy: {
      EN: 'Skip the morning traffic entirely by riding the Seremban–Batu Caves KTM Komuter line from KL Sentral (about 28 minutes, RM2.60 one way). The terminal station is just a 2-minute sheltered walk from the golden Murugan statue.\n\nArrive before 8:00 AM for cool shade on the 272 rainbow steps, pack light (keep snacks zipped away from curious macaques), and grab freshly steamed idli and teh tarik at the vegetarian restaurants along the forecourt.',
      BM: 'Elak kesesakan pagi dengan menaiki laluan KTM Komuter Seremban–Batu Caves dari KL Sentral (kira-kira 28 minit, RM2.60 sehala). Stesen akhir hanya 2 minit berjalan berbumbung dari patung emas Dewa Murugan.\n\nTiba sebelum 8:00 pagi untuk mendaki 272 anak tangga pelangi dalam suasana redup, simpan makanan dalam beg berzip, dan nikmati idli panas serta teh tarik di restoran vegetarian berhampiran.',
    },
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Batu_Caves_stairs_2022-05.jpg/960px-Batu_Caves_stairs_2022-05.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Jalan_Batu_Caves_8.jpg/960px-Jalan_Batu_Caves_8.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    ],
    tags: ['#BatuCaves', '#KTMKomuter', '#SelangorHiddenGems', '#RailTrail', '#VM2026'],
    transitTip: {
      EN: 'KTM Komuter Batu Caves Terminal (2 min sheltered walk to main gate)',
      BM: 'Terminal KTM Komuter Batu Caves (2 minit jalan berbumbung ke pintu utama)',
    },
    openHours: '07:00 – 20:30',
    budget: 'RM10 – RM25',
    accessibilityTags: ['Step-free station ramp', 'Ground-level Ramayana forecourt'],
    points: 20,
    helpful: 31,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Batu_Caves_stairs_2022-05.jpg/960px-Batu_Caves_stairs_2022-05.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    createdAt: Date.parse('2026-11-15T07:30:00.000Z'),
  },
  {
    id: 'vm2026-sabah-kinabalu-kundasang',
    state: 'Sabah',
    category: 'Nature',
    status: 'Verified',
    author: 'Nadia',
    initials: 'ND',
    date: { EN: '12 Nov 2026', BM: '12 Nov 2026' },
    place: {
      EN: 'Kinabalu Park & Kundasang Crisp Morning Trail',
      BM: 'Denai Pagi Nyaman Taman Kinabalu & Kundasang',
    },
    copy: {
      EN: 'Clouds roll in fast after 10 AM—visit the Botanical Garden at 7:30 AM for crystal-clear Mount Kinabalu summit photos and highland strawberries.',
      BM: 'Awan turun cepat selepas 10 pagi—lawati Taman Botani pada 7:30 pagi untuk foto puncak Gunung Kinabalu yang jelas dan strawberi tanah tinggi.',
    },
    longCopy: {
      EN: 'Start at Kinabalu Park’s Timpohon viewpoint or the UNESCO Botanical Garden before 8:30 AM while the granite peaks of Mount Kinabalu stand completely clear against the blue sky.\n\nAfter your guided flora walk among slipper orchids and pitcher plants, hop 15 minutes down to Kundasang Market for fresh highland avocados, warm roasted corn, and Desa Dairy Farm gelato.',
      BM: 'Mulakan di sudut pandang Timpohon atau Taman Botani UNESCO Taman Kinabalu sebelum 8:30 pagi ketika puncak granit Gunung Kinabalu jelas kelihatan.\n\nSelepas lawatan flora orkid selipar dan periuk kera, singgah 15 minit ke Pasar Kundasang untuk avokado segar, jagung bakar panas, dan gelato Desa Dairy Farm.',
    },
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Kinabalu_Sabah_Borneo_Kampong_Kundasang_panorama_2.jpg/960px-Kinabalu_Sabah_Borneo_Kampong_Kundasang_panorama_2.jpg',
    ],
    tags: ['#SabahEco', '#MountKinabalu', '#UNESCO', '#Kundasang', '#VM2026'],
    transitTip: {
      EN: 'Kota Kinabalu Padang Merdeka Express Van / Sabah Park Shuttle (2 hrs)',
      BM: 'Van Ekspres Padang Merdeka KK / Bas Ulang-Alik Taman Sabah (2 jam)',
    },
    openHours: '07:00 – 17:00',
    budget: 'RM35 – RM65',
    accessibilityTags: ['Paved Visitor Centre gallery', 'Accessible viewing deck'],
    points: 20,
    helpful: 24,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Kinabalu_Sabah_Borneo_Kampong_Kundasang_panorama_2.jpg/960px-Kinabalu_Sabah_Borneo_Kampong_Kundasang_panorama_2.jpg',
    createdAt: Date.parse('2026-11-12T06:45:00.000Z'),
  },
  {
    id: 'vm2026-penang-hill-habitat',
    state: 'Penang',
    category: 'Nature',
    status: 'Verified',
    author: 'Aisyah',
    initials: 'AY',
    date: { EN: '10 Nov 2026', BM: '10 Nov 2026' },
    place: {
      EN: 'Penang Hill Funicular & Rainforest Canopy Walk',
      BM: 'Kereta Api Bukit Bendera & Titian Kanopi Hutan',
    },
    copy: {
      EN: 'Rapid Penang Bus 204 drops you directly outside the funicular station; ride up before 8:30 AM for 5°C cooler air and misty George Town views.',
      BM: 'Bas Rapid Penang 204 berhenti terus di hadapan stesen kereta api funikular; naik sebelum 8:30 pagi untuk udara 5°C lebih sejuk dan pemandangan George Town.',
    },
    longCopy: {
      EN: 'Take Rapid Penang Bus 204 from Weld Quay or KOMTAR straight to the Penang Hill Lower Station—no parking hassle at all. Funicular carriages are fully step-free with dedicated wheelchair boarding lanes.\n\nAt the summit, stroll along the flat Summit Road heritage bungalows and The Habitat’s Curtis Crest Tree Top Walk for 360-degree views across Penang Strait and Kedah Peak.',
      BM: 'Naiki Bas Rapid Penang 204 dari Pengkalan Weld atau KOMTAR terus ke Stesen Bawah Bukit Bendera tanpa risau parkir. Gerabak funikular mesra kerusi roda sepenuhnya dengan laluan khas.\n\nDi puncak, bersiar di Jalan Puncak yang rata serta Curtis Crest Tree Top Walk di The Habitat untuk pemandangan 360 darjah Selat Pulau Pinang.',
    },
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/Penang_Hil%2C_George_Town%2C_Penang_2023.jpg/960px-Penang_Hil%2C_George_Town%2C_Penang_2023.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9f/Penang_hill_funicular_railway.jpg/960px-Penang_hill_funicular_railway.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    ],
    tags: ['#PenangHill', '#PenangHeritage', '#RapidPenang', '#WheelchairFriendly', '#EcoTrail'],
    transitTip: {
      EN: 'Rapid Penang Bus 204 (Weld Quay / KOMTAR → Penang Hill Lower Station)',
      BM: 'Bas Rapid Penang 204 (Pengkalan Weld / KOMTAR → Stesen Bawah Bukit Bendera)',
    },
    openHours: '06:30 – 23:00',
    budget: 'RM16 – RM60',
    accessibilityTags: ['Step-free funicular boarding', 'Level summit promenade'],
    points: 20,
    helpful: 22,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/Penang_Hil%2C_George_Town%2C_Penang_2023.jpg/960px-Penang_Hil%2C_George_Town%2C_Penang_2023.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    createdAt: Date.parse('2026-11-10T08:10:00.000Z'),
  },
  {
    id: 'vm2026-sarawak-kuching-waterfront',
    state: 'Sarawak',
    category: 'Food',
    status: 'Verified',
    author: 'Jason',
    initials: 'JS',
    date: { EN: '06 Nov 2026', BM: '06 Nov 2026' },
    place: {
      EN: 'Kuching Waterfront, Sarawak Laksa & Darul Hana Bridge',
      BM: 'Tebingan Kuching, Laksa Sarawak & Jambatan Darul Hana',
    },
    copy: {
      EN: 'Cross the golden S-shaped Darul Hana Bridge at sunset, then grab kek lapis and charcoal-roasted Sarawak laksa along Carpenter Street.',
      BM: 'Rentasi Jambatan Darul Hana berbentuk S pada waktu senja, kemudian nikmati kek lapis dan laksa Sarawak di sepanjang Jalan Carpenter.',
    },
    longCopy: {
      EN: 'Start your Kuching afternoon at the Borneo Cultures Museum (Southeast Asia’s second-largest museum), then walk 10 minutes down to Carpenter Street for smoky Sarawak laksa and kolo mee.\n\nFinish at 6:00 PM along the smooth, wheelchair-accessible Kuching Waterfront promenade, crossing the S-shaped Darul Hana pedestrian bridge to Kampung Boyan for freshly baked Sarawak layer cake.',
      BM: 'Mulakan petang anda di Muzium Budaya Borneo, kemudian berjalan 10 minit ke Jalan Carpenter untuk laksa Sarawak dan mi kolok asli.\n\nAkhiri jam 6:00 petang di sepanjang Tebingan Kuching yang rata dan mesra kerusi roda, merentasi Jambatan Darul Hana ke Kampung Boyan untuk kek lapis Sarawak segar.',
    },
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Kuching_Waterfront_at_night_%2815834807985%29.jpg/960px-Kuching_Waterfront_at_night_%2815834807985%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Kuching_waterfront_%2817588605388%29.jpg/960px-Kuching_waterfront_%2817588605388%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    ],
    tags: ['#KuchingWaterfront', '#SarawakLaksa', '#DarulHanaBridge', '#WheelchairFriendly', '#VM2026'],
    transitTip: {
      EN: 'Kuching Metro Free Hydrogen Bus · Stop at Waterfront / Main Bazaar',
      BM: 'Bas Hidrogen Percuma Kuching Metro · Hentian Tebingan / Main Bazaar',
    },
    openHours: '07:00 – 22:00',
    budget: 'RM18 – RM40',
    accessibilityTags: ['Level riverfront promenade', 'Bridge lift & gentle ramps'],
    points: 20,
    helpful: 19,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Kuching_Waterfront_at_night_%2815834807985%29.jpg/960px-Kuching_Waterfront_at_night_%2815834807985%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    createdAt: Date.parse('2026-11-06T16:20:00.000Z'),
  },
  {
    id: 'vm2026-selangor-klang-heritage-food',
    state: 'Selangor',
    category: 'Food',
    status: 'Verified',
    author: 'Mei Ling',
    initials: 'ML',
    date: { EN: '02 Nov 2026', BM: '02 Nov 2026' },
    place: {
      EN: 'Klang Royal Town Heritage & Kopitiam Walk',
      BM: 'Jejak Warisan & Kopitiam Bandar Diraja Klang',
    },
    copy: {
      EN: 'Step off KTM Komuter Klang straight into 1940s Chong Kok Kopitiam, Little India spice shops, and Sultan Abdul Aziz Royal Gallery—all within 800m.',
      BM: 'Turun dari KTM Komuter Klang terus ke Kopitiam Chong Kok 1940-an, kedai rempah Little India dan Galeri Diraja Sultan Abdul Aziz—semuanya dalam 800m.',
    },
    longCopy: {
      EN: 'Klang is one of Greater KL’s easiest car-free food and heritage day trips! Ride the KTM Komuter Port Klang Line straight to Klang Station.\n\nJust 100 metres across the street sits the legendary 1940 Chong Kok Kopitiam (halal-friendly local roast coffee, nasi lemak bungkus & soft-boiled eggs), followed by the vibrant saree and spice arcades of Jalan Tengku Kelana and the free-entry Sultan Abdul Aziz Royal Gallery.',
      BM: 'Klang ialah percutian sehari makanan dan warisan tanpa kereta paling mudah dari KL! Naiki KTM Komuter Laluan Pelabuhan Klang terus ke Stesen Klang.\n\nHanya 100 meter di seberang jalan terletaknya Kopitiam Chong Kok sejak 1940, diikuti deretan rempah dan tekstil meriah di Jalan Tengku Kelana serta Galeri Diraja Sultan Abdul Aziz yang percuma.',
    },
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Galeri_Diraja_Sultan_Abdul_Aziz.jpg/960px-Galeri_Diraja_Sultan_Abdul_Aziz.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Sultan_Abdul_Aziz_Royal_Gallery_%28211027%29.jpg/960px-Sultan_Abdul_Aziz_Royal_Gallery_%28211027%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    ],
    tags: ['#KlangFood', '#KTMKomuter', '#SelangorHiddenGems', '#RailTrail', '#Kopitiam'],
    transitTip: {
      EN: 'KTM Komuter Port Klang Line · Klang Station (2 min walk to heritage core)',
      BM: 'KTM Komuter Laluan Pelabuhan Klang · Stesen Klang (2 minit jalan ke zon warisan)',
    },
    openHours: '07:00 – 17:00',
    budget: 'RM15 – RM30',
    accessibilityTags: ['Flat old-town shophouse loop', 'Free Royal Gallery lift'],
    points: 20,
    helpful: 25,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Galeri_Diraja_Sultan_Abdul_Aziz.jpg/960px-Galeri_Diraja_Sultan_Abdul_Aziz.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    createdAt: Date.parse('2026-11-02T09:00:00.000Z'),
  },
];

@Injectable({
  providedIn: 'root',
})
export class TourismDataService implements OnDestroy {
  private readonly fb = inject(FirebaseService);
  private readonly ngZone = inject(NgZone);
  private readonly destinationsSubject = new BehaviorSubject<TourismDestination[]>(MALAYSIA_DESTINATIONS);
  private readonly eventsSubject = new BehaviorSubject<TourismEvent[]>(SEEDED_TOURISM_EVENTS);
  private readonly newsSubject = new BehaviorSubject<TourismNewsItem[]>(SEEDED_TOURISM_NEWS);
  private readonly communityPostsSubject = new BehaviorSubject<RemoteCommunityPost[]>(SEEDED_REMOTE_COMMUNITY_POSTS);
  private readonly travelNoticesSubject = new BehaviorSubject<RemoteTravelNotice[]>([]);
  private readonly destinationBuckets = new Map<string, TourismDestination[]>();
  private readonly eventBuckets = new Map<string, TourismEvent[]>();
  private readonly liveUnsubscribers: Unsubscribe[] = [];
  private realtimeStarted = false;
  private syncInFlight = false;

  readonly destinations$ = this.destinationsSubject.asObservable();
  readonly events$ = this.eventsSubject.asObservable();
  readonly news$ = this.newsSubject.asObservable();
  readonly communityPosts$ = this.communityPostsSubject.asObservable();
  readonly travelNotices$ = this.travelNoticesSubject.asObservable();

  private readonly offlineCatalogKey = 'mytravel.offline-catalog.v1';
  private bootSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private destMergeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.hydrateOfflineCatalog();
    this.ngZone.runOutsideAngular(() => {
      // Defer heavy seed hydration & 9 live Firestore listeners until after first paint
      this.bootSyncTimer = setTimeout(() => {
        this.bootSyncTimer = null;
        void this.hydrateBundledFirestoreSnapshot().then(() => {
          this.startRealtimeSync();
        });
      }, 550);
      try {
        const authUnsub = onAuthStateChanged(this.fb.auth, (user) => {
          if (user && !this.realtimeStarted) {
            this.startRealtimeSync();
          }
        });
        this.liveUnsubscribers.push(authUnsub);
      } catch {
        // Test environment without initialized Firebase Auth
      }
    });
  }

  ngOnDestroy(): void {
    if (this.bootSyncTimer) {
      clearTimeout(this.bootSyncTimer);
      this.bootSyncTimer = null;
    }
    if (this.destMergeTimer) {
      clearTimeout(this.destMergeTimer);
      this.destMergeTimer = null;
    }
    for (const unsub of this.liveUnsubscribers) {
      try {
        unsub();
      } catch {
        // Ignore teardown errors
      }
    }
    this.liveUnsubscribers.length = 0;
    this.realtimeStarted = false;
  }

  async publishNewsArticle(article: TourismNewsItem): Promise<{ syncedToCloud: boolean }> {
    const cleanArticle: TourismNewsItem = {
      ...article,
      id: article.id.trim() || `news-${Date.now()}`,
      datelineCity: (article.datelineCity || 'PUTRAJAYA').trim().toUpperCase(),
      officialUrl: article.officialUrl.trim() || 'https://www.tourism.gov.my/media',
      image: article.image.trim() || 'assets/mytravel/melaka.png',
    };
    const next = [
      cleanArticle,
      ...this.newsSubject.value.filter((item) => item.id !== cleanArticle.id),
    ].sort((a, b) => b.date.localeCompare(a.date));
    this.ngZone.run(() => this.newsSubject.next(next));
    this.persistOfflineCatalog();

    try {
      await setDoc(doc(this.fb.db, 'tourism_news', cleanArticle.id), {
        category: cleanArticle.category,
        date: cleanArticle.date,
        month: cleanArticle.month,
        datelineCity: cleanArticle.datelineCity,
        title: cleanArticle.title,
        excerpt: cleanArticle.excerpt,
        body: cleanArticle.body,
        badge: cleanArticle.badge,
        image: cleanArticle.image,
        officialUrl: cleanArticle.officialUrl,
        relatedState: cleanArticle.relatedState ?? null,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return { syncedToCloud: true };
    } catch {
      return { syncedToCloud: false };
    }
  }

  async deleteNewsArticle(articleId: string): Promise<{ syncedToCloud: boolean }> {
    const next = this.newsSubject.value.filter((item) => item.id !== articleId);
    this.ngZone.run(() => this.newsSubject.next(next));
    this.persistOfflineCatalog();
    try {
      await deleteDoc(doc(this.fb.db, 'tourism_news', articleId));
      return { syncedToCloud: true };
    } catch {
      return { syncedToCloud: false };
    }
  }

  async updateDestinationStory(
    destId: string,
    updates: {
      backgroundStory: LocalizedText;
      openHours?: string;
      ticketInfo?: string;
      nearestHub?: string;
    },
  ): Promise<{ syncedToCloud: boolean }> {
    const next = this.destinationsSubject.value.map((dest) => {
      if (dest.id !== destId) return dest;
      return {
        ...dest,
        backgroundStory: updates.backgroundStory,
        openHours: updates.openHours?.trim() || dest.openHours,
        ticketInfo: updates.ticketInfo?.trim() || dest.ticketInfo,
        nearestHub: updates.nearestHub?.trim() || dest.nearestHub,
      };
    });
    this.ngZone.run(() => this.destinationsSubject.next(next));
    this.persistOfflineCatalog();

    try {
      await setDoc(doc(this.fb.db, 'attdatas', destId), {
        backgroundStory: updates.backgroundStory,
        ...(updates.openHours ? { openHours: updates.openHours.trim() } : {}),
        ...(updates.ticketInfo ? { att_price: updates.ticketInfo.trim() } : {}),
        ...(updates.nearestHub ? { nearestHub: updates.nearestHub.trim() } : {}),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return { syncedToCloud: true };
    } catch {
      return { syncedToCloud: false };
    }
  }

  refreshFromFirestore(force = false): Promise<void> {
    if (!force && this.realtimeStarted) {
      return Promise.resolve();
    }
    return this.syncFromFirestore();
  }

  getHeroDestinations(): TourismDestination[] {
    return this.destinationsSubject.value.filter((d) => d.featuredInHero);
  }

  getAllDestinations(): TourismDestination[] {
    return this.destinationsSubject.value;
  }

  getEvents(): TourismEvent[] {
    return this.eventsSubject.value;
  }

  getNews(): TourismNewsItem[] {
    return this.newsSubject.value;
  }

  async submitVerificationRecord(record: {
    taskId: string;
    title: string;
    answer: 'yes' | 'no';
    note?: string;
    submittedBy: string;
  }): Promise<void> {
    try {
      const uid = this.fb.auth.currentUser?.uid;
      if (!uid) return;
      await addDoc(collection(this.fb.db, 'verifications'), {
        ...record,
        authorUid: uid,
        status: 'Needs Review',
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Offline / restricted rules fallback: local AppStateService already persists it.
    }
  }

  private toLocalized(value: unknown, fallback = ''): LocalizedText {
    if (typeof value === 'string') {
      const trimmed = value.trim() || fallback;
      return { EN: trimmed, BM: trimmed };
    }
    if (value && typeof value === 'object') {
      const rec = value as Record<string, unknown>;
      const en = typeof rec['EN'] === 'string' ? rec['EN'] : typeof rec['en'] === 'string' ? rec['en'] : fallback;
      const bm = typeof rec['BM'] === 'string' ? rec['BM'] : typeof rec['bm'] === 'string' ? rec['bm'] : en;
      return { EN: en || fallback, BM: bm || en || fallback };
    }
    return { EN: fallback, BM: fallback };
  }

  private normalizeDestinationCategory(raw: unknown): DestinationCategory {
    const val = String(raw || '').toLowerCase();
    if (val.includes('nature') || val.includes('park') || val.includes('lake') || val.includes('eco')) return 'nature';
    if (val.includes('food') || val.includes('culinary') || val.includes('market')) return 'food';
    if (val.includes('culture') || val.includes('temple') || val.includes('mosque') || val.includes('art')) return 'culture';
    return 'heritage';
  }

  private normalizePostCategory(raw: unknown): 'Heritage' | 'Nature' | 'Food' {
    const val = String(raw || '').toLowerCase();
    if (val.includes('nature') || val.includes('park') || val.includes('eco')) return 'Nature';
    if (val.includes('food') || val.includes('eat') || val.includes('cafe')) return 'Food';
    return 'Heritage';
  }

  private mapFirestoreAttraction(id: string, data: Record<string, unknown>): TourismDestination | null {
    const name = String(data['att_name'] ?? data['name'] ?? data['title'] ?? '').trim();
    const rawState = String(data['state'] ?? data['region'] ?? 'Malaysia').trim();
    const state = rawState.toLowerCase() === 'malacca' ? 'Melaka' : rawState;
    if (!name) return null;
    const coords = (data['coordinates'] && typeof data['coordinates'] === 'object')
      ? (data['coordinates'] as Record<string, unknown>)
      : {};
    const acc = (data['accessibility'] && typeof data['accessibility'] === 'object')
      ? (data['accessibility'] as Record<string, unknown>)
      : {};
    const openHrs = String(data['att_openHrs'] ?? '').trim();
    const closeHrs = String(data['att_closeHrs'] ?? '').trim();
    const openHours = openHrs && closeHrs
      ? `${openHrs} – ${closeHrs}`
      : String(data['openHours'] ?? data['operatingHours'] ?? (openHrs || '09:00 – 18:00'));
    const cityOrArea = String(data['city_or_area'] ?? data['att_location'] ?? state).trim();
    const price = String(data['att_price'] ?? data['price_tier'] ?? '').trim();
    const rawDesc = String(data['att_desc'] ?? (typeof data['description'] === 'string' ? data['description'] : '') ?? data['summary'] ?? name).trim();
    const hasLocalizedDesc = Boolean(data['description'] && typeof data['description'] === 'object');
    const fullDesc = !hasLocalizedDesc && price ? `${rawDesc} (${price})` : rawDesc;

    const category = this.normalizeDestinationCategory(`${data['category'] ?? ''} ${name} ${rawDesc}`);
    const rawImage = String(data['att_image'] ?? data['image'] ?? data['imageUrl'] ?? data['photoUrl'] ?? '').trim();
    const isEphemeralCdn = !rawImage
      || /cdninstagram\.com|fbcdn\.net|&amp;/i.test(rawImage);
    const categoryFallbackImage = category === 'heritage'
      ? 'assets/mytravel/george-town.png'
      : category === 'food'
        ? 'assets/home_1.png'
        : category === 'culture'
          ? 'assets/Thean-ho-temple.png'
          : 'assets/mytravel/timah-tasoh-hero.png';

    const rawHighlights = Array.isArray(data['highlights']) ? (data['highlights'] as unknown[]) : [];
    const highlights = rawHighlights
      .map((item) => this.toLocalized(item))
      .filter((item) => Boolean(item.EN));

    const backgroundStory = data['backgroundStory']
      ? this.toLocalized(data['backgroundStory'])
      : undefined;
    const bestTimeToVisit = data['bestTimeToVisit']
      ? this.toLocalized(data['bestTimeToVisit'])
      : undefined;

    const primaryImage = isEphemeralCdn ? categoryFallbackImage : rawImage;
    const rawGallery = Array.isArray(data['galleryImages'])
      ? (data['galleryImages'] as unknown[])
          .filter((item): item is string => typeof item === 'string' && Boolean(item.trim()) && !/cdninstagram\.com|fbcdn\.net|&amp;/i.test(item))
      : [];
    const galleryImages: string[] = [];
    if (primaryImage) galleryImages.push(primaryImage);
    for (const u of rawGallery) {
      if (!galleryImages.includes(u)) galleryImages.push(u);
    }

    return {
      id,
      name,
      state,
      category,
      image: primaryImage,
      galleryImages: galleryImages.length > 1 ? galleryImages.slice(0, 5) : undefined,
      nearestHub: String(data['nearestHub'] ?? data['transitHub'] ?? `${cityOrArea} Transit Hub`),
      transitLine: String(data['transitLine'] ?? data['transit'] ?? `${state} Public Transit`),
      lat: Number(coords['lat'] ?? data['lat'] ?? data['latitude'] ?? 3.139),
      lng: Number(coords['lng'] ?? data['lng'] ?? data['longitude'] ?? 101.6869),
      wheelchairFriendly: Boolean(acc['wheelchair_accessible'] ?? data['wheelchairFriendly'] ?? data['accessible'] ?? true),
      featuredInHero: Boolean(data['featuredInHero'] ?? data['featured'] ?? false),
      tagline: this.toLocalized(data['tagline'], `${cityOrArea}, ${state}`),
      description: this.toLocalized(data['description'] ? data['description'] : fullDesc, fullDesc),
      openHours,
      backgroundStory,
      highlights: highlights.length > 0 ? highlights : undefined,
      ticketInfo: price || undefined,
      bestTimeToVisit,
      curatedVM2026: Boolean(data['curatedVM2026']),
    };
  }

  private mergeDestinations(incoming: TourismDestination[]): TourismDestination[] {
    const byKey = new Map<string, TourismDestination>();
    const addCandidate = (dest: TourismDestination) => {
      const key = dest.name.trim().toLowerCase();
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, dest);
        return;
      }
      // Prefer featuredInHero or richer backgroundStory/galleryImages/curatedVM2026 record
      const existingScore = (existing.featuredInHero ? 4 : 0) + (existing.curatedVM2026 ? 2 : 0) + (existing.backgroundStory ? 2 : 0) + (existing.galleryImages?.length ? 2 : 0);
      const nextScore = (dest.featuredInHero ? 4 : 0) + (dest.curatedVM2026 ? 2 : 0) + (dest.backgroundStory ? 2 : 0) + (dest.galleryImages?.length ? 2 : 0);
      if (nextScore > existingScore) {
        byKey.set(key, dest);
      } else if (!existing.galleryImages?.length && dest.galleryImages?.length) {
        byKey.set(key, { ...existing, galleryImages: dest.galleryImages });
      }
    };
    MALAYSIA_DESTINATIONS.forEach(addCandidate);
    incoming.forEach(addCandidate);
    return Array.from(byKey.values()).sort((a, b) => {
      const rankA = (a.featuredInHero ? 0 : a.curatedVM2026 ? 1 : 2);
      const rankB = (b.featuredInHero ? 0 : b.curatedVM2026 ? 1 : 2);
      return rankA - rankB;
    });
  }

  private mapFirestoreEvent(id: string, data: Record<string, unknown>): TourismEvent | null {
    const title = this.toLocalized(data['event_name'] ?? data['title'] ?? data['name']);
    if (!title.EN) return null;
    const venue = String(data['event_location'] ?? data['venue'] ?? data['location'] ?? 'Malaysia').trim();
    const state = String(data['state'] ?? 'Malaysia').trim();
    const openHrs = String(data['event_openHrs'] ?? '').trim();
    const closeHrs = String(data['event_closeHrs'] ?? '').trim();
    const price = String(data['event_price'] ?? '').trim();
    const timeNote = openHrs && closeHrs ? `${openHrs} – ${closeHrs}` : openHrs;
    const transitHint = [timeNote, price, `${state} Transit`].filter(Boolean).join(' · ');

    return {
      id,
      date: String(data['event_date'] ?? data['date'] ?? data['startDate'] ?? '2026-08-31'),
      venue,
      state,
      transitHint: String(data['transitHint'] ?? data['transit'] ?? transitHint),
      title,
      description: this.toLocalized(data['event_desc'] ?? data['description'] ?? data['details'], venue),
      targetPath: String(data['targetPath'] ?? '/tabs/tab2'),
      destinationQuery: String(data['destinationQuery'] ?? venue),
    };
  }

  private hydrateOfflineCatalog(): void {
    try {
      const raw = globalThis.localStorage?.getItem(this.offlineCatalogKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        destinations?: TourismDestination[];
        news?: TourismNewsItem[];
      };
      if (Array.isArray(parsed.destinations) && parsed.destinations.length > 0) {
        this.destinationsSubject.next(this.mergeDestinations(parsed.destinations));
      }
      if (Array.isArray(parsed.news) && parsed.news.length > 0) {
        const mergedNews = [
          ...parsed.news,
          ...SEEDED_TOURISM_NEWS.filter((n) => !parsed.news?.some((r) => r.id === n.id)),
        ].sort((a, b) => b.date.localeCompare(a.date));
        this.newsSubject.next(mergedNews);
      }
    } catch {
      // Ignore unavailable storage
    }
  }

  private persistOfflineCatalog(): void {
    try {
      const snapshot = {
        savedAt: Date.now(),
        destinations: this.destinationsSubject.value.slice(0, 600),
        news: this.newsSubject.value.slice(0, 50),
      };
      globalThis.localStorage?.setItem(this.offlineCatalogKey, JSON.stringify(snapshot));
    } catch {
      // Quota or private browsing mode
    }
  }

  private async hydrateBundledFirestoreSnapshot(): Promise<void> {
    if (typeof fetch !== 'function') return;
    try {
      const res = await fetch('assets/mytravel/firestore-seed.json');
      if (!res.ok) return;
      const payload = (await res.json()) as {
        attdatas?: Array<Record<string, unknown>>;
        eventdatas?: Array<Record<string, unknown>>;
        tourism_news?: Array<Record<string, unknown>>;
      };
      const seededAtts = (payload.attdatas ?? [])
        .map((d) => this.mapFirestoreAttraction(String(d['id'] ?? ''), d))
        .filter((item): item is TourismDestination => item !== null);
      const seededEvents = (payload.eventdatas ?? [])
        .map((d) => this.mapFirestoreEvent(String(d['id'] ?? ''), d))
        .filter((item): item is TourismEvent => item !== null);
      const seededNews: TourismNewsItem[] = (payload.tourism_news ?? [])
        .map((data) => {
          const title = this.toLocalized(data['title']);
          if (!title.EN) return null;
          const catRaw = String(data['category'] ?? 'media');
          const category: TourismNewsCategory =
            catRaw === 'trade' ? 'trade' : catRaw === 'publication' ? 'publication' : 'media';
          return {
            id: String(data['id'] ?? ''),
            category,
            date: String(data['date'] ?? '2026-11-01'),
            month: Number(data['month'] ?? 11),
            datelineCity: String(data['datelineCity'] ?? 'PUTRAJAYA'),
            title,
            excerpt: this.toLocalized(data['excerpt']),
            body: this.toLocalized(data['body'] ?? data['excerpt']),
            badge: this.toLocalized(data['badge'], 'Media Release'),
            image: String(data['image'] ?? 'assets/mytravel/melaka.png'),
            officialUrl: String(data['officialUrl'] ?? 'https://www.tourism.gov.my/media'),
            relatedState: typeof data['relatedState'] === 'string' ? data['relatedState'] : undefined,
          } as TourismNewsItem;
        })
        .filter((item): item is TourismNewsItem => item !== null && Boolean(item.id));

      if (seededAtts.length > 0 || seededEvents.length > 0 || seededNews.length > 0) {
        this.ngZone.run(() => {
          if (seededAtts.length > 0) {
            this.destinationsSubject.next(this.mergeDestinations(seededAtts));
          }
          if (seededEvents.length > 0) {
            const mergedEvents = [
              ...seededEvents,
              ...SEEDED_TOURISM_EVENTS.filter((e) => !seededEvents.some((r) => r.id === e.id)),
            ];
            this.eventsSubject.next(mergedEvents);
          }
          if (seededNews.length > 0) {
            const currentIds = new Set(this.newsSubject.value.map((n) => n.id));
            const mergedNews = [
              ...this.newsSubject.value,
              ...seededNews.filter((n) => !currentIds.has(n.id)),
            ].sort((a, b) => b.date.localeCompare(a.date));
            this.newsSubject.next(mergedNews);
          }
        });
      }
    } catch {
      // Offline / unit-test environment without bundled JSON
    }
  }

  private mapFirestoreCommunityPost(id: string, data: Record<string, unknown>): RemoteCommunityPost | null {
    const placeText = String(data['location'] ?? data['place'] ?? data['title'] ?? '').trim();
    const tipText = String(data['tip'] ?? data['copy'] ?? data['content'] ?? '').trim();
    if (!placeText || !tipText) return null;
    const rawDate = String(data['createdAt'] ?? '');
    const parsedTs = Date.parse(rawDate) || Date.now();
    const formattedDate = new Date(parsedTs).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
    const rawImages = Array.isArray(data['images'])
      ? (data['images'] as unknown[]).filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
      : undefined;
    const rawTags = Array.isArray(data['tags'])
      ? (data['tags'] as unknown[]).filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
      : undefined;
    const rawAcc = Array.isArray(data['accessibilityTags'])
      ? (data['accessibilityTags'] as unknown[]).filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
      : undefined;
    return {
      id: `fs-${id}`,
      state: String(data['state'] ?? 'Kuala Lumpur'),
      category: this.normalizePostCategory(data['category']),
      status: data['status'] === 'Verified' ? 'Verified' : 'In review',
      author: String(data['author'] ?? 'MyTravel Explorer'),
      initials: typeof data['initials'] === 'string' ? data['initials'] : undefined,
      date: { EN: formattedDate, BM: formattedDate },
      place: this.toLocalized(data['place'] ?? placeText, placeText),
      copy: this.toLocalized(data['copy'] ?? tipText, tipText),
      longCopy: data['longCopy'] ? this.toLocalized(data['longCopy']) : undefined,
      images: rawImages && rawImages.length > 0 ? rawImages : undefined,
      tags: rawTags && rawTags.length > 0 ? rawTags : undefined,
      transitTip: data['transitTip'] ? this.toLocalized(data['transitTip']) : undefined,
      openHours: typeof data['openHours'] === 'string' ? data['openHours'] : undefined,
      budget: typeof data['budget'] === 'string' ? data['budget'] : undefined,
      accessibilityTags: rawAcc && rawAcc.length > 0 ? rawAcc : undefined,
      points: Number(data['points'] ?? 20),
      helpful: Number(data['helpful'] ?? 0),
      image: typeof data['image'] === 'string' ? data['image'] : typeof data['imageUrl'] === 'string' ? data['imageUrl'] : (rawImages?.[0] ?? null),
      createdAt: parsedTs,
    };
  }

  private mapFirestoreNotice(id: string, data: Record<string, unknown>): RemoteTravelNotice | null {
    const title = this.toLocalized(data['title']);
    if (!title.EN) return null;
    const levelRaw = String(data['level'] ?? 'ADVISORY').toUpperCase();
    const level: 'CRITICAL' | 'DISRUPTION' | 'ADVISORY' =
      levelRaw === 'CRITICAL' ? 'CRITICAL' : levelRaw === 'DISRUPTION' ? 'DISRUPTION' : 'ADVISORY';
    const color = level === 'CRITICAL' ? '#dc2626' : level === 'DISRUPTION' ? '#d97706' : '#0284c7';
    const catRaw = String(data['category'] ?? 'Transit');
    const category: 'Transit' | 'Destinations' | 'Weather' =
      catRaw === 'Weather' ? 'Weather' : catRaw === 'Destinations' ? 'Destinations' : 'Transit';
    return {
      id: `fs-notice-${id}`,
      level,
      color,
      title,
      place: this.toLocalized(data['place'] ?? data['description'], ''),
      time: String(data['time'] ?? 'Live'),
      category,
    };
  }

  private mapFirestoreNewsItem(id: string, data: Record<string, unknown>): TourismNewsItem | null {
    const title = this.toLocalized(data['title']);
    if (!title.EN) return null;
    const catRaw = String(data['category'] ?? 'media');
    const category: TourismNewsCategory =
      catRaw === 'trade' ? 'trade' : catRaw === 'publication' ? 'publication' : 'media';
    return {
      id,
      category,
      date: String(data['date'] ?? '2026-11-01'),
      month: Number(data['month'] ?? 11),
      datelineCity: String(data['datelineCity'] ?? 'PUTRAJAYA'),
      title,
      excerpt: this.toLocalized(data['excerpt']),
      body: this.toLocalized(data['body'] ?? data['excerpt']),
      badge: this.toLocalized(data['badge'], category === 'trade' ? 'Trade Friends' : category === 'publication' ? 'Official Report' : 'Media Release'),
      image: String(data['image'] ?? 'assets/mytravel/melaka.png'),
      officialUrl: String(data['officialUrl'] ?? 'https://www.tourism.gov.my/media'),
      relatedState: typeof data['relatedState'] === 'string' ? data['relatedState'] : undefined,
    };
  }

  private emitMergedDestinationBuckets(): void {
    if (this.destMergeTimer) {
      clearTimeout(this.destMergeTimer);
    }
    this.destMergeTimer = setTimeout(() => {
      this.destMergeTimer = null;
      const combined: TourismDestination[] = [];
      for (const colName of ['attdatas', 'malaysia_pois', 'tourism_destinations']) {
        const bucket = this.destinationBuckets.get(colName);
        if (bucket && bucket.length > 0) {
          combined.push(...bucket);
        }
      }
      if (combined.length > 0) {
        this.ngZone.run(() => {
          this.destinationsSubject.next(this.mergeDestinations(combined));
        });
        this.persistOfflineCatalog();
      }
    }, 160);
  }

  private emitMergedEventBuckets(): void {
    const combined: TourismEvent[] = [];
    const seenIds = new Set<string>();
    for (const colName of ['eventdatas', 'events', 'tourism_events']) {
      const bucket = this.eventBuckets.get(colName);
      if (!bucket) continue;
      for (const item of bucket) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          combined.push(item);
        }
      }
    }
    if (combined.length > 0) {
      this.ngZone.run(() => {
        const mergedEvents = [
          ...combined,
          ...SEEDED_TOURISM_EVENTS.filter((e) => !seenIds.has(e.id)),
        ];
        this.eventsSubject.next(mergedEvents);
      });
    }
  }

  private startRealtimeSync(): void {
    if (this.realtimeStarted || !this.fb?.db) return;
    this.realtimeStarted = true;

    const attach = (colName: string, onDocs: (docs: Array<{ id: string; data: Record<string, unknown> }>) => void) => {
      try {
        const unsub = onSnapshot(
          collection(this.fb.db, colName),
          (snap) => {
            const rows: Array<{ id: string; data: Record<string, unknown> }> = [];
            snap.forEach((docSnap) => {
              rows.push({ id: docSnap.id, data: docSnap.data() as Record<string, unknown> });
            });
            onDocs(rows);
          },
          () => {
            // Ignore restricted/offline collection listener errors
          },
        );
        this.liveUnsubscribers.push(unsub);
      } catch {
        // Test environment without initialized Firestore
      }
    };

    // 1. Live Firestore Attractions — merge ALL crawled/distilled collections in real time
    for (const colName of ['attdatas', 'malaysia_pois', 'tourism_destinations']) {
      attach(colName, (rows) => {
        const mapped = rows
          .map((row) => this.mapFirestoreAttraction(row.id, row.data))
          .filter((item): item is TourismDestination => item !== null);
        this.destinationBuckets.set(colName, mapped);
        this.emitMergedDestinationBuckets();
      });
    }

    // 2. Live Firestore Events — merge all event collections in real time
    for (const colName of ['eventdatas', 'events', 'tourism_events']) {
      attach(colName, (rows) => {
        const mapped = rows
          .map((row) => this.mapFirestoreEvent(row.id, row.data))
          .filter((item): item is TourismEvent => item !== null);
        this.eventBuckets.set(colName, mapped);
        this.emitMergedEventBuckets();
      });
    }

    // 3. Community Posts ('community_posts')
    attach('community_posts', (rows) => {
      const remotePosts = rows
        .map((row) => this.mapFirestoreCommunityPost(row.id, row.data))
        .filter((item): item is RemoteCommunityPost => item !== null);
      if (remotePosts.length > 0) {
        this.ngZone.run(() => {
          const mergedPosts = [
            ...remotePosts,
            ...SEEDED_REMOTE_COMMUNITY_POSTS.filter(
              (seed) => !remotePosts.some((r) => r.place.EN.toLowerCase() === seed.place.EN.toLowerCase()),
            ),
          ];
          this.communityPostsSubject.next(mergedPosts);
        });
      }
    });

    // 4. Travel Notices ('travel_notices')
    attach('travel_notices', (rows) => {
      const remoteNotices = rows
        .map((row) => this.mapFirestoreNotice(row.id, row.data))
        .filter((item): item is RemoteTravelNotice => item !== null);
      if (remoteNotices.length > 0) {
        this.ngZone.run(() => {
          this.travelNoticesSubject.next(remoteNotices);
        });
      }
    });

    // 5. Tourism Malaysia News & Media ('tourism_news')
    attach('tourism_news', (rows) => {
      const remoteNews = rows
        .map((row) => this.mapFirestoreNewsItem(row.id, row.data))
        .filter((item): item is TourismNewsItem => item !== null);
      if (remoteNews.length > 0) {
        this.ngZone.run(() => {
          const mergedNews = [
            ...remoteNews,
            ...SEEDED_TOURISM_NEWS.filter((n) => !remoteNews.some((r) => r.id === n.id)),
          ].sort((a, b) => b.date.localeCompare(a.date));
          this.newsSubject.next(mergedNews);
        });
        this.persistOfflineCatalog();
      }
    });
  }

  private async syncFromFirestore(): Promise<void> {
    if (this.syncInFlight) return;
    this.syncInFlight = true;
    try {
      const fetchCollection = async (colName: string) => {
        const snap = await getDocs(collection(this.fb.db, colName));
        const rows: Array<{ id: string; data: Record<string, unknown> }> = [];
        snap.forEach((docSnap) => rows.push({ id: docSnap.id, data: docSnap.data() as Record<string, unknown> }));
        return { colName, rows };
      };

      const attractionCols = ['attdatas', 'malaysia_pois', 'tourism_destinations'];
      const eventCols = ['eventdatas', 'events', 'tourism_events'];
      const allCols = [...attractionCols, ...eventCols, 'community_posts', 'travel_notices', 'tourism_news'];
      const settled = await Promise.allSettled(allCols.map((col) => fetchCollection(col)));

      let hasAttractions = false;
      let hasEvents = false;
      for (const result of settled) {
        if (result.status !== 'fulfilled') continue;
        const { colName, rows } = result.value;

        if (attractionCols.includes(colName)) {
          const mapped = rows
            .map((r) => this.mapFirestoreAttraction(r.id, r.data))
            .filter((item): item is TourismDestination => item !== null);
          if (mapped.length > 0) {
            this.destinationBuckets.set(colName, mapped);
            hasAttractions = true;
          }
        } else if (eventCols.includes(colName)) {
          const mapped = rows
            .map((r) => this.mapFirestoreEvent(r.id, r.data))
            .filter((item): item is TourismEvent => item !== null);
          if (mapped.length > 0) {
            this.eventBuckets.set(colName, mapped);
            hasEvents = true;
          }
        } else if (colName === 'community_posts') {
          const remotePosts = rows
            .map((r) => this.mapFirestoreCommunityPost(r.id, r.data))
            .filter((item): item is RemoteCommunityPost => item !== null);
          if (remotePosts.length > 0) {
            this.ngZone.run(() => {
              const mergedPosts = [
                ...remotePosts,
                ...SEEDED_REMOTE_COMMUNITY_POSTS.filter(
                  (seed) => !remotePosts.some((r) => r.place.EN.toLowerCase() === seed.place.EN.toLowerCase()),
                ),
              ];
              this.communityPostsSubject.next(mergedPosts);
            });
          }
        } else if (colName === 'travel_notices') {
          const remoteNotices = rows
            .map((r) => this.mapFirestoreNotice(r.id, r.data))
            .filter((item): item is RemoteTravelNotice => item !== null);
          if (remoteNotices.length > 0) {
            this.ngZone.run(() => this.travelNoticesSubject.next(remoteNotices));
          }
        } else if (colName === 'tourism_news') {
          const remoteNews = rows
            .map((r) => this.mapFirestoreNewsItem(r.id, r.data))
            .filter((item): item is TourismNewsItem => item !== null);
          if (remoteNews.length > 0) {
            this.ngZone.run(() => {
              const mergedNews = [
                ...remoteNews,
                ...SEEDED_TOURISM_NEWS.filter((n) => !remoteNews.some((r) => r.id === n.id)),
              ].sort((a, b) => b.date.localeCompare(a.date));
              this.newsSubject.next(mergedNews);
            });
          }
        }
      }

      if (hasAttractions) this.emitMergedDestinationBuckets();
      if (hasEvents) this.emitMergedEventBuckets();
      this.persistOfflineCatalog();
    } finally {
      this.syncInFlight = false;
    }
  }
}
