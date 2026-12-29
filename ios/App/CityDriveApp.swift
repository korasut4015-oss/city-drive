import CoreLocation
import SwiftUI
import WebKit

@main struct CityDriveApp: App {
    var body: some Scene { WindowGroup { Page().ignoresSafeArea().background(.black).statusBarHidden() } }
}

/// Shows the City Drive page, so the app always looks like the newest version of it.
struct Page: UIViewRepresentable {
    static let home = URL(string: "https://korasut4015-oss.github.io/city-drive/")!

    /// The page takes its position from the app. Otherwise iOS would ask a second time, in the name of the website, at every start.
    static let location = """
    (() => { let ok = null, no = null, id = 0;
      Object.defineProperty(navigator, 'geolocation', { value: {
        watchPosition(a, b) { ok = a; no = b; return ++id }, clearWatch() { ok = no = null }, getCurrentPosition(a, b) { if (b) b({ code: 2 }) } } });
      window.appFix = (latitude, longitude, accuracy, speed, heading, timestamp) => { if (ok) ok({ coords: { latitude, longitude, accuracy, speed, heading }, timestamp }) };
      window.appNoFix = () => { if (no) no({ code: 1 }) };
    })()
    """

    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let setup = WKWebViewConfiguration()
        setup.applicationNameForUserAgent = "CityDriveiOS"
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        setup.userContentController.add(context.coordinator, name: "drive")
        setup.userContentController.addUserScript(WKUserScript(source: Self.location, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let web = WKWebView(frame: .zero, configuration: setup)
        web.navigationDelegate = context.coordinator; web.uiDelegate = context.coordinator
        web.scrollView.contentInsetAdjustmentBehavior = .never; web.scrollView.bounces = false
        web.isOpaque = false; web.backgroundColor = .black
        context.coordinator.feed(web)
        web.load(URLRequest(url: Self.home))
        return web
    }
    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        private let drive = Drive()

        func feed(_ web: WKWebView) {
            drive.onFix = { [weak web] f in
                let speed = f.speed >= 0 ? "\(f.speed)" : "null", course = f.course >= 0 ? "\(f.course)" : "null"
                web?.evaluateJavaScript("window.appFix && appFix(\(f.coordinate.latitude), \(f.coordinate.longitude), \(f.horizontalAccuracy), \(speed), \(course), \(f.timestamp.timeIntervalSince1970 * 1000))")
            }
            drive.onDenied = { [weak web] in web?.evaluateJavaScript("window.appNoFix && appNoFix()") }
        }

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
