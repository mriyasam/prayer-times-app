import * as Location from 'expo-location';

import type { MasjidLocation } from '@/types';

type Coordinates = { latitude: number; longitude: number };
type DirectoryMasjid = Pick<MasjidLocation, 'id' | 'name' | 'address' | 'timetableSource' | 'website' | 'publishedAsrMethod'>;

const MAX_RESULTS = 3;
const directory: DirectoryMasjid[] = [
  {
    id: 'jrj',
    name: 'Jamia Riyadhul Jannah (JRJ)',
    address: '6650 4 Ave SW, Edmonton, AB T6X 1A3',
    timetableSource: 'JRJ',
    website: 'https://jrjedmonton.org/',
    publishedAsrMethod: 'Hanafi',
  },
  {
    id: 'assiddiq',
    name: 'Assiddiq Islamic Foundation',
    address: '5525 Gateway Blvd NW, Edmonton, AB T6H 2H3',
    timetableSource: 'Assiddiq',
    website: 'https://assiddiq.ca/',
    publishedAsrMethod: 'Compatible',
  },
  { id: 'mce', name: 'Muslim Community of Edmonton Mosque', address: '10721 86 Ave NW, Edmonton, AB' },
  { id: 'annoor', name: 'Annoor Islamic Centre', address: '332 Saddleback Rd NW, Edmonton, AB' },
  { id: 'alfalah-south', name: 'Al-Falah Mosque (Southside)', address: '4410 127 St SW, Edmonton, AB' },
  { id: 'rahma', name: 'MAC Islamic Center / Rahma Mosque', address: '6104 172 St NW, Edmonton, AB' },
  { id: 'sahaba', name: 'Sahaba Mosque', address: '9216 105 Ave NW, Edmonton, AB' },
  { id: 'quba', name: 'Masjid Quba', address: '10210 118 Ave NW, Edmonton, AB' },
  { id: 'al-rashid', name: 'Al Rashid Mosque', address: '13070 113 St NW, Edmonton, AB' },
];

function distanceMeters(from: Coordinates, to: Coordinates) {
  const earthRadius = 6_371_000;
  const toRadians = (value: number) => value * Math.PI / 180;
  const latitudeDelta = toRadians(to.latitude - from.latitude);
  const longitudeDelta = toRadians(to.longitude - from.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function findNearbyMasjids(origin: Coordinates): Promise<MasjidLocation[]> {
  const results = await Promise.all(directory.map(async (masjid) => {
    const matches = await Location.geocodeAsync(masjid.address).catch(() => []);
    const match = matches[0];
    if (!match) return null;
    const coordinates = { latitude: match.latitude, longitude: match.longitude };
    return {
      ...masjid,
      ...coordinates,
      distanceMeters: distanceMeters(origin, coordinates),
    } satisfies MasjidLocation;
  }));

  return results
    .filter((masjid): masjid is MasjidLocation => Boolean(masjid))
    .sort((left, right) => left.distanceMeters - right.distanceMeters)
    .slice(0, MAX_RESULTS);
}
