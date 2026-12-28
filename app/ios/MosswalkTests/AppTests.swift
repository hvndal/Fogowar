import CoreLocation
import UIKit
import WebKit
import XCTest
@testable import Mosswalk

/// Checks that need the built app and a real web view.
@MainActor
final class AppTests: XCTestCase {
    private final class Inbox: NSObject, WKScriptMessageHandler {
        var onMessage: (Any) -> Void = { _ in }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            onMessage(message.body)
        }
    }

    private func webView(root: URL, inbox: Inbox) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(AppSchemeHandler(root: root), forURLScheme: WebFiles.scheme)
        configuration.userContentController.add(inbox, name: "mosswalk")
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 844), configuration: configuration)
        // On screen, so that timers and drawing run as they do in the app.
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        scenes.first?.windows.first?.addSubview(view)
        return view
    }

    /// Runs a script in the page and returns its result if that is a number.
    @discardableResult
    private func call(_ view: WKWebView, _ script: String, _ arguments: [String: Any] = [:]) async throws -> Int64? {
        try await withCheckedThrowingContinuation { continuation in
            view.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page) { result in
                continuation.resume(with: result.map { ($0 as? NSNumber)?.int64Value })
            }
        }
    }

    /// Modules, and a module worker (the map draws its tiles in one), served by the app's own scheme.
    func testModulesAndWorkersLoadThroughTheAppScheme() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: root.appendingPathComponent("js"), withIntermediateDirectories: true)
        let files = [
            "index.html": "<!doctype html><script type=\"module\" src=\"js/main.js\"></script>",
            "js/main.js": """
                import {word} from './word.js';
                const report = text => window.webkit.messageHandlers.mosswalk.postMessage(text);
                const worker = new Worker(new URL('./worker.js', import.meta.url), {type: 'module'});
                worker.onmessage = e => report(e.data);
                worker.onerror = e => report('worker failed: ' + e.message);
                worker.postMessage(word);
                """,
            "js/worker.js": "import {suffix} from './word.js'; onmessage = e => postMessage(e.data + suffix);",
            "js/word.js": "export const word = 'module'; export const suffix = ' and worker';"
        ]
        for (name, text) in files {
            try Data(text.utf8).write(to: root.appendingPathComponent(name))
        }

        let inbox = Inbox()
        let answered = expectation(description: "the page answered")
        var answer: String?
        inbox.onMessage = { body in
            answer = body as? String
            answered.fulfill()
        }
        let view = webView(root: root, inbox: inbox)
        view.load(URLRequest(url: WebFiles.home))
        await fulfillment(of: [answered], timeout: 30)
        XCTAssertEqual(answer, "module and worker")
        view.removeFromSuperview()
    }

    /// The bridge contract against the real page: it says "ready", and confirms the fixes it is given.
    func testTheBundledPageTakesFixes() async throws {
        let inbox = Inbox()
        let ready = expectation(description: "page said ready")
        ready.assertForOverFulfill = false
        inbox.onMessage = { body in
            if (body as? [String: Any])?["type"] as? String == "ready" { ready.fulfill() }
        }
        let view = webView(root: Bundle.main.bundleURL.appendingPathComponent("web"), inbox: inbox)
        view.load(URLRequest(url: WebFiles.home))
        await fulfillment(of: [ready], timeout: 60)

        try await call(view, "window.mosswalkNative.status({authorized: 'whenInUse', precise: true})")
        let fix = Sample(lat: 51.4779, lon: -0.0015, accuracy: 8, speed: 1, date: Date()).fix
        let stored = try await call(view, "return await window.mosswalkNative.locations(fixes)", ["fixes": [fix.js]])
        XCTAssertEqual(stored, fix.t)

        // The page exports its backup file through the share sheet; a download would go nowhere here.
        let canShare = try await call(view, """
            const file = new File(['{}'], 'backup.json', {type: 'application/json'});
            return navigator.canShare && navigator.canShare({files: [file]}) ? 1 : 0
            """)
        XCTAssertEqual(canShare, 1, "backup export needs a native download handler")
        view.removeFromSuperview()
    }

    func testPermissionWords() {
        XCTAssertEqual(LocationRecorder.name(.authorizedAlways), "always")
        XCTAssertEqual(LocationRecorder.name(.authorizedWhenInUse), "whenInUse")
        XCTAssertEqual(LocationRecorder.name(.notDetermined), "notDetermined")
        XCTAssertEqual(LocationRecorder.name(.denied), "denied")
        XCTAssertEqual(LocationRecorder.name(.restricted), "denied")
    }

    func testAlwaysIsAskedOnceAndOnlyAfterPocketRecording() {
        XCTAssertTrue(LocationRecorder.shouldAskAlways(.authorizedWhenInUse, asked: false, pocketFixes: 30))
        XCTAssertFalse(LocationRecorder.shouldAskAlways(.authorizedWhenInUse, asked: false, pocketFixes: 3))
        XCTAssertFalse(LocationRecorder.shouldAskAlways(.authorizedWhenInUse, asked: true, pocketFixes: 300))
        XCTAssertFalse(LocationRecorder.shouldAskAlways(.authorizedAlways, asked: false, pocketFixes: 300))
        XCTAssertFalse(LocationRecorder.shouldAskAlways(.denied, asked: false, pocketFixes: 300))
    }

    func testPermissionTextsExistInSixLanguages() throws {
        let keys = ["NSLocationWhenInUseUsageDescription", "NSLocationAlwaysAndWhenInUseUsageDescription",
                    "NSMotionUsageDescription", "NSPhotoLibraryAddUsageDescription", "ClearClouds"]
        for language in ["en", "en-CA", "ja", "es-US", "pt-BR", "fr-CA"] {
            let file = try XCTUnwrap(Bundle.main.url(forResource: "InfoPlist", withExtension: "strings",
                                                     subdirectory: nil, localization: language), language)
            let list = try PropertyListSerialization.propertyList(from: Data(contentsOf: file), format: nil)
            let texts = try XCTUnwrap(list as? [String: String], language)
            for key in keys {
                XCTAssertFalse((texts[key] ?? "").isEmpty, "\(language) \(key)")
            }
        }
    }

    func testBackgroundLocationIsDeclared() {
        let modes = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String]
        XCTAssertEqual(modes, ["location"])
    }
}
