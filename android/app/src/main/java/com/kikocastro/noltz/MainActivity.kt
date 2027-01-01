package com.kikocastro.noltz

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.net.toUri
import org.json.JSONObject
import java.util.concurrent.Executors

// Finish the previous window's last checkpoint before a replacement reads the workspace.
private val fileQueue = Executors.newSingleThreadExecutor()
private val scanQueue = Executors.newSingleThreadExecutor()

class MainActivity : ComponentActivity() {
    private lateinit var page: WebView
    private val store by lazy { VaultStore(applicationContext) }
    private var ready = false
    private val pending = ArrayDeque<String>()
    private var picking: String? = null

    // A one-shot export neither changes the current folder nor retains its grant.
    private var exporting: Pair<String, JSONObject>? = null
    private val exportFolder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        val (id, args) = exporting ?: return@registerForActivityResult
        exporting = null
        if (uri == null) reply(id, true, JSONObject.NULL)
        else fileQueue.execute { dispatchStore(id, "export", args.put("uri", uri.toString())) }
    }

    private val picker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val id = picking ?: return@registerForActivityResult
        picking = null
        val data = result.data
        val uri = data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            reply(id, true, JSONObject.NULL)
        } else {
            event("scanning")
            fileQueue.execute {
                val modes = data.flags and
                    (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                try {
                    contentResolver.takePersistableUriPermission(uri, modes)
                    dispatchScan(id, "select", JSONObject().put("uri", uri.toString()))
                } catch (_: Exception) {
                    reply(id, false, "Could not keep access to the folder.")
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val frame = FrameLayout(this)
        frame.setOnApplyWindowInsetsListener { view, insets ->
            val mask = WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or
                WindowInsets.Type.ime()
            val room = insets.getInsets(mask)
            view.setPadding(room.left, room.top, room.right, room.bottom)
            WindowInsets.CONSUMED
        }
        page = createPage()
        frame.addView(page)
        setContentView(frame)
        onBackPressedDispatcher.addCallback(this) {
            if (ready) event("back") else finish()
        }
        if (savedInstanceState == null) incoming(intent)
        page.loadUrl(LocalPage.HOME)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createPage() = WebView(this).apply {
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        setBackgroundColor(getColor(R.color.surface))
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        isSaveEnabled = false
        settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        webViewClient = OfflineClient(assets)
        addJavascriptInterface(Bridge(), "Noltz")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        incoming(intent)
    }

    private fun incoming(intent: Intent) {
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        when (intent.action) {
            "com.kikocastro.noltz.NEW" -> event("new")
            Intent.ACTION_SEND -> {
                if (intent.type != "text/plain" && intent.type != "text/markdown") return
                val text = runCatching { intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() }.getOrNull()
                if (text.isNullOrEmpty()) {
                    Toast.makeText(this, R.string.invalid_share, Toast.LENGTH_SHORT).show()
                } else {
                    event("share", text)
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        page.onResume()
        if (ready) event("resume")
    }

    override fun onPause() {
        if (ready) event("pause")
        page.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        (page.parent as? FrameLayout)?.removeView(page)
        page.destroy()
        super.onDestroy()
    }

    private fun event(name: String, text: String? = null) {
        val script = LocalPage.event(name, text)
        if (ready) page.evaluateJavascript(script, null) else pending.addLast(script)
    }

    private fun reply(id: String, success: Boolean, value: Any) {
        val script = LocalPage.reply(id, success, value)
        runOnUiThread {
            if (!isDestroyed && !isFinishing) page.evaluateJavascript(script, null)
        }
    }

    private fun dispatchStore(id: String, op: String, args: JSONObject) =
        answer(id) { reply(id, true, store.request(op, args)) }

    // Queued after earlier writes, but a long listing must not hold up the next read.
    private fun dispatchScan(id: String, op: String, args: JSONObject) = answer(id) {
        val scan = store.prepare(op, args)
        scanQueue.execute { answer(id) { reply(id, true, scan()) } }
    }

    private fun answer(id: String, work: () -> Unit) {
        try {
            work()
        } catch (e: VaultError) {
            reply(id, false, e.message ?: "Could not access the note.")
        } catch (_: Exception) {
            reply(id, false, "Could not access the files.")
        }
    }

    private inner class Bridge {
        @JavascriptInterface
        fun request(id: String, op: String, argsJson: String) {
            val args = runCatching { JSONObject(argsJson) }.getOrNull()
                ?: return reply(id, false, "Invalid request.")
            when (op) {
                "list", "private" -> fileQueue.execute { dispatchScan(id, op, args) }
                "read", "save", "draft", "clearDraft", "delete", "rename", "deleteFolder", "restoreFolder" ->
                    fileQueue.execute { dispatchStore(id, op, args) }
                else -> runOnUiThread {
                    if (isDestroyed || isFinishing) return@runOnUiThread
                    try {
                        action(id, op, args)
                    } catch (_: Exception) {
                        if (op == "pick") picking = null
                        if (op == "export") exporting = null
                        reply(id, false, "Android could not open this item.")
                    }
                }
            }
        }
    }

    private fun action(id: String, op: String, args: JSONObject) {
        when (op) {
            "ready" -> {
                ready = true
                reply(id, true, JSONObject())
                while (pending.isNotEmpty()) page.evaluateJavascript(pending.removeFirst(), null)
                return
            }
            "exit" -> finish()
            "copy" -> getSystemService(ClipboardManager::class.java)
                .setPrimaryClip(ClipData.newPlainText("Noltz", args.getString("text")))
            "export" -> {
                if (exporting != null) return reply(id, false, "An export is already in progress.")
                exporting = id to args
                exportFolder.launch(null)
                return
            }
            "pick" -> {
                if (picking != null) return reply(id, false, "A folder picker is already open.")
                picking = id
                picker.launch(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                    addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                        Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                })
                return
            }
            "external" -> {
                val url = args.getString("url")
                if (!LocalPage.external(url)) return reply(id, false, "Invalid link.")
                startActivity(Intent(Intent.ACTION_VIEW, url.toUri()).addCategory(Intent.CATEGORY_BROWSABLE))
            }
            "share" -> {
                val text = args.getString("text")
                // Leave room for the rest of the Binder transaction and chooser metadata.
                if (text.length > 200_000) return reply(id, false, "This text is too long to share.")
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, text)
                    putExtra(Intent.EXTRA_SUBJECT, args.optString("title").take(512))
                }
                startActivity(Intent.createChooser(send, null))
            }
            else -> return reply(id, false, "Unknown command.")
        }
        reply(id, true, JSONObject())
    }
}
