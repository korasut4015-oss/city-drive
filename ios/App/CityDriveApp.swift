import SwiftUI
import WebKit

@main struct CityDriveApp: App {
    var body: some Scene { WindowGroup { Page().ignoresSafeArea().background(.black).statusBarHidden() } }
}

/// Shows the City Drive page, so the app always looks like the newest version of it.
struct Page: UIViewRepresentable {
    static let home = URL(string: "https://korasut4015-oss.github.io/city-drive/")!

    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let setup = WKWebViewConfiguration()
        setup.applicationNameForUserAgent = "CityDriveiOS"
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        setup.userContentController.add(context.coordinator, name: "drive")
        let web = WKWebView(frame: .zero, configuration: setup)
        web.navigationDelegate = context.coordinator; web.uiDelegate = context.coordinator
        web.scrollView.contentInsetAdjustmentBehavior = .never; web.scrollView.bounces = false
        web.isOpaque = false; web.backgroundColor = .black
        web.load(URLRequest(url: Self.home))
        return web
    }
    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        private let drive = Drive()

        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Page.home.host, let body = m.body as? [String: Any] else { return }
            drive.update(body)
        }

        // Anything that is not the page itself (YouTube, maps, Spotify) opens in its own app.
        func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = action.request.url, action.targetFrame?.isMainFrame ?? true else { return .allow }
            if url.host == Page.home.host || url.scheme == "about" { return .allow }
            await UIApplication.shared.open(url)
            return .cancel
        }
        func webView(_ web: WKWebView, createWebViewWith c: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { UIApplication.shared.open(url) }
            return nil
        }
        #if DEBUG // for the picture tests
        func webView(_ web: WKWebView, didFinish n: WKNavigation!) {
            guard UserDefaults.standard.bool(forKey: "startTrip") else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { web.evaluateJavaScript("document.getElementById('main').click()") }
        }
        #endif
        func webView(_ web: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError error: Error) {
            guard (error as NSError).domain == NSURLErrorDomain, (error as NSError).code != NSURLErrorCancelled else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { web.load(URLRequest(url: Page.home, cachePolicy: .returnCacheDataElseLoad)) }
        }
        func webViewWebContentProcessDidTerminate(_ web: WKWebView) { web.load(URLRequest(url: Page.home)) }
    }
}
