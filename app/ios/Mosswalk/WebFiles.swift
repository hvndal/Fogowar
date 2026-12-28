import Foundation

/// The plain rules for what the page may load and send: file paths, content types, shared pictures.
enum WebFiles {
    static let scheme = "mosswalk"
    static let home = URL(string: "mosswalk://app/index.html")!

    /// The bundled file behind `mosswalk://app/...`, or nil. Never anything outside `root`.
    static func file(for url: URL, in root: URL) -> URL? {
        guard url.scheme == scheme, url.host == "app" else { return nil }
        let parts = url.path.split(separator: "/").map(String.init)
        guard !parts.contains(".."), !parts.contains(".") else { return nil }
        var file = parts.reduce(root) { $0.appendingPathComponent($1) }
        var isFolder: ObjCBool = false
        guard FileManager.default.fileExists(atPath: file.path, isDirectory: &isFolder) else { return nil }
        if isFolder.boolValue {
            file.appendPathComponent("index.html")
            guard FileManager.default.fileExists(atPath: file.path) else { return nil }
        }
        return file
    }

    /// WebKit refuses to run an ES module unless it is served as JavaScript.
    static func mimeType(for file: URL) -> String {
        switch file.pathExtension.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json"
        case "txt", "md": return "text/plain; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "wav": return "audio/wav"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "ogg": return "audio/ogg"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }

    /// The share message carries a PNG as base64, with or without a `data:` prefix.
    static func png(fromBase64 text: String) -> Data? {
        let body = text.hasPrefix("data:") ? String(text.drop { $0 != "," }.dropFirst()) : text
        guard body.utf8.count <= 40_000_000,
              let data = Data(base64Encoded: body, options: .ignoreUnknownCharacters),
              data.starts(with: [0x89, 0x50, 0x4E, 0x47]) else { return nil }
        return data
    }
}
