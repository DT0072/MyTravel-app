import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getFirestore, setDoc } from 'firebase/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const dryRun = process.argv.includes('--dry-run');

function loadFirebaseConfig() {
  const envPath = path.join(rootDir, 'src', 'environments', 'environment.ts');
  const raw = fs.readFileSync(envPath, 'utf8');
  const pick = (key) => {
    const match = raw.match(new RegExp(`${key}:\\s*["']([^"']+)["']`));
    return match ? match[1] : undefined;
  };
  return {
    apiKey: pick('apiKey'),
    authDomain: pick('authDomain'),
    projectId: pick('projectId'),
    storageBucket: pick('storageBucket'),
    messagingSenderId: pick('messagingSenderId'),
    appId: pick('appId'),
    measurementId: pick('measurementId'),
  };
}

function readJsonSeed() {
  const seedPath = path.join(rootDir, 'src', 'assets', 'mytravel', 'firestore-seed.json');
  return JSON.parse(fs.readFileSync(seedPath, 'utf8'));
}

const VM2026_REWARDS_CATALOG = [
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

const SEEDED_VERIFICATION_TASKS = [
  {
    id: 'verification-kl-sentral-access',
    title: 'KL Sentral accessibility review',
    image: 'assets/mytravel/transit-map.png',
    place: { EN: 'KL Sentral station', BM: 'Stesen KL Sentral' },
    station: { EN: 'Checkpoint: KL Sentral concourse', BM: 'Pusat semakan: ruang legar KL Sentral' },
    address: { EN: 'Main concourse accessibility desk', BM: 'Meja kebolehcapaian ruang legar utama' },
    badge: { EN: 'Verified transit hub', BM: 'Hab transit disahkan' },
    question: {
      EN: 'Were the lift indicators and operating hours still clearly displayed at KL Sentral today?',
      BM: 'Adakah penunjuk lif dan waktu operasi masih dipaparkan dengan jelas di KL Sentral hari ini?',
    },
    lastUpdated: { EN: 'Last updated on 1 June 2026.', BM: 'Kali terakhir dikemas kini pada 1 Jun 2026.' },
    points: 40,
  },
  {
    id: 'verification-pasar-seni-access',
    title: 'Pasar Seni accessibility review',
    image: 'assets/mytravel/wira-ui.png',
    place: { EN: 'Pasar Seni station', BM: 'Stesen Pasar Seni' },
    station: { EN: 'Checkpoint: Pasar Seni platform access', BM: 'Pusat semakan: akses platform Pasar Seni' },
    address: { EN: 'Platform access corridor', BM: 'Koridor akses platform' },
    badge: { EN: 'Verified transit hub', BM: 'Hab transit disahkan' },
    question: {
      EN: 'Is the tactile path to the platform clear and is the lift still available at Pasar Seni?',
      BM: 'Adakah laluan taktil ke platform jelas dan adakah lif masih tersedia di Pasar Seni?',
    },
    lastUpdated: { EN: 'Last updated on 3 June 2026.', BM: 'Kali terakhir dikemas kini pada 3 Jun 2026.' },
    points: 40,
  },
];

const CURATED_TRAILS = [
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

const NICHE_EXPERIENCES = [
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

async function upsertCollection(db, colName, items) {
  let written = 0;
  let failed = 0;
  let firstError = null;
  for (const item of items) {
    const id = item.id || `${colName}-${written}`;
    if (dryRun) {
      written += 1;
      continue;
    }
    try {
      await setDoc(doc(db, colName, String(id)), item, { merge: true });
      written += 1;
    } catch (err) {
      failed += 1;
      if (!firstError) {
        firstError = `${err.code ?? 'error'}: ${err.message}`;
      }
      // Stop spamming identical permission-denied errors on the rest of a collection
      if (err.code === 'permission-denied') {
        failed += items.length - written - failed;
        break;
      }
    }
  }
  const suffix = firstError ? ` (${firstError})` : '';
  console.log(`[${dryRun ? 'DRY-RUN' : 'WRITE'}] ${colName}: ${written} ok, ${failed} failed${suffix}`);
  return { written, failed };
}

async function main() {
  const config = loadFirebaseConfig();
  const seed = readJsonSeed();
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  if (!dryRun && process.env.FIREBASE_ADMIN_EMAIL && process.env.FIREBASE_ADMIN_PASSWORD) {
    const cred = await signInWithEmailAndPassword(
      auth,
      process.env.FIREBASE_ADMIN_EMAIL,
      process.env.FIREBASE_ADMIN_PASSWORD,
    );
    console.log(`[AUTH] Signed in as ${cred.user.email} (${cred.user.uid})`);
  } else if (!dryRun) {
    console.log('[AUTH] No FIREBASE_ADMIN_EMAIL/FIREBASE_ADMIN_PASSWORD set — attempting unauthenticated writes (rules may deny).');
  }

  const jobs = [
    ['attdatas', seed.attdatas ?? []],
    ['eventdatas', seed.eventdatas ?? []],
    ['tourism_news', seed.tourism_news ?? []],
    ['rewards', VM2026_REWARDS_CATALOG],
    ['verification_tasks', SEEDED_VERIFICATION_TASKS],
    ['curated_trails', CURATED_TRAILS],
    ['niche_experiences', NICHE_EXPERIENCES],
  ];

  let totalFailed = 0;
  for (const [colName, items] of jobs) {
    const res = await upsertCollection(db, colName, items);
    totalFailed += res.failed;
  }

  console.log(`[DONE] Total failed writes: ${totalFailed}`);
  process.exit(totalFailed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
