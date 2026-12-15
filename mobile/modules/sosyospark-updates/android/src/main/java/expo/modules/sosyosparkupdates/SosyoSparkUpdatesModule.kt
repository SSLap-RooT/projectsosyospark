package expo.modules.sosyosparkupdates

import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SosyoSparkUpdatesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SosyoSparkUpdates")

    Constant("versionCode") { installedCode(appContext.applicationContext) }

    AsyncFunction("check") { promise: Promise ->
      val context = appContext.applicationContext
      val prefs = context.getSharedPreferences("play_updates", Context.MODE_PRIVATE)
      // The installed build stays blocked even if the user leaves the test track
      // or restarts offline. A new installation must pass its own Play check.
      val installed = installedCode(context)
      fun locked() = prefs.getInt("blockedBuild", -1) == installed

      if (locked()) {
        promise.resolve("required")
      } else if (!online(context)) {
        promise.resolve("unverified")
      } else {
        AppUpdateManagerFactory.create(context).appUpdateInfo.addOnCompleteListener { task ->
          val availability = if (task.isSuccessful) task.result.updateAvailability() else null
          when (availability) {
            UpdateAvailability.UPDATE_AVAILABLE,
            UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS -> {
              prefs.edit().putInt("blockedBuild", installed).apply()
              promise.resolve("required")
            }
            UpdateAvailability.UPDATE_NOT_AVAILABLE ->
              promise.resolve(if (locked()) "required" else "current")
            else -> promise.resolve("unverified")
          }
        }
      }
    }

    AsyncFunction("openStore") {
      val context = appContext.applicationContext
      val page = Uri.parse("https://play.google.com/store/apps/details?id=" + context.packageName)
      context.startActivity(
        Intent(Intent.ACTION_VIEW, page)
          .setPackage("com.android.vending")
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
  }

  @Suppress("DEPRECATION")
  private fun installedCode(context: Context): Int =
    context.packageManager.getPackageInfo(context.packageName, 0).versionCode

  private fun online(context: Context): Boolean {
    val manager = context.getSystemService(ConnectivityManager::class.java) ?: return false
    val network = manager.activeNetwork ?: return false
    return manager.getNetworkCapabilities(network)
      ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
  }
}
