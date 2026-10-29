package expo.modules.fastaccess

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Hands the widgets and Quick Settings tiles what they show (labels in the
// app's language, the person's emergency numbers), then redraws them.
class FastAccessModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FastAccess")

    // iOS controls only: Android's tiles, widgets and quick actions open the
    // app with a link or a shortcut it reads itself.
    Events("onLaunchRequest")

    Function("consumeLaunchRequest") { null as String? }

    // Calls made from a widget or tile without the app, to be reported now.
    Function("consumePendingCalls") {
      val context = appContext.reactContext ?: return@Function "[]"
      FastAccessCallLog.consume(context)
    }

    Function("setData") { json: String ->
      val context = appContext.reactContext ?: return@Function
      FastAccessData.save(context, json)
      FastAccessWidgets.refresh(context)
      FastAccessTiles.refresh(context)
    }
  }
}
