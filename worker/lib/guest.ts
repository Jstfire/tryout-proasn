export const GUEST_AVATAR_VALUE = 'asn-16';

export const GUEST_TOKEN_REGEX = /^gst_[a-zA-Z0-9_-]{16,80}$/;

export const GUEST_ADJECTIVES_NOUNS: readonly string[] = [
  'Garuda',
  'Elang',
  'Rajawali',
  'Nusantara',
  'Cendrawasih',
  'Merpati',
  'Ksatria',
  'Bintang',
  'Samudra',
  'Purnama',
  'Laksana',
  'Cakrawala',
  'Pelita',
  'Wijaya',
  'Bhinneka',
  'Garda',
  'Cendekia',
  'Surya',
  'Kencana',
  'Pratama',
  'Mandala',
  'Dirgantara',
  'Nirmala',
  'Andalas',
];

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function generateDeterministicGuestName(seed: string): string {
  const safeSeed = seed || 'proasn-guest';
  const h1 = fnv1a32(safeSeed);
  const h2 = fnv1a32(`num:${safeSeed}`);
  const word = GUEST_ADJECTIVES_NOUNS[h1 % GUEST_ADJECTIVES_NOUNS.length];
  const num = 1000 + (h2 % 9000);
  return `Guest ${word} ${num}`;
}

export function generateRandomGuestName(): string {
  const buf = new Uint32Array(2);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    buf[0] = Math.floor(Math.random() * 0xffffffff);
    buf[1] = Math.floor(Math.random() * 0xffffffff);
  }
  const word = GUEST_ADJECTIVES_NOUNS[buf[0] % GUEST_ADJECTIVES_NOUNS.length];
  const num = 1000 + (buf[1] % 9000);
  return `Guest ${word} ${num}`;
}

export function sanitizeGuestName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const ascii = raw.replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
  const clipped = ascii.slice(0, 40).trim();
  if (clipped.length < 2) return null;
  return clipped;
}

export function resolveGuestDisplayName(guestName: string | null | undefined, seed: string): string {
  return sanitizeGuestName(guestName) || generateDeterministicGuestName(seed);
}

export function opaqueGuestPublicId(seed: string): string {
  return `guest_${fnv1a32(`pub:${seed}`).toString(16).padStart(8, '0')}`;
}
