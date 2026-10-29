import Foundation
import SwiftUI
import WidgetKit

// What the app last shared (src/lib/fast-access/widget-data.ts, written by
// modules/fast-access): labels in the app's language and the person's
// emergency numbers for their region.

struct FastAccessEntry: Codable, Hashable, Identifiable {
  let id: String
  let title: String
  let number: String
  /// The service ("police"...), or "contact". Optional: older data lacks it.
  let service: String?
  /// SF Symbol for the service, or a person for a personal contact.
  let symbol: String
}

struct FastAccessLabels: Codable, Hashable {
  let record: String
  let recordVideo: String
  let takePhoto: String
  let emergency: String
  let emergencyShort: String
  let callFirst: String
}

struct FastAccessData: Codable, Hashable {
  let v: Int
  let rtl: Bool
  let labels: FastAccessLabels
  let flag: String
  let country: String?
  let entries: [FastAccessEntry]

  // Same key in modules/fast-access/ios/FastAccessModule.swift.
  private static let dataKey = "fastAccess.data"
  private static let version = 1

  static var groupDefaults: UserDefaults? {
    guard let group = Bundle.main.object(forInfoDictionaryKey: "FastAccessAppGroup") as? String
    else { return nil }
    return UserDefaults(suiteName: group)
  }

  /// Nil until the app has been opened once (or after an incompatible update).
  static func load() -> FastAccessData? {
    guard
      let json = groupDefaults?.string(forKey: dataKey),
      let decoded = try? JSONDecoder().decode(FastAccessData.self, from: Data(json.utf8)),
      decoded.v == version
    else { return nil }
    return decoded
  }

  /// Labels before the app has shared anything: the system language.
  static let fallbackLabels = FastAccessLabels(
    record: String(localized: "Record"),
    recordVideo: String(localized: "Record video"),
    takePhoto: String(localized: "Take photo"),
    emergency: String(localized: "Emergency numbers"),
    emergencyShort: String(localized: "Emergency"),
    callFirst: String(localized: "Emergency call")
  )
}

struct FastAccessTimelineEntry: TimelineEntry {
  let date: Date
  let data: FastAccessData?

  var labels: FastAccessLabels { data?.labels ?? FastAccessData.fallbackLabels }
  var entries: [FastAccessEntry] { data?.entries ?? [] }
  var direction: LayoutDirection { data?.rtl == true ? .rightToLeft : .leftToRight }
}

/// One entry, no schedule: the app reloads the widgets when its data changes.
struct FastAccessProvider: TimelineProvider {
  func placeholder(in context: Context) -> FastAccessTimelineEntry {
    FastAccessTimelineEntry(date: .now, data: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (FastAccessTimelineEntry) -> Void) {
    completion(FastAccessTimelineEntry(date: .now, data: FastAccessData.load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<FastAccessTimelineEntry>) -> Void) {
    let entry = FastAccessTimelineEntry(date: .now, data: FastAccessData.load())
    completion(Timeline(entries: [entry], policy: .never))
  }
}
