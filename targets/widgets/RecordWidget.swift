import SwiftUI
import WidgetKit

// Home screen: open the camera, ready to record.
// Small: one tap target (iOS only allows widgetURL there) → video.
// Medium: video and photo side by side.
struct RecordWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "record", provider: FastAccessProvider()) { entry in
      RecordWidgetView(entry: entry)
        .environment(\.layoutDirection, entry.direction)
        .containerBackground(Color("surface"), for: .widget)
    }
    .configurationDisplayName("Record")
    .description("Open the camera, ready to record an incident.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

private struct RecordWidgetView: View {
  let entry: FastAccessTimelineEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    if family == .systemSmall {
      VStack(spacing: 12) {
        Spacer(minLength: 0)
        RecordGlyph(size: 64)
        Text(verbatim: entry.labels.recordVideo)
          .font(.system(size: 15, weight: .semibold))
          .foregroundStyle(Color("ink"))
          .multilineTextAlignment(.center)
          .lineLimit(2)
          .minimumScaleFactor(0.8)
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity)
      .widgetURL(FastAccessLink.record(from: .widget))
    } else {
      VStack(alignment: .leading, spacing: 10) {
        BrandHeader(title: entry.labels.record)

        HStack(spacing: 10) {
          Link(destination: FastAccessLink.record(from: .widget)) {
            RecordButton(symbol: "video.fill", title: entry.labels.recordVideo, filled: true)
          }
          Link(destination: FastAccessLink.record(photo: true, from: .widget)) {
            RecordButton(symbol: "camera.fill", title: entry.labels.takePhoto, filled: false)
          }
        }
      }
    }
  }
}

/// The record button: the Chameleon AI symbol in an electric circle, with a
/// red recording dot.
private struct RecordGlyph: View {
  let size: CGFloat

  var body: some View {
    ZStack {
      Circle().fill(Color("electric"))
      Image("chameleon")
        .font(.system(size: size * 0.46))
        .foregroundStyle(Color("onElectric"))
    }
    .frame(width: size, height: size)
    .overlay(alignment: .topTrailing) {
      Circle()
        .fill(Color("danger"))
        .frame(width: size * 0.26, height: size * 0.26)
        .overlay(Circle().stroke(Color("surface"), lineWidth: 2.5))
    }
    .widgetAccentable()
    .accessibilityHidden(true)
  }
}

/// Chameleon AI symbol + a title: says whose widget this is.
struct BrandHeader: View {
  let title: String
  var tint = Color("electric")

  var body: some View {
    HStack(spacing: 6) {
      Image("chameleon")
        .font(.system(size: 15))
        .foregroundStyle(Color("electric"))
        .widgetAccentable()
        .accessibilityHidden(true)
      Text(verbatim: title)
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(tint)
        .lineLimit(1)
    }
  }
}

private struct RecordButton: View {
  let symbol: String
  let title: String
  let filled: Bool

  var body: some View {
    VStack(spacing: 8) {
      Image(systemName: symbol)
        .font(.system(size: 26, weight: .semibold))
        .widgetAccentable()
      Text(verbatim: title)
        .font(.system(size: 14, weight: .semibold))
        .multilineTextAlignment(.center)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
    }
    .foregroundStyle(filled ? Color("onElectric") : Color("electric"))
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(
      RoundedRectangle(cornerRadius: 18, style: .continuous)
        .fill(filled ? Color("electric") : Color("tint"))
    )
  }
}
