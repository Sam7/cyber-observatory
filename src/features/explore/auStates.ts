export const auStates = [
  { code: '1', name: 'New South Wales', iso: 'AU-NSW' },
  { code: '2', name: 'Victoria', iso: 'AU-VIC' },
  { code: '3', name: 'Queensland', iso: 'AU-QLD' },
  { code: '4', name: 'South Australia', iso: 'AU-SA' },
  { code: '5', name: 'Western Australia', iso: 'AU-WA' },
  { code: '6', name: 'Tasmania', iso: 'AU-TAS' },
  { code: '7', name: 'Northern Territory', iso: 'AU-NT' },
  { code: '8', name: 'Australian Capital Territory', iso: 'AU-ACT' },
  { code: '9', name: 'Other Territories', iso: null },
] as const;
export function auState(code: string | null) {
  return auStates.find(state => `AU-STE-${state.code}` === code);
}
