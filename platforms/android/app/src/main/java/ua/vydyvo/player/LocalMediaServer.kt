package ua.vydyvo.player

import android.content.res.AssetFileDescriptor
import android.content.res.AssetManager
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight loopback-only HTTP/1.1 server serving packaged web assets from
 * AssetManager ("www/...") with full HTTP 206 Partial Content support for
 * smooth MP4 scrubbing and strict path traversal protection.
 */
class LocalMediaServer(
    private val assetManager: AssetManager,
    private val assetRoot: String = "www"
) {
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var executor: ExecutorService? = null
    private val running = AtomicBoolean(false)

    val port: Int
        get() = serverSocket?.localPort ?: -1

    val baseUrl: String
        get() = "http://127.0.0.1:$port/"

    @Throws(IOException::class)
    fun start() {
        if (!running.compareAndSet(false, true)) return

        val loopback = InetAddress.getByName("127.0.0.1")
        val socket = ServerSocket(0, 50, loopback)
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
        // Reject multi-range specs or malformed strings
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
            // Suffix byte range: bytes=-N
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
            lower.endsWith(".webm") -> "video/webm"
            lower.endsWith(".ogg") || lower.endsWith(".ogv") -> "video/ogg"
            lower.endsWith(".vtt") -> "text/vtt; charset=utf-8"
            lower.endsWith(".srt") -> "text/plain; charset=utf-8"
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
        private const val IO_BUFFER_SIZE = 64 * 1024
        private const val SOCKET_TIMEOUT_MS = 15_000
        private const val MAX_HEADERS = 64
        private const val MAX_LINE_BYTES = 8192
    }
}
