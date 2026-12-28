import Foundation
import XCTest
@testable import Mosswalk

final class FixQueueTests: XCTestCase {
    private var folder: URL!
    private let now = Date(timeIntervalSince1970: 1_000_000)

    override func setUp() {
        super.setUp()
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: folder)
        super.tearDown()
    }

    private func fix(_ t: Int64) -> Fix {
        Fix(lat: 51.5, lon: -0.1, accuracy: 5, speed: 1.2, heading: nil, t: t)
    }

    func testRepeatsAndOlderFixesAreRefused() {
        let queue = FixQueue(directory: folder)
        XCTAssertTrue(queue.append(fix(10), now: now))
        XCTAssertFalse(queue.append(fix(10), now: now))
        XCTAssertFalse(queue.append(fix(9), now: now))
        XCTAssertTrue(queue.append(fix(11), now: now))
        XCTAssertEqual(queue.pending.map(\.t), [10, 11])
    }

    func testFixesSurviveARestart() {
        let first = FixQueue(directory: folder)
        for t in 1...5 { first.append(fix(Int64(t)), now: now) }
        let second = FixQueue(directory: folder)
        XCTAssertEqual(second.pending, first.pending)
        XCTAssertFalse(second.append(fix(5), now: now))
    }

    func testConfirmedFixesStayGoneAfterARestart() {
        let first = FixQueue(directory: folder)
        for t in 1...5 { first.append(fix(Int64(t)), now: now) }
        XCTAssertEqual(first.confirm(first.batch(limit: 3), through: 3), 3)
        let second = FixQueue(directory: folder)
        XCTAssertEqual(second.pending.map(\.t), [4, 5])
        second.confirm(second.batch(limit: 10), through: 5)
        let third = FixQueue(directory: folder)
        XCTAssertTrue(third.pending.isEmpty)
        XCTAssertFalse(third.append(fix(5), now: now), "iOS may hand over the last position again")
    }

    func testAReplyCannotRemoveWhatWasNotSent() {
        let queue = FixQueue(directory: folder)
        for t in 1...5 { queue.append(fix(Int64(t)), now: now) }
        let batch = queue.batch(limit: 2)
        XCTAssertEqual(queue.confirm(batch, through: 999), 2)
        XCTAssertEqual(queue.pending.map(\.t), [3, 4, 5])
        XCTAssertEqual(queue.confirm(batch, through: 2), 0, "the same reply twice")
        XCTAssertEqual(queue.pending.map(\.t), [3, 4, 5])
    }

    func testAHalfWrittenLineDoesNotSpoilTheNextOne() throws {
        let first = FixQueue(directory: folder)
        first.append(fix(1), now: now)
        let file = folder.appendingPathComponent("fixes.jsonl")
        var data = try Data(contentsOf: file)
        data.append(Data("{\"lat\":51".utf8))
        try data.write(to: file)

        let second = FixQueue(directory: folder)
        XCTAssertEqual(second.pending.map(\.t), [1])
        second.append(fix(2), now: now)
        XCTAssertEqual(FixQueue(directory: folder).pending.map(\.t), [1, 2])
    }

    func testAClockSetBackDoesNotStopRecording() {
        let queue = FixQueue(directory: folder)
        queue.append(fix(5_000_000_000), now: Date(timeIntervalSince1970: 5_000_000))
        XCTAssertTrue(queue.append(fix(1_000_000_000), now: now))
    }

    func testTheOldestFixesGoWhenFull() {
        let queue = FixQueue(directory: folder, capacity: 10)
        for t in 1...11 { queue.append(fix(Int64(t)), now: now) }
        XCTAssertEqual(queue.pending.map(\.t), Array(3...11))
        XCTAssertEqual(FixQueue(directory: folder, capacity: 10).pending.count, 9)
    }
}
