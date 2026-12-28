import Foundation

/// A position as iOS reported it, before the travel filter has looked at it.
struct Sample: Equatable, Sendable {
    var lat: Double
    var lon: Double
    var accuracy: Double          // metres, negative when the position is invalid
    var speed: Double = -1        // metres per second, negative when unknown
    var course: Double = -1       // degrees from north, negative when unknown
    var date: Date

    var fix: Fix {
        Fix(lat: lat, lon: lon, accuracy: accuracy,
            speed: speed >= 0 ? speed : nil,
            heading: course >= 0 ? course : nil,
            t: Int64((date.timeIntervalSince1970 * 1000).rounded()))
    }
}

/// A position in the shape the page expects: `window.mosswalkNative.locations([fix])`.
struct Fix: Codable, Equatable, Sendable {
    var lat: Double
    var lon: Double
    var accuracy: Double
    var speed: Double?            // null in JavaScript when unknown, like navigator.geolocation
    var heading: Double?
    var t: Int64                  // milliseconds since 1970

    var js: [String: Any] {
        var object: [String: Any] = ["lat": lat, "lon": lon, "accuracy": accuracy, "t": NSNumber(value: t)]
        if let speed { object["speed"] = speed } else { object["speed"] = NSNull() }
        if let heading { object["heading"] = heading } else { object["heading"] = NSNull() }
        return object
    }
}
