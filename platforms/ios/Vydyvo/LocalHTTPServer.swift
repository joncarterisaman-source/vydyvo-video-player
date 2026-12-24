import Foundation
import Network

/// Локальний HTTP-сервер на базі `Network.NWListener` (`127.0.0.1`, ефемерний порт),
/// який віддає бандл `www/` із `Bundle.main` та відкриті користувачем відеофайли з «Файлів»
/// із повною підтримкою `HTTP 206 Partial Content` (`Range: bytes=...`) для апаратного
/// декодування H.264 MP4 на iPhone 11 та iPad.
final class LocalHTTPServer: ObservableObject {
    @Published private(set) var baseURL: URL?
    @Published private(set) var startupError: String?

    private let queue = DispatchQueue(label: "ua.vydyvo.ios.local-http-server", qos: .userInitiated)
    private var listener: NWListener?
    private var webRootURL: URL?
    private var externalFiles: [String: URL] = [:]
    private let externalFilesLock = NSLock()
    private let chunkSize = 256 * 1024 // 256 КБ — стабільне споживання RAM на iPhone 11

    private static let mimeTypes: [String: String] = [
        "html": "text/html; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "js": "text/javascript; charset=utf-8",
        "mjs": "text/javascript; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "webmanifest": "application/manifest+json; charset=utf-8",
        "mp4": "video/mp4",
        "m4v": "video/mp4",
        "mov": "video/quicktime",
        "mkv": "video/x-matroska",
        "webm": "video/webm",
        "ogg": "video/ogg",
        "ogv": "video/ogg",
        "vtt": "text/vtt; charset=utf-8",
        "srt": "text/plain; charset=utf-8",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "png": "image/png",
        "svg": "image/svg+xml",
        "ico": "image/x-icon",
    ]

    deinit {
        stop()
    }

    func start() {
        if listener != nil { return }

        guard let root = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true),
              FileManager.default.fileExists(atPath: root.appendingPathComponent("index.html").path)
        else {
            DispatchQueue.main.async {
                self.startupError = "У бандлі додатку відсутні веб-ресурси www/index.html."
            }
            return
        }

        webRootURL = root.standardizedFileURL

