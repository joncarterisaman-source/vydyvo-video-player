import SwiftUI
import UIKit
import WebKit

/// Слабкий проксі-обробник `WKScriptMessageHandler`, що усуває retain cycle між
/// `WKUserContentController` та `PlayerWebView.Coordinator`.
private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: WKScriptMessageHandler?

    init(_ delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

/// Обгортка `WKWebView` для «Видиво» на iPhone 11 та iPad:
/// - Апаратне вбудоване відтворення, Picture-in-Picture, AirPlay та HTML Element Fullscreen (iPadOS 15.4+);
/// - `WKUserScript` на `.atDocumentStart` встановлює `window.__VYDYVO_NATIVE__ = 'ios'`;
/// - `WKScriptMessageHandler` `"vydyvoIdleTimer"` керує `UIApplication.shared.isIdleTimerDisabled` (екран не згасає під час фільму);
/// - Надійне відкриття зовнішніх медіа через `window.__vydyvoOpenExternal(url, title)` із чергою `window.__vydyvoPendingExternal`;
/// - `contentInsetAdjustmentBehavior = .never`, щоб CSS `env(safe-area-inset-*)` точно керував вирізом iPhone 11.
struct PlayerWebView: UIViewRepresentable {
    static let idleTimerHandlerName = "vydyvoIdleTimer"

    let url: URL
    @Binding var externalVideo: ExternalVideoRequest?

    func makeCoordinator() -> Coordinator {
        Coordinator(originHost: url.host ?? "127.0.0.1", originPort: url.port)
    }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        let nativeMarkerScript = WKUserScript(
            source: """
            window.__VYDYVO_NATIVE__ = 'ios';
            window.__vydyvoPendingExternal = window.__vydyvoPendingExternal || [];
            """,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(nativeMarkerScript)
        contentController.add(WeakScriptMessageHandler(context.coordinator), name: Self.idleTimerHandlerName)

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        if #available(iOS 15.4, *) {
            config.preferences.isElementFullscreenEnabled = true
        }

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false

        let bgColor = UIColor(red: 17.0 / 255.0, green: 19.0 / 255.0, blue: 21.0 / 255.0, alpha: 1.0)
        webView.isOpaque = false
        webView.backgroundColor = bgColor
        webView.scrollView.backgroundColor = bgColor

        context.coordinator.webView = webView
        webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        if let request = externalVideo, context.coordinator.lastExternalId != request.id {
            context.coordinator.lastExternalId = request.id
            context.coordinator.enqueueExternalVideo(request)
        }
    }

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: Self.idleTimerHandlerName)
        uiView.navigationDelegate = nil
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = false
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        weak var webView: WKWebView?
        let originHost: String
        let originPort: Int?
        var isLoaded = false
        var lastExternalId: UUID?
        private var pendingExternal: [ExternalVideoRequest] = []

        init(originHost: String, originPort: Int?) {
            self.originHost = originHost
            self.originPort = originPort
        }

        deinit {
            DispatchQueue.main.async {
                UIApplication.shared.isIdleTimerDisabled = false
            }
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == PlayerWebView.idleTimerHandlerName else { return }

            let isPlaying: Bool
            if let boolVal = message.body as? Bool {
                isPlaying = boolVal
            } else if let numVal = message.body as? NSNumber {
                isPlaying = numVal.boolValue
            } else if let dict = message.body as? [String: Any] {
                if let val = dict["isPlaying"] as? Bool {
                    isPlaying = val
                } else if let val = dict["playing"] as? Bool {
                    isPlaying = val
                } else if let val = dict["disabled"] as? Bool {
                    isPlaying = val
                } else {
                    isPlaying = false
                }
            } else {
                isPlaying = false
            }

            DispatchQueue.main.async {
                UIApplication.shared.isIdleTimerDisabled = isPlaying
            }
        }

        func enqueueExternalVideo(_ request: ExternalVideoRequest) {
            if isLoaded {
                dispatchExternalVideo(request)
            } else {
                pendingExternal.append(request)
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            isLoaded = true
            if !pendingExternal.isEmpty {
                let queued = pendingExternal
                pendingExternal.removeAll()
                for request in queued {
                    dispatchExternalVideo(request)
                }
            }
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let targetURL = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }

            if targetURL.host == originHost && targetURL.port == originPort {
                decisionHandler(.allow)
                return
            }

            let scheme = targetURL.scheme?.lowercased() ?? ""
            if scheme == "blob" {
                decisionHandler(.cancel)
                return
            }

            if scheme == "http" || scheme == "https" {
                UIApplication.shared.open(targetURL, options: [:], completionHandler: nil)
                decisionHandler(.cancel)
                return
            }

            decisionHandler(.allow)
        }

        private func dispatchExternalVideo(_ request: ExternalVideoRequest) {
            guard let webView else { return }
            let payload: [String: String] = [
                "url": request.url.absoluteString,
                "title": request.title,
            ]
            guard let jsonData = try? JSONSerialization.data(withJSONObject: payload),
                  let jsonString = String(data: jsonData, encoding: .utf8)
            else {
                return
            }

            let script = """
            (function(data) {
              if (typeof window.__vydyvoOpenExternal === 'function') {
                window.__vydyvoOpenExternal(data.url, data.title);
              } else {
                window.__vydyvoPendingExternal = window.__vydyvoPendingExternal || [];
                window.__vydyvoPendingExternal.push({ url: data.url, title: data.title });
              }
            })(\(jsonString));
            """
            webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }
}
