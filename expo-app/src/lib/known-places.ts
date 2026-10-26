export type KnownPlace = { name: string; address: string };

export const knownPlaces: KnownPlace[] = [
  { name: 'Home', address: '5016 4 Ave SW, Edmonton, AB' },
  { name: 'BCS Office', address: '4525 101 St NW, Edmonton, AB' },
  { name: 'MCE Childcare', address: '10721 86 Ave NW, Edmonton, AB' },
  { name: 'EDFW School', address: '2410 17 St NW, Edmonton, AB' },
  { name: 'TD Baker School', address: '1750 Mill Woods Rd E, Edmonton, AB' },
];

export function assignedWorkPlaceForEmail(email: string | null): KnownPlace {
  const placeName = email?.trim().toLowerCase() === 'naju@mriyas.com' ? 'MCE Childcare' : 'BCS Office';
  return knownPlaces.find((place) => place.name === placeName) ?? knownPlaces[1];
}

export function addressesMatch(left: string, right: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalize(left) === normalize(right);
}

const meatWords = ['beef', 'chicken', 'goat', 'lamb', 'meat', 'mutton', 'steak', 'turkey', 'veal'];

export function needsHalalOnly(name: string) {
  const normalized = name.toLowerCase();
  return meatWords.some((word) => normalized.includes(word));
}
