import { Injectable, OnDestroy, inject } from '@angular/core';
import { Observable, Subscription, from as fromPromise, of } from 'rxjs';

import { AppLanguage } from './accessibility-preferences.service';
import { GtfsRaptorItinerary, GtfsRaptorService } from './gtfs-raptor.service';
import { GtfsRealtimeService } from './gtfs-realtime.service';
import { TourismDataService } from './tourism-data.service';

export interface NavigationRequest {
  from: string;
  to: string;
  mode?: string;
  sort: string;
  travelDate: string;
  travelTime: string;
}

export interface RouteLegDetail {
  type: 'walk' | 'transit';
  icon: 'walk-outline' | 'bus-outline' | 'train-outline' | 'boat-outline';
  badgeLabel: string;
  badgeColor: string;
  headsign?: string;
  fromName: string;
  toName: string;
  departTime: string;
  arriveTime: string;
  durationText: string;
  distanceText?: string;
  stopCount?: number;
  intermediateStops?: string[];
  isAccessible?: boolean;
  liveTracked?: boolean;
  coords: [number, number][];
}

export interface RouteOption {
  mode: string;
  detail: string;
  color: string;
  depart: string;
  arrive: string;
  duration: string;
  fare: string;
  walk: string;
  transfers: number;
  isAccessible: boolean;
  accessibilityNote: string;
  points?: string;
  co2Saved?: string;
  steps?: string[];
  gtfsPowered?: boolean;
  liveTracked?: boolean;
  waypoints?: [number, number][];
  firstBoardingText?: string;
  legs?: RouteLegDetail[];
}

export interface ServiceStatus {
  line: string;
  route: string;
  state: string;
  color: string;
  headway?: string;
  crowding?: string;
  advisory?: string;
}

export interface TransitLocationSuggestion {
  name: string;
  subtitle: string;
  state: string;
  lat: number;
  lng: number;
}

export interface RecentLocation {
  label: string;
  value: string;
  description: string;
}

type LocalizedText = Record<AppLanguage, string>;

interface SeededServiceStatus {
  line: string;
  color: string;
  route: LocalizedText;
  state: LocalizedText;
}

interface SeededRecentLocation {
  label: LocalizedText;
  value: string;
  description: LocalizedText;
}

interface RouteBlueprint {
  mode: string;
  detail: LocalizedText;
  color: string;
  durationMinutes: number;
  fare: string;
  walkMeters: number;
  transfers: number;
  isAccessible: boolean;
  accessibilityNote: LocalizedText;
}

const PLANNER_MODES = ['MRT', 'LRT', 'KTM', 'Bus', 'Walk'] as const;

const SERVICE_STATUSES: (SeededServiceStatus & {
  headway: LocalizedText;
  crowding: LocalizedText;
  advisory: LocalizedText;
})[] = [
  {
    line: 'MRT Kajang Line',
    color: '#047940',
    route: {
      EN: 'Sungai Buloh to Kajang',
      BM: 'Sungai Buloh ke Kajang',
    },
    state: {
      EN: 'Running normally',
      BM: 'Beroperasi seperti biasa',
    },
    headway: { EN: 'Every 4 min', BM: 'Setiap 4 minit' },
    crowding: { EN: 'Moderate', BM: 'Sederhana' },
    advisory: {
      EN: 'All lifts and escalators operational at Pasar Seni & Muzium Negara.',
      BM: 'Semua lif dan eskalator beroperasi di Pasar Seni & Muzium Negara.',
    },
  },
  {
    line: 'LRT Kelana Jaya',
    color: '#E31E24',
    route: {
      EN: 'Gombak to Putra Heights',
      BM: 'Gombak ke Putra Heights',
    },
    state: {
      EN: 'Minor platform crowding',
      BM: 'Kesesakan kecil di platform',
    },
    headway: { EN: 'Every 3 min', BM: 'Setiap 3 minit' },
    crowding: { EN: 'Busy at KLCC & Masjid Jamek', BM: 'Sibuk di KLCC & Masjid Jamek' },
    advisory: {
      EN: 'Allow 3–5 extra minutes during peak interchange hours.',
      BM: 'Peruntukkan 3–5 minit tambahan semasa waktu puncak pertukaran.',
    },
  },
  {
    line: 'MRT Putrajaya Line',
    color: '#F9C80E',
    route: {
      EN: 'Kwasa Damansara to Putrajaya Sentral',
      BM: 'Kwasa Damansara ke Putrajaya Sentral',
    },
    state: {
      EN: 'Running normally',
      BM: 'Beroperasi seperti biasa',
    },
    headway: { EN: 'Every 5 min', BM: 'Setiap 5 minit' },
    crowding: { EN: 'Light', BM: 'Lancar' },
    advisory: {
      EN: 'Direct step-free access to Tun Razak Exchange and Putrajaya Sentral.',
      BM: 'Akses tanpa tangga terus ke Tun Razak Exchange dan Putrajaya Sentral.',
    },
  },
  {
    line: 'LRT Ampang & Sri Petaling',
    color: '#F68B1F',
    route: {
      EN: 'Sentul Timur to Ampang & Putra Heights',
      BM: 'Sentul Timur ke Ampang & Putra Heights',
    },
    state: {
      EN: 'Running normally',
      BM: 'Beroperasi seperti biasa',
    },
    headway: { EN: 'Every 4–5 min', BM: 'Setiap 4–5 minit' },
    crowding: { EN: 'Moderate', BM: 'Sederhana' },
    advisory: {
      EN: 'Seamless interchange available at Masjid Jamek, Plaza Rakyat & Chan Sow Lin.',
      BM: 'Pertukaran lancar tersedia di Masjid Jamek, Plaza Rakyat & Chan Sow Lin.',
    },
  },
  {
    line: 'KL Monorail',
    color: '#8CC63F',
    route: {
      EN: 'KL Sentral to Titiwangsa',
      BM: 'KL Sentral ke Titiwangsa',
    },
    state: {
      EN: 'Good service',
      BM: 'Perkhidmatan baik',
    },
    headway: { EN: 'Every 6 min', BM: 'Setiap 6 minit' },
    crowding: { EN: 'Light', BM: 'Lancar' },
    advisory: {
      EN: '4-car trains active on Bukit Bintang tourism corridor.',
      BM: 'Tren 4 gerabak aktif di koridor pelancongan Bukit Bintang.',
    },
  },
  {
    line: 'BRT Sunway Line',
    color: '#115740',
    route: {
      EN: 'Sunway-Setia Jaya to USJ 7',
      BM: 'Sunway-Setia Jaya ke USJ 7',
    },
    state: {
      EN: 'Running normally',
      BM: 'Beroperasi seperti biasa',
    },
    headway: { EN: 'Every 5 min', BM: 'Setiap 5 minit' },
    crowding: { EN: 'Light', BM: 'Lancar' },
    advisory: {
      EN: 'Elevated electric BRT serving SunMed, SunU-Monash & Sunway Lagoon.',
      BM: 'BRT elektrik bertingkat menghubungkan SunMed, SunU-Monash & Sunway Lagoon.',
    },
  },
  {
    line: 'KTM Komuter & ETS',
    color: '#0054A6',
    route: {
      EN: 'Batu Caves – KL Sentral – Northern ETS',
      BM: 'Batu Caves – KL Sentral – ETS Utara',
    },
    state: {
      EN: 'On schedule',
      BM: 'Mengikut jadual',
    },
    headway: { EN: 'Every 15–30 min', BM: 'Setiap 15–30 minit' },
    crowding: { EN: 'Light', BM: 'Lancar' },
    advisory: {
      EN: 'ETS services to Ipoh, Butterworth (Penang) & Arau (Perlis) operating on time.',
      BM: 'Perkhidmatan ETS ke Ipoh, Butterworth (Pulau Pinang) & Arau (Perlis) tepat pada masanya.',
    },
  },
  {
    line: 'ERL KLIA Ekspres & Transit',
    color: '#8B2384',
    route: {
      EN: 'KL Sentral to Putrajaya & KLIA T1/T2',
      BM: 'KL Sentral ke Putrajaya & KLIA T1/T2',
    },
    state: {
      EN: 'On schedule',
      BM: 'Mengikut jadual',
    },
    headway: { EN: 'Every 15–20 min', BM: 'Setiap 15–20 minit' },
    crowding: { EN: 'Light', BM: 'Lancar' },
    advisory: {
      EN: '28-minute non-stop airport rail link from KL Sentral Departure Hall.',
      BM: 'Sambungan rel lapangan terbang tanpa henti 28 minit dari KL Sentral.',
    },
  },
  {
    line: 'Rapid Bus & GoKL',
    color: '#0055A5',
    route: {
      EN: 'Klang Valley, Penang CAT & Panorama Melaka',
      BM: 'Lembah Klang, Penang CAT & Panorama Melaka',
    },
    state: {
      EN: 'Good service',
      BM: 'Perkhidmatan baik',
    },
    headway: { EN: 'Every 10 min', BM: 'Setiap 10 minit' },
    crowding: { EN: 'Moderate', BM: 'Sederhana' },
    advisory: {
      EN: 'Low-floor accessible buses deployed on core heritage and museum loops.',
      BM: 'Bas lantai rendah mesra akses beroperasi di laluan warisan dan muzium utama.',
    },
  },
];

