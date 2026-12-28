import CoreLocation
import CoreMotion
import UIKit

/// Location and motion. Once the page says "start", it keeps recording with the phone locked until
/// the page says "pause".
@MainActor
final class LocationRecorder: NSObject, CLLocationManagerDelegate {
    var onFix: @MainActor (Fix) -> Void = { _ in }
    var onStatus: @MainActor () -> Void = {}

    private let manager = CLLocationManager()
    private let motion = CMMotionActivityManager()
    private let defaults = UserDefaults.standard
    private var filter = TravelFilter()
    private var running = false                  // should be recording in this run of the app
    private var motionOn = false
    private var resting: Task<Void, Never>?      // set while resting, or about to
    private var askedPrecise = false
    private var lastKept: Sample?
    private var pocketFixes = 0                  // kept while the app was off screen

    /// Survives a relaunch, so a walk carries on if iOS closed the app.
    private var recording: Bool {
        get { defaults.bool(forKey: "recording") }
        set { defaults.set(newValue, forKey: "recording") }
    }

    override init() {
        super.init()
        manager.delegate = self
    }

    var status: [String: Any] {
        ["authorized": Self.name(manager.authorizationStatus),
         "precise": manager.accuracyAuthorization == .fullAccuracy]
    }

    /// The page asked for location. The first time, iOS asks "While Using the App".
    func start() {
        recording = true
        running = true
        lastKept = nil
        filter.start(at: Date())
        if manager.authorizationStatus == .notDetermined {
            manager.requestWhenInUseAuthorization()      // recording begins in the delegate callback
        } else {
            begin()
        }
        onStatus()
    }

    func pause() {
        recording = false
        running = false
        lastKept = nil
        stop()
    }

    /// iOS relaunched the app in the background (needs Always): carry on if recording was on.
    func resumeInBackground() {
        guard recording else { return }
        running = true
        filter.start(at: Date(), placing: false)
        begin()
    }

    /// Asks for Always only once recording has proven useful with the screen off, so that iOS can
    /// relaunch the app and carry on if it closes it. iOS shows the reason from Info.plist.
    func appBecameActive() {
        let fixes = pocketFixes
        pocketFixes = 0
        guard Self.shouldAskAlways(manager.authorizationStatus,
                                   asked: defaults.bool(forKey: "askedAlways"),
                                   pocketFixes: fixes) else { return }
        defaults.set(true, forKey: "askedAlways")
        manager.requestAlwaysAuthorization()
    }

    static func shouldAskAlways(_ status: CLAuthorizationStatus, asked: Bool, pocketFixes: Int) -> Bool {
        status == .authorizedWhenInUse && !asked && pocketFixes >= 30
    }

    /// The words the page uses for the permission.
    static func name(_ status: CLAuthorizationStatus) -> String {
        switch status {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .notDetermined: return "notDetermined"
        default: return "denied"
        }
    }

    // MARK: - Recording

    private var authorized: Bool {
        manager.authorizationStatus == .authorizedAlways || manager.authorizationStatus == .authorizedWhenInUse
    }

    private func begin() {
        guard running, authorized else { return }
        resting?.cancel()
        resting = nil
        manager.stopUpdatingLocation()                        // a restart makes iOS send a current fix
        manager.activityType = .fitness
        manager.pausesLocationUpdatesAutomatically = false    // iOS would not resume them by itself
        manager.allowsBackgroundLocationUpdates = true
        manager.showsBackgroundLocationIndicator = true
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.distanceFilter = kCLDistanceFilterNone        // until the first fix arrives
        manager.startUpdatingLocation()
        if manager.authorizationStatus == .authorizedAlways {
            manager.startMonitoringSignificantLocationChanges()   // lets iOS relaunch the app
        }
        startMotion()
        if manager.accuracyAuthorization == .reducedAccuracy, !askedPrecise,
           UIApplication.shared.applicationState != .background {
            askedPrecise = true
            manager.requestTemporaryFullAccuracyAuthorization(withPurposeKey: "ClearClouds", completion: nil)
        }
    }

    private func stop() {
        resting?.cancel()
        resting = nil
        manager.stopUpdatingLocation()
        manager.stopMonitoringSignificantLocationChanges()
        if motionOn {
            motion.stopActivityUpdates()
            motionOn = false
        }
    }

    private func received(_ samples: [Sample]) {
        guard running else { return }
        filter.precise = manager.accuracyAuthorization == .fullAccuracy
        filter.motionAvailable = CMMotionActivityManager.isActivityAvailable()
            && CMMotionActivityManager.authorizationStatus() == .authorized
        for sample in samples {
            guard filter.judge(sample) == .keep else { continue }
            if manager.distanceFilter == kCLDistanceFilterNone { manager.distanceFilter = 5 }
            if sample.speed > 0.8 { wake() }
            if UIApplication.shared.applicationState == .background { pocketFixes += 1 }
            lastKept = sample
            onFix(sample.fix)
        }
    }

    private func authorizationChanged() {
        if running {
            if authorized { begin() } else { stop() }
        }
        onStatus()
    }

    // MARK: - Motion and battery

    private func startMotion() {
        guard !motionOn, CMMotionActivityManager.isActivityAvailable() else { return }
        motionOn = true
        motion.startActivityUpdates(to: .main) { [weak self] activity in
            guard let activity else { return }
            let movement = Movement(walking: activity.walking, running: activity.running,
                                    cycling: activity.cycling, automotive: activity.automotive,
                                    stationary: activity.stationary, confident: activity.confidence != .low)
            MainActor.assumeIsolated { self?.moved(movement) }
        }
    }

    private func moved(_ movement: Movement) {
        filter.update(movement)
        if movement.walking || movement.running || movement.cycling {
            wake()
        } else if movement.stationary || movement.automotive {
            restLater()
        }
    }

    /// Sitting still or riding for three minutes: coarse location is enough and saves battery.
    private func restLater() {
        guard resting == nil else { return }
        resting = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 180_000_000_000)
            guard !Task.isCancelled else { return }
            self?.manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            self?.manager.distanceFilter = 50
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 300_000_000_000)
                guard !Task.isCancelled else { return }
                self?.stillHere()
            }
        }
    }

    /// A phone lying still sends nothing, but the page counts time at a place (for campfires) from
    /// the fixes it gets. So while the motion chip says "still", repeat the last one now and then.
    private func stillHere() {
        guard running, filter.movement.stationary, !filter.inVehicle, var sample = lastKept else { return }
        sample.date = Date()
        sample.speed = 0
        onFix(sample.fix)
    }

    private func wake() {
        guard let task = resting else { return }
        task.cancel()
        resting = nil
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.distanceFilter = 5
    }

    // MARK: - CLLocationManagerDelegate (called on the main thread, where the manager was made)

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        MainActor.assumeIsolated { self.authorizationChanged() }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        let samples = locations.map {
            Sample(lat: $0.coordinate.latitude, lon: $0.coordinate.longitude,
                   accuracy: $0.horizontalAccuracy, speed: $0.speed, course: $0.course, date: $0.timestamp)
        }
        MainActor.assumeIsolated { self.received(samples) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // Usually "no fix yet". Updates carry on, and a refusal arrives as an authorization change.
    }
}
