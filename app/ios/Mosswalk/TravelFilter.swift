import Foundation

/// What the phone's motion chip says is happening.
struct Movement: Equatable, Sendable {
    var walking = false
    var running = false
    var cycling = false
    var automotive = false
    var stationary = false
    var confident = true
}

/// Decides which positions count: your own travel on foot, wheels or bike, never a drive.
struct TravelFilter {
    enum Verdict: Equatable { case keep, invalid, stale, vague, vehicle }

    static let maxAccuracy = 100.0              // metres
    static let maxFirstAccuracy = 5000.0        // the first one only has to put you on the map
    static let staleAfter: TimeInterval = 15    // iOS starts by repeating an old, cached position
    static let motionOffSpeed = 4.2             // m/s (15 km/h): the limit without the motion chip
    static let footSpeed = 6.1                  // 22 km/h: faster only counts on a bike
    static let bikeSpeed = 12.5                 // 45 km/h: never counts

    var motionAvailable = false
    var precise = true                          // false when Precise Location is switched off
    private(set) var movement = Movement()
    private(set) var inVehicle = false

    private var startedAt = Date.distantPast
    private var placing = false
    private var previous: Sample?

    /// `placing`: the next good fix is kept however you are moving, so the map can find you.
    mutating func start(at date: Date, placing: Bool = true) {
        startedAt = date
        self.placing = placing
        previous = nil
    }

    mutating func update(_ new: Movement) {
        movement = new
        guard new.confident else { return }
        if new.automotive {
            inVehicle = true            // stays set through red lights, until you move on your own
        } else if new.walking || new.running || new.cycling {
            inVehicle = false
        }
    }

    mutating func judge(_ sample: Sample) -> Verdict {
        guard sample.accuracy >= 0, abs(sample.lat) <= 90, abs(sample.lon) <= 180 else { return .invalid }
        guard sample.date.timeIntervalSince(startedAt) >= -Self.staleAfter else { return .stale }
        // With Precise Location off every fix is vague; the page is told and can show the area.
        let limit = !precise ? Double.infinity : placing ? Self.maxFirstAccuracy : Self.maxAccuracy
        guard sample.accuracy <= limit else { return .vague }

        let speed = sample.speed >= 0 ? sample.speed : estimatedSpeed(to: sample)
        previous = sample
        if placing {
            placing = false
            return .keep
        }
        if inVehicle { return .vehicle }
        let fastest = !motionAvailable ? Self.motionOffSpeed : movement.cycling ? Self.bikeSpeed : Self.footSpeed
        return speed > fastest ? .vehicle : .keep
    }

    /// For when iOS gives no speed: the distance that the two accuracies cannot explain.
    private func estimatedSpeed(to sample: Sample) -> Double {
        guard let previous else { return 0 }
        let seconds = sample.date.timeIntervalSince(previous.date)
        guard seconds >= 1, seconds <= 60 else { return 0 }
        let slack = max(previous.accuracy, sample.accuracy)
        return max(0, Self.metres(previous, sample) - slack) / seconds
    }

    static func metres(_ a: Sample, _ b: Sample) -> Double {
        let radians = Double.pi / 180
        let north = sin((b.lat - a.lat) * radians / 2)
        let east = sin((b.lon - a.lon) * radians / 2)
        let h = north * north + cos(a.lat * radians) * cos(b.lat * radians) * east * east
        return 2 * 6_371_000 * asin(min(1, h.squareRoot()))
    }
}
