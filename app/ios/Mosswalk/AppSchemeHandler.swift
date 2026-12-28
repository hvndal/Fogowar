import WebKit

/// Serves the bundled web folder as `mosswalk://app/...`, with real content types so that ES modules,
/// fonts and pictures load as they do from a web server.
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL

    init(root: URL) {
        self.root = root
    }

    // Each request is answered at once, so there is never anything left to stop.
    func webView(_ webView: WKWebView, start urlSchemeTask: any WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        var status = 404
        var type = "text/plain; charset=utf-8"
        var body = Data("Not found".utf8)
        if let file = WebFiles.file(for: url, in: root), let data = try? Data(contentsOf: file) {
            status = 200
            type = WebFiles.mimeType(for: file)
            body = data
        }
        let headers = ["Content-Type": type, "Content-Length": String(body.count), "Cache-Control": "no-cache"]
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1",
                                             headerFields: headers) else {
            urlSchemeTask.didFailWithError(URLError(.cannotParseResponse))
            return
        }
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(body)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: any WKURLSchemeTask) {}
}
