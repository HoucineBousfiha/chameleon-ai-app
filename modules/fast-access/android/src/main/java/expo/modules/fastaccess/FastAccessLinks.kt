package expo.modules.fastaccess

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

// The links every fast-access entry point opens. Same format as
// src/lib/fast-access/links.ts, which tracks and routes them in the app.
internal object FastAccessLinks {
  private const val SCHEME = "chameleonaiapp"

  const val WIDGET = "widget"
  const val TILE = "tile"

  /** Opens the app without a fast-access action (e.g. to load the numbers). */
  val app: Uri = Uri.parse("$SCHEME://")

  fun record(photo: Boolean, source: String): Uri =
    Uri.Builder().scheme(SCHEME).authority("record")
      .appendQueryParameter("mode", if (photo) "photo" else "video")
      .appendQueryParameter("source", source)
      .build()

  /** `id` is an entry of the person's list, or "first" for the strip's first number. */
  fun call(id: String, source: String): Uri =
    Uri.Builder().scheme(SCHEME).authority("call")
      .appendQueryParameter("id", id)
      .appendQueryParameter("source", source)
      .build()

  fun intent(context: Context, uri: Uri): Intent =
    Intent(Intent.ACTION_VIEW, uri)
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  /** One PendingIntent per link: the request code keeps them apart. */
  fun pending(context: Context, uri: Uri): PendingIntent =
    PendingIntent.getActivity(
      context,
      uri.toString().hashCode(),
      intent(context, uri),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
