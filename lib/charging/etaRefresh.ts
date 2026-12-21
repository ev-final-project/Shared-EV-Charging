// Keeps the driver's arrival time fresh while their request waits, so the queue order stays right
// (the score uses the arrival time). Runs from the request screen and the home-screen banner,
// at most every 5 minutes, and only if location was already allowed: it never asks for permission itself.
import * as Location from 'expo-location';

import { computeRoute } from '@/lib/maps/route';

import { ChargeRequest, updateRequestEta } from './requests';

const EVERY_MS = 5 * 60 * 1000;
const lastRun = new Map<string, number>();

export async function refreshEta(r: ChargeRequest | null, to?: { lat: number; lng: number } | null): Promise<void> {
  if (!r || !['waiting', 'approved', 'confirmed'].includes(r.status)) return;
  const dest = to ?? (r.station?.approx_lat != null && r.station?.approx_lng != null ? { lat: r.station.approx_lat, lng: r.station.approx_lng } : null);
  if (!dest) return;
  const last = lastRun.get(r.id) ?? 0;
  if (Date.now() - last < EVERY_MS) return;
  lastRun.set(r.id, Date.now());
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const route = await computeRoute({ lat: pos.coords.latitude, lng: pos.coords.longitude }, dest);
    await updateRequestEta(r.id, route.minutes, Math.round(route.distanceKm * 100) / 100);
  } catch {
    // No location or route right now: keep the last arrival time and try again later.
    lastRun.set(r.id, last);
  }
}
