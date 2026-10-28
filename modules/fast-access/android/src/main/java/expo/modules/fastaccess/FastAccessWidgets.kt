package expo.modules.fastaccess

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

// Home screen widgets. Every tap opens a fast-access link; colors follow
// the system's light/dark theme (values-night), text the app's language.

internal object FastAccessWidgets {
  fun refresh(context: Context) {
    RecordWidgetProvider.updateAll(context)
    EmergencyWidgetProvider.updateAll(context)
  }

  fun ids(context: Context, provider: Class<*>): IntArray =
    AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, provider))

  /** The app's language may be RTL while the phone's isn't (or the reverse). */
  fun applyDirection(views: RemoteViews, rootId: Int, data: FastAccessData?) {
    val direction = when (data?.rtl) {
      true -> View.LAYOUT_DIRECTION_RTL
      false -> View.LAYOUT_DIRECTION_LTR
      null -> View.LAYOUT_DIRECTION_LOCALE
    }
    views.setInt(rootId, "setLayoutDirection", direction)
  }
}

/** Record: open the camera, ready to record a video or take a photo. */
class RecordWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    render(context, manager, appWidgetIds)
  }

  companion object {
    fun updateAll(context: Context) {
      render(context, AppWidgetManager.getInstance(context), FastAccessWidgets.ids(context, RecordWidgetProvider::class.java))
    }

    private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
      if (ids.isEmpty()) return
      val data = FastAccessData.load(context)
      val labels = data?.labels ?: FastAccessData.fallbackLabels(context)
      val views = RemoteViews(context.packageName, R.layout.fast_access_record_widget)
      FastAccessWidgets.applyDirection(views, R.id.fast_access_record_root, data)
      views.setTextViewText(R.id.fast_access_record_title, labels.record)
      views.setTextViewText(R.id.fast_access_record_video_label, labels.recordVideo)
      views.setTextViewText(R.id.fast_access_record_photo_label, labels.takePhoto)
      views.setOnClickPendingIntent(
        R.id.fast_access_record_video,
        FastAccessLinks.pending(context, FastAccessLinks.record(photo = false, source = FastAccessLinks.WIDGET)),
      )
      views.setOnClickPendingIntent(
        R.id.fast_access_record_photo,
        FastAccessLinks.pending(context, FastAccessLinks.record(photo = true, source = FastAccessLinks.WIDGET)),
      )
      manager.updateAppWidget(ids, views)
    }
  }
}

/** The person's emergency numbers for their region: tap one to call it. */
class EmergencyWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    render(context, manager, appWidgetIds)
  }

  companion object {
    private val SLOTS = intArrayOf(
      R.id.fast_access_slot_0, R.id.fast_access_slot_1, R.id.fast_access_slot_2, R.id.fast_access_slot_3,
    )
    private val NUMBERS = intArrayOf(
      R.id.fast_access_number_0, R.id.fast_access_number_1, R.id.fast_access_number_2, R.id.fast_access_number_3,
    )
    private val TITLES = intArrayOf(
      R.id.fast_access_title_0, R.id.fast_access_title_1, R.id.fast_access_title_2, R.id.fast_access_title_3,
    )

    fun updateAll(context: Context) {
      render(context, AppWidgetManager.getInstance(context), FastAccessWidgets.ids(context, EmergencyWidgetProvider::class.java))
    }

    private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
      if (ids.isEmpty()) return
      val data = FastAccessData.load(context)
      val labels = data?.labels ?: FastAccessData.fallbackLabels(context)
      val entries = data?.entries.orEmpty()
      val views = RemoteViews(context.packageName, R.layout.fast_access_emergency_widget)
      FastAccessWidgets.applyDirection(views, R.id.fast_access_emergency_root, data)
      views.setTextViewText(R.id.fast_access_emergency_title, labels.emergency)
      views.setTextViewText(R.id.fast_access_emergency_flag, data?.flag.orEmpty())

      // Installed, never opened: nothing shared yet. A tap opens the app.
      val empty = entries.isEmpty()
      views.setViewVisibility(R.id.fast_access_emergency_empty, if (empty) View.VISIBLE else View.GONE)
      views.setViewVisibility(R.id.fast_access_emergency_slots, if (empty) View.GONE else View.VISIBLE)
      views.setOnClickPendingIntent(
        R.id.fast_access_emergency_root,
        FastAccessLinks.pending(context, FastAccessLinks.app),
      )

      SLOTS.forEachIndexed { i, slot ->
        val entry = entries.getOrNull(i)
        if (entry == null) {
          views.setViewVisibility(slot, View.GONE)
          return@forEachIndexed
        }
        views.setViewVisibility(slot, View.VISIBLE)
        views.setTextViewText(NUMBERS[i], entry.number)
        views.setTextViewText(TITLES[i], entry.title)
        views.setContentDescription(slot, "${entry.title}, ${entry.number}")
        // Straight to the dialer with the number, without the app.
        views.setOnClickPendingIntent(slot, CallActivity.pending(context, entry, FastAccessLinks.WIDGET))
      }
      manager.updateAppWidget(ids, views)
    }
  }
}