        do {
            let parameters = NWParameters.tcp
            parameters.allowLocalEndpointReuse = true
            parameters.requiredLocalEndpoint = NWEndpoint.hostPort(
                host: NWEndpoint.Host.ipv4(.loopback),
                port: .any
            )

            let nwListener = try NWListener(using: parameters)
            listener = nwListener

            nwListener.stateUpdateHandler = { [weak self] state in
                guard let self else { return }
                switch state {
                case .ready:
                    if let port = nwListener.port?.rawValue {
                        let url = URL(string: "http://127.0.0.1:\(port)/")
                        DispatchQueue.main.async {
                            self.baseURL = url
                            self.startupError = nil
                        }
                    }
                case .failed(let error):
                    DispatchQueue.main.async {
                        self.startupError = "Помилка локального сервера: \(error.localizedDescription)"
                    }
                default:
                    break
                }
            }

            nwListener.newConnectionHandler = { [weak self] connection in
                self?.handleConnection(connection)
            }

            nwListener.start(queue: queue)
        } catch {
            DispatchQueue.main.async {
                self.startupError = "Не вдалося ініціалізувати NWListener: \(error.localizedDescription)"
            }
        }
    }

    func stop() {
        listener?.cancel()
        listener = nil

        externalFilesLock.lock()
        let urls = Array(externalFiles.values)
        externalFiles.removeAll()
        externalFilesLock.unlock()

        for url in urls {
            url.stopAccessingSecurityScopedResource()
        }
    }

    func registerExternalFile(_ fileURL: URL) -> (streamURL: URL, title: String)? {
        guard let baseURL else { return nil }
        _ = fileURL.startAccessingSecurityScopedResource()

        let token = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        externalFilesLock.lock()
        externalFiles[token] = fileURL
        externalFilesLock.unlock()

        let fileName = fileURL.lastPathComponent
        let encodedName = fileName.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "video.mp4"
        guard let streamURL = URL(string: "__external/\(token)/\(encodedName)", relativeTo: baseURL)?.absoluteURL else {
            return nil
        }

        let rawTitle = fileURL.deletingPathExtension().lastPathComponent
            .replacingOccurrences(of: "_", with: " ")
            .replacingOccurrences(of: "-", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let title = rawTitle.isEmpty ? fileName : rawTitle

        return (streamURL, title)
    }

    // MARK: - Connection & HTTP Parsing

    private func handleConnection(_ connection: NWConnection) {
        connection.start(queue: queue)
        receiveRequestHeaders(on: connection, buffer: Data())
    }

    private func receiveRequestHeaders(on connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16 * 1024) { [weak self] data, _, isComplete, error in
            guard let self else {
                connection.cancel()
                return
            }

            if error != nil {
                connection.cancel()
                return
            }

            var accumulated = buffer
            if let data {
                accumulated.append(data)
            }

            let headerDelimiter = Data([0x0D, 0x0A, 0x0D, 0x0A]) // \r\n\r\n
            if let range = accumulated.range(of: headerDelimiter) {
                let headerData = accumulated.subdata(in: 0..<range.lowerBound)
                self.processHTTPRequest(headerData: headerData, connection: connection)
                return
            }

            if accumulated.count > 64 * 1024 {
                self.sendError(status: 431, reason: "Request Header Fields Too Large", connection: connection)
                return
            }

            if isComplete {
                connection.cancel()
                return
            }

            self.receiveRequestHeaders(on: connection, buffer: accumulated)
        }
    }

    private func processHTTPRequest(headerData: Data, connection: NWConnection) {
        guard let rawHeader = String(data: headerData, encoding: .utf8) ?? String(data: headerData, encoding: .isoLatin1) else {
            sendError(status: 400, reason: "Bad Request", connection: connection)
            return
        }

        let lines = rawHeader.components(separatedBy: "\r\n")
        guard let requestLine = lines.first else {
            sendError(status: 400, reason: "Bad Request", connection: connection)
            return
        }

        let parts = requestLine.split(separator: " ")
        guard parts.count >= 2 else {
            sendError(status: 400, reason: "Bad Request", connection: connection)
            return
        }

        let method = String(parts[0]).uppercased()
        guard method == "GET" || method == "HEAD" else {
            sendError(status: 405, reason: "Method Not Allowed", extraHeaders: ["Allow": "GET, HEAD"], connection: connection)
            return
        }

        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            guard let sepIndex = line.firstIndex(of: ":") else { continue }
            let key = line[..<sepIndex].trimmingCharacters(in: .whitespaces).lowercased()
            let value = line[line.index(after: sepIndex)...].trimmingCharacters(in: .whitespaces)
            headers[key] = value
        }

        let rawTarget = String(parts[1])
        let pathOnly = rawTarget.split(separator: "?", maxSplits: 1).first.map(String.init) ?? "/"
        guard let decodedPath = pathOnly.removingPercentEncoding else {
            sendError(status: 400, reason: "Bad Request", connection: connection)
            return
        }

        guard let fileURL = resolveFileURL(for: decodedPath) else {
            sendError(status: 404, reason: "Not Found", connection: connection)
            return
        }

        serveFile(
            fileURL: fileURL,
            method: method,
            rangeHeader: headers["range"],
            connection: connection
        )
    }

    private func resolveFileURL(for requestPath: String) -> URL? {
        if requestPath.hasPrefix("/__external/") {
            let trimmed = String(requestPath.dropFirst("/__external/".count))
            let segments = trimmed.split(separator: "/", maxSplits: 1)
            guard let token = segments.first.map(String.init) else { return nil }
            externalFilesLock.lock()
            let url = externalFiles[token]
            externalFilesLock.unlock()
            return url
        }

        guard let webRootURL else { return nil }

        let relativePath: String
        if requestPath == "/" || requestPath.isEmpty {
            relativePath = "index.html"
        } else {
            relativePath = requestPath.hasPrefix("/") ? String(requestPath.dropFirst()) : requestPath
        }

        let candidate = webRootURL.appendingPathComponent(relativePath).standardizedFileURL
        let rootPath = webRootURL.path.hasSuffix("/") ? webRootURL.path : webRootURL.path + "/"
        guard candidate.path.hasPrefix(rootPath) else {
            return nil
        }

        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: candidate.path, isDirectory: &isDir) else {
            return nil
        }

        if isDir.boolValue {
            let indexCandidate = candidate.appendingPathComponent("index.html")
            return FileManager.default.fileExists(atPath: indexCandidate.path) ? indexCandidate : nil
        }

        return candidate
    }

    // MARK: - File Serving with HTTP 206 Partial Content

    private func serveFile(fileURL: URL, method: String, rangeHeader: String?, connection: NWConnection) {
        let fileSize: UInt64
        do {
            let attrs = try FileManager.default.attributesOfItem(atPath: fileURL.path)
            guard let sizeNumber = attrs[.size] as? NSNumber else {
                sendError(status: 500, reason: "Internal Server Error", connection: connection)
                return
            }
            fileSize = sizeNumber.uint64Value
        } catch {
            sendError(status: 404, reason: "Not Found", connection: connection)
            return
        }

        let ext = fileURL.pathExtension.lowercased()
        let contentType = Self.mimeTypes[ext] ?? "application/octet-stream"

        var start: UInt64 = 0
        var end: UInt64 = fileSize > 0 ? fileSize - 1 : 0
        var statusCode = 200
        var reasonPhrase = "OK"

        if let rangeHeader, !rangeHeader.isEmpty {
            guard let parsed = parseByteRange(rangeHeader, fileSize: fileSize) else {
                sendError(
                    status: 416,
                    reason: "Range Not Satisfiable",
                    extraHeaders: ["Content-Range": "bytes */\(fileSize)"],
                    connection: connection
                )
                return
            }
            start = parsed.start
            end = parsed.end
            statusCode = 206
            reasonPhrase = "Partial Content"
        }

        let contentLength: UInt64 = fileSize == 0 ? 0 : (end - start + 1)

        var headerLines = [
            "HTTP/1.1 \(statusCode) \(reasonPhrase)",
            "Content-Type: \(contentType)",
            "Accept-Ranges: bytes",
            "Content-Length: \(contentLength)",
            "Cache-Control: no-cache",
            "X-Content-Type-Options: nosniff",
            "Connection: close",
        ]
        if statusCode == 206 {
            headerLines.append("Content-Range: bytes \(start)-\(end)/\(fileSize)")
        }

        let headerBlock = headerLines.joined(separator: "\r\n") + "\r\n\r\n"
        guard let headerData = headerBlock.data(using: .utf8) else {
            connection.cancel()
            return
        }

        if method == "HEAD" || contentLength == 0 {
            connection.send(content: headerData, completion: .contentProcessed { _ in
                connection.cancel()
            })
            return
        }

        let handle: FileHandle
        do {
            handle = try FileHandle(forReadingFrom: fileURL)
            try handle.seek(toOffset: start)
        } catch {
            sendError(status: 500, reason: "Internal Server Error", connection: connection)
            return
        }

        connection.send(content: headerData, completion: .contentProcessed { [weak self] sendError in
            guard let self, sendError == nil else {
                try? handle.close()
                connection.cancel()
                return
            }
            self.streamNextChunk(handle: handle, remaining: contentLength, connection: connection)
        })
    }

    private func streamNextChunk(handle: FileHandle, remaining: UInt64, connection: NWConnection) {
        if remaining == 0 {
            try? handle.close()
            connection.cancel()
            return
        }

        let toRead = Int(min(UInt64(chunkSize), remaining))
        let chunk: Data?
        do {
            chunk = try handle.read(upToCount: toRead)
        } catch {
            try? handle.close()
            connection.cancel()
            return
        }

        guard let data = chunk, !data.isEmpty else {
            try? handle.close()
            connection.cancel()
            return
        }

        let nextRemaining = remaining - UInt64(data.count)
        connection.send(content: data, completion: .contentProcessed { [weak self] sendError in
            guard let self, sendError == nil else {
                try? handle.close()
                connection.cancel()
                return
            }
            self.streamNextChunk(handle: handle, remaining: nextRemaining, connection: connection)
        })
    }

    private func parseByteRange(_ header: String, fileSize: UInt64) -> (start: UInt64, end: UInt64)? {
        guard fileSize > 0 else { return nil }
        let trimmed = header.trimmingCharacters(in: .whitespaces)
        guard trimmed.lowercased().hasPrefix("bytes=") else { return nil }

        // Для відеопотоків беремо перший діапазон із заголовка Range
        let spec = String(trimmed.dropFirst("bytes=".count))
            .split(separator: ",", maxSplits: 1)
            .first
            .map { $0.trimmingCharacters(in: .whitespaces) } ?? ""

        let bounds = spec.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard bounds.count == 2 else { return nil }

        let startStr = String(bounds[0])
        let endStr = String(bounds[1])

        if startStr.isEmpty {
            // Суфіксний діапазон: bytes=-500
            guard let suffix = UInt64(endStr), suffix > 0 else { return nil }
            let start = suffix >= fileSize ? 0 : (fileSize - suffix)
            return (start, fileSize - 1)
        }

        guard let start = UInt64(startStr), start < fileSize else { return nil }

        if endStr.isEmpty {
            return (start, fileSize - 1)
        }

        guard let requestedEnd = UInt64(endStr) else { return nil }
        let end = min(requestedEnd, fileSize - 1)
        guard start <= end else { return nil }
        return (start, end)
    }

    private func sendError(
        status: Int,
        reason: String,
        extraHeaders: [String: String] = [:],
        connection: NWConnection
    ) {
        let body = Data(reason.utf8)
        var lines = [
            "HTTP/1.1 \(status) \(reason)",
            "Content-Type: text/plain; charset=utf-8",
            "Content-Length: \(body.count)",
            "Connection: close",
        ]
        for (k, v) in extraHeaders {
            lines.append("\(k): \(v)")
        }
        var response = Data((lines.joined(separator: "\r\n") + "\r\n\r\n").utf8)
        response.append(body)
        connection.send(content: response, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }
}
