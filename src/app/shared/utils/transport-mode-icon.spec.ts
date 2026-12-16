import {
  RAPIDKL_LINE_COLORS,
  getTransitBadgeTextColor,
  getTransportModeIconName,
  resolveRapidKlLineColor,
} from './transport-mode-icon';

describe('getTransportModeIconName', () => {
  it('maps bus and walking journeys to matching icons', () => {
    expect(getTransportModeIconName('Bus')).toBe('bus-outline');
    expect(getTransportModeIconName('Rapid Bus & GoKL')).toBe('bus-outline');
    expect(getTransportModeIconName('BRT Sunway Line')).toBe('bus-outline');
    expect(getTransportModeIconName('Walk')).toBe('walk-outline');
  });

  it('falls back to the train icon for rail and unknown modes', () => {
    expect(getTransportModeIconName('MRT')).toBe('train-outline');
    expect(getTransportModeIconName('KTM')).toBe('train-outline');
    expect(getTransportModeIconName('')).toBe('train-outline');
  });

  it('resolves official RapidKL line colors and accessible foreground contrast', () => {
    expect(resolveRapidKlLineColor('MRT Kajang Line')).toBe(RAPIDKL_LINE_COLORS.MRT_KAJANG);
    expect(resolveRapidKlLineColor('MRT Putrajaya Line')).toBe(RAPIDKL_LINE_COLORS.MRT_PUTRAJAYA);
    expect(resolveRapidKlLineColor('LRT Kelana Jaya')).toBe(RAPIDKL_LINE_COLORS.LRT_KELANA_JAYA);
    expect(resolveRapidKlLineColor('KL Monorail')).toBe(RAPIDKL_LINE_COLORS.KL_MONORAIL);
    expect(getTransitBadgeTextColor(RAPIDKL_LINE_COLORS.MRT_PUTRAJAYA)).toBe('#061957');
    expect(getTransitBadgeTextColor(RAPIDKL_LINE_COLORS.MRT_KAJANG)).toBe('#ffffff');
  });
});
