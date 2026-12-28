import Foundation

/// Fixes the page has not confirmed yet, one JSON line each on disk, so nothing is lost while the
/// page is suspended or reloading, or the app is closed. Use it from one thread only.
final class FixQueue {
    private(set) var pending: [Fix] = []
    /// Time of the newest fix ever accepted. Anything not newer is a repeat.
    private(set) var newest: Int64 = 0

    private let file: URL
    private let mark: URL
    private let capacity: Int

    /// The default capacity is more than 200 hours of walking without the app being opened.
    init(directory: URL, capacity: Int = 200_000) {
        self.capacity = capacity
        var folder = directory
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        #if os(iOS)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? folder.setResourceValues(values)
        #endif
        file = folder.appendingPathComponent("fixes.jsonl")
        mark = folder.appendingPathComponent("newest.txt")
        load()
    }

    /// Returns false for a repeat or an out-of-date fix.
    @discardableResult
    func append(_ fix: Fix, now: Date = Date()) -> Bool {
        // If the phone's clock was set back, the old mark is in the future: start over.
        if newest > Int64(now.timeIntervalSince1970 * 1000) + 600_000 { newest = 0 }
        guard fix.t > newest, let line = Self.line(fix) else { return false }
        newest = fix.t
        pending.append(fix)
        if pending.count > capacity {
            pending.removeFirst(pending.count - max(1, capacity * 9 / 10))
            rewrite()
        } else {
            write(line)
        }
        return true
    }

    /// The oldest fixes, to hand to the page.
    func batch(limit: Int) -> [Fix] {
        Array(pending.prefix(limit))
    }

    /// Forgets the fixes of `batch` (taken from the front of the queue) up to time `t`, and returns
    /// how many. Fixes that were not in the batch are never removed, whatever `t` says.
    @discardableResult
    func confirm(_ batch: [Fix], through t: Int64) -> Int {
        let count = batch.prefix { $0.t <= t }.count
        guard count > 0, pending.starts(with: batch.prefix(count)) else { return 0 }
        pending.removeFirst(count)
        // Written first: if the app dies between the two, the fixes are only sent once more.
        write(Data(String(newest).utf8), to: mark)
        rewrite()
        return count
    }

    private func load() {
        newest = (try? String(contentsOf: mark, encoding: .utf8)).flatMap { Int64($0) } ?? 0
        guard let data = try? Data(contentsOf: file) else { return }
        let lines = data.split(separator: UInt8(ascii: "\n"))
        let decoder = JSONDecoder()
        pending = lines.compactMap { try? decoder.decode(Fix.self, from: Data($0)) }
        newest = max(newest, pending.map(\.t).max() ?? 0)
        // A line cut short by a kill would swallow the next one, so write the file out clean.
        if pending.count != lines.count || (!data.isEmpty && data.last != UInt8(ascii: "\n")) { rewrite() }
    }

    private static func line(_ fix: Fix) -> Data? {
        guard var data = try? JSONEncoder().encode(fix) else { return nil }
        data.append(UInt8(ascii: "\n"))
        return data
    }

    private func write(_ line: Data) {
        guard let handle = try? FileHandle(forWritingTo: file) else { return rewrite() }
        defer { try? handle.close() }
        do {
            _ = try handle.seekToEnd()
            try handle.write(contentsOf: line)
        } catch {
            rewrite()
        }
    }

    private func rewrite() {
        var data = Data()
        for fix in pending {
            if let line = Self.line(fix) { data.append(line) }
        }
        write(data, to: file)
    }

    private func write(_ data: Data, to url: URL) {
        #if os(iOS)
        // Recording goes on with the phone locked, so the file must stay writable then.
        try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try? data.write(to: url, options: .atomic)
        #endif
    }
}
