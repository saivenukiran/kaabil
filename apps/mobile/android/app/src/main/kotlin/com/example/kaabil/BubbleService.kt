package com.example.kaabil

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs

/**
 * The person's floating Kaabil button, over every app ("Display over other apps"). A small pair of
 * Kaabil's eyes; a tap opens a panel: SOS (the dialler on 112), call family (the dialler on their
 * number), talk to Kaabil (opens the app), and the next medicine. Drag it anywhere.
 * A foreground service keeps it alive, with a quiet notification that says it is on.
 */
class BubbleService : Service() {
    companion object {
        private var instance: BubbleService? = null
        val running get() = instance != null

        fun start(c: Context) {
            val i = Intent(c, BubbleService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(i) else c.startService(i)
        }

        fun stop(c: Context) = c.stopService(Intent(c, BubbleService::class.java))

        /** New snapshot from the app: redraw the panel. */
        fun refresh() = instance?.let { s -> Handler(Looper.getMainLooper()).post { s.fill() } }
    }

    private lateinit var wm: WindowManager
    private lateinit var root: LinearLayout
    private lateinit var panel: LinearLayout
    private lateinit var params: WindowManager.LayoutParams

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_STICKY

    override fun onCreate() {
        super.onCreate()
        goForeground()
        if (!HomeSurfaces.canOverlay(this)) return stopSelf()
        instance = this
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT,
        ).apply { gravity = Gravity.TOP or Gravity.START; x = dp(12); y = dp(220) }
        root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val eyes = Eyes(this)
        root.addView(eyes, LinearLayout.LayoutParams(dp(72), dp(72)))
        panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            setPadding(dp(12), dp(12), dp(12), dp(12))
            background = GradientDrawable().apply { setColor(Color.parseColor("#FFFDFB")); cornerRadius = dp(22).toFloat(); setStroke(dp(2), Color.parseColor("#8B7B8D")) }
        }
        root.addView(panel, LinearLayout.LayoutParams(dp(260), LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) })
        dragOrTap(eyes) { panel.visibility = if (panel.visibility == View.VISIBLE) View.GONE else View.VISIBLE; fill() }
        fill()
        wm.addView(root, params)
    }

    override fun onDestroy() {
        if (instance === this) {
            instance = null
            runCatching { wm.removeView(root) }
        }
        super.onDestroy()
    }

    private fun goForeground() {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(NotificationChannel("kaabil_bubble", "Floating Kaabil button", NotificationManager.IMPORTANCE_MIN))
            Notification.Builder(this, "kaabil_bubble")
        } else {
            @Suppress("DEPRECATION") Notification.Builder(this)
        }
        val n = b.setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Kaabil button is on")
            .setContentText("SOS and call family, over every app. Turn it off in Kaabil's settings.")
            .setContentIntent(HomeSurfaces.openApp(this, "dose"))
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(7, n)
    }

    /** The panel's rows, from the app's last snapshot. Every button is at least 64dp tall. */
    private fun fill() {
        if (!::panel.isInitialized) return
        panel.removeAllViews()
        fun button(text: String, sub: String, bg: String, fg: String, onTap: () -> Unit) {
            panel.addView(TextView(this).apply {
                this.text = if (sub.isEmpty()) text else "$text\n$sub"
                setTextColor(Color.parseColor(fg))
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
                gravity = Gravity.CENTER
                minHeight = dp(64)
                background = GradientDrawable().apply { setColor(Color.parseColor(bg)); cornerRadius = dp(18).toFloat(); if (bg == "#FFFDFB") setStroke(dp(2), Color.parseColor("#8B7B8D")) }
                setOnClickListener { onTap(); panel.visibility = View.GONE }
            }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(10) })
        }
        button("SOS · 112", "Opens the dialler", "#BF123D", "#FFFFFF") {
            startActivity(HomeSurfaces.dialIntent("tel:112"))
            // When the app is running it also alerts the family, as its own SOS button does.
            HomeSurfaces.channel?.invokeMethod("action", "sos")
        }
        val tel = HomeSurfaces.get(this, "callTel")
        if (tel.isNotEmpty()) button(HomeSurfaces.get(this, "callLabel"), "Opens the dialler", "#23334B", "#FFFFFF") { startActivity(HomeSurfaces.dialIntent(tel)) }
        button("Talk to Kaabil", "", "#FFFDFB", "#23334B") { startActivity(HomeSurfaces.openIntent(this, "dose")) }
        val next = HomeSurfaces.get(this, "nextTime")
        panel.addView(TextView(this).apply {
            text = if (next.isEmpty()) "No medicine left today" else "Next: ${HomeSurfaces.get(this@BubbleService, "nextMed")} at $next"
            setTextColor(Color.parseColor("#575366"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            gravity = Gravity.CENTER
        })
    }

    /** Drag to move; a touch that hardly moves is a tap. */
    @SuppressLint("ClickableViewAccessibility")
    private fun dragOrTap(v: View, onTap: () -> Unit) {
        val slop = ViewConfiguration.get(this).scaledTouchSlop
        var sx = 0f; var sy = 0f; var px = 0; var py = 0; var moved = false
        v.contentDescription = "Kaabil. Tap for SOS, call family and talk."
        v.setOnClickListener { onTap() } // for TalkBack and switch access
        v.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; px = params.x; py = params.y; moved = false; true }
                MotionEvent.ACTION_MOVE -> {
                    if (abs(e.rawX - sx) > slop || abs(e.rawY - sy) > slop) moved = true
                    if (moved) { params.x = px + (e.rawX - sx).toInt(); params.y = py + (e.rawY - sy).toInt(); wm.updateViewLayout(root, params) }
                    true
                }
                MotionEvent.ACTION_UP -> { if (!moved) onTap(); true }
                else -> false
            }
        }
    }

    /** Kaabil's eyes (the canvas Mascot), on a lavender disc. */
    private class Eyes(c: Context) : View(c) {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(cv: Canvas) {
            val w = width.toFloat(); val h = height.toFloat()
            p.style = Paint.Style.FILL
            p.color = Color.parseColor("#ECE3F1"); cv.drawCircle(w / 2, h / 2, w / 2, p)
            p.style = Paint.Style.STROKE; p.strokeWidth = w * .04f; p.color = Color.parseColor("#23334B"); cv.drawCircle(w / 2, h / 2, w / 2 - p.strokeWidth, p)
            p.style = Paint.Style.FILL
            for (cx in listOf(w * .33f, w * .67f)) {
                p.color = Color.parseColor("#FFFDFB"); cv.drawOval(cx - w * .15f, h * .3f, cx + w * .15f, h * .72f, p)
                p.color = Color.parseColor("#23334B"); cv.drawCircle(cx + w * .03f, h * .54f, w * .09f, p)
                p.color = Color.WHITE; cv.drawCircle(cx, h * .5f, w * .03f, p)
            }
        }
    }
}
