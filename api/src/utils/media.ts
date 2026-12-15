/**
 * Media refs: never ship base64 payloads in JSON. Stored blobs stay in the
 * database as-is; responses expose a long-cached URL instead so the browser
 * downloads each image once and reuses it across every page and post.
 */

export function isDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:');
}

export function avatarRef(userId: string | null | undefined, raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (isDataUrl(raw)) return userId ? `/api/users/avatar/${userId}` : null;
  return raw;
}

export function coverRef(userId: string | null | undefined, raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (isDataUrl(raw)) return userId ? `/api/users/cover/${userId}` : null;
  return raw;
}

export function momentPhotoRef(momentId: string, photo: unknown, index: number): unknown {
  if (isDataUrl(photo)) return `/api/posts/${momentId}/photos/${index}`;
  return photo;
}

export function momentPhotosRef(momentId: string, photos: unknown): unknown[] {
  if (!Array.isArray(photos)) return [];
  return photos.map((p, i) => momentPhotoRef(momentId, p, i));
}

const DATA_URL_RE = /^data:([^;,]+)(;base64)?,([\s\S]*)$/;

export function parseDataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = DATA_URL_RE.exec(dataUrl);
  if (!match) return null;
  const mime = match[1];
  const isBase64 = match[2] === ';base64';
  const data = match[3];
  if (!isBase64) return { mime, buffer: Buffer.from(decodeURIComponent(data), 'utf-8') };
  return { mime, buffer: Buffer.from(data, 'base64') };
}
