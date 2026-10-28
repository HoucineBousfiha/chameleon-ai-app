import SwiftUI
import WidgetKit

// Lock Screen (and StandBy) widgets. iOS draws them in one tint, so they use
// shapes and symbols, not colors. Opening the app needs the phone unlocked.

/// Record: opens the camera, ready to record a video.
struct RecordLockWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "record-lock", provider: FastAccessProvider()) { entry in
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "video.fill")
          .font(.system(size: 22, weight: .semibold))
          .widgetAccentable()
      }
      .accessibilityLabel(Text(verbatim: entry.labels.recordVideo))
      .widgetLabel(entry.labels.record)
      .widgetURL(FastAccessLink.record(from: .lockScreen))
      .containerBackground(.clear, for: .widget)
    }
    .configurationDisplayName("Record")
    .description("Open the camera, ready to record an incident.")
    .supportedFamilies([.accessoryCircular])
  }
}

/// Emergency call: the first number of the person's list for their region.
struct CallLockWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "call-lock", provider: FastAccessProvider()) { entry in
      CallLockView(entry: entry)
        .environment(\.layoutDirection, entry.direction)
        .widgetURL(FastAccessLink.call(from: .lockScreen))
        .containerBackground(.clear, for: .widget)
    }
    .configurationDisplayName("Emergency call")
    .description("Call your first emergency number.")
    .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

private struct CallLockView: View {
  let entry: FastAccessTimelineEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let first = entry.entries.first
    switch family {
    case .accessoryInline:
      Label {
        Text(verbatim: first == nil ? entry.labels.emergencyShort : entry.labels.callFirst)
      } icon: {
        Image(systemName: "phone.fill")
      }
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 2) {
        Label {
          Text(verbatim: entry.labels.emergencyShort)
        } icon: {
          Image(systemName: "phone.fill")
        }
        .font(.system(size: 13, weight: .semibold))
        .widgetAccentable()
        if let first {
          Text(verbatim: first.number)
            .font(.system(size: 24, weight: .bold, design: .rounded))
            .lineLimit(1)
          Text(verbatim: first.title)
            .font(.system(size: 12))
            .lineLimit(1)
        } else {
          Text("Open Chameleon AI once to show your emergency numbers here.")
            .font(.system(size: 12))
            .lineLimit(2)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
    default:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 1) {
          Image(systemName: "phone.fill")
            .font(.system(size: 14, weight: .semibold))
            .widgetAccentable()
          if let first {
            Text(verbatim: first.number)
              .font(.system(size: 15, weight: .bold, design: .rounded))
              .lineLimit(1)
              .minimumScaleFactor(0.5)
          }
        }
        .padding(4)
      }
      .accessibilityLabel(Text(verbatim: entry.labels.callFirst))
    }
  }
}
