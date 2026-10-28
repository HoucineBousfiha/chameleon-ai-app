import AppIntents
import SwiftUI
import WidgetKit

// Controls (iOS 18+): added from Control Center, as a Lock Screen button
// (instead of the flashlight or camera) or on the Action button. Each opens
// the app through an intent in _shared/FastAccessIntents.swift. Their label
// is in the app's language once the app has shared it.

@available(iOS 18.0, *)
struct RecordVideoControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.houcine-expo.chameleon-ai-app.control.record-video") {
      ControlWidgetButton(action: RecordVideoIntent()) {
        // The Chameleon AI symbol: this is the app's own record button.
        Label(
          (FastAccessData.load()?.labels ?? FastAccessData.fallbackLabels).recordVideo,
          image: "chameleon"
        )
      }
    }
    .displayName("Record video")
    .description("Open the camera, ready to record a video.")
  }
}

@available(iOS 18.0, *)
struct TakePhotoControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.houcine-expo.chameleon-ai-app.control.take-photo") {
      ControlWidgetButton(action: TakePhotoIntent()) {
        Label(
          (FastAccessData.load()?.labels ?? FastAccessData.fallbackLabels).takePhoto,
          systemImage: "camera.fill"
        )
      }
    }
    .displayName("Take photo")
    .description("Open the camera, ready to take a photo.")
  }
}

@available(iOS 18.0, *)
struct CallEmergencyControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.houcine-expo.chameleon-ai-app.control.call") {
      ControlWidgetButton(action: CallEmergencyIntent()) {
        let labels = FastAccessData.load()?.labels
        // "Call 19" once the app has shared the person's first number.
        Label(
          labels.map { $0.callFirst.isEmpty ? $0.emergencyShort : $0.callFirst }
            ?? FastAccessData.fallbackLabels.callFirst,
          systemImage: "phone.fill"
        )
      }
    }
    .displayName("Emergency call")
    .description("Call your first emergency number.")
  }
}
