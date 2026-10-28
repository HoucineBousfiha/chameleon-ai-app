import Foundation

// The links every fast-access entry point opens. Same format as
// src/lib/fast-access/links.ts, which tracks and routes them in the app.
// In _shared: the widget extension and the app (control intents) use it.
enum FastAccessLink {
  static let scheme = "chameleonaiapp"

  /// Where the person tapped, as the app's event catalog names it.
  enum Source: String {
    case widget
    case lockScreen = "lock-screen"
    case control
  }

  /// Opens the app without a fast-access action (e.g. to load the numbers).
  static let app = URL(string: "\(scheme)://")!

  static func record(photo: Bool = false, from source: Source) -> URL {
    make("record", [("mode", photo ? "photo" : "video"), ("source", source.rawValue)])
  }

  /// `id` is an entry of the person's list, or "first" for the strip's first number.
  static func call(_ id: String = "first", from source: Source) -> URL {
    make("call", [("id", id), ("source", source.rawValue)])
  }

  private static func make(_ host: String, _ query: [(String, String)]) -> URL {
    var components = URLComponents()
    components.scheme = scheme
    components.host = host
    components.queryItems = query.map { URLQueryItem(name: $0.0, value: $0.1) }
    return components.url ?? app
  }
}
