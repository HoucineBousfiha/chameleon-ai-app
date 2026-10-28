import AppIntents
import Foundation

// The actions behind the controls (Control Center, Lock Screen buttons,
// Action button). They open the app, so they must be compiled into both the
// app and the widget extension: this folder (_shared) is linked to both.
// https://developer.apple.com/forums/thread/763851

@available(iOS 18.0, *)
struct RecordVideoIntent: AppIntent {
  static let title: LocalizedStringResource = "Record video"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(FastAccessLink.record(from: .control)))
  }
}

@available(iOS 18.0, *)
struct TakePhotoIntent: AppIntent {
  static let title: LocalizedStringResource = "Take photo"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(FastAccessLink.record(photo: true, from: .control)))
  }
}

@available(iOS 18.0, *)
struct CallEmergencyIntent: AppIntent {
  static let title: LocalizedStringResource = "Emergency call"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(FastAccessLink.call(from: .control)))
  }
}