export const MALAYSIA_TRANSIT_LOCATIONS: TransitLocationSuggestion[] = [
  { name: 'KL Sentral', subtitle: 'National Rail & ERL Transit Hub', state: 'Kuala Lumpur', lat: 3.1342, lng: 101.6861 },
  { name: 'Mid Valley Megamall', subtitle: 'Lingkaran Syed Putra · KTM & LRT Abdullah Hukum', state: 'Kuala Lumpur', lat: 3.1177, lng: 101.6774 },
  { name: 'Sunway Medical Centre', subtitle: 'Bandar Sunway · BRT SunMed Station', state: 'Selangor', lat: 3.0659, lng: 101.6085 },
  { name: 'Sunway Sanctuary', subtitle: 'Bandar Sunway · Senior Living & Sunway Medical', state: 'Selangor', lat: 3.0655, lng: 101.6091 },
  { name: "Taylor's University Lakeside Campus", subtitle: 'Bandar Sunway · Subang Jaya · RapidKL Bus 770 / T792', state: 'Selangor', lat: 3.0649, lng: 101.6166 },
  { name: 'Sunway University', subtitle: 'Bandar Sunway · BRT SunU-Monash Station', state: 'Selangor', lat: 3.0672, lng: 101.6038 },
  { name: 'Sunway Pyramid', subtitle: 'Bandar Sunway · BRT Sunway Lagoon', state: 'Selangor', lat: 3.0733, lng: 101.6078 },
  { name: 'Sunway Lagoon', subtitle: 'Bandar Sunway · BRT Sunway Lagoon Station', state: 'Selangor', lat: 3.0695, lng: 101.6068 },
  { name: 'Monash University Malaysia', subtitle: 'Bandar Sunway · BRT SunU-Monash Station', state: 'Selangor', lat: 3.0650, lng: 101.6009 },
  { name: 'Subang Jaya Medical Centre (SJMC)', subtitle: 'SS12 Subang Jaya · KTM & LRT Subang Jaya', state: 'Selangor', lat: 3.0793, lng: 101.5929 },
  { name: 'University of Malaya (UM)', subtitle: 'Kuala Lumpur · LRT Universiti & MRT Phileo Damansara', state: 'Kuala Lumpur', lat: 3.1209, lng: 101.6538 },
  { name: 'Hospital Kuala Lumpur (HKL)', subtitle: 'Jalan Pahang · MRT Hospital Kuala Lumpur', state: 'Kuala Lumpur', lat: 3.1714, lng: 101.7014 },
  { name: 'Pasar Seni', subtitle: 'Central Market · LRT & MRT Interchange', state: 'Kuala Lumpur', lat: 3.1424, lng: 101.6956 },
  { name: 'KLCC', subtitle: 'Petronas Twin Towers · LRT Kelana Jaya', state: 'Kuala Lumpur', lat: 3.1579, lng: 101.7116 },
  { name: 'Bukit Bintang', subtitle: 'MRT Kajang & KL Monorail Hub', state: 'Kuala Lumpur', lat: 3.1466, lng: 101.7112 },
  { name: 'Tun Razak Exchange (TRX)', subtitle: 'MRT Kajang & Putrajaya Interchange', state: 'Kuala Lumpur', lat: 3.1425, lng: 101.7186 },
  { name: '1 Utama Shopping Centre', subtitle: 'Bandar Utama · MRT Kajang Line', state: 'Selangor', lat: 3.1481, lng: 101.6157 },
  { name: 'Pavilion Bukit Jalil', subtitle: 'Bukit Jalil · LRT Awan Besar & RapidKL T580', state: 'Kuala Lumpur', lat: 3.0507, lng: 101.6709 },
  { name: 'IOI City Mall', subtitle: 'Putrajaya · Serdang · RapidKL Bus', state: 'Putrajaya', lat: 2.9704, lng: 101.7136 },
  { name: 'Subang Jaya', subtitle: 'LRT Kelana Jaya & KTM Port Klang Interchange', state: 'Selangor', lat: 3.0846, lng: 101.5880 },
  { name: 'TBS (Terminal Bersepadu Selatan)', subtitle: 'Bandar Tasik Selatan · LRT, KTM & ERL', state: 'Kuala Lumpur', lat: 3.0776, lng: 101.7112 },
  { name: 'Dataran Merdeka', subtitle: 'Heritage Square · LRT Masjid Jamek', state: 'Kuala Lumpur', lat: 3.1489, lng: 101.6937 },
  { name: 'Merdeka 118', subtitle: 'MRT Merdeka & LRT Plaza Rakyat', state: 'Kuala Lumpur', lat: 3.1419, lng: 101.7007 },
  { name: 'Thean Hou Temple', subtitle: 'Hilltop Heritage Temple · Near KL Sentral', state: 'Kuala Lumpur', lat: 3.1219, lng: 101.6876 },
  { name: 'Batu Caves', subtitle: 'KTM Komuter Terminus', state: 'Selangor', lat: 3.2379, lng: 101.6840 },
  { name: 'Putrajaya Sentral', subtitle: 'MRT Putrajaya & ERL Transit', state: 'Putrajaya', lat: 2.9317, lng: 101.6713 },
  { name: 'George Town Heritage Core', subtitle: 'UNESCO Heritage · Rapid Penang CAT', state: 'Penang', lat: 5.4141, lng: 100.3288 },
  { name: 'Dutch Square & Jonker Walk', subtitle: 'Historic Melaka · Panorama Bus 17', state: 'Melaka', lat: 2.1944, lng: 102.2491 },
  { name: 'Timah Tasoh Lake', subtitle: 'Northern Eco-Lake · KTM ETS Arau', state: 'Perlis', lat: 6.5553, lng: 100.2179 },
  { name: 'Tasik Raban Lenggong', subtitle: 'UNESCO Valley · KTM ETS Kuala Kangsar', state: 'Perak', lat: 5.0124, lng: 100.9462 },
  { name: 'Kinabalu Park & Kundasang', subtitle: 'UNESCO Highland Park · KK Express', state: 'Sabah', lat: 6.0033, lng: 116.5425 },
];

const RECENT_LOCATIONS: SeededRecentLocation[] = [
  {
    label: {
      EN: 'KL Sentral',
      BM: 'KL Sentral',
    },
    value: 'KL Sentral',
    description: {
      EN: 'Transit hub and airport rail link',
      BM: 'Hab transit dan sambungan rel lapangan terbang',
    },
  },
  {
    label: {
      EN: 'Pasar Seni',
      BM: 'Pasar Seni',
    },
    value: 'Pasar Seni',
    description: {
      EN: 'Central Market and heritage area',
      BM: 'Pasar Seni dan kawasan warisan',
    },
  },
  {
    label: {
      EN: 'Merdeka 118',
      BM: 'Merdeka 118',
    },
    value: 'Merdeka 118',
    description: {
      EN: 'Landmark district near MRT and LRT',
      BM: 'Daerah mercu tanda berhampiran MRT dan LRT',
    },
  },
];

