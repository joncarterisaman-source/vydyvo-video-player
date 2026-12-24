import SwiftUI
import UIKit
import WebKit

/// Обгортка `WKWebView` для «Видиво» на iPhone 11 та iPad:
/// - Апаратне вбудоване відтворення, Picture-in-Picture та AirPlay;
/// - `contentInsetAdjustmentBehavior = .never`, щоб CSS `env(safe-area-inset-*)`
///   точно керував вирізом екрана iPhone 11 та індикатором «Додому»;
/// - Безшовний темний фон `#111315`.
struct PlayerWebView: UIViewRepresentable {
    let url: URL
    @Binding var externalVideo: ExternalVideoRequest?

    func makeCoordinator() -> Coordinator {
        Coordinator(originHost: url.host ?? "127.0.0.1", originPort: url.port)
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false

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

    final class Coordinator: NSObject, WKNavigationDelegate {
        weak var webView: WKWebView?
        let originHost: String
        let originPort: Int?
        var isLoaded = false
        var lastExternalId: UUID?
        private var pendingExternal: ExternalVideoRequest?

        init(originHost: String, originPort: Int?) {
            self.originHost = originHost
            self.originPort = originPort
        }

        func enqueueExternalVideo(_ request: ExternalVideoRequest) {
            if isLoaded {
                dispatchExternalVideo(request)
            } else {
                pendingExternal = request
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            isLoaded = true
            if let pending = pendingExternal {
                pendingExternal = nil
                dispatchExternalVideo(pending)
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

            if let scheme = targetURL.scheme?.lowercased(), scheme == "http" || scheme == "https" {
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
              var urlInput = document.getElementById('input-video-url');
              var titleInput = document.getElementById('input-video-title');
              var form = document.getElementById('url-form');
              if (!urlInput || !form) return;
              urlInput.value = data.url;
              if (titleInput) titleInput.value = data.title || '';
              form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            })(\(jsonString));
            """
            webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }
}
