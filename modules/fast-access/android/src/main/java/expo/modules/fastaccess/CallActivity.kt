package expo.modules.fastaccess

import android.app.Activity
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import org.json.JSONArray
import org.json.JSONObject

/**
 * A tap on an emergency number in a widget or tile: opens the phone's dialer
 * with the number, without opening the app. Invisible, gone at once. The app
 * can't report the call itself, so it's written down for the app to send the
 * next time it runs (FastAccessCallLog → the usual call event).
 */
class CallActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val number = intent.getStringExtra(EXTRA_NUMBER).orEmpty().filter { it.isDigit() || it == '+' }
    if (number.isNotEmpty()) {
      FastAccessCallLog.record(
        this,
        service = intent.getStringExtra(EXTRA_SERVICE) ?: "general",
        number = number,
        source = intent.getStringExtra(EXTRA_SOURCE) ?: FastAccessLinks.WIDGET,
      )
      try {
        startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$number")))
      } catch (_: ActivityNotFoundException) {
        // No dialer (e.g. a tablet): the app explains and shows the number.
        startActivity(FastAccessLinks.intent(this, FastAccessLinks.call("first", FastAccessLinks.WIDGET)))
      }
    }
    finish()
  }

  companion object {
    private const val EXTRA_NUMBER = "number"
    private const val EXTRA_SERVICE = "service"
    private const val EXTRA_SOURCE = "source"

    internal fun intent(context: Context, entry: FastAccessEntry, source: String): Intent =
      Intent(context, CallActivity::class.java)
        // Distinct data: one PendingIntent per number.
        .setData(Uri.parse("chameleonaiapp-call://${entry.id}/$source"))
        .putExtra(EXTRA_NUMBER, entry.number)
        .putExtra(EXTRA_SERVICE, entry.service)
        .putExtra(EXTRA_SOURCE, source)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)

    internal fun pending(context: Context, entry: FastAccessEntry, source: String): PendingIntent =
      PendingIntent.getActivity(
        context,
        "${entry.id}/$source".hashCode(),
        intent(context, entry, source),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
  }
}

/** Calls made outside the app, waiting to be reported by it. */
internal object FastAccessCallLog {
  private const val PREFS = "expo.modules.fastaccess.calls"
  private const val KEY = "pending"
  /** Enough for any real use; older ones are dropped. */
  private const val LIMIT = 20

  @Synchronized
  fun record(context: Context, service: String, number: String, source: String) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val calls = try {
      JSONArray(prefs.getString(KEY, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    calls.put(
      JSONObject()
        .put("service", service)
        .put("number", number)
        .put("source", source)
        .put("country", FastAccessData.load(context)?.country ?: JSONObject.NULL)
        .put("at", System.currentTimeMillis() / 1000.0),
    )
    while (calls.length() > LIMIT) calls.remove(0)
    prefs.edit().putString(KEY, calls.toString()).commit()
  }

  /** Read and cleared, as JSON. */
  @Synchronized
  fun consume(context: Context): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val calls = prefs.getString(KEY, null) ?: return "[]"
    prefs.edit().remove(KEY).apply()
    return calls
  }
}
