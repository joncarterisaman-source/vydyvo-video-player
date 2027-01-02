package ua.vydyvo.player

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PictureInPictureParams
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.util.Rational
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.IntentCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private lateinit var fullscreenContainer: FrameLayout
    private lateinit var mediaServer: LocalMediaServer

    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var previousOrientation: Int = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED

    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    @Volatile
    private var isVideoPlaying: Boolean = false

    @Volatile
    private var isPickingFile: Boolean = false

    @Volatile
    private var videoWidth: Int = 16

    @Volatile
    private var videoHeight: Int = 9

    private var isPageFinished: Boolean = false
    private val pendingExternalItems = ArrayList<Pair<String, String>>()

    private val filePickerLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            isPickingFile = false
            updateAutoPiPParams()

            val callback = filePathCallback
            filePathCallback = null
            if (callback == null) return@registerForActivityResult

            val uris = extractSelectedUris(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        configureSystemBars()

        mediaServer = LocalMediaServer(assets, contentResolver)
        mediaServer.start()

        val bgColor = Color.parseColor("#111315")

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(bgColor)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(bgColor)
            overScrollMode = View.OVER_SCROLL_NEVER
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        fullscreenContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        rootContainer.addView(webView)
        rootContainer.addView(fullscreenContainer)
        setContentView(rootContainer)

        // Android 15 edge-to-edge: pad around both system bars and display cutouts
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            windowInsets
        }

        configureWebView(webView)
        registerBackNavigation()

        // Queue any external video URI passed at cold start before page finishes loading
        handleIncomingIntent(intent)

        webView.loadUrl(mediaServer.baseUrl)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun configureWebView(view: WebView) {
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            allowContentAccess = true
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = false
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        }

        view.addJavascriptInterface(PlaybackBridge(), "VydyvoAndroid")

        view.webViewClient = object : WebViewClient() {
            private fun handleExternalNavigation(uri: Uri): Boolean {
                val host = uri.host ?: return false
                if (host == "127.0.0.1" || host == "localhost") {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: ActivityNotFoundException) {
                    false
                }
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                return handleExternalNavigation(uri)
            }

            @Suppress("DEPRECATION")
            @Deprecated("Required for Android 5.0-6.0 (API 21-23)")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                val uri = url?.let { Uri.parse(it) } ?: return false
                return handleExternalNavigation(uri)
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                isPageFinished = false
                view?.evaluateJavascript(NATIVE_FLAG_JS, null)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                isPageFinished = true
                view?.evaluateJavascript(NATIVE_FLAG_JS, null)
                view?.evaluateJavascript(PLAYBACK_OBSERVER_JS, null)
                flushPendingExternalItems()
            }
        }

        view.webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) {
                    callback?.onCustomViewHidden()
                    return
                }
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                enterFullscreen(view, callback)
            }

            override fun onHideCustomView() {
                exitFullscreen()
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val allowMultiple = fileChooserParams == null ||
                    fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                val mimeType = resolvePickerMimeType(fileChooserParams?.acceptTypes)

                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = mimeType
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                    addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION or
                            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    )
                }

                isPickingFile = true
                updateAutoPiPParams()

                return try {
                    filePickerLauncher.launch(intent)
                    true
                } catch (_: ActivityNotFoundException) {
                    isPickingFile = false
                    updateAutoPiPParams()
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = null
                    false
                }
            }
        }
    }

    private fun resolvePickerMimeType(acceptTypes: Array<String>?): String {
        if (acceptTypes.isNullOrEmpty()) return "*/*"

        val tokens = acceptTypes
            .flatMap { it.split(',') }
            .map { it.trim().lowercase(Locale.ROOT) }
            .filter { it.isNotEmpty() }

        if (tokens.isEmpty()) return "*/*"

        val wantsSubtitlesOrPlaylists = tokens.any { token ->
            token.contains("vtt") ||
                token.contains("srt") ||
                token.contains("ass") ||
                token.contains("ssa") ||
                token.contains("sbv") ||
                token.contains("ttml") ||
                token.contains("dfxp") ||
                token.contains("lrc") ||
                token.contains("sub") ||
                token.contains("smi") ||
                token.contains("sami") ||
                token.contains("stl") ||
                token == ".rt" ||
                token.contains("realtext") ||
                token.contains("jss") ||
                token.contains("scc") ||
                token.contains("mpl") ||
                token.contains("txt") ||
                token.contains("pls") ||
                token.contains("asx") ||
                token.contains("wpl") ||
                token.contains("cue") ||
                token.contains("m3u") ||
                token.contains("xspf") ||
                token.contains("subrip") ||
                token.startsWith("text/")
        }
        if (wantsSubtitlesOrPlaylists) {
            // Keep "*/*" so subtitles (.srt/.vtt/.smi/.stl/.rt/.jss/.scc/.txt) and playlists (.pls/.asx/.wpl/.cue) are never greyed out
            return "*/*"
        }

        val wantsVideoOnly = tokens.all { token ->
            token.startsWith("video/") ||
                token == ".mp4" ||
                token == ".m4v" ||
                token == ".webm" ||
                token == ".ogg" ||
                token == ".ogv" ||
                token == ".mov" ||
                token == ".mkv" ||
                token == ".3gp" ||
                token == ".avi"
        }
        return if (wantsVideoOnly) "video/*" else "*/*"
    }

    private fun handleIncomingIntent(incoming: Intent?) {
        if (incoming == null) return
        val action = incoming.action ?: return
        val uris = ArrayList<Uri>()

        when (action) {
            Intent.ACTION_VIEW -> {
                incoming.data?.let { uris.add(it) }
                collectClipDataUris(incoming, uris)
            }
            Intent.ACTION_SEND -> {
                IntentCompat.getParcelableExtra(incoming, Intent.EXTRA_STREAM, Uri::class.java)
                    ?.let { uris.add(it) }
                collectClipDataUris(incoming, uris)
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                IntentCompat.getParcelableArrayListExtra(
                    incoming,
                    Intent.EXTRA_STREAM,
                    Uri::class.java
                )?.let { uris.addAll(it) }
                collectClipDataUris(incoming, uris)
            }
            else -> return
        }

        if (uris.isEmpty()) return

        for (uri in uris) {
            val scheme = uri.scheme?.lowercase(Locale.ROOT)
            if (scheme != "content" && scheme != "file") continue

            try {
                contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            } catch (_: SecurityException) {
                // Non-persistable URI grants (e.g. Telegram/FileProvider) remain readable while activity lives
            }

            val title = resolveDisplayName(uri)
            val contentPath = mediaServer.registerExternalUri(uri)
            val streamUrl = mediaServer.baseUrl.trimEnd('/') + contentPath

            if (isPageFinished) {
                dispatchExternalToWebView(streamUrl, title)
            } else {
                pendingExternalItems.add(streamUrl to title)
            }
        }
    }

    private fun collectClipDataUris(intent: Intent, target: MutableList<Uri>) {
        val clip = intent.clipData ?: return
        for (i in 0 until clip.itemCount) {
            val uri = clip.getItemAt(i)?.uri ?: continue
            if (!target.contains(uri)) {
                target.add(uri)
            }
        }
    }

    private fun resolveDisplayName(uri: Uri): String {
        val queried = try {
            contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) cursor.getString(idx) else null
            }
        } catch (_: Exception) {
            null
        }
        if (!queried.isNullOrBlank()) return queried

        val fallback = uri.lastPathSegment?.substringAfterLast('/')
        return if (!fallback.isNullOrBlank()) fallback else "Відео"
    }

    private fun flushPendingExternalItems() {
        if (pendingExternalItems.isEmpty()) return
        val items = ArrayList(pendingExternalItems)
        pendingExternalItems.clear()
        for ((url, title) in items) {
            dispatchExternalToWebView(url, title)
        }
    }

    private fun dispatchExternalToWebView(url: String, title: String) {
        val quotedUrl = JSONObject.quote(url)
        val quotedTitle = JSONObject.quote(title)
        val js = """
            (function() {
              var url = $quotedUrl;
              var title = $quotedTitle;
              if (typeof window.__vydyvoOpenExternal === 'function') {
                window.__vydyvoOpenExternal(url, title);
              } else {
                (window.__vydyvoPendingExternal = window.__vydyvoPendingExternal || []).push({ url: url, title: title });
              }
            })();
        """.trimIndent()
        runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    private fun extractSelectedUris(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != Activity.RESULT_OK || data == null) return null

        val uris = ArrayList<Uri>()
        val clipData = data.clipData
        if (clipData != null && clipData.itemCount > 0) {
            for (i in 0 until clipData.itemCount) {
                clipData.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        } else {
            data.data?.let { uris.add(it) }
        }

        for (uri in uris) {
            try {
                contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            } catch (_: SecurityException) {
                // Ignore if provider does not support persistable permissions
            }
        }

        if (uris.isEmpty()) return null
        return uris.toTypedArray()
    }

    private fun enterFullscreen(view: View, callback: WebChromeClient.CustomViewCallback?) {
        customView = view
        customViewCallback = callback
        previousOrientation = requestedOrientation

        fullscreenContainer.removeAllViews()
        fullscreenContainer.addView(
            view,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        fullscreenContainer.visibility = View.VISIBLE
        webView.visibility = View.GONE

        setSystemBarsVisible(false)
        requestedOrientation = if (videoWidth > 0 && videoHeight > videoWidth) {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
        } else {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        }
    }

    private fun exitFullscreen() {
        val current = customView ?: return
        fullscreenContainer.removeView(current)
        fullscreenContainer.visibility = View.GONE
        webView.visibility = View.VISIBLE

        customView = null
        val callback = customViewCallback
        customViewCallback = null
        callback?.onCustomViewHidden()

        setSystemBarsVisible(true)
        requestedOrientation = previousOrientation
    }

    private fun configureSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
    }

    private fun setSystemBarsVisible(visible: Boolean) {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        if (visible) {
            controller.show(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun registerBackNavigation() {
        // Keep callback permanently enabled so returning from background on Android 12-15
        // never loses fullscreen/dialog/WebView Back handling.
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (customView != null) {
                        exitFullscreen()
                        return
                    }
                    webView.evaluateJavascript(CLOSE_OPEN_OVERLAY_JS) { result ->
                        if (result == "true") {
                            return@evaluateJavascript
                        }
                        if (webView.canGoBack()) {
                            webView.goBack()
                        } else {
                            finish()
                        }
                    }
                }
            }
        )
    }

    private fun buildPiPParams(autoEnter: Boolean): PictureInPictureParams? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
        val ratio = clampedPiPAspectRatio(videoWidth, videoHeight)
        val builder = PictureInPictureParams.Builder().setAspectRatio(ratio)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setAutoEnterEnabled(autoEnter)
        }
        return builder.build()
    }

    private fun clampedPiPAspectRatio(width: Int, height: Int): Rational {
        if (width <= 0 || height <= 0) return Rational(16, 9)
        val ratio = width.toDouble() / height.toDouble()
        return when {
            ratio < MIN_PIP_RATIO -> Rational(42, 100)
            ratio > MAX_PIP_RATIO -> Rational(238, 100)
            else -> Rational(width, height)
        }
    }

    private fun updateAutoPiPParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        if (!packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return
        val shouldAutoEnter = (isVideoPlaying || customView != null) && !isPickingFile
        val params = buildPiPParams(autoEnter = shouldAutoEnter) ?: return
        runOnUiThread {
            try {
                setPictureInPictureParams(params)
            } catch (_: IllegalStateException) {
                // Ignore if activity is not in a valid state for PiP params update
            }
        }
    }

    private fun triggerPictureInPicture(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        if (!packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return false
        val params = buildPiPParams(autoEnter = false) ?: return false
        return try {
            enterPictureInPictureMode(params)
        } catch (_: IllegalStateException) {
            false
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (isPickingFile) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE) &&
            (isVideoPlaying || customView != null)
        ) {
            triggerPictureInPicture()
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        val activeLiteral = if (isInPictureInPictureMode) "true" else "false"
        webView.evaluateJavascript(
            "document.documentElement.dataset.androidPip = '$activeLiteral';" +
                "window.dispatchEvent(new CustomEvent('vydyvo:android-pip', { detail: { active: $activeLiteral } }));",
            null
        )
        if (!isInPictureInPictureMode && customView != null) {
            setSystemBarsVisible(false)
        }
    }

    override fun onResume() {
        super.onResume()
        isPickingFile = false
        updateAutoPiPParams()
        webView.onResume()
    }

    override fun onPause() {
        val inPip = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInPictureInPictureMode
        if (!inPip) {
            webView.onPause()
        }
        super.onPause()
    }

    override fun onDestroy() {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        exitFullscreen()
        webView.apply {
            stopLoading()
            removeJavascriptInterface("VydyvoAndroid")
            destroy()
        }
        mediaServer.stop()
        super.onDestroy()
    }

    private fun savePngToGallery(base64Png: String, rawFilename: String): Boolean {
        val cleaned = base64Png.substringAfter("base64,", base64Png)
        val pngBytes = try {
            Base64.decode(cleaned, Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            return false
        }
        if (pngBytes.isEmpty()) return false

        val safeName = rawFilename
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
            .ifBlank { "vydyvo-snapshot.png" }
            .let { if (it.endsWith(".png", ignoreCase = true)) it else "$it.png" }

        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, safeName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(
                        MediaStore.Images.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/Vydyvo"
                    )
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                    values
                ) ?: return false

                contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(pngBytes)
                } ?: return false

                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                contentResolver.update(uri, values, null, null)
                true
            } else {
                val picturesDir = getExternalFilesDir(Environment.DIRECTORY_PICTURES) ?: filesDir
                val targetDir = File(picturesDir, "Vydyvo").apply { mkdirs() }
                FileOutputStream(File(targetDir, safeName)).use { out ->
                    out.write(pngBytes)
                }
                true
            }
        } catch (_: Exception) {
            false
        }
    }

    private inner class PlaybackBridge {
        @JavascriptInterface
        fun onPlaybackStateChanged(playing: Boolean) {
            isVideoPlaying = playing
            updateAutoPiPParams()
            runOnUiThread {
                if (playing) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun onVideoDimensionsChanged(width: Int, height: Int) {
            if (width > 0 && height > 0) {
                videoWidth = width
                videoHeight = height
                updateAutoPiPParams()
            }
        }

        @JavascriptInterface
        fun enterPiP(): Boolean {
            var entered = false
            runOnUiThread {
                entered = triggerPictureInPicture()
            }
            return entered || Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
        }

        @JavascriptInterface
        fun saveSnapshot(base64Png: String, filename: String): Boolean {
            return savePngToGallery(base64Png, filename)
        }

        @JavascriptInterface
        fun setLightStatusBar(light: Boolean) {
            runOnUiThread {
                val controller = WindowInsetsControllerCompat(window, window.decorView)
                controller.isAppearanceLightStatusBars = light
                controller.isAppearanceLightNavigationBars = light
            }
        }
    }

    companion object {
        private const val MIN_PIP_RATIO = 0.42
        private const val MAX_PIP_RATIO = 2.38

        private const val NATIVE_FLAG_JS = "window.__VYDYVO_NATIVE__ = 'android';"

        private const val CLOSE_OPEN_OVERLAY_JS = """
            (function() {
              var openDialog = document.querySelector('dialog[open]');
              if (openDialog) {
                if (typeof openDialog.close === 'function') {
                  openDialog.close();
                } else {
                  openDialog.removeAttribute('open');
                }
                return true;
              }
              try {
                var openPopover = document.querySelector('[popover]:popover-open');
                if (openPopover) {
                  if (typeof openPopover.hidePopover === 'function') {
                    openPopover.hidePopover();
                  }
                  return true;
                }
              } catch (e) {}
              return false;
            })();
        """

        private const val PLAYBACK_OBSERVER_JS = """
            (function() {
              function hookVideo(video) {
                if (!video || video.dataset.vydyvoAndroidHooked) return;
                video.dataset.vydyvoAndroidHooked = '1';
                var notifyState = function() {
                  if (window.VydyvoAndroid) {
                    window.VydyvoAndroid.onPlaybackStateChanged(!video.paused && !video.ended);
                  }
                };
                var notifyDims = function() {
                  if (window.VydyvoAndroid && video.videoWidth > 0 && video.videoHeight > 0 && window.VydyvoAndroid.onVideoDimensionsChanged) {
                    window.VydyvoAndroid.onVideoDimensionsChanged(video.videoWidth, video.videoHeight);
                  }
                };
                video.addEventListener('play', notifyState);
                video.addEventListener('playing', notifyState);
                video.addEventListener('pause', notifyState);
                video.addEventListener('ended', notifyState);
                video.addEventListener('loadedmetadata', notifyDims);
                video.addEventListener('resize', notifyDims);
                notifyState();
                notifyDims();
              }
              document.querySelectorAll('video').forEach(hookVideo);
              if (!window.__vydyvoVideoObserver) {
                window.__vydyvoVideoObserver = new MutationObserver(function() {
                  document.querySelectorAll('video').forEach(hookVideo);
                });
                window.__vydyvoVideoObserver.observe(document.documentElement, { childList: true, subtree: true });
              }
            })();
        """
    }
}
