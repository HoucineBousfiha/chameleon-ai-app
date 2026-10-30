import { requireOptionalNativeModule, type NativeModule } from "expo";

// Re-encodes an evidence video larger than 720p (iOS, AVFoundation). See
// ios/VideoCompressModule.swift. Android records at 720p already.

export type CompressResult =
  | {
      compressed: true;
      width: number;
      height: number;
      durationMs: number;
      hasAudio: boolean;
    }
  | {
      compressed: false;
      reason: "already_small" | "no_video_track" | "unsupported" | "not_needed" | "unavailable";
      width?: number;
      height?: number;
    };

declare class VideoCompressNative extends NativeModule {
  ensureMax720p(input: string, output: string): Promise<CompressResult>;
}

// Optional: a development build made before this module existed keeps the
// video as recorded, as before.
const native = requireOptionalNativeModule<VideoCompressNative>("VideoCompress");

export async function ensureMax720p(
  input: string,
  output: string,
): Promise<CompressResult> {
  if (!native) return { compressed: false, reason: "unavailable" };
  return native.ensureMax720p(input, output);
}
