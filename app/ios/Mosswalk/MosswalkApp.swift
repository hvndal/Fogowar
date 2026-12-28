import SwiftUI
import UIKit
import WebKit

@main
struct MosswalkApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            if AppDelegate.underTest {
                Color.clear          // unit tests make their own web views
            } else {
                WebPage().ignoresSafeArea()
            }
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    static let underTest = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        guard !Self.underTest else { return true }
        // Made now, not when the screen appears, so a relaunch for a location is not missed.
        let model = AppModel.shared
        if launchOptions?[.location] != nil { model.resumeInBackground() }
        return true
    }
}

struct WebPage: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        AppModel.shared.webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}
}
