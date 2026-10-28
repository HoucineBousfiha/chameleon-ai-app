package expo.modules.fastaccess

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Hands the widgets and Quick Settings tiles what they show (labels in the
// app's language, the person's emergency numbers), then redraws them.
class FastAccessModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FastAccess")

    Function("setData") { json: String ->
      val context = appContext.reactContext ?: return@Function
      FastAccessData.save(context, json)
      FastAccessWidgets.refresh(context)
      FastAccessTiles.refresh(context)
    }
  }
}
