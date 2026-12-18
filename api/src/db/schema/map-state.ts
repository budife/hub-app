import { pgTable, uuid, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const mapStates = pgTable('map_states', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  data: jsonb('data').$type<MapStateData>().notNull().default({ pins: [], reviews: [] }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export interface MapStateData {
  pins: PinData[];
  reviews: ReviewData[];
}

export interface PinData {
  id: string;
  lat: number;
  lng: number;
  name: string;
  note?: string;
  createdAt: string;
}

export interface ReviewData {
  id: string;
  pinId: string;
  placeName: string;
  rating: number;
  reviewText: string;
  visitDate: string;
  photos: string[];
  createdAt: string;
}

export const MAX_PINS = 500;
export const MAX_REVIEWS_PER_PIN = 50;
export const MAX_PHOTOS_PER_REVIEW = 10;
export const MAX_PHOTO_BASE64_BYTES = 5 * 1024 * 1024; // ~5MB
export const MAX_TOTAL_JSONB_BYTES = 25 * 1024 * 1024; // 25MB

export type MapStatePayload = MapStateData;

export function validateMapState(data: MapStatePayload): string | null {
  if (!data || typeof data !== 'object') return 'Invalid data structure';

  const pins = data.pins ?? [];
  const reviews = data.reviews ?? [];

  if (!Array.isArray(pins)) return 'pins must be an array';
  if (!Array.isArray(reviews)) return 'reviews must be an array';

  if (pins.length > MAX_PINS) return `At most ${MAX_PINS} pins allowed`;
  if (reviews.length > MAX_PINS * MAX_REVIEWS_PER_PIN) return 'Too many reviews';

  const pinIds = new Set<string>();
  for (const pin of pins) {
    if (!pin || typeof pin.id !== 'string' || !pin.id) return 'Every pin needs an id';
    if (pinIds.has(pin.id)) return 'Duplicate pin id';
    pinIds.add(pin.id);
    if (typeof pin.lat !== 'number' || typeof pin.lng !== 'number') return 'Pin lat/lng must be numbers';
    if (!pin.name || typeof pin.name !== 'string') return 'Pin name is required';
    if (pin.note && typeof pin.note !== 'string') return 'Pin note must be string';
    if (!pin.createdAt || typeof pin.createdAt !== 'string') return 'Pin createdAt is required';
  }

  const reviewsByPin = new Map<string, number>();
  for (const review of reviews) {
    if (!review || typeof review.id !== 'string' || !review.id) return 'Every review needs an id';
    if (!review.pinId || typeof review.pinId !== 'string') return 'Review pinId is required';
    if (!pinIds.has(review.pinId)) return `Review references unknown pin: ${review.pinId}`;
    if (!review.placeName || typeof review.placeName !== 'string') return 'Review placeName is required';
    if (typeof review.rating !== 'number' || review.rating < 1 || review.rating > 5) return 'Review rating must be 1-5';
    if (!review.reviewText || typeof review.reviewText !== 'string') return 'Review text is required';
    if (!review.visitDate || typeof review.visitDate !== 'string') return 'Review visitDate is required';
    if (!Array.isArray(review.photos)) return 'Review photos must be an array';
    if (review.photos.length > MAX_PHOTOS_PER_REVIEW) return `At most ${MAX_PHOTOS_PER_REVIEW} photos per review`;
    for (const photo of review.photos) {
      if (typeof photo !== 'string') return 'Photo must be a string (data URL)';
      if (!photo.startsWith('data:')) return 'Photo must be a data URL';
      // base64 length ~ 4/3 of binary, but we approximate
      if (photo.length > MAX_PHOTO_BASE64_BYTES * 1.5) return 'Photo too large (limit 5MB)';
    }
    if (!review.createdAt || typeof review.createdAt !== 'string') return 'Review createdAt is required';
    const count = (reviewsByPin.get(review.pinId) || 0) + 1;
    if (count > MAX_REVIEWS_PER_PIN) return `At most ${MAX_REVIEWS_PER_PIN} reviews per pin`;
    reviewsByPin.set(review.pinId, count);
  }

  // Total size check
  try {
    const size = Buffer.byteLength(JSON.stringify(data));
    if (size > MAX_TOTAL_JSONB_BYTES) return `Total data too large (limit ${MAX_TOTAL_JSONB_BYTES / 1024 / 1024}MB)`;
  } catch {
    return 'Data serialization failed';
  }

  return null;
}