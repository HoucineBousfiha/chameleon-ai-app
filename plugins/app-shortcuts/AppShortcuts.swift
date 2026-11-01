import AppIntents
import Foundation

// Siri, Spotlight, the Shortcuts app and the Action button: "Record with
// Chameleon AI", "Take a photo with Chameleon AI". App Shortcuts must live
// in the app target (one provider per app), so this file is added to it
// alone by plugins/with-app-shortcuts.js, not to the widget extension.
// Like the controls, each one leaves its request natively for the app to
// read on its first frame (targets/widgets/_shared/FastAccessLaunchRequest),
// so the camera opens without Home first. Phrases and titles in English,
// French and Arabic (AppShortcuts.xcstrings); Darija devices use Arabic.

@available(iOS 16.0, *)
struct RecordVideoShortcutIntent: AppIntent {
  static let title = LocalizedStringResource("Record video", table: "AppShortcuts")
  static let description = IntentDescription(
    LocalizedStringResource(
      "Opens the camera in Chameleon AI, ready to record a video of an incident.",
      table: "AppShortcuts"
    )
  )
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    FastAccessLaunchRequest.post("record-video")
    return .result()
  }
}

@available(iOS 16.0, *)
struct TakePhotoShortcutIntent: AppIntent {
  static let title = LocalizedStringResource("Take photo", table: "AppShortcuts")
  static let description = IntentDescription(
    LocalizedStringResource(
      "Opens the camera in Chameleon AI, ready to take a photo of an incident.",
      table: "AppShortcuts"
    )
  )
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    FastAccessLaunchRequest.post("record-photo")
    return .result()
  }
}

@available(iOS 16.0, *)
struct ChameleonAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: RecordVideoShortcutIntent(),
      phrases: [
        "Record with \(.applicationName)",
        "Record a video with \(.applicationName)",
        "Start recording with \(.applicationName)",
      ],
      shortTitle: "Record video",
      systemImageName: "video.fill"
    )
    AppShortcut(
      intent: TakePhotoShortcutIntent(),
      phrases: [
        "Take a photo with \(.applicationName)",
        "Take a picture with \(.applicationName)",
      ],
      shortTitle: "Take photo",
      systemImageName: "camera.fill"
    )
  }
}
