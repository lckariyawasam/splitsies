const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/**
 * 22 characters, 132 random bits. Used for records and for trip links.
 * getRandomValues rather than randomUUID: the latter is missing in browsers on
 * plain http, which is how you reach the dev server from a phone.
 */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(22));
  return Array.from(bytes, (b) => ALPHABET[b & 63]).join("");
}
