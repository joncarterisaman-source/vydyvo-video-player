package ua.vydyvo.player

import android.content.ContentResolver
import android.content.res.AssetFileDescriptor
import android.content.res.AssetManager
import android.net.Uri
import android.provider.OpenableColumns
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight loopback-only HTTP/1.1 server serving packaged web assets from
 * AssetManager ("www/...") and registered external content:// / file:// URIs
 * ("/__content/<token>") with full HTTP 206 Partial Content support for smooth
 * video scrubbing and strict path traversal protection.
 *
 * Binds to deterministic preferred port 41733 (with SO_REUSEADDR) so WebView
 * keeps a stable origin and preserves localStorage across restarts, falling
 * back to an ephemeral port (0) only if 41733 is already occupied.
 */
class LocalMediaServer(
    private val assetManager: AssetManager,
    private val contentResolver: ContentResolver,
    private val assetRoot: String = "www",
    private val preferredPort: Int = PREFERRED_PORT
) {
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var executor: ExecutorService? = null
    private val running = AtomicBoolean(false)
    private val externalUris = ConcurrentHashMap<String, Uri>()

    val port: Int
        get() = serverSocket?.localPort ?: -1

    val baseUrl: String
        get() = "http://127.0.0.1:$port/"

    @Throws(IOException::class)
    fun start() {
        if (!running.compareAndSet(false, true)) return

        val loopback = InetAddress.getByName("127.0.0.1")
        val socket = bindServerSocket(loopback)
        serverSocket = socket

        val pool = Executors.newCachedThreadPool { runnable ->
            Thread(runnable, "VydyvoHttpWorker").apply { isDaemon = true }
        }
        executor = pool

        acceptThread = Thread({
            while (running.get() && !socket.isClosed) {
                try {
                    val client = socket.accept()
                    pool.execute { handleClient(client) }
                } catch (_: SocketException) {
                    // Normal when serverSocket is closed during stop()
                    break
                } catch (_: IOException) {
                    if (!running.get()) break
                }
            }
        }, "VydyvoLocalMediaServer-Accept").apply {
            isDaemon = true
            start()
        }
    }

    private fun bindServerSocket(loopback: InetAddress): ServerSocket {
        if (preferredPort > 0) {
            try {
                return ServerSocket().apply {
                    reuseAddress = true
                    bind(InetSocketAddress(loopback, preferredPort), 50)
                }
            } catch (_: IOException) {
                // Preferred port is busy; fall back to ephemeral port 0
            }
        }
        return ServerSocket().apply {
            reuseAddress = true
            bind(InetSocketAddress(loopback, 0), 50)
        }
    }

    fun registerExternalUri(uri: Uri): String {
        val token = UUID.randomUUID().toString().replace("-", "")
        externalUris[token] = uri
        return "$CONTENT_ROUTE_PREFIX$token"
    }

    fun stop() {
        if (!running.compareAndSet(true, false)) return
        try {
            serverSocket?.close()
        } catch (_: IOException) {
            // Ignore shutdown close errors
        }
        serverSocket = null
        executor?.shutdownNow()
        executor = null
        acceptThread = null
        externalUris.clear()
    }

    private fun handleClient(socket: Socket) {
        socket.use { client ->
            try {
                client.soTimeout = SOCKET_TIMEOUT_MS
                client.tcpNoDelay = true
                val input = BufferedInputStream(client.getInputStream(), 8192)
                val output = BufferedOutputStream(client.getOutputStream(), IO_BUFFER_SIZE)

                val requestLine = readLineCrlf(input) ?: return
                val parts = requestLine.trim().split(' ')
                if (parts.size < 2) {
                    sendTextError(output, 400, "Bad Request", "Malformed HTTP request")
                    return
                }

                val method = parts[0].uppercase(Locale.ROOT)
                val rawTarget = parts[1]

                val headers = HashMap<String, String>()
                var headerCount = 0
                while (headerCount < MAX_HEADERS) {
                    val line = readLineCrlf(input) ?: break
                    if (line.isEmpty()) break
                    val colon = line.indexOf(':')
                    if (colon > 0) {
                        val key = line.substring(0, colon).trim().lowercase(Locale.ROOT)
                        val value = line.substring(colon + 1).trim()
                        headers[key] = value
                    }
                    headerCount++
                }

                if (method != "GET" && method != "HEAD") {
                    sendTextError(output, 405, "Method Not Allowed", "Only GET and HEAD are supported")
                    return
                }

                val pathOnly = rawTarget.substringBefore('#').substringBefore('?')
                if (pathOnly.startsWith(CONTENT_ROUTE_PREFIX)) {
                    serveExternalContent(
                        rawPath = pathOnly,
                        rangeHeader = headers["range"],
                        headOnly = method == "HEAD",
                        output = output
                    )
                    return
                }

                val assetPath = resolveSafeAssetPath(rawTarget)
                if (assetPath == null) {
                    sendTextError(output, 403, "Forbidden", "Forbidden path")
                    return
                }

                serveAsset(
                    assetPath = assetPath,
                    rangeHeader = headers["range"],
                    headOnly = method == "HEAD",
                    output = output
                )
            } catch (_: IOException) {
                // Client closed connection early (normal during video seeking)
            }
        }
    }

    private fun serveExternalContent(
        rawPath: String,
        rangeHeader: String?,
        headOnly: Boolean,
        output: OutputStream
    ) {
        val token = rawPath.removePrefix(CONTENT_ROUTE_PREFIX)
        if (token.isEmpty() || !TOKEN_REGEX.matches(token)) {
            sendTextError(output, 403, "Forbidden", "Invalid content token")
            return
        }

        val uri = externalUris[token]
        if (uri == null) {
            sendTextError(output, 404, "Not Found", "External media not found")
            return
        }

        val mimeType = resolveExternalMimeType(uri)

        // Primary path: AssetFileDescriptor gives exact length and O(1) random access for Range 206
        val afd: AssetFileDescriptor? = try {
            contentResolver.openAssetFileDescriptor(uri, "r")
        } catch (_: FileNotFoundException) {
            null
        } catch (_: SecurityException) {
            sendTextError(output, 403, "Forbidden", "Read permission denied for URI")
            return
        } catch (_: Exception) {
            null
        }

        if (afd != null) {
            afd.use { descriptor ->
                val totalLength = resolveDescriptorLength(uri, descriptor)
                if (totalLength > 0L) {
                    val range = resolveByteRange(rangeHeader, totalLength)
                    if (range == ByteRange.Unsatisfiable) {
                        sendRangeNotSatisfiable(output, totalLength)
                        return
                    }
                    if (range is ByteRange.Partial) {
                        val contentLength = range.end - range.start + 1L
                        writeHeaders(
                            output = output,
                            statusCode = 206,
                            statusText = "Partial Content",
                            mimeType = mimeType,
                            contentLength = contentLength,
                            contentRange = "bytes ${range.start}-${range.end}/$totalLength"
                        )
                        output.flush()
                        if (!headOnly) {
                            streamFromDescriptorOrSkip(descriptor, range.start, contentLength, output)
                        }
                    } else {
                        writeHeaders(
                            output = output,
                            statusCode = 200,
                            statusText = "OK",
                            mimeType = mimeType,
                            contentLength = totalLength,
                            contentRange = null
                        )
                        output.flush()
                        if (!headOnly) {
                            streamFromDescriptorOrSkip(descriptor, 0L, totalLength, output)
                        }
                    }
                } else {
                    // Unknown length provider: stream without Content-Length
                    writeUnknownLengthHeaders(output, mimeType)
                    output.flush()
                    if (!headOnly) {
                        descriptor.createInputStream().use { stream ->
                            copyStream(stream, output, Long.MAX_VALUE)
                        }
                    }
                }
            }
            return
        }

        // Fallback path: ContentResolver.openInputStream(uri)
        val totalLength = queryContentSize(uri)
        val inputStream: InputStream = try {
            contentResolver.openInputStream(uri)
                ?: run {
                    sendTextError(output, 404, "Not Found", "Unable to open media stream")
                    return
                }
        } catch (_: FileNotFoundException) {
            sendTextError(output, 404, "Not Found", "Media file not found")
            return
        } catch (_: SecurityException) {
            sendTextError(output, 403, "Forbidden", "Read permission denied for URI")
            return
        }

        inputStream.use { stream ->
            if (totalLength > 0L) {
                val range = resolveByteRange(rangeHeader, totalLength)
                if (range == ByteRange.Unsatisfiable) {
                    sendRangeNotSatisfiable(output, totalLength)
                    return
                }
                if (range is ByteRange.Partial) {
                    val contentLength = range.end - range.start + 1L
                    writeHeaders(
                        output = output,
                        statusCode = 206,
                        statusText = "Partial Content",
                        mimeType = mimeType,
                        contentLength = contentLength,
                        contentRange = "bytes ${range.start}-${range.end}/$totalLength"
                    )
                    output.flush()
                    if (!headOnly) {
                        skipFully(stream, range.start)
                        copyStream(stream, output, contentLength)
                    }
                } else {
                    writeHeaders(
                        output = output,
                        statusCode = 200,
                        statusText = "OK",
                        mimeType = mimeType,
                        contentLength = totalLength,
                        contentRange = null
                    )
                    output.flush()
                    if (!headOnly) {
                        copyStream(stream, output, totalLength)
                    }
                }
            } else {
                writeUnknownLengthHeaders(output, mimeType)
                output.flush()
                if (!headOnly) {
                    copyStream(stream, output, Long.MAX_VALUE)
                }
            }
        }
    }

    private fun resolveDescriptorLength(uri: Uri, descriptor: AssetFileDescriptor): Long {
        if (descriptor.length >= 0L) {
            return descriptor.length
        }
        val declared = descriptor.declaredLength
        if (declared >= 0L) {
            return declared
        }
        val queried = queryContentSize(uri)
        if (queried > 0L) {
            return queried
        }
        return try {
            val channelSize = FileInputStream(descriptor.fileDescriptor).channel.size()
            val adjusted = channelSize - descriptor.startOffset
            if (adjusted > 0L) adjusted else -1L
        } catch (_: IOException) {
            -1L
        }
    }

    private fun queryContentSize(uri: Uri): Long {
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (idx >= 0 && cursor.moveToFirst() && !cursor.isNull(idx)) {
                    cursor.getLong(idx)
                } else {
                    -1L
                }
            } ?: -1L
        } catch (_: Exception) {
            -1L
        }
    }

    private fun resolveExternalMimeType(uri: Uri): String {
        val resolverType = try {
            contentResolver.getType(uri)
        } catch (_: Exception) {
            null
        }
        if (!resolverType.isNullOrBlank() && resolverType != "application/octet-stream") {
            return resolverType
        }

        val displayName = try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) cursor.getString(idx) else null
            }
        } catch (_: Exception) {
            null
        } ?: uri.lastPathSegment

        if (!displayName.isNullOrBlank()) {
            val guessed = resolveMimeType(displayName)
            if (guessed != "application/octet-stream") {
                return guessed
            }
        }
        return "video/mp4"
    }

    private fun serveAsset(
        assetPath: String,
        rangeHeader: String?,
        headOnly: Boolean,
        output: OutputStream
    ) {
        val mimeType = resolveMimeType(assetPath)

        // Fast O(1) random-access path for uncompressed assets (e.g. MP4, JPG, VTT, SRT)
        val afd: AssetFileDescriptor? = try {
            assetManager.openFd(assetPath)
        } catch (_: FileNotFoundException) {
            null
        }

        if (afd != null) {
            afd.use { descriptor ->
                val totalLength = descriptor.length
                val range = resolveByteRange(rangeHeader, totalLength)
                if (range == ByteRange.Unsatisfiable) {
                    sendRangeNotSatisfiable(output, totalLength)
                    return
                }

                if (range is ByteRange.Partial) {
                    val contentLength = range.end - range.start + 1L
                    writeHeaders(
                        output = output,
                        statusCode = 206,
                        statusText = "Partial Content",
                        mimeType = mimeType,
                        contentLength = contentLength,
                        contentRange = "bytes ${range.start}-${range.end}/$totalLength"
                    )
                    output.flush()
                    if (!headOnly) {
                        streamFromDescriptor(descriptor, range.start, contentLength, output)
                    }
                } else {
                    writeHeaders(
                        output = output,
                        statusCode = 200,
                        statusText = "OK",
                        mimeType = mimeType,
                        contentLength = totalLength,
                        contentRange = null
                    )
                    output.flush()
                    if (!headOnly) {
                        streamFromDescriptor(descriptor, 0L, totalLength, output)
                    }
                }
            }
            return
        }

        // Fallback for compressed assets inside APK (e.g. HTML, JS, CSS, SVG, JSON, webmanifest)
        val bytes: ByteArray = try {
            assetManager.open(assetPath).use { it.readBytes() }
        } catch (_: FileNotFoundException) {
            sendTextError(output, 404, "Not Found", "Asset not found")
            return
        }

        val totalLength = bytes.size.toLong()
        val range = resolveByteRange(rangeHeader, totalLength)
        if (range == ByteRange.Unsatisfiable) {
            sendRangeNotSatisfiable(output, totalLength)
            return
        }

        if (range is ByteRange.Partial) {
            val contentLength = range.end - range.start + 1L
            writeHeaders(
                output = output,
                statusCode = 206,
                statusText = "Partial Content",
                mimeType = mimeType,
                contentLength = contentLength,
                contentRange = "bytes ${range.start}-${range.end}/$totalLength"
            )
            if (!headOnly && contentLength > 0L) {
                output.write(bytes, range.start.toInt(), contentLength.toInt())
            }
            output.flush()
        } else {
            writeHeaders(
                output = output,
                statusCode = 200,
                statusText = "OK",
                mimeType = mimeType,
                contentLength = totalLength,
                contentRange = null
            )
            if (!headOnly && bytes.isNotEmpty()) {
                output.write(bytes)
            }
            output.flush()
        }
    }

    private fun streamFromDescriptorOrSkip(
        descriptor: AssetFileDescriptor,
        offset: Long,
        length: Long,
        output: OutputStream
    ) {
        if (length <= 0L) return
        try {
            streamFromDescriptor(descriptor, offset, length, output)
        } catch (_: IOException) {
            // Non-seekable pipe-backed ContentProvider fallback
            descriptor.createInputStream().use { stream ->
                skipFully(stream, offset)
                copyStream(stream, output, length)
            }
        }
    }

    private fun streamFromDescriptor(
        descriptor: AssetFileDescriptor,
        offset: Long,
        length: Long,
        output: OutputStream
    ) {
        if (length <= 0L) return
        val buffer = ByteArray(IO_BUFFER_SIZE)
        var remaining = length

        FileInputStream(descriptor.fileDescriptor).use { fis ->
            fis.channel.position(descriptor.startOffset + offset)
            while (remaining > 0L) {
                val toRead = minOf(buffer.size.toLong(), remaining).toInt()
                val read = fis.read(buffer, 0, toRead)
                if (read <= 0) break
                output.write(buffer, 0, read)
                remaining -= read
            }
            output.flush()
        }
    }

    private fun skipFully(input: InputStream, bytesToSkip: Long) {
        var remaining = bytesToSkip
        val discard = ByteArray(8192)
        while (remaining > 0L) {
            val skipped = input.skip(remaining)
            if (skipped > 0L) {
                remaining -= skipped
            } else {
                val read = input.read(discard, 0, minOf(discard.size.toLong(), remaining).toInt())
                if (read <= 0) break
                remaining -= read
            }
        }
    }

    private fun copyStream(input: InputStream, output: OutputStream, maxBytes: Long) {
        val buffer = ByteArray(IO_BUFFER_SIZE)
        var remaining = maxBytes
        while (remaining > 0L) {
            val toRead = minOf(buffer.size.toLong(), remaining).toInt()
            val read = input.read(buffer, 0, toRead)
            if (read <= 0) break
            output.write(buffer, 0, read)
            if (maxBytes != Long.MAX_VALUE) {
                remaining -= read
            }
        }
        output.flush()
    }

    private sealed class ByteRange {
        data object Full : ByteRange()
        data class Partial(val start: Long, val end: Long) : ByteRange()
        data object Unsatisfiable : ByteRange()
    }

    private fun resolveByteRange(rangeHeader: String?, totalLength: Long): ByteRange {
        if (rangeHeader.isNullOrBlank()) return ByteRange.Full
        if (totalLength <= 0L) return ByteRange.Unsatisfiable

        val trimmed = rangeHeader.trim()
        if (!trimmed.startsWith("bytes=", ignoreCase = true)) {
            return ByteRange.Unsatisfiable
        }

        val spec = trimmed.substring(6).trim()
        if (spec.isEmpty() || spec.contains(',')) {
            return ByteRange.Unsatisfiable
        }

        val dash = spec.indexOf('-')
        if (dash < 0) return ByteRange.Unsatisfiable

        val startPart = spec.substring(0, dash).trim()
        val endPart = spec.substring(dash + 1).trim()

        val start: Long
        val end: Long

        if (startPart.isEmpty()) {
            val suffix = endPart.toLongOrNull() ?: return ByteRange.Unsatisfiable
            if (suffix <= 0L) return ByteRange.Unsatisfiable
            start = maxOf(0L, totalLength - suffix)
            end = totalLength - 1L
        } else {
            start = startPart.toLongOrNull() ?: return ByteRange.Unsatisfiable
            if (start < 0L || start >= totalLength) return ByteRange.Unsatisfiable
            end = if (endPart.isEmpty()) {
                totalLength - 1L
            } else {
                val parsedEnd = endPart.toLongOrNull() ?: return ByteRange.Unsatisfiable
                minOf(parsedEnd, totalLength - 1L)
            }
        }

        if (start > end) return ByteRange.Unsatisfiable
        return ByteRange.Partial(start, end)
    }

    private fun resolveSafeAssetPath(rawTarget: String): String? {
        val pathOnly = rawTarget
            .substringBefore('#')
            .substringBefore('?')

        val decoded = percentDecodeUtf8(pathOnly) ?: return null
        if (decoded.indexOf('\u0000') >= 0 || decoded.indexOf('\\') >= 0) {
            return null
        }

        val stripped = decoded.trimStart('/')
        if (stripped.isEmpty()) {
            return "$assetRoot/index.html"
        }

        val rawSegments = stripped.split('/')
        val safeSegments = ArrayList<String>(rawSegments.size)
        for (segment in rawSegments) {
            if (segment.isEmpty()) continue
            if (segment == "." || segment == ".." || segment.contains("..")) {
                return null
            }
            safeSegments.add(segment)
        }

        if (safeSegments.isEmpty()) {
            return "$assetRoot/index.html"
        }

        val candidate = "$assetRoot/${safeSegments.joinToString("/")}"
        return if (candidate.startsWith("$assetRoot/")) candidate else null
    }

    private fun percentDecodeUtf8(input: String): String? {
        val out = ByteArrayOutputStream(input.length)
        var i = 0
        while (i < input.length) {
            val ch = input[i]
            if (ch == '%') {
                if (i + 2 >= input.length) return null
                val hi = Character.digit(input[i + 1], 16)
                val lo = Character.digit(input[i + 2], 16)
                if (hi < 0 || lo < 0) return null
                out.write((hi shl 4) or lo)
                i += 3
            } else {
                val utf8 = ch.toString().toByteArray(StandardCharsets.UTF_8)
                out.write(utf8)
                i++
            }
        }
        return String(out.toByteArray(), StandardCharsets.UTF_8)
    }

    private fun resolveMimeType(path: String): String {
        val lower = path.lowercase(Locale.ROOT)
        return when {
            lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html; charset=utf-8"
            lower.endsWith(".css") -> "text/css; charset=utf-8"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "text/javascript; charset=utf-8"
            lower.endsWith(".json") -> "application/json; charset=utf-8"
            lower.endsWith(".webmanifest") -> "application/manifest+json; charset=utf-8"
            lower.endsWith(".mp4") || lower.endsWith(".m4v") -> "video/mp4"
            lower.endsWith(".mov") || lower.endsWith(".qt") -> "video/quicktime"
            lower.endsWith(".mkv") || lower.endsWith(".mk3d") -> "video/x-matroska"
            lower.endsWith(".webm") -> "video/webm"
            lower.endsWith(".ogg") || lower.endsWith(".ogv") || lower.endsWith(".ogm") -> "video/ogg"
            lower.endsWith(".3gp") -> "video/3gpp"
            lower.endsWith(".3g2") -> "video/3gpp2"
            lower.endsWith(".avi") || lower.endsWith(".divx") || lower.endsWith(".xvid") -> "video/x-msvideo"
            lower.endsWith(".wmv") -> "video/x-ms-wmv"
            lower.endsWith(".asf") || lower.endsWith(".asx") -> "video/x-ms-asf"
            lower.endsWith(".vob") || lower.endsWith(".mpg") || lower.endsWith(".mpeg") || lower.endsWith(".m2v") || lower.endsWith(".mpe") || lower.endsWith(".mpv") -> "video/mpeg"
            lower.endsWith(".rm") -> "application/vnd.rn-realmedia"
            lower.endsWith(".rmvb") -> "application/vnd.rn-realmedia-vbr"
            lower.endsWith(".mxf") -> "application/mxf"
            lower.endsWith(".dv") -> "video/x-dv"
            lower.endsWith(".wtv") -> "video/x-ms-wtv"
            lower.endsWith(".dvr-ms") -> "video/x-ms-dvr"
            lower.endsWith(".amv") -> "video/x-amv"
            lower.endsWith(".m3u8") -> "application/vnd.apple.mpegurl"
            lower.endsWith(".mpd") -> "application/dash+xml"
            lower.endsWith(".m4s") -> "video/iso.segment"
            lower.endsWith(".flv") -> "video/x-flv"
            lower.endsWith(".f4v") -> "video/x-f4v"
            lower.endsWith(".ts") || lower.endsWith(".m2ts") || lower.endsWith(".mts") -> "video/mp2t"
            lower.endsWith(".m3u") -> "audio/x-mpegurl"
            lower.endsWith(".xspf") -> "application/xspf+xml"
            lower.endsWith(".pls") -> "audio/x-scpls"
            lower.endsWith(".wpl") -> "application/vnd.ms-wpl"
            lower.endsWith(".cue") -> "application/x-cue; charset=utf-8"
            lower.endsWith(".mp3") -> "audio/mpeg"
            lower.endsWith(".flac") -> "audio/flac"
            lower.endsWith(".wav") -> "audio/wav"
            lower.endsWith(".m4a") || lower.endsWith(".m4b") || lower.endsWith(".m4r") || lower.endsWith(".alac") -> "audio/mp4"
            lower.endsWith(".aac") -> "audio/aac"
            lower.endsWith(".opus") -> "audio/opus"
            lower.endsWith(".oga") || lower.endsWith(".spx") -> "audio/ogg"
            lower.endsWith(".wma") -> "audio/x-ms-wma"
            lower.endsWith(".aiff") || lower.endsWith(".aif") -> "audio/aiff"
            lower.endsWith(".ape") -> "audio/x-ape"
            lower.endsWith(".wv") -> "audio/wavpack"
            lower.endsWith(".ac3") -> "audio/ac3"
            lower.endsWith(".eac3") -> "audio/eac3"
            lower.endsWith(".dts") -> "audio/vnd.dts"
            lower.endsWith(".amr") -> "audio/amr"
            lower.endsWith(".awb") -> "audio/amr-wb"
            lower.endsWith(".caf") -> "audio/x-caf"
            lower.endsWith(".mka") -> "audio/x-matroska"
            lower.endsWith(".dsf") -> "audio/x-dsf"
            lower.endsWith(".dff") -> "audio/x-dff"
            lower.endsWith(".mpc") -> "audio/x-musepack"
            lower.endsWith(".tta") -> "audio/x-tta"
            lower.endsWith(".tak") -> "audio/x-tak"
            lower.endsWith(".vtt") -> "text/vtt; charset=utf-8"
            lower.endsWith(".ttml") || lower.endsWith(".dfxp") -> "application/ttml+xml; charset=utf-8"
            lower.endsWith(".smi") || lower.endsWith(".sami") -> "application/smil+xml; charset=utf-8"
            lower.endsWith(".rt") -> "text/vnd.rn-realtext; charset=utf-8"
            lower.endsWith(".srt") ||
                lower.endsWith(".ass") ||
                lower.endsWith(".ssa") ||
                lower.endsWith(".sbv") ||
                lower.endsWith(".lrc") ||
                lower.endsWith(".sub") ||
                lower.endsWith(".stl") ||
                lower.endsWith(".jss") ||
                lower.endsWith(".scc") ||
                lower.endsWith(".mpl") ||
                lower.endsWith(".txt") -> "text/plain; charset=utf-8"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".ico") -> "image/x-icon"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".woff2") -> "font/woff2"
            else -> "application/octet-stream"
        }
    }

    private fun writeHeaders(
        output: OutputStream,
        statusCode: Int,
        statusText: String,
        mimeType: String,
        contentLength: Long,
        contentRange: String?
    ) {
        val sb = StringBuilder(256)
        sb.append("HTTP/1.1 ").append(statusCode).append(' ').append(statusText).append("\r\n")
        sb.append("Content-Type: ").append(mimeType).append("\r\n")
        sb.append("Accept-Ranges: bytes\r\n")
        if (contentRange != null) {
            sb.append("Content-Range: ").append(contentRange).append("\r\n")
        }
        sb.append("Content-Length: ").append(contentLength).append("\r\n")
        sb.append("Cache-Control: no-cache\r\n")
        sb.append("X-Content-Type-Options: nosniff\r\n")
        sb.append("Connection: close\r\n")
        sb.append("\r\n")
        output.write(sb.toString().toByteArray(StandardCharsets.US_ASCII))
    }

    private fun writeUnknownLengthHeaders(output: OutputStream, mimeType: String) {
        val sb = StringBuilder(192)
        sb.append("HTTP/1.1 200 OK\r\n")
        sb.append("Content-Type: ").append(mimeType).append("\r\n")
        sb.append("Cache-Control: no-cache\r\n")
        sb.append("X-Content-Type-Options: nosniff\r\n")
        sb.append("Connection: close\r\n")
        sb.append("\r\n")
        output.write(sb.toString().toByteArray(StandardCharsets.US_ASCII))
    }

    private fun sendRangeNotSatisfiable(output: OutputStream, totalLength: Long) {
        val response = buildString {
            append("HTTP/1.1 416 Range Not Satisfiable\r\n")
            append("Content-Range: bytes */").append(totalLength).append("\r\n")
            append("Content-Length: 0\r\n")
            append("Connection: close\r\n")
            append("\r\n")
        }
        output.write(response.toByteArray(StandardCharsets.US_ASCII))
        output.flush()
    }

    private fun sendTextError(
        output: OutputStream,
        statusCode: Int,
        statusText: String,
        body: String
    ) {
        val bodyBytes = body.toByteArray(StandardCharsets.UTF_8)
        val headers = buildString {
            append("HTTP/1.1 ").append(statusCode).append(' ').append(statusText).append("\r\n")
            append("Content-Type: text/plain; charset=utf-8\r\n")
            append("Content-Length: ").append(bodyBytes.size).append("\r\n")
            append("Connection: close\r\n")
            append("\r\n")
        }
        output.write(headers.toByteArray(StandardCharsets.US_ASCII))
        output.write(bodyBytes)
        output.flush()
    }

    private fun readLineCrlf(input: InputStream): String? {
        val buf = ByteArrayOutputStream(128)
        var sawAny = false
        while (buf.size() < MAX_LINE_BYTES) {
            val b = input.read()
            if (b == -1) {
                return if (sawAny) String(buf.toByteArray(), StandardCharsets.ISO_8859_1) else null
            }
            sawAny = true
            if (b == '\n'.code) {
                break
            }
            if (b != '\r'.code) {
                buf.write(b)
            }
        }
        return String(buf.toByteArray(), StandardCharsets.ISO_8859_1)
    }

    companion object {
        const val PREFERRED_PORT = 41733
        private const val CONTENT_ROUTE_PREFIX = "/__content/"
        private val TOKEN_REGEX = Regex("^[a-fA-F0-9]{16,64}$")
        private const val IO_BUFFER_SIZE = 64 * 1024
        private const val SOCKET_TIMEOUT_MS = 15_000
        private const val MAX_HEADERS = 64
        private const val MAX_LINE_BYTES = 8192
    }
}
