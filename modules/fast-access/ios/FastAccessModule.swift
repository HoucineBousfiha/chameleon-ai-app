import ExpoModulesCore
import WidgetKit

// Hands the widget extension (targets/widgets) what it shows, through the
// App Group both share, then asks iOS to redraw widgets and controls. Also
// passes on what a control asked the app to open
// (targets/widgets/_shared/FastAccessLaunchRequest.swift).
public class FastAccessModule: Module {
  // Same key in targets/widgets/SharedData.swift.
  static let dataKey = "fastAccess.data"
  // Same key and name in FastAccessLaunchRequest.swift.
  static let requestKey = "fastAccess.launchRequest"
  static let requestNotification = Notification.Name("FastAccessLaunchRequest")
  /// Older requests are stale (e.g. the app was closed before reading one).
  static let requestMaxAge: TimeInterval = 30

  private var observer: NSObjectProtocol?

  /// Reads and clears the pending request, so it's acted on once.
  static func takeRequest() -> String? {
    let defaults = UserDefaults.standard
    guard let request = defaults.dictionary(forKey: requestKey) else { return nil }
    defaults.removeObject(forKey: requestKey)
    guard
      let action = request["action"] as? String,
      let at = request["at"] as? TimeInterval,
      Date().timeIntervalSince1970 - at < requestMaxAge
    else { return nil }
    return action
  }

  public func definition() -> ModuleDefinition {
    Name("FastAccess")

    Events("onLaunchRequest")

    Function("setData") { (json: String) in
      guard
        let group = Bundle.main.object(forInfoDictionaryKey: "FastAccessAppGroup") as? String,
        let defaults = UserDefaults(suiteName: group)
      else { return }
      defaults.set(json, forKey: Self.dataKey)
      WidgetCenter.shared.reloadAllTimelines()
      if #available(iOS 18.0, *) {
        ControlCenter.shared.reloadAllControls()
      }
    }

    // Read on the first frame: a control that launched the app.
    Function("consumeLaunchRequest") { () -> String? in
      Self.takeRequest()
    }

    // A control used while the app is already running.
    OnStartObserving {
      self.observer = NotificationCenter.default.addObserver(
        forName: Self.requestNotification, object: nil, queue: .main
      ) { [weak self] _ in
        guard let action = Self.takeRequest() else { return }
        self?.sendEvent("onLaunchRequest", ["action": action])
      }
    }

    OnStopObserving {
      if let observer = self.observer {
        NotificationCenter.default.removeObserver(observer)
      }
      self.observer = nil
    }
  }
}
