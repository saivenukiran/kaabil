package com.example.kaabil

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.View
import android.widget.RemoteViews
import io.flutter.plugin.common.MethodChannel

/**
 * Kaabil outside the app (lib/home_surfaces.dart): two home-screen widgets and the person's floating
 * bubble (BubbleService). The app pushes one snapshot of plain strings on the "kaabil/home" channel;
 * the widgets and the bubble only show it, with the time it was taken. updatePeriodMillis is 0: the
 * system never polls. Taps open the app with an "kaabil_action" extra; SOS opens the dialler on 112
 * directly, so it works even when the app is not running.
 */
object HomeSurfaces {
    const val EXTRA = "kaabil_action"
    private const val PREFS = "kaabil_home"

    /** Set while the app is running, so the bubble can tell it about an SOS. */
    var channel: MethodChannel? = null

    fun get(c: Context, key: String): String = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(key, "") ?: ""

    fun save(c: Context, data: Map<*, *>) {
        val e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear()
        data.forEach { (k, v) -> e.putString(k.toString(), v?.toString() ?: "") }
        e.apply()
        for (cls in listOf(PersonWidget::class.java, FamilyWidget::class.java)) {
            val ids = AppWidgetManager.getInstance(c).getAppWidgetIds(ComponentName(c, cls))
            if (ids.isNotEmpty()) {
                c.sendBroadcast(Intent(c, cls).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
            }
        }
        BubbleService.refresh()
    }

    fun openIntent(c: Context, action: String): Intent =
        (c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent(c, MainActivity::class.java)).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(EXTRA, action)
        }

    /** Request codes differ per action, so their extras never overwrite each other. */
    fun openApp(c: Context, action: String): PendingIntent =
        PendingIntent.getActivity(c, action.hashCode(), openIntent(c, action), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** Only opens the dialler with the number filled in; the person presses call. Kaabil never claims a call was made. */
    fun dialIntent(tel: String): Intent = Intent(Intent.ACTION_DIAL, Uri.parse(tel)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun dial(c: Context, tel: String): PendingIntent =
        PendingIntent.getActivity(c, tel.hashCode(), dialIntent(tel), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    fun canOverlay(c: Context) = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && Settings.canDrawOverlays(c)

    fun asOf(c: Context): String = get(c, "asOf").let { if (it.isEmpty()) "Open Kaabil once to fill this in" else "As of $it · tap to open" }
}

/** The person's widget: the next medicine, and SOS. */
class PersonWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val next = HomeSurfaces.get(c, "nextTime")
        val v = RemoteViews(c.packageName, R.layout.widget_person).apply {
            setTextViewText(R.id.w_label, "NEXT MEDICINE · ${HomeSurfaces.get(c, "person").uppercase()}")
            setTextViewText(R.id.w_time, next.ifEmpty { "None left today" })
            setTextViewText(R.id.w_med, HomeSurfaces.get(c, "nextMed"))
            setViewVisibility(R.id.w_med, if (next.isEmpty()) View.GONE else View.VISIBLE)
            setTextViewText(R.id.w_asof, HomeSurfaces.asOf(c))
            setOnClickPendingIntent(R.id.w_root, HomeSurfaces.openApp(c, "dose"))
            setOnClickPendingIntent(R.id.w_sos, HomeSurfaces.dial(c, "tel:112"))
        }
        m.updateAppWidget(ids, v)
    }
}

/** The family's widget: today's doses and new alerts for the person they care for. */
class FamilyWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val v = RemoteViews(c.packageName, R.layout.widget_family).apply {
            setTextViewText(R.id.w_label, "TODAY · ${HomeSurfaces.get(c, "person").uppercase()}")
            setTextViewText(R.id.w_today, HomeSurfaces.get(c, "today").ifEmpty { "No doses yet" })
            setTextViewText(R.id.w_alerts, HomeSurfaces.get(c, "alerts"))
            setTextViewText(R.id.w_asof, HomeSurfaces.asOf(c))
            setOnClickPendingIntent(R.id.w_root, HomeSurfaces.openApp(c, "family"))
        }
        m.updateAppWidget(ids, v)
    }
}
