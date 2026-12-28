import Foundation
import XCTest
@testable import Mosswalk

final class WebFilesTests: XCTestCase {
    private var root: URL!

    override func setUp() {
        super.setUp()
        root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let js = root.appendingPathComponent("js", isDirectory: true)
        try! FileManager.default.createDirectory(at: js, withIntermediateDirectories: true)
        try! Data("page".utf8).write(to: root.appendingPathComponent("index.html"))
        try! Data("export {}".utf8).write(to: js.appendingPathComponent("app.js"))
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: root)
        super.tearDown()
    }

    private func path(_ address: String) -> String? {
        guard let file = WebFiles.file(for: URL(string: address)!, in: root) else { return nil }
        return String(file.standardizedFileURL.path.dropFirst(root.standardizedFileURL.path.count))
    }

    func testAddressesMapToBundledFiles() {
        XCTAssertEqual(path("mosswalk://app/index.html"), "/index.html")
        XCTAssertEqual(path("mosswalk://app/"), "/index.html")
        XCTAssertEqual(path("mosswalk://app/js/app.js?v=2#top"), "/js/app.js")
        XCTAssertNil(path("mosswalk://app/js/"), "a folder without an index page")
        XCTAssertNil(path("mosswalk://app/missing.js"))
    }

    func testNothingOutsideTheWebFolderIsServed() {
        XCTAssertNil(path("mosswalk://app/js/../../secret"))
        XCTAssertNil(path("mosswalk://app/%2e%2e/secret"))
        XCTAssertNil(path("mosswalk://app/js%2F..%2F..%2Fsecret"))
        XCTAssertNil(path("mosswalk://elsewhere/index.html"))
        XCTAssertNil(path("https://app/index.html"))
    }

    func testModulesAreServedAsJavaScript() {
        for name in ["a.js", "a.mjs", "A.JS"] {
            XCTAssertTrue(WebFiles.mimeType(for: URL(fileURLWithPath: "/" + name)).hasPrefix("text/javascript"))
        }
        XCTAssertEqual(WebFiles.mimeType(for: URL(fileURLWithPath: "/a.woff2")), "font/woff2")
        XCTAssertEqual(WebFiles.mimeType(for: URL(fileURLWithPath: "/a.pbf")), "application/octet-stream")
    }

    func testSharedPictures() {
        let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        XCTAssertEqual(WebFiles.png(fromBase64: png.base64EncodedString()), png)
        XCTAssertEqual(WebFiles.png(fromBase64: "data:image/png;base64," + png.base64EncodedString()), png)
        XCTAssertNil(WebFiles.png(fromBase64: Data("hello".utf8).base64EncodedString()))
        XCTAssertNil(WebFiles.png(fromBase64: "%%%"))
    }
}