const ROUTE_BLUEPRINTS: Record<string, RouteBlueprint[]> = {
  MRT: [
    {
      mode: 'MRT',
      detail: {
        EN: 'Direct Kajang Line connection with one interchange',
        BM: 'Sambungan terus Laluan Kajang dengan satu pertukaran',
      },
      color: '#047940',
      durationMinutes: 26,
      fare: 'RM2.80',
      walkMeters: 260,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Lifts and tactile paving are available at both stations.',
        BM: 'Lif dan laluan taktil tersedia di kedua-dua stesen.',
      },
    },
    {
      mode: 'MRT + Walk',
      detail: {
        EN: 'Shortest walking transfer through covered concourse',
        BM: 'Pertukaran berjalan kaki paling singkat melalui ruang legar berbumbung',
      },
      color: '#F9C80E',
      durationMinutes: 31,
      fare: 'RM2.50',
      walkMeters: 140,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Best option for step-free access with shorter transfer paths.',
        BM: 'Pilihan terbaik untuk akses tanpa tangga dengan laluan pertukaran lebih pendek.',
      },
    },
    {
      mode: 'MRT Feeder',
      detail: {
        EN: 'MRT ride with feeder bus for the last stretch',
        BM: 'Perjalanan MRT dengan bas pengantara untuk bahagian akhir',
      },
      color: '#047940',
      durationMinutes: 34,
      fare: 'RM2.10',
      walkMeters: 110,
      transfers: 2,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Board only low-floor feeder buses for wheelchair access.',
        BM: 'Naik bas pengantara lantai rendah sahaja untuk akses kerusi roda.',
      },
    },
  ],
  LRT: [
    {
      mode: 'LRT',
      detail: {
        EN: 'Fast Kelana Jaya Line trip with timed transfer',
        BM: 'Perjalanan pantas Laluan Kelana Jaya dengan pertukaran berjadual',
      },
      color: '#E31E24',
      durationMinutes: 24,
      fare: 'RM2.60',
      walkMeters: 250,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Wide fare gates and platform lifts are available.',
        BM: 'Pintu tambang luas dan lif platform tersedia.',
      },
    },
    {
      mode: 'LRT + Walk',
      detail: {
        EN: 'Less walking by using the street-level pedestrian link',
        BM: 'Kurang berjalan dengan menggunakan laluan pejalan kaki aras jalan',
      },
      color: '#F68B1F',
      durationMinutes: 29,
      fare: 'RM2.40',
      walkMeters: 120,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Street crossing includes curb cuts and signalised crossings.',
        BM: 'Lintasan jalan mempunyai cerun tepi jalan dan isyarat pejalan kaki.',
      },
    },
    {
      mode: 'LRT Connector',
      detail: {
        EN: 'LRT option that links directly to bus interchange bays',
        BM: 'Pilihan LRT yang bersambung terus ke teluk pertukaran bas',
      },
      color: '#7A2519',
      durationMinutes: 33,
      fare: 'RM2.10',
      walkMeters: 180,
      transfers: 2,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Recommended when you need sheltered access between services.',
        BM: 'Disyorkan jika anda memerlukan akses berbumbung antara perkhidmatan.',
      },
    },
  ],
  KTM: [
    {
      mode: 'KTM',
      detail: {
        EN: 'Commuter rail trip with direct platform transfer',
        BM: 'Perjalanan rel komuter dengan pertukaran platform terus',
      },
      color: '#0054A6',
      durationMinutes: 30,
      fare: 'RM3.00',
      walkMeters: 300,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Ramps are available, but boarding gaps may need staff assistance.',
        BM: 'Rampa tersedia, tetapi jurang semasa menaiki mungkin memerlukan bantuan kakitangan.',
      },
    },
    {
      mode: 'KTM + Shuttle',
      detail: {
        EN: 'Lower walking route using the station shuttle connection',
        BM: 'Laluan kurang berjalan menggunakan sambungan shuttle stesen',
      },
      color: '#DC241F',
      durationMinutes: 36,
      fare: 'RM2.70',
      walkMeters: 130,
      transfers: 2,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Shuttle stop is near the accessible station exit.',
        BM: 'Perhentian shuttle berhampiran pintu keluar stesen yang mesra akses.',
      },
    },
    {
      mode: 'KTM Limited',
      detail: {
        EN: 'Fastest rail-only option with moderate walking',
        BM: 'Pilihan rel sahaja terpantas dengan berjalan kaki sederhana',
      },
      color: '#C59B27',
      durationMinutes: 28,
      fare: 'RM3.20',
      walkMeters: 210,
      transfers: 0,
      isAccessible: false,
      accessibilityNote: {
        EN: 'Some platforms may have limited lift access during peak hours.',
        BM: 'Sesetengah platform mungkin mempunyai akses lif terhad pada waktu puncak.',
      },
    },
  ],
  Bus: [
    {
      mode: 'Bus Rapid KL',
      detail: {
        EN: 'Direct bus lane service with one short stopover',
        BM: 'Perkhidmatan lorong bas terus dengan satu hentian singkat',
      },
      color: '#0055A5',
      durationMinutes: 38,
      fare: 'RM1.80',
      walkMeters: 180,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Low-floor buses and priority seating are available on this route.',
        BM: 'Bas lantai rendah dan tempat duduk keutamaan tersedia pada laluan ini.',
      },
    },
    {
      mode: 'Bus + MRT',
      detail: {
        EN: 'Balanced route combining feeder bus and rail interchange',
        BM: 'Laluan seimbang menggabungkan bas pengantara dan pertukaran rel',
      },
      color: '#047940',
      durationMinutes: 32,
      fare: 'RM2.20',
      walkMeters: 150,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Best balance of cost, shelter, and step-free access.',
        BM: 'Gabungan terbaik dari segi kos, perlindungan, dan akses tanpa tangga.',
      },
    },
    {
      mode: 'Express Bus',
      detail: {
        EN: 'Fastest surface route with limited stops',
        BM: 'Laluan permukaan terpantas dengan hentian terhad',
      },
      color: '#115740',
      durationMinutes: 29,
      fare: 'RM2.50',
      walkMeters: 240,
      transfers: 0,
      isAccessible: false,
      accessibilityNote: {
        EN: 'Some express coaches do not support wheelchair boarding.',
        BM: 'Sesetengah bas ekspres tidak menyokong menaiki kerusi roda.',
      },
    },
  ],
  Walk: [
    {
      mode: 'Walk',
      detail: {
        EN: 'Direct pedestrian route using shaded sidewalks',
        BM: 'Laluan pejalan kaki terus menggunakan laluan berbumbung',
      },
      color: '#5f6368',
      durationMinutes: 42,
      fare: 'Free',
      walkMeters: 2800,
      transfers: 0,
      isAccessible: false,
      accessibilityNote: {
        EN: 'Includes stairs and uneven pavement in several blocks.',
        BM: 'Melibatkan tangga dan permukaan tidak rata di beberapa blok.',
      },
    },
    {
      mode: 'Walk + Link Bridge',
      detail: {
        EN: 'Uses indoor bridge links to reduce weather exposure',
        BM: 'Menggunakan jambatan penghubung dalaman untuk mengurangkan pendedahan cuaca',
      },
      color: '#80868b',
      durationMinutes: 48,
      fare: 'Free',
      walkMeters: 2500,
      transfers: 0,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Preferred step-free walking route with elevators on bridge sections.',
        BM: 'Laluan berjalan kaki tanpa tangga yang disyorkan dengan lif di bahagian jambatan.',
      },
    },
    {
      mode: 'Walk + Shuttle',
      detail: {
        EN: 'Short walking route with a free district shuttle segment',
        BM: 'Laluan berjalan kaki singkat dengan segmen shuttle daerah percuma',
      },
      color: '#9aa0a6',
      durationMinutes: 35,
      fare: 'Free',
      walkMeters: 900,
      transfers: 1,
      isAccessible: true,
      accessibilityNote: {
        EN: 'Lowest walking demand and wheelchair-friendly boarding.',
        BM: 'Keperluan berjalan paling rendah dan mesra untuk menaiki kerusi roda.',
      },
    },
  ],
};

