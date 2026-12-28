import UIKit
import WebKit
import os

/// Joins the page, the recorder and the phone.
@MainActor
final class AppModel: NSObject {
    static let shared = AppModel()

    private(set) lazy var webView: WKWebView = makeWebView()

    private let recorder = LocationRecorder()
    private let delivery: Delivery
    private var pageReady = false
    private let log = Logger(subsystem: "mosswalk", category: "web")

    // One of each, rather than a new generator for every tap.
    private let lightTap = UIImpactFeedbackGenerator(style: .light)
    private let mediumTap = UIImpactFeedbackGenerator(style: .medium)
    private let selectionTap = UISelectionFeedbackGenerator()
    private let notice = UINotificationFeedbackGenerator()

    private override init() {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        delivery = Delivery(queue: FixQueue(directory: support.appendingPathComponent("fixes", isDirectory: true)))
        super.init()

        recorder.onFix = { [weak self] fix in
            guard let self, self.delivery.queue.append(fix) else { return }
            self.delivery.flush()
        }
        recorder.onStatus = { [weak self] in self?.sendStatus() }
        delivery.canSend = { [weak self] in
            // The page does not run while the app is off screen: keep the fixes until it is back.
            self?.pageReady == true && UIApplication.shared.applicationState != .background
        }
        delivery.send = { [weak self] batch, reply in
            self?.deliver(batch, reply: reply)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(becameActive),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    /// iOS started the app to hand it a location while nobody was looking.
    func resumeInBackground() {
        recorder.resumeInBackground()
    }

    @objc private func becameActive() {
        recorder.appBecameActive()
        sendStatus()
        delivery.flush()
    }

    // MARK: - Page

    private func makeWebView() -> WKWebView {
        let configuration = WKWebViewConfiguration()
        let root = Bundle.main.bundleURL.appendingPathComponent("web", isDirectory: true)
        configuration.setURLSchemeHandler(AppSchemeHandler(root: root), forURLScheme: WebFiles.scheme)
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.add(self, name: "mosswalk")
        #if DEBUG
        configuration.userContentController.add(self, name: "mosswalkLog")
        configuration.userContentController.addUserScript(WKUserScript(
            source: Self.errorReporter, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif

        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        view.isOpaque = false
        view.backgroundColor = UIColor(named: "LaunchBackground")
        view.scrollView.backgroundColor = view.backgroundColor
        view.scrollView.contentInsetAdjustmentBehavior = .never   // the page uses env(safe-area-inset-*)
        view.scrollView.bounces = false
        view.allowsLinkPreview = false
        #if DEBUG
        view.isInspectable = true
        #endif
        view.load(URLRequest(url: WebFiles.home))
        return view
    }

    /// Debug builds only: page errors go to the system log, where a CI run or Console can read them.
    private static let errorReporter = """
    (() => {
      const report = text => window.webkit.messageHandlers.mosswalkLog.postMessage(String(text));
      addEventListener('error', e => report(e.message || 'failed to load ' + (e.target.src || e.target.href)), true);
      addEventListener('unhandledrejection', e => report('unhandled: ' + e.reason));
      const error = console.error;
      console.error = (...args) => { report(args.join(' ')); error.apply(console, args); };
    })();
    """

    private func deliver(_ batch: [Fix], reply: @escaping Delivery.Reply) {
        webView.callAsyncJavaScript(
            "return window.mosswalkNative ? await window.mosswalkNative.locations(fixes) : null",
            arguments: ["fixes": batch.map(\.js)], in: nil, in: .page
        ) { result in
            let stored = (try? result.get()) as? NSNumber
            reply(stored?.int64Value)
        }
    }

    private func sendStatus() {
        guard pageReady else { return }
        webView.callAsyncJavaScript(
            "if (window.mosswalkNative) window.mosswalkNative.status(status)",
            arguments: ["status": recorder.status], in: nil, in: .page, completionHandler: nil)
    }

    // MARK: - Phone

    private func haptic(_ style: String?) {
        switch style {
        case "light": lightTap.impactOccurred()
        case "medium": mediumTap.impactOccurred()
        case "selection": selectionTap.selectionChanged()
        case "success": notice.notificationOccurred(.success)
        case "warning": notice.notificationOccurred(.warning)
        case "error": notice.notificationOccurred(.error)
        default: break
        }
    }

    private func share(png: String?) {
        guard let png, let data = WebFiles.png(fromBase64: png),
              let controller = webView.window?.rootViewController,
              controller.presentedViewController == nil else { return }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("Mosswalk-map.png")
        do {
            try data.write(to: file, options: .atomic)
        } catch {
            return
        }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = webView
        sheet.popoverPresentationController?.sourceRect =
            CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
        controller.present(sheet, animated: true)
    }
}

extension AppModel: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        // Only the bundled page may use the bridge.
        guard message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.scheme == WebFiles.scheme else { return }
        if message.name == "mosswalkLog" {
            log.error("\(String(describing: message.body), privacy: .public)")
            return
        }
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "ready":
            log.notice("page ready")
            pageReady = true
            sendStatus()
            delivery.reset()
            delivery.flush()
        case "start": recorder.start()
        case "pause": recorder.pause()
        case "haptic": haptic(body["style"] as? String)
        case "share": share(png: body["png"] as? String)
        default: break
        }
    }
}

extension AppModel: WKNavigationDelegate {
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if url.scheme == WebFiles.scheme { return .allow }
        // A link out (a Wikipedia article) opens in Safari; the app stays on its own page.
        if url.scheme == "https", navigationAction.targetFrame?.isMainFrame != false {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
        }
        return .cancel
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        pageReady = false
        delivery.reset()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        pageReady = false
        delivery.reset()
        webView.load(URLRequest(url: WebFiles.home))
    }
}
