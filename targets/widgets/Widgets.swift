import SwiftUI
import WidgetKit

@main
struct ChameleonWidgets: WidgetBundle {
  var body: some Widget {
    RecordWidget()
    EmergencyWidget()
    RecordLockWidget()
    CallLockWidget()
    controls
  }

  // Control Center, Lock Screen buttons and the Action button: iOS 18+.
  @WidgetBundleBuilder
  var controls: some Widget {
    if #available(iOS 18.0, *) {
      RecordVideoControl()
      TakePhotoControl()
      CallEmergencyControl()
    }
  }
}