@Injectable({
  providedIn: 'root',
})
export class NavigationService implements OnDestroy {
  private readonly gtfsRaptor = inject(GtfsRaptorService);
  private readonly gtfsRealtime = inject(GtfsRealtimeService);
  private readonly tourismData = inject(TourismDataService, { optional: true });
  private readonly subscriptions = new Subscription();
  private dynamicPoiLocations: TransitLocationSuggestion[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        void this.gtfsRaptor.loadBundle();
      }, 1200);
    }
    if (this.tourismData?.destinations$) {
      this.subscriptions.add(
        this.tourismData.destinations$.subscribe((destinations) => {
          this.dynamicPoiLocations = destinations
            .filter((dest) => Number.isFinite(dest.lat) && Number.isFinite(dest.lng))
            .map((dest) => ({
              name: dest.name,
              subtitle: dest.nearestHub ? `${dest.nearestHub} · ${dest.transitLine}` : dest.transitLine,
              state: dest.state,
              lat: dest.lat,
              lng: dest.lng,
            }));
        }),
      );
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  getModes(): string[] {
    return [...PLANNER_MODES];
  }

  getServiceStatuses(language: AppLanguage = 'EN'): Observable<ServiceStatus[]> {
    return of(this.getAllServiceStatuses(language).slice(0, 3));
  }

  getAllServiceStatuses(language: AppLanguage = 'EN'): ServiceStatus[] {
    const rt = this.gtfsRealtime.snapshot;
    return SERVICE_STATUSES.map((status) => {
      let state = status.state[language];
      if (status.line.includes('Rapid Bus') && rt.feeds['rapid-kl-bus'].ok) {
        const busCount = rt.feeds['rapid-kl-bus'].vehicleCount + rt.feeds['rapid-kl-bus-mrtfeeder'].vehicleCount;
        state = language === 'BM'
          ? `${busCount} bas aktif langsung`
          : `${busCount} live buses`;
      } else if (status.line.includes('KTM') && rt.feeds.ktmb.ok && rt.feeds.ktmb.vehicleCount > 0) {
        const ktmCount = rt.feeds.ktmb.vehicleCount;
        state = language === 'BM'
          ? `${ktmCount} tren aktif langsung`
          : `${ktmCount} live trains`;
      }
      return {
        line: status.line,
        route: status.route[language],
        state,
        color: status.color,
        headway: status.headway[language],
        crowding: status.crowding[language],
        advisory: status.advisory[language],
      };
    });
  }

  private readonly resolvedLocations = new Map<string, TransitLocationSuggestion>();
  private readonly geocodeCache = new Map<string, TransitLocationSuggestion[]>();

  registerLocation(location: TransitLocationSuggestion): void {
    const key = location.name.trim().toLowerCase();
    if (key) {
      this.resolvedLocations.set(key, location);
    }
  }

  async searchMalaysiaPlacesRemote(query: string, signal?: AbortSignal): Promise<TransitLocationSuggestion[]> {
    const clean = query.trim();
    if (clean.length < 3 || typeof fetch !== 'function') {
      return [];
    }
    const cacheKey = clean.toLowerCase();
    const cached = this.geocodeCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=my&limit=6&addressdetails=1&accept-language=en&q=${encodeURIComponent(clean)}`;
      const res = await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const rows = (await res.json()) as Array<{
        name?: string;
        display_name?: string;
        lat?: string;
        lon?: string;
        type?: string;
        address?: Record<string, string>;
      }>;
      const mapped: TransitLocationSuggestion[] = [];
      const seen = new Set<string>();
      for (const row of rows) {
        const lat = Number(row.lat);
        const lng = Number(row.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const parts = (row.display_name || '').split(',').map((p) => p.trim()).filter(Boolean);
        const name = (row.name || parts[0] || '').trim();
        if (!name) continue;
        const addr = row.address || {};
        const area = addr['suburb'] || addr['town'] || addr['city'] || addr['city_district'] || parts[1] || '';
        const state = addr['state'] || addr['city'] || 'Malaysia';
        const dedupKey = `${name.toLowerCase()}:${lat.toFixed(3)}:${lng.toFixed(3)}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        const suggestion: TransitLocationSuggestion = {
          name,
          subtitle: area && area.toLowerCase() !== name.toLowerCase() ? `${area} · Malaysia` : 'Malaysia Place',
          state,
          lat,
          lng,
        };
        this.registerLocation(suggestion);
        mapped.push(suggestion);
      }
      this.geocodeCache.set(cacheKey, mapped);
      return mapped;
    } catch {
      return [];
    }
  }

  async reverseGeocodeMalaysia(lat: number, lng: number): Promise<TransitLocationSuggestion> {
    const nearestStop = this.gtfsRaptor.findNearestStop(lat, lng, 2500);
    try {
      if (typeof fetch === 'function') {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&zoom=16&addressdetails=1&accept-language=en`;
        const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as {
            name?: string;
            display_name?: string;
            address?: Record<string, string>;
          };
          const addr = data.address || {};
          const primary = (
            data.name
            || addr['amenity']
            || addr['building']
            || addr['neighbourhood']
            || addr['suburb']
            || addr['road']
            || addr['town']
            || addr['city']
            || ''
          ).trim();
          const area = (addr['suburb'] || addr['town'] || addr['city'] || '').trim();
          const state = (addr['state'] || addr['city'] || 'Malaysia').trim();
          const label = primary && area && primary.toLowerCase() !== area.toLowerCase()
            ? `${primary}, ${area}`
            : (primary || area || nearestStop?.name || 'Current Location');
          const resolved: TransitLocationSuggestion = {
            name: label,
            subtitle: nearestStop ? `Your GPS · Near ${nearestStop.name}` : 'Current GPS Location',
            state,
            lat,
            lng,
          };
          this.registerLocation(resolved);
          return resolved;
        }
      }
    } catch {
      // Fall back to nearest GTFS stop or raw coordinates below
    }

    const fallbackLabel = nearestStop ? `Near ${nearestStop.name}` : `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    const fallback: TransitLocationSuggestion = {
      name: fallbackLabel,
      subtitle: 'Current GPS Location',
      state: 'Malaysia',
      lat,
      lng,
    };
    this.registerLocation(fallback);
    return fallback;
  }

  getLocationSuggestions(query: string): TransitLocationSuggestion[] {
    const q = query.trim().toLowerCase();
    if (!q) {
      return MALAYSIA_TRANSIT_LOCATIONS.slice(0, 7);
    }
    const curated = MALAYSIA_TRANSIT_LOCATIONS.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q)
        || loc.subtitle.toLowerCase().includes(q)
        || loc.state.toLowerCase().includes(q),
    );
    const seen = new Set(curated.map((c) => c.name.toLowerCase()));
    const firestoreHits = this.dynamicPoiLocations
      .filter((loc) => {
        const key = loc.name.toLowerCase();
        if (seen.has(key)) return false;
        const matches = key.includes(q) || loc.subtitle.toLowerCase().includes(q) || loc.state.toLowerCase().includes(q);
        if (matches) seen.add(key);
        return matches;
      })
      .slice(0, 6);
    const gtfsHits = this.gtfsRaptor
      .searchCachedStops(query, 6)
      .filter((hit) => !seen.has(hit.name.toLowerCase()))
      .map((hit) => ({
        name: hit.name,
        subtitle: hit.feed.includes('rail') ? 'Rapid KL Rail / BRT Station' : hit.feed.includes('ktmb') ? 'KTMB Station' : 'Rapid KL Bus Stop',
        state: 'Klang Valley',
        lat: hit.lat,
        lng: hit.lng,
      }));
    return [...curated, ...firestoreHits, ...gtfsHits].slice(0, 8);
  }

  findLocationCoords(query: string): TransitLocationSuggestion {
    const exact = this.findExactLocation(query);
    return exact ?? MALAYSIA_TRANSIT_LOCATIONS[0];
  }

  getRecentLocations(language: AppLanguage = 'EN', values?: string[]): Observable<RecentLocation[]> {
    const recentValues = Array.isArray(values)
      ? values
      : RECENT_LOCATIONS.map((location) => location.value);

    return of(recentValues.map((value) => this.createRecentLocation(value, language)));
  }

  buildPlan(request: NavigationRequest, language: AppLanguage = 'EN'): Observable<RouteOption[]> {
    const from = request.from.trim();
    const to = request.to.trim();

    if (!from || !to || from.toLowerCase() === to.toLowerCase()) {
      return of([]);
    }

    const fromLoc = this.findExactLocation(from);
    const toLoc = this.findExactLocation(to);
    if (fromLoc && toLoc) {
      const isKlangValleyTrip =
        this.isInKlangValley(fromLoc.lat, fromLoc.lng)
        && this.isInKlangValley(toLoc.lat, toLoc.lng)
        && request.mode !== 'Walk';
      if (isKlangValleyTrip) {
        return fromPromise(this.buildGtfsRaptorPlan(request, fromLoc, toLoc, language));
      }
      return of(this.buildFallbackBlueprintPlan(request, language, fromLoc, toLoc));
    }

    // Resolve any arbitrary typed Malaysian place (e.g. hospital, campus, mall) before routing
    return fromPromise(this.resolveAndBuildPlan(request, fromLoc, toLoc, language));
  }

  private async resolveAndBuildPlan(
    request: NavigationRequest,
    initialFrom: TransitLocationSuggestion | null,
    initialTo: TransitLocationSuggestion | null,
    language: AppLanguage,
  ): Promise<RouteOption[]> {
    const [resolvedFrom, resolvedTo] = await Promise.all([
      initialFrom ? Promise.resolve(initialFrom) : this.searchMalaysiaPlacesRemote(request.from.trim()).then((hits) => hits[0] ?? null),
      initialTo ? Promise.resolve(initialTo) : this.searchMalaysiaPlacesRemote(request.to.trim()).then((hits) => hits[0] ?? null),
    ]);

    if (
      resolvedFrom
      && resolvedTo
      && this.isInKlangValley(resolvedFrom.lat, resolvedFrom.lng)
      && this.isInKlangValley(resolvedTo.lat, resolvedTo.lng)
      && request.mode !== 'Walk'
    ) {
      return this.buildGtfsRaptorPlan(request, resolvedFrom, resolvedTo, language);
    }

    return this.buildFallbackBlueprintPlan(request, language, resolvedFrom ?? undefined, resolvedTo ?? undefined);
  }

  private async buildGtfsRaptorPlan(
    request: NavigationRequest,
    fromLoc: TransitLocationSuggestion,
    toLoc: TransitLocationSuggestion,
    language: AppLanguage,
  ): Promise<RouteOption[]> {
    const departureDate = this.parseRequestDateTime(request.travelDate, request.travelTime);
    const rtSnapshot = this.gtfsRealtime.snapshot;
    const itineraries = await this.gtfsRaptor.plan({
      fromLat: fromLoc.lat,
      fromLon: fromLoc.lng,
      toLat: toLoc.lat,
      toLon: toLoc.lng,
      fromLabel: request.from.trim(),
      toLabel: request.to.trim(),
      departureDate,
      preferredMode: request.mode || undefined,
      wheelchairPreferred: request.sort === 'Accessible',
      liveRouteKeys: rtSnapshot.liveRouteKeys,
    });

    if (itineraries.length === 0) {
      return this.buildFallbackBlueprintPlan(request, language, fromLoc, toLoc);
    }

    return itineraries
      .map((itinerary) => this.mapRaptorItineraryToRouteOption(itinerary, language, fromLoc, toLoc))
      .sort((left, right) => this.compareRoutes(left, right, request.sort));
  }

  private buildFallbackBlueprintPlan(
    request: NavigationRequest,
    language: AppLanguage,
    resolvedFrom?: TransitLocationSuggestion,
    resolvedTo?: TransitLocationSuggestion,
  ): RouteOption[] {
    const fromText = request.from.trim();
    const toText = request.to.trim();
    const fromCoords = resolvedFrom ?? this.findLocationCoords(fromText);
    const toCoords = resolvedTo ?? this.findLocationCoords(toText);
    const fallbackWaypoints: [number, number][] = [
      [fromCoords.lat, fromCoords.lng],
      [toCoords.lat, toCoords.lng],
    ];
    const distanceKm = this.haversineKm(fromCoords.lat, fromCoords.lng, toCoords.lat, toCoords.lng);
    const region = this.detectTransitRegion(fromCoords, toCoords, distanceKm);

    let blueprints: RouteBlueprint[];
    if (request.mode === 'Walk') {
      blueprints = ROUTE_BLUEPRINTS['Walk'];
    } else if (region === 'klang-valley') {
      // If a specific mode was explicitly requested (e.g. unit tests), honour it;
      // otherwise provide multi-modal Klang Valley plans across MRT, LRT, KTM, and Rapid KL Bus.
      blueprints = request.mode && ROUTE_BLUEPRINTS[request.mode]
        ? ROUTE_BLUEPRINTS[request.mode]
        : [
            ROUTE_BLUEPRINTS['MRT'][0],
            ROUTE_BLUEPRINTS['LRT'][0],
            ROUTE_BLUEPRINTS['KTM'][0],
            ROUTE_BLUEPRINTS['Bus'][1],
            ROUTE_BLUEPRINTS['MRT'][2],
          ];
    } else {
      blueprints = this.buildRegionalBlueprints(region, fromText, toText, distanceKm);
    }

    return blueprints
      .map((blueprint) => {
        const base = this.createRouteOption(blueprint, request.travelTime, language, fromText, toText);
        const midLat = (fromCoords.lat + toCoords.lat) / 2;
        const midLng = (fromCoords.lng + toCoords.lng) / 2;
        const modeUpper = blueprint.mode.toUpperCase();
        const isFerry = modeUpper.includes('FERRY');
        const isBus = modeUpper.includes('BUS') || modeUpper.includes('RAPID PENANG') || modeUpper.includes('BAS.MY') || modeUpper.includes('SHUTTLE') || modeUpper.includes('COACH') || modeUpper.includes('CAT');
        const legIcon: RouteLegDetail['icon'] = isFerry ? 'boat-outline' : isBus ? 'bus-outline' : 'train-outline';
        const boardingStopLabel = this.formatBoardingStopName(fromText || 'Origin', blueprint.mode, language);
        const fallbackLegs: RouteLegDetail[] = [
          {
            type: 'walk',
            icon: 'walk-outline',
            badgeLabel: language === 'BM' ? 'Jalan kaki' : 'Walk',
            badgeColor: '#2563eb',
            fromName: fromText || 'Origin',
            toName: boardingStopLabel,
            departTime: base.depart,
            arriveTime: base.depart,
            durationText: language === 'BM' ? 'Kira-kira 3 minit' : 'About 3 min',
            distanceText: base.walk,
            coords: [[fromCoords.lat, fromCoords.lng], [midLat, midLng]],
          },
          {
            type: 'transit',
            icon: legIcon,
            badgeLabel: blueprint.mode,
            badgeColor: blueprint.color,
            headsign: blueprint.detail[language],
            fromName: boardingStopLabel,
            toName: toText || 'Destination',
            departTime: base.depart,
            arriveTime: base.arrive,
            durationText: base.duration,
            stopCount: Math.max(2, blueprint.transfers + 3),
            isAccessible: blueprint.isAccessible,
            coords: [[fromCoords.lat, fromCoords.lng], [toCoords.lat, toCoords.lng]],
          },
        ];
        return {
          ...base,
          waypoints: fallbackWaypoints,
          firstBoardingText: `${base.depart} from ${fromText || 'Origin'}`,
          legs: fallbackLegs,
        };
      })
      .sort((left, right) => this.compareRoutes(left, right, request.sort));
  }

  private detectTransitRegion(
    from: TransitLocationSuggestion,
    to: TransitLocationSuggestion,
    distanceKm: number,
  ): 'klang-valley' | 'penang-island' | 'penang-mainland' | 'penang-cross' | 'intercity' | 'regional' {
    if (this.isInKlangValley(from.lat, from.lng) && this.isInKlangValley(to.lat, to.lng)) {
      return 'klang-valley';
    }
    const fromPenangIsland = this.isInPenangIsland(from.lat, from.lng);
    const toPenangIsland = this.isInPenangIsland(to.lat, to.lng);
    const fromPenangMainland = this.isInPenangMainland(from.lat, from.lng);
    const toPenangMainland = this.isInPenangMainland(to.lat, to.lng);

    if (fromPenangIsland && toPenangIsland) return 'penang-island';
    if ((fromPenangIsland && toPenangMainland) || (fromPenangMainland && toPenangIsland)) return 'penang-cross';
    if (fromPenangMainland && toPenangMainland) return 'penang-mainland';
    if (distanceKm > 45) return 'intercity';
    return 'regional';
  }

  private buildRegionalBlueprints(
    region: 'penang-island' | 'penang-mainland' | 'penang-cross' | 'intercity' | 'regional',
    fromText: string,
    toText: string,
    distanceKm: number,
  ): RouteBlueprint[] {
    const km = Math.max(1.5, distanceKm);
    const combined = `${fromText} ${toText}`.toLowerCase();

    if (region === 'penang-island') {
      const busMins = Math.max(14, Math.min(75, Math.round(km * 3.8 + 8)));
      const includesPenangHill = combined.includes('penang hill') || combined.includes('bukit bendera');
      const routes: RouteBlueprint[] = [];

      if (includesPenangHill) {
        routes.push({
          mode: 'Rapid Penang + Funicular',
          detail: {
            EN: 'Rapid Penang Bus 204 to Lower Station + Penang Hill Funicular Railway',
            BM: 'Bas Rapid Penang 204 ke Stesen Bawah + Kereta Api Funikular Bukit Bendera',
          },
          color: '#15803d',
          durationMinutes: busMins + 10,
          fare: 'RM14.00',
          walkMeters: 160,
          transfers: 1,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Low-floor Rapid Penang 204 bus and wheelchair-accessible Penang Hill Funicular coaches.',
            BM: 'Bas lantai rendah Rapid Penang 204 dan koc Funikular Bukit Bendera mesra kerusi roda.',
          },
        });
      }

      routes.push(
        {
          mode: 'Rapid Penang Bus',
          detail: {
            EN: includesPenangHill
              ? 'Rapid Penang Bus 204 direct to Penang Hill Lower Station (Air Itam)'
              : 'Direct Rapid Penang low-floor bus along George Town corridor',
            BM: includesPenangHill
              ? 'Bas Rapid Penang 204 terus ke Stesen Bawah Bukit Bendera (Air Itam)'
              : 'Bas lantai rendah Rapid Penang terus sepanjang koridor George Town',
          },
          color: '#0055A5',
          durationMinutes: busMins,
          fare: km > 8 ? 'RM2.70' : 'RM2.00',
          walkMeters: 180,
          transfers: 0,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Rapid Penang low-floor buses offer step-free boarding and priority seating.',
            BM: 'Bas lantai rendah Rapid Penang menyediakan akses tanpa tangga dan tempat duduk keutamaan.',
          },
        },
        {
          mode: 'Rapid Penang CAT',
          detail: {
            EN: 'George Town CAT shuttle + connecting Rapid Penang trunk bus',
            BM: 'Shuttle CAT George Town + bas utama Rapid Penang bersambung',
          },
          color: '#0284c7',
          durationMinutes: busMins + 7,
          fare: 'RM1.40',
          walkMeters: 120,
          transfers: 1,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Shortest walk to shaded KOMTAR / George Town bus bays.',
            BM: 'Jarak berjalan paling singkat ke teluk bas berbumbung KOMTAR / George Town.',
          },
        },
        {
          mode: 'Rapid Penang Express',
          detail: {
            EN: 'Limited-stop Rapid Penang service via main arterial road',
            BM: 'Perkhidmatan hentian terhad Rapid Penang melalui jalan utama',
          },
          color: '#0369a1',
          durationMinutes: Math.max(12, busMins - 4),
          fare: 'RM2.70',
          walkMeters: 260,
          transfers: 0,
          isAccessible: false,
          accessibilityNote: {
            EN: 'Some express bus stops along hillside roads have narrow curbs.',
            BM: 'Sesetengah hentian bas ekspres di jalan lereng bukit mempunyai bahu jalan sempit.',
          },
        },
      );
      return routes;
    }

    if (region === 'penang-cross') {
      const ferryMins = Math.max(25, Math.round(km * 2.5 + 15));
      return [
        {
          mode: 'Rapid Ferry + Bus',
          detail: {
            EN: 'Rapid Ferry across Penang Channel + Rapid Penang connecting bus',
            BM: 'Feri Rapid merentasi Selat Pulau Pinang + bas sambungan Rapid Penang',
          },
          color: '#0284c7',
          durationMinutes: ferryMins,
          fare: 'RM4.00',
          walkMeters: 220,
          transfers: 1,
          isAccessible: true,
          accessibilityNote: {
            EN: 'New Rapid Ferry vessels and Penang Sentral terminal feature step-free ramps.',
            BM: 'Feri Rapid baharu dan terminal Penang Sentral dilengkapi rampa tanpa tangga.',
          },
        },
        {
          mode: 'Rapid Penang Bus',
          detail: {
            EN: 'Direct Penang Bridge bus via Penang Sentral',
            BM: 'Bas terus Jambatan Pulau Pinang melalui Penang Sentral',
          },
          color: '#0055A5',
          durationMinutes: ferryMins + 12,
          fare: 'RM2.70',
          walkMeters: 160,
          transfers: 0,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Single-seat bridge crossing with low-floor bus boarding at Penang Sentral.',
            BM: 'Perjalanan terus merentasi jambatan dengan bas lantai rendah di Penang Sentral.',
          },
        },
        {
          mode: 'Ferry + KTM Utara',
          detail: {
            EN: 'Rapid Ferry to Penang Sentral + KTM Komuter Utara rail link',
            BM: 'Feri Rapid ke Penang Sentral + sambungan rel KTM Komuter Utara',
          },
          color: '#0054A6',
          durationMinutes: ferryMins + 8,
          fare: 'RM4.60',
          walkMeters: 280,
          transfers: 1,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Covered pedestrian link connects Penang Sentral jetty to Butterworth KTM.',
            BM: 'Laluan pejalan kaki berbumbung menghubungkan jeti Penang Sentral ke KTM Butterworth.',
          },
        },
      ];
    }

    if (region === 'penang-mainland') {
      const mins = Math.max(15, Math.min(70, Math.round(km * 3.0 + 8)));
      return [
        {
          mode: 'Rapid Penang Bus',
          detail: {
            EN: 'Direct Rapid Penang Seberang Perai bus service',
            BM: 'Perkhidmatan bas terus Rapid Penang Seberang Perai',
          },
          color: '#0055A5',
          durationMinutes: mins,
          fare: 'RM2.00',
          walkMeters: 170,
          transfers: 0,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Low-floor Rapid Penang bus with step-free boarding at Penang Sentral.',
            BM: 'Bas lantai rendah Rapid Penang dengan akses tanpa tangga di Penang Sentral.',
          },
        },
        {
          mode: 'KTM Komuter Utara',
          detail: {
            EN: 'Northern Sector commuter rail via Butterworth / Bukit Mertajam',
            BM: 'Rel komuter Sektor Utara melalui Butterworth / Bukit Mertajam',
          },
          color: '#0054A6',
          durationMinutes: Math.max(12, mins - 5),
          fare: 'RM2.40',
          walkMeters: 260,
          transfers: 1,
          isAccessible: true,
          accessibilityNote: {
            EN: 'Platform lifts available at Butterworth and Bukit Mertajam stations.',
            BM: 'Lif platform tersedia di stesen Butterworth dan Bukit Mertajam.',
          },
        },
      ];
    }

    if (region === 'intercity') {
      const etsMins = Math.max(55, Math.round((km / 95) * 60 + 20));
      const coachMins = Math.max(65, Math.round((km / 78) * 60 + 25));
      return [
        {
          mode: 'KTM ETS',
          detail: {
            EN: 'Intercity Electric Train Service (ETS) with local feeder transfer',
            BM: 'Perkhidmatan Tren Elektrik (ETS) antara bandar dengan bas pengantara',
          },
          color: '#C59B27',
          durationMinutes: etsMins,
          fare: `RM${Math.min(85, Math.max(18, Math.round(km * 0.22))).toFixed(2)}`,
          walkMeters: 240,
          transfers: 1,
          isAccessible: true,
          accessibilityNote: {
            EN: 'ETS coaches include dedicated wheelchair spaces and accessible restrooms.',
            BM: 'Koc ETS menyediakan ruang khas kerusi roda dan tandas mesra OKU.',
          },
        },
        {
          mode: 'Express Coach',
          detail: {
            EN: 'Direct intercity express bus from regional terminal',
            BM: 'Bas ekspres terus antara bandar dari terminal serantau',
          },
          color: '#115740',
          durationMinutes: coachMins,
          fare: `RM${Math.min(60, Math.max(14, Math.round(km * 0.14))).toFixed(2)}`,
          walkMeters: 190,
          transfers: 0,
          isAccessible: false,
          accessibilityNote: {
            EN: 'Standard intercity coaches use high-floor steps; request terminal assistance.',
            BM: 'Bas ekspres biasa mempunyai tangga tinggi; mohon bantuan di terminal.',
          },
        },
      ];
    }

    // Intra-city regional towns/states (Melaka, JB, Ipoh, Kuantan, Kuching, Kota Kinabalu, etc.)
    const localMins = Math.max(14, Math.min(65, Math.round(km * 3.5 + 8)));
    return [
      {
        mode: 'BAS.MY Bus',
        detail: {
          EN: 'Official BAS.MY low-floor regional stage bus service',
          BM: 'Perkhidmatan bas henti-henti lantai rendah rasmi BAS.MY',
        },
        color: '#0055A5',
        durationMinutes: localMins,
        fare: 'RM2.00',
        walkMeters: 180,
        transfers: 0,
        isAccessible: true,
        accessibilityNote: {
          EN: 'BAS.MY stage buses feature wheelchair ramps and priority seating.',
          BM: 'Bas henti-henti BAS.MY dilengkapi rampa kerusi roda dan tempat duduk keutamaan.',
        },
      },
      {
        mode: 'City Shuttle',
        detail: {
          EN: 'Local heritage & district shuttle with shorter walking access',
          BM: 'Shuttle warisan & daerah tempatan dengan jarak berjalan lebih singkat',
        },
        color: '#0284c7',
        durationMinutes: localMins + 6,
        fare: 'RM1.50',
        walkMeters: 110,
        transfers: 1,
        isAccessible: true,
        accessibilityNote: {
          EN: 'Stops directly near major tourist landmarks and sheltered walkways.',
          BM: 'Berhenti terus berhampiran mercu tanda pelancongan utama dan laluan berbumbung.',
        },
      },
      {
        mode: 'Local Bus + Walk',
        detail: {
          EN: 'Direct arterial bus corridor with short final pedestrian stretch',
          BM: 'Koridor bas utama terus dengan perjalanan berjalan kaki singkat di akhir',
        },
        color: '#15803d',
        durationMinutes: Math.max(12, localMins - 2),
        fare: 'RM2.20',
        walkMeters: 250,
        transfers: 0,
        isAccessible: false,
        accessibilityNote: {
          EN: 'Final street stretch may have uneven heritage sidewalks.',
          BM: 'Laluan jalan akhir mungkin mempunyai kaki lima warisan yang tidak rata.',
        },
      },
    ];
  }

  private formatBoardingStopName(origin: string, mode: string, language: AppLanguage): string {
    const clean = origin.trim() || 'Origin';
    if (/\b(station|stesen|terminal|sentral|jetty|jeti|stop|hentian|hub)\b/i.test(clean)) {
      return clean;
    }
    const upper = mode.toUpperCase();
    if (upper.includes('FERRY')) {
      return language === 'BM' ? `Jeti ${clean}` : `${clean} Jetty`;
    }
    if (
      upper.includes('BUS')
      || upper.includes('RAPID PENANG')
      || upper.includes('BAS.MY')
      || upper.includes('SHUTTLE')
      || upper.includes('COACH')
      || upper.includes('CAT')
    ) {
      return language === 'BM' ? `Hentian Bas ${clean}` : `${clean} Bus Stop`;
    }
    return language === 'BM' ? `Stesen ${clean}` : `${clean} Station`;
  }

  private isInPenangIsland(lat: number, lon: number): boolean {
    return lat >= 5.24 && lat <= 5.50 && lon >= 100.17 && lon <= 100.365;
  }

  private isInPenangMainland(lat: number, lon: number): boolean {
    return lat >= 5.10 && lat <= 5.60 && lon > 100.365 && lon <= 100.58;
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const r = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2
      + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return 2 * r * Math.asin(Math.sqrt(a));
  }

  private mapRaptorItineraryToRouteOption(
    itinerary: GtfsRaptorItinerary,
    language: AppLanguage,
    fromLoc?: TransitLocationSuggestion,
    toLoc?: TransitLocationSuggestion,
  ): RouteOption {
    const transitLegs = itinerary.legs.filter((l) => l.mode !== 'WALK');
    const lineSummary = transitLegs
      .map((l) => l.routeShortName || l.routeLongName || l.mode)
      .join(' → ');
    const depart = this.formatSecondsAsTime(itinerary.departSeconds);
    const arrive = this.formatSecondsAsTime(itinerary.arriveSeconds);
    const co2Kg = (itinerary.durationMinutes * 0.058).toFixed(1);
    const co2Saved = language === 'BM'
      ? `${co2Kg} kg CO₂ dijimatkan`
      : `${co2Kg} kg CO₂ saved`;

    const steps = itinerary.legs.map((leg, legIndex) => {
      if (leg.mode === 'WALK') {
        const dist = this.formatWalkDistance(leg.distanceMeters);
        const sameName = leg.fromStopName.trim().toLowerCase() === leg.toStopName.trim().toLowerCase();
        const hasStationWord = /\b(station|stesen|sentral|terminal|ktm|lrt|mrt)\b/i;
        let fromLabel = leg.fromStopName;
        let toLabel = leg.toStopName;
        if (sameName) {
          if (hasStationWord.test(fromLabel)) {
            return language === 'BM'
              ? `Berjalan ${dist} di dalam stesen ${fromLabel}`
              : `Walk ${dist} inside ${fromLabel} interchange`;
          }
          if (legIndex === 0) {
            toLabel = language === 'BM' ? `Stesen ${toLabel}` : `${toLabel} Station`;
          } else {
            fromLabel = language === 'BM' ? `Stesen ${fromLabel}` : `${fromLabel} Station`;
          }
        }
        return language === 'BM'
          ? `Berjalan ${dist} dari ${fromLabel} ke ${toLabel}`
          : `Walk ${dist} from ${fromLabel} to ${toLabel}`;
      }
      const depStr = this.formatSecondsAsTime(leg.departSeconds);
      const arrStr = this.formatSecondsAsTime(leg.arriveSeconds);
      const liveTag = leg.liveTracked ? (language === 'BM' ? ' (GPS langsung)' : ' (Live GPS)') : '';
      return language === 'BM'
        ? `Naik ${leg.routeShortName || leg.mode}${liveTag} di ${leg.fromStopName} (${depStr}) → turun di ${leg.toStopName} (${arrStr})`
        : `Board ${leg.routeShortName || leg.mode}${liveTag} at ${leg.fromStopName} (${depStr}) → alight at ${leg.toStopName} (${arrStr})`;
    });

    const detail = language === 'BM'
      ? `${lineSummary}${itinerary.liveTracked ? ' · Penjejakan langsung' : ''}`
      : `${lineSummary}${itinerary.liveTracked ? ' · Live tracking' : ''}`;

    const accessibilityNote = itinerary.isAccessible
      ? (language === 'BM'
          ? 'Laluan rel & bas lantai rendah mesra kerusi roda dengan lif stesen.'
          : 'Step-free rail stations and low-floor accessible transit connections.')
      : (language === 'BM'
          ? 'Sesetengah hentian bas mungkin memerlukan bantuan menaiki.'
          : 'Some surface bus stops may have limited wheelchair boarding ramps.');

    const waypoints: [number, number][] = [];
    if (fromLoc) {
      waypoints.push([fromLoc.lat, fromLoc.lng]);
    }
    if (itinerary.waypoints.length > 0) {
      waypoints.push(...itinerary.waypoints);
    }
    if (toLoc) {
      waypoints.push([toLoc.lat, toLoc.lng]);
    }

    const structuredLegs: RouteLegDetail[] = itinerary.legs.map((leg) => {
      const legMins = Math.max(1, Math.round((leg.arriveSeconds - leg.departSeconds) / 60));
      const durationText = this.formatDuration(legMins, language);
      const depStr = this.formatSecondsAsTime(leg.departSeconds);
      const arrStr = this.formatSecondsAsTime(leg.arriveSeconds);
      if (leg.mode === 'WALK') {
        return {
          type: 'walk',
          icon: 'walk-outline',
          badgeLabel: language === 'BM' ? 'Jalan kaki' : 'Walk',
          badgeColor: '#2563eb',
          fromName: leg.fromStopName,
          toName: leg.toStopName,
          departTime: depStr,
          arriveTime: arrStr,
          durationText: language === 'BM' ? `Kira-kira ${durationText}` : `About ${durationText}`,
          distanceText: this.formatWalkDistance(leg.distanceMeters),
          coords: leg.coords,
        };
      }
      const isBusOrBrt = leg.mode === 'BUS' || (leg.badgeLabel ?? '').toUpperCase().includes('BRT');
      return {
        type: 'transit',
        icon: isBusOrBrt ? 'bus-outline' : 'train-outline',
        badgeLabel: leg.badgeLabel || leg.routeShortName || leg.mode,
        badgeColor: leg.badgeColor || itinerary.color,
        headsign: leg.headsign
          ? (language === 'BM' ? `Dari ${leg.fromStopName} ke ${leg.toStopName}` : `From ${leg.fromStopName} to ${leg.toStopName}`)
          : undefined,
        fromName: leg.fromStopName,
        toName: leg.toStopName,
        departTime: depStr,
        arriveTime: arrStr,
        durationText,
        stopCount: leg.stopCount,
        intermediateStops: leg.intermediateStops,
        isAccessible: leg.isAccessible,
        liveTracked: leg.liveTracked,
        coords: leg.coords,
      };
    });

    return {
      mode: itinerary.primaryMode,
      detail,
      color: itinerary.color,
      depart,
      arrive,
      duration: this.formatDuration(itinerary.durationMinutes, language),
      fare: `RM${itinerary.fareRm.toFixed(2)}`,
      walk: this.formatWalkDistance(itinerary.walkMeters),
      transfers: itinerary.transfers,
      isAccessible: itinerary.isAccessible,
      accessibilityNote,
      points: '+20',
      co2Saved,
      steps,
      gtfsPowered: true,
      liveTracked: itinerary.liveTracked,
      waypoints,
      firstBoardingText: itinerary.firstBoardingText,
      legs: structuredLegs,
    };
  }

  private findExactLocation(query: string): TransitLocationSuggestion | null {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const cachedExact = this.resolvedLocations.get(q);
    if (cachedExact) return cachedExact;

    const curated = MALAYSIA_TRANSIT_LOCATIONS.find(
      (loc) => loc.name.toLowerCase() === q || loc.name.toLowerCase().includes(q) || q.includes(loc.name.toLowerCase()),
    );
    if (curated) return curated;

    const dynamicExact = this.dynamicPoiLocations.find(
      (loc) => loc.name.toLowerCase() === q || loc.name.toLowerCase().includes(q) || q.includes(loc.name.toLowerCase()),
    );
    if (dynamicExact) return dynamicExact;

    const gtfsHits = this.gtfsRaptor.searchCachedStops(query, 1);
    if (gtfsHits.length > 0) {
      const hit = gtfsHits[0];
      return {
        name: hit.name,
        subtitle: 'Transit Station',
        state: 'Klang Valley',
        lat: hit.lat,
        lng: hit.lng,
      };
    }
    return null;
  }

  private isInKlangValley(lat: number, lon: number): boolean {
    return lat >= 2.75 && lat <= 3.45 && lon >= 101.30 && lon <= 102.00;
  }

  private parseRequestDateTime(travelDate: string, travelTime: string): Date {
    const parsed = new Date(`${travelDate}T${travelTime}`);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  private formatSecondsAsTime(totalSeconds: number): string {
    const normalized = ((totalSeconds % 86400) + 86400) % 86400;
    const hours = Math.floor(normalized / 3600);
    const minutes = Math.floor((normalized % 3600) / 60);
    const period = hours >= 12 ? 'PM' : 'AM';
    const twelveHour = hours % 12 || 12;
    return `${String(twelveHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
  }

  swapLocations(from: string, to: string): { from: string; to: string } {
    return { from: to, to: from };
  }

  private createRouteOption(
    blueprint: RouteBlueprint,
    travelTime: string,
    language: AppLanguage,
    from = '',
    to = '',
  ): RouteOption {
    const depart = this.formatTime(travelTime);
    const arrive = this.formatTime(travelTime, blueprint.durationMinutes);
    const co2Kg = (blueprint.durationMinutes * 0.055).toFixed(1);
    const co2Saved = language === 'BM'
      ? `${co2Kg} kg CO₂ dijimatkan`
      : `${co2Kg} kg CO₂ saved`;
    const steps = language === 'BM'
      ? [
          `Berjalan ${Math.max(60, Math.round(blueprint.walkMeters * 0.45))} m dari ${from || 'lokasi asal'} ke stesen ${blueprint.mode}`,
          `Naik ${blueprint.mode} (${blueprint.detail.BM})`,
          blueprint.transfers > 0
            ? `Buat ${blueprint.transfers} pertukaran berpandu melalui laluan berbumbung`
            : `Perjalanan terus tanpa pertukaran`,
          `Tiba di ${to || 'destinasi'} pada ${arrive}`,
        ]
      : [
          `Walk ${Math.max(60, Math.round(blueprint.walkMeters * 0.45))} m from ${from || 'origin'} to ${blueprint.mode} boarding point`,
          `Board ${blueprint.mode} (${blueprint.detail.EN})`,
          blueprint.transfers > 0
            ? `Complete ${blueprint.transfers} signposted transfer${blueprint.transfers > 1 ? 's' : ''} via sheltered concourse`
            : `Direct service with zero transfers`,
          `Arrive at ${to || 'destination'} by ${arrive}`,
        ];

    return {
      mode: blueprint.mode,
      detail: blueprint.detail[language],
      color: blueprint.color,
      depart,
      arrive,
      duration: this.formatDuration(blueprint.durationMinutes, language),
      fare: blueprint.fare === 'Free' && language === 'BM' ? 'Percuma' : blueprint.fare,
      walk: this.formatWalkDistance(blueprint.walkMeters),
      transfers: blueprint.transfers,
      isAccessible: blueprint.isAccessible,
      accessibilityNote: blueprint.accessibilityNote[language],
      points: '+20',
      co2Saved,
      steps,
    };
  }

  private compareRoutes(left: RouteOption, right: RouteOption, sort: string): number {
    if (sort === 'Less walking') {
      return this.parseWalkDistance(left.walk) - this.parseWalkDistance(right.walk)
        || this.parseDuration(left.duration) - this.parseDuration(right.duration);
    }

    if (sort === 'Accessible') {
      return Number(right.isAccessible) - Number(left.isAccessible)
        || left.transfers - right.transfers
        || this.parseWalkDistance(left.walk) - this.parseWalkDistance(right.walk)
        || this.parseDuration(left.duration) - this.parseDuration(right.duration);
    }

    return this.parseDuration(left.duration) - this.parseDuration(right.duration)
      || this.parseWalkDistance(left.walk) - this.parseWalkDistance(right.walk);
  }

  private createRecentLocation(value: string, language: AppLanguage): RecentLocation {
    const seededLocation = RECENT_LOCATIONS.find(
      (location) => location.value.trim().toLowerCase() === value.trim().toLowerCase(),
    );

    if (seededLocation) {
      return {
        label: seededLocation.label[language],
        value: seededLocation.value,
        description: seededLocation.description[language],
      };
    }

    return {
      label: value,
      value,
      description: language === 'BM'
        ? 'Carian lokasi terkini anda'
        : 'Your recent route search',
    };
  }

  private formatTime(rawTime: string, additionalMinutes = 0): string {
    const [hoursPart, minutesPart] = rawTime.split(':').map((value) => Number.parseInt(value, 10));

    if (Number.isNaN(hoursPart) || Number.isNaN(minutesPart)) {
      return '09:00';
    }

    const totalMinutes = (hoursPart * 60) + minutesPart + additionalMinutes;
    const normalizedMinutes = ((totalMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    const hours = Math.floor(normalizedMinutes / 60);
    const minutes = normalizedMinutes % 60;
    const period = hours >= 12 ? 'PM' : 'AM';
    const twelveHour = hours % 12 || 12;

    return `${String(twelveHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
  }

  private formatDuration(durationMinutes: number, language: AppLanguage): string {
    if (durationMinutes < 60) {
      return language === 'BM' ? `${durationMinutes} minit` : `${durationMinutes} min`;
    }

    const hours = Math.floor(durationMinutes / 60);
    const minutes = durationMinutes % 60;

    if (minutes === 0) {
      return language === 'BM' ? `${hours} jam` : `${hours} hr`;
    }

    return language === 'BM'
      ? `${hours} jam ${minutes} minit`
      : `${hours} hr ${minutes} min`;
  }

  private formatWalkDistance(walkMeters: number): string {
    if (walkMeters >= 1000) {
      return `${(walkMeters / 1000).toFixed(1)} km`;
    }

    return `${walkMeters} m`;
  }

  private parseDuration(duration: string): number {
    const values = (duration.match(/\d+/g) ?? []).map((value) => Number.parseInt(value, 10));

    if (values.length === 0) {
      return Number.POSITIVE_INFINITY;
    }

    if (duration.includes('hr') || duration.includes('jam')) {
      return (values[0] * 60) + (values[1] ?? 0);
    }

    return values[0];
  }

  private parseWalkDistance(walk: string): number {
    if (walk.includes('km')) {
      return Math.round(Number.parseFloat(walk) * 1000);
    }

    const walkMeters = Number.parseInt(walk, 10);
    return Number.isNaN(walkMeters) ? Number.POSITIVE_INFINITY : walkMeters;
  }
}
