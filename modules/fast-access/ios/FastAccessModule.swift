import ExpoModulesCore
import WidgetKit

// Hands the widget extension (targets/widgets) what it shows, through the
// App Group both share, then asks iOS to redraw widgets and controls.
public class FastAccessModule: Module {
  // Same key in targets/widgets/SharedData.swift.
  static let dataKey = "fastAccess.data"

  public func definition() -> ModuleDefinition {
    Name("FastAccess")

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
  }
}
