import AppIntents
import Foundation

// The actions behind the record controls (Control Center, Lock Screen
// buttons, Action button). The call control doesn't open the app: see
// CallNumberIntent.swift. They open the app and run in its process, so they must be
// compiled into both the app and the widget extension: this folder
// (_shared) is linked to both.
// https://developer.apple.com/forums/thread/763851

@available(iOS 18.0, *)
struct RecordVideoIntent: AppIntent {
  static let title: LocalizedStringResource = "Record video"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    FastAccessLaunchRequest.post("record-video")
    return .result()
  }
}

@available(iOS 18.0, *)
struct TakePhotoIntent: AppIntent {
  static let title: LocalizedStringResource = "Take photo"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    FastAccessLaunchRequest.post("record-photo")
    return .result()
  }
}
