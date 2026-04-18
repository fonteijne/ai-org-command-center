import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM at-rest encryption for credential strings stored in the DB.
 *
 * Format: `enc:v1:<base64( iv(12) || tag(16) || ciphertext )>`
 *
 * Values without the `enc:v1:` prefix are treated as legacy plaintext so
 * older rows still resolve while a one-time rewrap happens on next save.
 *
 * The key comes from the SETTINGS_ENCRYPTION_KEY env var (base64-encoded
 * 32 bytes). If it's missing, encryption operations throw and the routes
 * surface a friendly setup error instead of silently storing plaintext.
 */

const PREFIX = "enc:v1:";

let cachedKey: Buffer | null = null;

function loadKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.SETTINGS_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error(
      "SETTINGS_ENCRYPTION_KEY is not set. Add it as a Replit secret (32 random bytes, base64-encoded) before saving credentials.",
    );
  }
  let buf: Buffer;
  try {
    buf = Buffer.from(raw, "base64");
  } catch {
    throw new Error("SETTINGS_ENCRYPTION_KEY must be base64-encoded.");
  }
  if (buf.length !== 32) {
    throw new Error(
      `SETTINGS_ENCRYPTION_KEY must decode to 32 bytes (got ${buf.length}). Generate one with: openssl rand -base64 32`,
    );
  }
  cachedKey = buf;
  return cachedKey;
}

export function encryptionAvailable(): boolean {
  try {
    loadKey();
    return true;
  } catch {
    return false;
  }
}

export function encryptSecret(plaintext: string): string {
  const key = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, ct]).toString("base64");
}

/**
 * Returns the decrypted plaintext, or null if the value is missing/invalid.
 * Legacy plaintext values (no prefix) are returned as-is.
 */
export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(PREFIX)) {
    // Legacy plaintext row — return verbatim. Will get re-wrapped on next PATCH.
    return stored;
  }
  try {
    const key = loadKey();
    const buf = Buffer.from(stored.slice(PREFIX.length), "base64");
    if (buf.length < 12 + 16 + 1) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const ct = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
    return pt.toString("utf8");
  } catch (err) {
    console.error("[secretCrypto] decrypt failed:", err);
    return null;
  }
}

/** True if the stored value is in encrypted (enc:v1:) form. */
export function isEncrypted(stored: string | null | undefined): boolean {
  return !!stored && stored.startsWith(PREFIX);
}
