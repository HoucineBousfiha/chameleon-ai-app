import SwiftUI
import WidgetKit

// Home screen: the person's emergency numbers for where they are (the strip
// in the app). Tap a number to call it. iOS 18+: straight to the system
// "Call / Cancel" prompt, without opening the app (CallNumberIntent).
// iOS 17: through the app, which starts the call.
// Small: the first number. Medium: up to four.
struct EmergencyWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "emergency", provider: FastAccessProvider()) { entry in
      EmergencyWidgetView(entry: entry)
        .environment(\.layoutDirection, entry.direction)
        .containerBackground(Color("surface"), for: .widget)
    }
    .configurationDisplayName("Emergency numbers")
    .description("Call your emergency numbers in one tap.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

private struct EmergencyWidgetView: View {
  let entry: FastAccessTimelineEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      header
      if entry.entries.isEmpty {
        // Installed, never opened: nothing shared yet.
        Text("Open Chameleon AI once to show your emergency numbers here.")
          .font(.system(size: 13))
          .foregroundStyle(Color("muted"))
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else if family == .systemSmall, let first = entry.entries.first {
        CallButton(entry: first, large: true)
      } else {
        HStack(spacing: 8) {
          ForEach(entry.entries.prefix(4)) { number in
            CallButton(entry: number, large: false)
          }
        }
      }
    }
    .widgetURL(smallURL)
  }

  /// iOS 17 small widgets have a single tap target: the first number (or
  /// the app). iOS 18+ uses a button instead, which calls directly.
  private var smallURL: URL? {
    guard family == .systemSmall else { return nil }
    guard let first = entry.entries.first else { return FastAccessLink.app }
    if #available(iOS 18.0, *) { return nil }
    return FastAccessLink.call(first.id, from: .widget)
  }

  private var header: some View {
    HStack(spacing: 6) {
      BrandHeader(
        title: family == .systemSmall ? entry.labels.emergencyShort : entry.labels.emergency,
        tint: Color("danger")
      )
      Spacer(minLength: 0)
      if let flag = entry.data?.flag, !flag.isEmpty {
        Text(verbatim: flag)
          .font(.system(size: 13))
          .accessibilityHidden(true)
      }
    }
  }
}

/// One number: calls it directly (iOS 18+) or through the app (iOS 17).
private struct CallButton: View {
  let entry: FastAccessEntry
  let large: Bool
  @Environment(\.widgetFamily) private var family

  var body: some View {
    if #available(iOS 18.0, *) {
      Button(intent: CallNumberIntent(entry, from: .widget)) {
        NumberTile(entry: entry, large: large)
      }
      .buttonStyle(.plain)
    } else if family == .systemSmall {
      // Small widget: its widgetURL handles the tap.
      NumberTile(entry: entry, large: large)
    } else {
      Link(destination: FastAccessLink.call(entry.id, from: .widget)) {
        NumberTile(entry: entry, large: large)
      }
    }
  }
}

private struct NumberTile: View {
  let entry: FastAccessEntry
  let large: Bool

  var body: some View {
    VStack(spacing: large ? 6 : 4) {
      Image(systemName: entry.symbol)
        .font(.system(size: large ? 18 : 15, weight: .semibold))
        .foregroundStyle(Color("danger"))
        .widgetAccentable()
      Text(verbatim: entry.number)
        .font(.system(size: large ? 34 : 20, weight: .bold, design: .rounded))
        .foregroundStyle(Color("ink"))
        .lineLimit(1)
        .minimumScaleFactor(0.5)
      Text(verbatim: entry.title)
        .font(.system(size: large ? 13 : 11, weight: .medium))
        .foregroundStyle(Color("muted"))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
    .padding(.horizontal, 4)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(
      RoundedRectangle(cornerRadius: 16, style: .continuous)
        .fill(Color("danger").opacity(0.1))
    )
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "\(entry.title), \(entry.number)"))
    .accessibilityAddTraits(.isButton)
  }
}
