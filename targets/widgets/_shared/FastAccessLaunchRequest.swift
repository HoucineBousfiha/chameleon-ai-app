import Foundation

// How a control (Control Center, Lock Screen button, Action button) tells
// the app what to open. The intent runs in the app's own process before its
// JavaScript has loaded, so a link would only arrive once Home is showing.
// Instead the request is left here, natively, where the app reads it on its
// very first frame (modules/fast-access: consumeLaunchRequest) and goes
// straight to the camera. While the app runs, the notification delivers it.
// Keys and names are repeated in modules/fast-access/ios/FastAccessModule.swift.
enum FastAccessLaunchRequest {
  static let key = "fastAccess.launchRequest"
  static let notification = Notification.Name("FastAccessLaunchRequest")

  /// `action` as the app's event catalog names it: record-video, record-photo, call.
  static func post(_ action: String) {
    UserDefaults.standard.set(
      ["action": action, "at": Date().timeIntervalSince1970],
      forKey: key
    )
    NotificationCenter.default.post(name: notification, object: nil)
  }
}
