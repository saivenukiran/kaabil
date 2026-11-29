package com.example.kaabil

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.Locale

/**
 * Kaabil's voice: the phone's own text-to-speech and speech recogniser, offered to Dart on the
 * "kaabil/voice" channel (lib/voice.dart). No audio is stored: the recogniser hands back text only.
 *   speak(text, locale) -> "ok" when said, "novoice" when this language has no voice installed
 *   listen(locale)      -> {status: ok|nomatch|permission|nolang|retry|error, text}
 *   stop()
 */
class MainActivity : FlutterActivity() {
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsInitDone = false
    private val waitingForTts = mutableListOf<() -> Unit>()
    private val speaking = mutableMapOf<String, MethodChannel.Result>()
    private var recognizer: SpeechRecognizer? = null
    private var next = 0

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "kaabil/voice").setMethodCallHandler { call, result ->
            val locale = Locale.forLanguageTag(call.argument<String>("locale") ?: "en-IN")
            when (call.method) {
                "speak" -> whenTtsReady { speak(call.argument<String>("text") ?: "", locale, result) }
                "listen" -> listen(locale, result)
                "stop" -> {
                    tts?.stop()
                    recognizer?.cancel()
                    finishSpeaking("stopped")
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            ttsInitDone = true
            waitingForTts.forEach { it() }
            waitingForTts.clear()
        }
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) {}
            override fun onDone(id: String) {
                runOnUiThread { speaking.remove(id)?.success("ok") }
            }
            @Deprecated("Deprecated in Java")
            override fun onError(id: String) {
                runOnUiThread { speaking.remove(id)?.success("novoice") }
            }
        })
    }

    private fun whenTtsReady(f: () -> Unit) {
        if (ttsInitDone) f() else waitingForTts.add(f)
    }

    private fun speak(text: String, locale: Locale, result: MethodChannel.Result) {
        val t = tts
        if (t == null || !ttsReady) return result.success("novoice")
        val lang = t.setLanguage(locale)
        if (lang == TextToSpeech.LANG_MISSING_DATA || lang == TextToSpeech.LANG_NOT_SUPPORTED) return result.success("novoice")
        t.setSpeechRate(0.85f) // a little slower than normal, for older listeners
        val id = "k${next++}"
        speaking[id] = result
        t.speak(text, TextToSpeech.QUEUE_FLUSH, null, id)
    }

    private fun finishSpeaking(word: String) {
        speaking.values.forEach { it.success(word) }
        speaking.clear()
    }

    private var pendingListen: Pair<Locale, MethodChannel.Result>? = null

    private fun listen(locale: Locale, result: MethodChannel.Result) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingListen = locale to result
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 7)
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) return result.success(mapOf("status" to "error", "text" to ""))
        // One recogniser for the whole app: destroying one while the next connects drops the service.
        val r = recognizer ?: SpeechRecognizer.createSpeechRecognizer(this).also { recognizer = it }
        r.cancel()
        var answered = false
        fun answer(status: String, text: String = "") {
            if (answered) return
            answered = true
            result.success(mapOf("status" to status, "text" to text))
        }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onResults(b: Bundle) {
                val text = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
                answer(if (text.isBlank()) "nomatch" else "ok", text)
            }
            override fun onError(error: Int) = answer(
                when (error) {
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "nomatch"
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission"
                    SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "nolang"
                    else -> "retry" // busy, network, client: worth another try
                },
            )
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onPartialResults(b: Bundle?) {}
            override fun onEvent(t: Int, b: Bundle?) {}
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale.toLanguageTag())
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        })
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, grants: IntArray) {
        super.onRequestPermissionsResult(code, permissions, grants)
        val (locale, result) = pendingListen ?: return
        pendingListen = null
        if (grants.firstOrNull() == PackageManager.PERMISSION_GRANTED) listen(locale, result)
        else result.success(mapOf("status" to "permission", "text" to ""))
    }

    override fun onDestroy() {
        tts?.shutdown()
        recognizer?.destroy()
        super.onDestroy()
    }
}
