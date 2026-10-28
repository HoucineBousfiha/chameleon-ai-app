import AppIntents
import Foundation

// iOS 18+: calling straight from a widget or control. The intent runs in
// the widget extension and asks iOS to open tel:, which shows the system
// "Call / Cancel" prompt. The app doesn't open, so it can't report the call:
// it's written down here and the app sends it the next time it runs
// (modules/fast-access consumePendingCalls → the usual call event).
@available(iOS 18.0, *)
struct CallNumberIntent: AppIntent {
  static let title: LocalizedStringResource = "Emergency call"
  static let isDiscoverable = false

  @Parameter(title: "Number") var number: String
  @Parameter(title: "Service") var service: String
  @Parameter(title: "Source") var source: String

  init() {}

  /// No entry (the app hasn't shared its numbers yet): opens the app.
  init(_ entry: FastAccessEntry?, from source: FastAccessLink.Source) {
    number = entry?.number ?? ""
    service = entry?.service ?? "general"
    self.source = source.rawValue
  }

  func perform() async throws -> some IntentResult & OpensIntent {
    // Numbers come from the person's own list (digits, maybe a leading +).
    let digits = number.filter { $0.isNumber || $0 == "+" }
    guard !digits.isEmpty, let url = URL(string: "tel:\(digits)") else {
      let from = FastAccessLink.Source(rawValue: source) ?? .control
      return .result(opensIntent: OpenURLIntent(FastAccessLink.call(from: from)))
    }
    FastAccessCallLog.record(service: service, number: digits, source: source)
    return .result(opensIntent: OpenURLIntent(url))
  }
}

/// Calls made outside the app, waiting to be reported by it.
enum FastAccessCallLog {
  // Same key in modules/fast-access/ios/FastAccessModule.swift.
  static let key = "fastAccess.pendingCalls"
  /// Enough for any real use; older ones are dropped.
  static let limit = 20

  static func record(service: String, number: String, source: String) {
    guard let defaults = FastAccessData.groupDefaults else { return }
    let country = FastAccessData.load()?.country
    var calls = defaults.array(forKey: key) as? [[String: Any]] ?? []
    calls.append([
      "service": service,
      "number": number,
      "source": source,
      "country": country ?? NSNull(),
      "at": Date().timeIntervalSince1970,
    ])
    defaults.set(Array(calls.suffix(limit)), forKey: key)
  }
}
