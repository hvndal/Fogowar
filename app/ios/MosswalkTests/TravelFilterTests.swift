import Foundation
import XCTest
@testable import Mosswalk

final class TravelFilterTests: XCTestCase {
    private let start = Date(timeIntervalSince1970: 1_000_000)

    /// A filter that has already put you on the map.
    private func filter(motion: Bool = true) -> TravelFilter {
        var filter = TravelFilter()
        filter.motionAvailable = motion
        filter.start(at: start)
        XCTAssertEqual(filter.judge(sample(0)), .keep)
        return filter
    }

    private func sample(_ seconds: Double, speed: Double = 1.4, accuracy: Double = 10, lat: Double = 51.5) -> Sample {
        Sample(lat: lat, lon: -0.1, accuracy: accuracy, speed: speed, date: start.addingTimeInterval(seconds))
    }

    func testWalkingCounts() {
        var f = filter()
        XCTAssertEqual(f.judge(sample(5)), .keep)
    }

    func testTheFirstFixPlacesYouHoweverYouMove() {
        var f = TravelFilter()
        f.update(Movement(automotive: true))
        f.start(at: start)
        XCTAssertEqual(f.judge(sample(0, speed: 25, accuracy: 400)), .keep)
        XCTAssertEqual(f.judge(sample(5, speed: 25)), .vehicle)
    }

    func testARelaunchInTheBackgroundHasNoSuchFreePass() {
        var f = TravelFilter()
        f.start(at: start, placing: false)
        XCTAssertEqual(f.judge(sample(0, accuracy: 400)), .vague)
    }

    func testBadPositionsAreDropped() {
        var f = filter()
        XCTAssertEqual(f.judge(sample(5, accuracy: -1)), .invalid)
        XCTAssertEqual(f.judge(sample(5, accuracy: 150)), .vague)
        XCTAssertEqual(f.judge(sample(-60)), .stale)
    }

    func testWithPreciseLocationOffVagueFixesStillShowTheArea() {
        var f = filter()
        f.precise = false
        XCTAssertEqual(f.judge(sample(600, speed: -1, accuracy: 3000)), .keep)
    }

    func testADriveStaysDroppedAtARedLightAndEndsWhenYouWalk() {
        var f = filter()
        f.update(Movement(automotive: true))
        f.update(Movement(stationary: true))
        XCTAssertEqual(f.judge(sample(5, speed: 0)), .vehicle)
        f.update(Movement(walking: true, confident: false))
        XCTAssertEqual(f.judge(sample(8, speed: 1)), .vehicle)
        f.update(Movement(walking: true))
        XCTAssertEqual(f.judge(sample(10, speed: 1)), .keep)
    }

    func testFastMeansABikeAndVeryFastNeverCounts() {
        var f = filter()
        XCTAssertEqual(f.judge(sample(5, speed: 8)), .vehicle)
        f.update(Movement(cycling: true))
        XCTAssertEqual(f.judge(sample(10, speed: 8)), .keep)
        XCTAssertEqual(f.judge(sample(15, speed: 14)), .vehicle)
    }

    func testWithoutMotionOnlySlowTravelCounts() {
        var f = filter(motion: false)
        XCTAssertEqual(f.judge(sample(5, speed: 3)), .keep)
        XCTAssertEqual(f.judge(sample(10, speed: 5)), .vehicle)
    }

    func testSpeedIsWorkedOutWhenIOSGivesNone() {
        var f = filter()
        // 0.002 degrees of latitude is about 222 m, in 10 seconds.
        XCTAssertEqual(f.judge(sample(10, speed: -1, lat: 51.502)), .vehicle)
        // Then 11 m in 10 seconds.
        XCTAssertEqual(f.judge(sample(20, speed: -1, lat: 51.5021)), .keep)
    }

    func testDistance() {
        XCTAssertEqual(TravelFilter.metres(sample(0), sample(1, lat: 51.501)), 111, accuracy: 1)
    }
}
