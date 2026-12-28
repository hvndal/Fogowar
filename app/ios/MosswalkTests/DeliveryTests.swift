import Foundation
import XCTest
@testable import Mosswalk

@MainActor
final class DeliveryTests: XCTestCase {
    /// Stands in for the page: records each batch and answers when the test says so.
    private final class Page {
        var batches: [[Int64]] = []
        var replies: [Delivery.Reply] = []
    }

    private func setUp(fixes: Int, batchSize: Int = 2) -> (Delivery, Page) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let queue = FixQueue(directory: folder)
        for t in 1...fixes {
            queue.append(Fix(lat: 51.5, lon: -0.1, accuracy: 5, t: Int64(t)), now: Date(timeIntervalSince1970: 1))
        }
        let delivery = Delivery(queue: queue, batchSize: batchSize, retryDelay: 60)
        let page = Page()
        delivery.send = { batch, reply in
            page.batches.append(batch.map(\.t))
            page.replies.append(reply)
        }
        return (delivery, page)
    }

    func testBatchesGoOldestFirstOneAtATime() async {
        let (delivery, page) = setUp(fixes: 5)
        delivery.flush()
        delivery.flush()
        XCTAssertEqual(page.batches, [[1, 2]])
        page.replies[0](2)
        XCTAssertEqual(page.batches, [[1, 2], [3, 4]])
        page.replies[1](4)
        page.replies[2](5)
        XCTAssertEqual(page.batches, [[1, 2], [3, 4], [5]])
        XCTAssertTrue(delivery.queue.pending.isEmpty)
    }

    func testAFailedBatchIsSentAgain() async {
        let (delivery, page) = setUp(fixes: 3)
        delivery.flush()
        page.replies[0](nil)
        XCTAssertEqual(delivery.queue.pending.count, 3)
        delivery.flush()
        XCTAssertEqual(page.batches, [[1, 2], [1, 2]])
    }

    func testOnlyWhatThePageStoredIsForgotten() async {
        let (delivery, page) = setUp(fixes: 3, batchSize: 3)
        delivery.flush()
        page.replies[0](1)
        XCTAssertEqual(page.batches, [[1, 2, 3], [2, 3]])
    }

    func testANewPageGetsWhatTheOldOneNeverAnswered() async {
        let (delivery, page) = setUp(fixes: 4)
        delivery.flush()
        delivery.reset()
        delivery.flush()
        XCTAssertEqual(page.batches, [[1, 2], [1, 2]])
        page.replies[0](2)      // the old page's answer arrives late: still true, fixes are stored
        page.replies[1](2)      // and the new page's answer to the same batch removes nothing more
        XCTAssertEqual(delivery.queue.pending.map(\.t), [3, 4])
    }

    func testNothingIsSentWhileThePageCannotRun() async {
        let (delivery, page) = setUp(fixes: 2)
        delivery.canSend = { false }
        delivery.flush()
        XCTAssertTrue(page.batches.isEmpty)
    }
}
