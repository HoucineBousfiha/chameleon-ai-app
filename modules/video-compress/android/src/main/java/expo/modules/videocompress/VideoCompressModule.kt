package expo.modules.videocompress

import android.media.MediaMetadataRetriever
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

// Android records evidence at 720p already (expo-camera videoQuality), so
// nothing is re-encoded here: the app keeps the file as it is. Videos from
// the photo library are limited in size and length instead (see
// src/lib/incidents/import-media.ts).
class VideoCompressModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VideoCompress")

    AsyncFunction("ensureMax720p") { _: String, _: String ->
      mapOf("compressed" to false, "reason" to "not_needed")
    }

    // When a video from the photo library was recorded: the creation date
    // stored in the file (ISO 8601, UTC), or null when it has none.
    AsyncFunction("creationDate") { input: String ->
      val retriever = MediaMetadataRetriever()
      try {
        val uri = Uri.parse(input)
        if (uri.scheme == null || uri.scheme == "file") {
          retriever.setDataSource(uri.path ?: input)
        } else {
          val context = appContext.reactContext ?: throw IllegalStateException("No context")
          retriever.setDataSource(context, uri)
        }
        parseDate(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DATE))
      } catch (e: Exception) {
        null
      } finally {
        try {
          retriever.release()
        } catch (e: Exception) {
          // Nothing to keep.
        }
      }
    }
  }

  // METADATA_KEY_DATE looks like 20261030T142205.000Z (sometimes without
  // the milliseconds). Files with no date say 1904 or 1970: none.
  private fun parseDate(value: String?): String? {
    if (value.isNullOrBlank()) return null
    for (pattern in listOf("yyyyMMdd'T'HHmmss.SSS'Z'", "yyyyMMdd'T'HHmmss'Z'", "yyyyMMdd'T'HHmmss")) {
      val format = SimpleDateFormat(pattern, Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
        isLenient = false
      }
      val date = try { format.parse(value) } catch (e: Exception) { null } ?: continue
      if (date.time < MIN_VALID_MS) return null
      val out = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
      }
      return out.format(date)
    }
    return null
  }

  companion object {
    // 2000-01-01T00:00:00Z
    private const val MIN_VALID_MS = 946684800000L
  }
}
