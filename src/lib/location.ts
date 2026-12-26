export const CAPTURE_PROVINCE_KEY = 'capture_province';
const STORAGE_KEY = '2handnet-last-province';

function normalizeVietnameseProvince(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (/^(thành phố |tp\.?\s*)?hồ chí minh$/i.test(cleaned) || /ho chi minh/i.test(cleaned)) {
    return 'TP. Hồ Chí Minh';
  }
  return cleaned
    .replace(/^Tỉnh\s+/i, '')
    .replace(/^Thành phố\s+/i, '')
    .replace(/\s+Province$/i, '')
    .replace(/\s+City$/i, '')
    .trim();
}

export function getSavedProvince(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(STORAGE_KEY)?.trim();
    return val || null;
  } catch {
    return null;
  }
}

export function saveProvince(province: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, province);
  } catch {
    // ignore storage errors
  }
}

export function getProductProvince(
  attributes?: Record<string, string | number | string[]> | null
): string | null {
  const raw = attributes?.[CAPTURE_PROVINCE_KEY];
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim();
  }
  return null;
}

export async function detectCurrentProvince(): Promise<string | null> {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return getSavedProvince();
  }

  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 5000,
        maximumAge: 10 * 60 * 1000,
      });
    });

    const { latitude, longitude } = pos.coords;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=5&accept-language=vi`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return getSavedProvince();

    const data = (await res.json()) as {
      address?: {
        city?: string;
        state?: string;
        province?: string;
        county?: string;
      };
    };

    const rawProvince =
      data.address?.city ||
      data.address?.province ||
      data.address?.state ||
      data.address?.county ||
      '';
    const normalized = normalizeVietnameseProvince(rawProvince);
    if (normalized) {
      saveProvince(normalized);
      return normalized;
    }
    return getSavedProvince();
  } catch {
    return getSavedProvince();
  }
}
