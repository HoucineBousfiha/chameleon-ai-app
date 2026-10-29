package expo.modules.fastaccess

import android.content.Context
import org.json.JSONObject

// What the app last shared (src/lib/fast-access/widget-data.ts): labels in
// the app's language and the person's emergency numbers for their region.

internal data class FastAccessEntry(
  val id: String,
  val title: String,
  val number: String,
  /** The service ("police"...), or "contact". */
  val service: String,
)

internal data class FastAccessLabels(
  val record: String,
  val recordVideo: String,
  val takePhoto: String,
  val emergency: String,
  val emergencyShort: String,
  val callFirst: String,
)

internal class FastAccessData(
  val rtl: Boolean,
  val labels: FastAccessLabels,
  val flag: String,
  val country: String?,
  val entries: List<FastAccessEntry>,
) {
  companion object {
    private const val PREFS = "expo.modules.fastaccess"
    private const val KEY = "data"
    private const val VERSION = 1

    fun save(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
    }

    /** Null until the app has been opened once (or after an incompatible update). */
    fun load(context: Context): FastAccessData? {
      val json = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        ?: return null
      return try {
        val root = JSONObject(json)
        if (root.optInt("v") != VERSION) return null
        val labels = root.getJSONObject("labels")
        val entries = root.getJSONArray("entries")
        FastAccessData(
          rtl = root.optBoolean("rtl"),
          labels = FastAccessLabels(
            record = labels.getString("record"),
            recordVideo = labels.getString("recordVideo"),
            takePhoto = labels.getString("takePhoto"),
            emergency = labels.getString("emergency"),
            emergencyShort = labels.getString("emergencyShort"),
            callFirst = labels.getString("callFirst"),
          ),
          flag = root.optString("flag"),
          country = if (root.isNull("country")) null else root.optString("country"),
          entries = (0 until entries.length()).map { i ->
            val entry = entries.getJSONObject(i)
            FastAccessEntry(
              entry.getString("id"),
              entry.getString("title"),
              entry.getString("number"),
              entry.optString("service", "general"),
            )
          },
        )
      } catch (_: Exception) {
        null
      }
    }

    /** Before the app has shared anything: the system language. */
    fun fallbackLabels(context: Context) = FastAccessLabels(
      record = context.getString(R.string.fast_access_record),
      recordVideo = context.getString(R.string.fast_access_record_video),
      takePhoto = context.getString(R.string.fast_access_take_photo),
      emergency = context.getString(R.string.fast_access_emergency),
      emergencyShort = context.getString(R.string.fast_access_emergency_short),
      callFirst = context.getString(R.string.fast_access_emergency_call),
    )
  }
}
