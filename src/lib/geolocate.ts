export interface PlaceResult {
  label: string;     // "Bengaluru, India"
  country: string | null;
  lat: number;
  lng: number;
}

/** One tap: ask the browser for a position, then turn it into "City, Country". */
export async function detectPlace(): Promise<PlaceResult> {
  if (!('geolocation' in navigator)) throw new Error('Location is not supported on this device.');

  const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 }),
  ).catch((err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) throw new Error('Location permission was denied. You can type your location instead.');
    throw new Error('Could not get your location. You can type it instead.');
  });

  const { latitude: lat, longitude: lng } = pos.coords;
  const fallback = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;

  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
    );
    if (!res.ok) throw new Error('geocoder unavailable');
    const j = await res.json();
    const city = j.city || j.locality || j.principalSubdivision || '';
    const country = j.countryName || null;
    const label = [city, country].filter(Boolean).join(', ') || fallback;
    return { label, country, lat, lng };
  } catch {
    // coordinates are still saved even if the name lookup fails
    return { label: fallback, country: null, lat, lng };
  }
}
