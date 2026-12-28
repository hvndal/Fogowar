import Foundation

/// Hands queued fixes to the page, oldest first and one batch at a time, and forgets them only once
/// the page says it has them. Anything unconfirmed is sent again.
@MainActor
final class Delivery {
    /// The last time (ms) the page says it stored, or nil if the call failed.
    typealias Reply = @MainActor (Int64?) -> Void

    let queue: FixQueue
    var send: (@MainActor ([Fix], @escaping Reply) -> Void)?
    var canSend: @MainActor () -> Bool = { true }

    private let batchSize: Int
    private let retryDelay: TimeInterval
    private let giveUpAfter: TimeInterval = 30
    private var sentAt: Date?
    private var flight = 0
    private var retry: Task<Void, Never>?

    init(queue: FixQueue, batchSize: Int = 1000, retryDelay: TimeInterval = 5) {
        self.queue = queue
        self.batchSize = batchSize
        self.retryDelay = retryDelay
    }

    /// A new page: nothing sent to the old one will be waited for.
    func reset() {
        flight += 1
        sentAt = nil
        retry?.cancel()
        retry = nil
    }

    func flush() {
        if let sentAt, Date().timeIntervalSince(sentAt) < giveUpAfter { return }
        guard !queue.pending.isEmpty, canSend(), let send else { return }
        let batch = queue.batch(limit: batchSize)
        flight += 1
        let this = flight
        sentAt = Date()
        send(batch) { [weak self] stored in
            guard let self else { return }
            // A late answer from an old page still counts: it says those fixes are stored.
            if let stored { self.queue.confirm(batch, through: stored) }
            guard this == self.flight else { return }
            self.sentAt = nil
            if self.queue.pending.first == batch.first {
                self.retryLater()       // nothing moved: the call failed or the page was not ready
            } else {
                self.flush()
            }
        }
    }

    private func retryLater() {
        guard retry == nil else { return }
        let nanoseconds = UInt64(retryDelay * 1_000_000_000)
        retry = Task { [weak self] in
            try? await Task.sleep(nanoseconds: nanoseconds)
            guard !Task.isCancelled, let self else { return }
            self.retry = nil
            self.flush()
        }
    }
}
