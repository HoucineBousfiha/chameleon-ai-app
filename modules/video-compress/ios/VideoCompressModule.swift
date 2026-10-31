import AVFoundation
import ExpoModulesCore

// Keeps evidence videos at 720p (PLAN.md Phase 5): a video whose displayed
// size is larger than 1280x720 (either orientation) is re-encoded on the
// device with AVFoundation's 1280x720 preset (H.264 + AAC, MP4), which
// keeps the aspect ratio and the orientation. Smaller videos are left as
// they are. Runs before the video is fingerprinted and encrypted, so the
// stored evidence is what the person keeps.
public class VideoCompressModule: Module {
  static let maxLongEdge: CGFloat = 1280
  static let maxShortEdge: CGFloat = 720

  public func definition() -> ModuleDefinition {
    Name("VideoCompress")

    AsyncFunction("ensureMax720p") { (input: URL, output: URL, promise: Promise) in
      let asset = AVURLAsset(url: input)
      Task {
        do {
          let result = try await Self.ensure(asset: asset, output: output)
          promise.resolve(result)
        } catch {
          promise.reject("ERR_VIDEO_COMPRESS", error.localizedDescription)
        }
      }
    }

    // When a video from the photo library was recorded: the creation date
    // stored in the file (ISO 8601, UTC), or null when it has none.
    AsyncFunction("creationDate") { (input: URL, promise: Promise) in
      let asset = AVURLAsset(url: input)
      Task {
        var iso: String? = nil
        if let item = try? await asset.load(.creationDate),
          let date = try? await item.load(.dateValue)
        {
          iso = ISO8601DateFormatter().string(from: date)
        }
        promise.resolve(iso)
      }
    }
  }

  /// The size the video is shown at (its track's size after rotation).
  static func displaySize(_ asset: AVAsset) async throws -> CGSize? {
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
      return nil
    }
    let (size, transform) = try await track.load(.naturalSize, .preferredTransform)
    let shown = size.applying(transform)
    return CGSize(width: abs(shown.width), height: abs(shown.height))
  }

  static func ensure(asset: AVURLAsset, output: URL) async throws -> [String: Any] {
    guard let size = try await displaySize(asset) else {
      return ["compressed": false, "reason": "no_video_track"]
    }
    let long = max(size.width, size.height)
    let short = min(size.width, size.height)
    if long <= maxLongEdge && short <= maxShortEdge {
      return [
        "compressed": false,
        "reason": "already_small",
        "width": Int(size.width),
        "height": Int(size.height),
      ]
    }
    guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPreset1280x720)
    else {
      return ["compressed": false, "reason": "unsupported"]
    }
    try? FileManager.default.removeItem(at: output)
    session.outputURL = output
    session.outputFileType = .mp4
    session.shouldOptimizeForNetworkUse = true
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      session.exportAsynchronously { done.resume() }
    }
    guard session.status == .completed else {
      try? FileManager.default.removeItem(at: output)
      throw session.error ?? NSError(domain: "VideoCompress", code: 1)
    }
    let result = AVURLAsset(url: output)
    let newSize = try await displaySize(result) ?? .zero
    let duration = try await result.load(.duration)
    let hasAudio = !(try await result.loadTracks(withMediaType: .audio)).isEmpty
    return [
      "compressed": true,
      "width": Int(newSize.width),
      "height": Int(newSize.height),
      "durationMs": Int((duration.seconds * 1000).rounded()),
      "hasAudio": hasAudio,
    ]
  }
}
