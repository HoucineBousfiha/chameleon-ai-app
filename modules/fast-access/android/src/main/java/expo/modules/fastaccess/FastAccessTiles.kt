package expo.modules.fastaccess

import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

// Quick Settings tiles (swipe down from the top). Each opens a fast-access
// link; on a locked phone, Android asks to unlock first.

internal object FastAccessTiles {
  fun refresh(context: Context) {
    for (service in listOf(RecordTileService::class.java, CallTileService::class.java)) {
      try {
        TileService.requestListeningState(context, ComponentName(context, service))
      } catch (_: Exception) {
        // Not added to Quick Settings: nothing to refresh.
      }
    }
  }
}

abstract class FastAccessTileService : TileService() {
  /** What a tap opens, given what the app last shared. */
  internal abstract fun target(data: FastAccessData?): PendingIntent

  /** The same, as an Intent (Android 13 and older). */
  internal abstract fun targetIntent(data: FastAccessData?): Intent

  internal abstract fun label(data: FastAccessData?, labels: FastAccessLabels): String

  internal open fun subtitle(data: FastAccessData?): String? = null

  override fun onStartListening() {
    super.onStartListening()
    val tile = qsTile ?: return
    val data = FastAccessData.load(this)
    tile.label = label(data, data?.labels ?: FastAccessData.fallbackLabels(this))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tile.subtitle = subtitle(data)
    tile.state = Tile.STATE_INACTIVE
    tile.updateTile()
  }

  override fun onClick() {
    super.onClick()
    val data = FastAccessData.load(this)
    val open = Runnable {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startActivityAndCollapse(target(data))
      } else {
        @Suppress("DEPRECATION")
        startActivityAndCollapse(targetIntent(data))
      }
    }
    if (isLocked) unlockAndRun(open) else open.run()
  }
}

/** Opens the camera, ready to record a video. */
class RecordTileService : FastAccessTileService() {
  private val link: Uri get() = FastAccessLinks.record(photo = false, source = FastAccessLinks.TILE)

  override fun target(data: FastAccessData?) = FastAccessLinks.pending(this, link)

  override fun targetIntent(data: FastAccessData?) = FastAccessLinks.intent(this, link)

  override fun label(data: FastAccessData?, labels: FastAccessLabels) = labels.recordVideo
}

/**
 * Calls the first number of the person's list for their region: straight to
 * the dialer, or through the app until it has shared the numbers.
 */
class CallTileService : FastAccessTileService() {
  private val link: Uri get() = FastAccessLinks.call("first", FastAccessLinks.TILE)

  override fun target(data: FastAccessData?): PendingIntent {
    val first = data?.entries?.firstOrNull() ?: return FastAccessLinks.pending(this, link)
    return CallActivity.pending(this, first, FastAccessLinks.TILE)
  }

  override fun targetIntent(data: FastAccessData?): Intent {
    val first = data?.entries?.firstOrNull() ?: return FastAccessLinks.intent(this, link)
    return CallActivity.intent(this, first, FastAccessLinks.TILE)
  }

  override fun label(data: FastAccessData?, labels: FastAccessLabels) =
    labels.callFirst.ifEmpty { labels.emergencyShort }

  override fun subtitle(data: FastAccessData?) = data?.entries?.firstOrNull()?.title
}
