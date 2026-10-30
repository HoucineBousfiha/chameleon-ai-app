package expo.modules.videocompress

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Android records evidence at 720p already (expo-camera videoQuality), so
// nothing is re-encoded here: the app keeps the file as it is.
class VideoCompressModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VideoCompress")

    AsyncFunction("ensureMax720p") { _: String, _: String ->
      mapOf("compressed" to false, "reason" to "not_needed")
    }
  }
}
