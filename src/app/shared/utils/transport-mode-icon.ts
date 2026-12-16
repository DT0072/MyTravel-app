/**
 * Official Prasarana RapidKL, KTMB & ERL Integrated Klang Valley Transit Map line colours.
 */
export const RAPIDKL_LINE_COLORS = {
  MRT_KAJANG: '#047940',
  MRT_PUTRAJAYA: '#F9C80E',
  LRT_KELANA_JAYA: '#E31E24',
  LRT_AMPANG: '#F68B1F',
  LRT_SRI_PETALING: '#7A2519',
  KL_MONORAIL: '#8CC63F',
  BRT_SUNWAY: '#115740',
  KTM_SEREMBAN: '#0054A6',
  KTM_PORT_KLANG: '#DC241F',
  KTM_SKYPARK: '#7C51A1',
  KTM_ETS: '#C59B27',
  ERL_KLIA_EKSPRES: '#8B2384',
  ERL_KLIA_TRANSIT: '#00A5B5',
  MRT_FEEDER_BUS: '#047940',
  GOKL_BUS: '#D81B60',
  RAPID_BUS: '#0055A5',
  WALK: '#2563eb',
} as const;

export function getTransportModeIconName(mode: string): string {
  const raw = (mode || '').trim();
  if (raw === 'Bus') return 'bus-outline';
  if (raw === 'Walk') return 'walk-outline';
  const upper = raw.toUpperCase();
  if (upper.startsWith('WALK')) return 'walk-outline';
  if (upper.includes('FERRY')) return 'boat-outline';
  if (
    upper.includes('BUS') ||
    upper.includes('BRT') ||
    upper.includes('GOKL') ||
    upper.includes('CAT') ||
    upper.includes('PANORAMA') ||
    upper.includes('RAPID PENANG') ||
    upper.includes('BAS.MY') ||
    upper.includes('SHUTTLE') ||
    upper.includes('COACH') ||
    /^T\d{3}\b/.test(upper)
  ) {
    return 'bus-outline';
  }
  return 'train-outline';
}

export function resolveRapidKlLineColor(labelOrRoute: string, fallback: string = RAPIDKL_LINE_COLORS.RAPID_BUS): string {
  const upper = (labelOrRoute || '').trim().toUpperCase();
  if (!upper) return fallback;
  if (upper.startsWith('WALK')) return RAPIDKL_LINE_COLORS.WALK;
  if (upper.includes('BRT') || upper.includes('SUNWAY LINE') || upper.includes('SUNMED') || upper.includes('SUNU')) {
    return RAPIDKL_LINE_COLORS.BRT_SUNWAY;
  }
  if (upper.includes('PUTRAJAYA') || upper === 'PYL' || upper.includes('PYL ')) {
    return RAPIDKL_LINE_COLORS.MRT_PUTRAJAYA;
  }
  if (upper.includes('KAJANG') || upper === 'KGL' || upper.includes('MRT FEEDER') || /^T\d{3}\b/.test(upper)) {
    return RAPIDKL_LINE_COLORS.MRT_KAJANG;
  }
  if (upper.includes('KELANA JAYA') || upper === 'KJL' || upper.includes('KLCC')) {
    return RAPIDKL_LINE_COLORS.LRT_KELANA_JAYA;
  }
  if (upper.includes('SRI PETALING') || upper === 'SPL') {
    return RAPIDKL_LINE_COLORS.LRT_SRI_PETALING;
  }
  if (upper.includes('AMPANG') || upper === 'AGL') {
    return RAPIDKL_LINE_COLORS.LRT_AMPANG;
  }
  if (upper.includes('MONORAIL') || upper.includes('MONOREL') || upper === 'MRL') {
    return RAPIDKL_LINE_COLORS.KL_MONORAIL;
  }
  if (upper.includes('KLIA TRANSIT')) {
    return RAPIDKL_LINE_COLORS.ERL_KLIA_TRANSIT;
  }
  if (upper.includes('KLIA') || upper.includes('ERL') || upper.includes('EKSPRES')) {
    return RAPIDKL_LINE_COLORS.ERL_KLIA_EKSPRES;
  }
  if (upper.includes('PORT KLANG') || upper.includes('PELABUHAN KLANG') || upper.includes('KLANG')) {
    return RAPIDKL_LINE_COLORS.KTM_PORT_KLANG;
  }
  if (upper.includes('SKYPARK')) {
    return RAPIDKL_LINE_COLORS.KTM_SKYPARK;
  }
  if (upper.includes('ETS')) {
    return upper.includes('KTM') ? RAPIDKL_LINE_COLORS.KTM_SEREMBAN : RAPIDKL_LINE_COLORS.KTM_ETS;
  }
  if (upper.includes('SEREMBAN') || upper.includes('BATU CAVES') || upper.includes('KTM')) {
    return RAPIDKL_LINE_COLORS.KTM_SEREMBAN;
  }
  if (upper.includes('GOKL')) {
    return RAPIDKL_LINE_COLORS.GOKL_BUS;
  }
  if (upper.includes('MRT')) {
    return RAPIDKL_LINE_COLORS.MRT_KAJANG;
  }
  if (upper.includes('LRT')) {
    return RAPIDKL_LINE_COLORS.LRT_KELANA_JAYA;
  }
  if (upper.includes('FERRY')) {
    return '#0284c7';
  }
  if (upper.includes('FUNICULAR')) {
    return '#15803d';
  }
  if (upper.includes('BUS') || upper.includes('RAPID') || upper.includes('CAT') || upper.includes('PANORAMA') || upper.includes('BAS.MY') || upper.includes('SHUTTLE') || upper.includes('COACH')) {
    return RAPIDKL_LINE_COLORS.RAPID_BUS;
  }
  return fallback;
}

function parseHexLuminance(hex?: string): number | null {
  if (!hex) return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** High-contrast icon/badge foreground (#061957 on bright yellow Putrajaya / lime Monorail; #ffffff on deep lines). */
export function getTransitBadgeTextColor(bgColor?: string): string {
  const lum = parseHexLuminance(bgColor);
  return lum !== null && lum > 0.42 ? '#061957' : '#ffffff';
}

/** Accessible accent colour when rendering line text/icons directly over a light/white card surface. */
export function getTransitReadableTextColor(color?: string): string {
  if (!color) return RAPIDKL_LINE_COLORS.RAPID_BUS;
  const upper = color.trim().toUpperCase();
  if (upper === '#F9C80E' || upper === '#FDB913' || upper === '#FFCD00') return '#B45309';
  if (upper === '#8CC63F') return '#4D7C0F';
  const lum = parseHexLuminance(color);
  return lum !== null && lum > 0.46 ? '#047940' : color;
}
