// ImageKit for private evidence (PLAN.md Phase 6). Server only: the private
// key signs uploads and URLs and never leaves the server.
//
// Checked against the live account (spike): a V2 upload with a server-signed
// JWT stores the file private and untransformed; an unsigned URL answers 403;
// a signed URL with orig-true returns the original bytes (without it,
// photos and videos come back re-encoded). The JWT pins every upload field
// (folder, file name, privacy), so a phone can't write anywhere else.

import { serverEnv } from "@/server/env";

const UPLOAD_URL = "https://upload.imagekit.io/api/v2/files/upload";
const API = "https://api.imagekit.io/v1";
/** ImageKit's maximum for a V2 upload token. */
const UPLOAD_TOKEN_TTL_S = 3600;
const TIMEOUT_MS = 30_000;

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array | string) {
  const data = typeof bytes === "string" ? encoder.encode(bytes) : bytes;
  let binary = "";
  data.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hmac(
  hash: "SHA-1" | "SHA-256",
  secret: string,
  message: string,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(message)),
  );
}

const hex = (bytes: Uint8Array) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

function basicAuth() {
  return `Basic ${btoa(`${serverEnv("IMAGEKIT_PRIVATE_KEY")}:`)}`;
}

function endpoint() {
  return serverEnv("IMAGEKIT_URL_ENDPOINT").replace(/\/+$/, "");
}

export type SignedUpload = { url: string; fields: Record<string, string> };

/**
 * A one-file private upload into `folder`. The phone posts `fields` as-is
 * with the file; changing any of them invalidates the token.
 */
export async function signUpload(
  folder: string,
  fileName: string,
  now: Date = new Date(),
): Promise<SignedUpload> {
  const params: Record<string, string> = {
    fileName,
    folder,
    isPrivateFile: "true",
    useUniqueFileName: "false",
    // A retry after an interrupted upload replaces the partial attempt.
    overwriteFile: "true",
  };
  const iat = Math.floor(now.getTime() / 1000);
  const header = base64url(
    JSON.stringify({
      alg: "HS256",
      typ: "JWT",
      kid: serverEnv("IMAGEKIT_PUBLIC_KEY"),
    }),
  );
  const payload = base64url(
    JSON.stringify({ ...params, iat, exp: iat + UPLOAD_TOKEN_TTL_S }),
  );
  const signature = base64url(
    await hmac(
      "SHA-256",
      serverEnv("IMAGEKIT_PRIVATE_KEY"),
      `${header}.${payload}`,
    ),
  );
  return {
    url: UPLOAD_URL,
    fields: { ...params, token: `${header}.${payload}.${signature}` },
  };
}

export type StoredFile = {
  fileId: string;
  filePath: string;
  size: number;
  isPrivateFile: boolean;
  mime: string | null;
};

/** The stored file's details, or null if ImageKit doesn't know it. */
export async function fileDetails(fileId: string): Promise<StoredFile | null> {
  const response = await fetch(
    `${API}/files/${encodeURIComponent(fileId)}/details`,
    {
      headers: { Authorization: basicAuth() },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`ImageKit details ${response.status}`);
  const body = (await response.json()) as Record<string, unknown>;
  return {
    fileId: String(body.fileId ?? ""),
    filePath: String(body.filePath ?? ""),
    size: Number(body.size ?? -1),
    isPrivateFile: body.isPrivateFile === true,
    mime: typeof body.mime === "string" ? body.mime : null,
  };
}

/** A short-lived URL to the untouched original of a private file. */
export async function signedFileUrl(
  filePath: string,
  ttlSeconds = 600,
  now: Date = new Date(),
) {
  const expires = Math.floor(now.getTime() / 1000) + ttlSeconds;
  // orig-true: the stored bytes as uploaded. Without it ImageKit serves an
  // optimised copy of photos and videos (re-encoded, smaller), which fails
  // the capture fingerprint check and isn't the evidence.
  const path = `tr:orig-true/${filePath.replace(/^\/+/, "")}`;
  const signature = hex(
    await hmac("SHA-1", serverEnv("IMAGEKIT_PRIVATE_KEY"), `${path}${expires}`),
  );
  return `${endpoint()}/${path}?ik-t=${expires}&ik-s=${signature}`;
}

export async function deleteFile(fileId: string) {
  const response = await fetch(`${API}/files/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: { Authorization: basicAuth() },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Already gone counts as done.
  if (!response.ok && response.status !== 404) {
    throw new Error(`ImageKit delete ${response.status}`);
  }
}

/** Deletes a folder and everything in it. Missing counts as done. */
export async function deleteFolder(folderPath: string) {
  const response = await fetch(`${API}/folder`, {
    method: "DELETE",
    headers: { Authorization: basicAuth(), "Content-Type": "application/json" },
    body: JSON.stringify({ folderPath }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`ImageKit folder delete ${response.status}`);
  }
}
