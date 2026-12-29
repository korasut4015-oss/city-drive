import ActivityKit
import AVFoundation
import CoreLocation
import DriveCore
import UIKit

/// Keeps watching the road while Google Maps, music or the lock screen is in front, and feeds the CarPlay card.
@MainActor final class Drive: NSObject, @preconcurrency CLLocationManagerDelegate, @preconcurrency AVSpeechSynthesizerDelegate {
    private let gps = CLLocationManager(), voice = AVSpeechSynthesizer()
    private var running = false, limit = 90, sound = "voice", car = "f3f4f5"
    private var cameras: [Spot] = [], events: [Spot] = [], checks: [Spot] = [], reportsURL: URL?
    private var lookout = Lookout(), card: Activity<DriveAttributes>?, shown: DriveAttributes.ContentState?, shownAt = Date.distantPast
    var onFix: ((CLLocation) -> Void)?, onDenied: (() -> Void)?
    private var over = false, reload: Task<Void, Never>?

    override init() {
        super.init()
        gps.delegate = self; gps.desiredAccuracy = kCLLocationAccuracyBestForNavigation; gps.activityType = .automotiveNavigation
        gps.pausesLocationUpdatesAutomatically = false
        voice.delegate = self
        for old in Activity<DriveAttributes>.activities { Task { await old.end(nil, dismissalPolicy: .immediate) } } // left over if the app was closed mid-trip
    }

    /// The page tells the app about the trip, the settings and everything worth warning about.
    func update(_ m: [String: Any]) {
        func spots(_ key: String) -> [Spot]? {
            (m[key] as? [[Any]])?.compactMap { r in
                guard r.count == 5, let lat = r[0] as? Double, let lon = r[1] as? Double, let limit = r[2] as? Int, let kind = r[3] as? String, let until = r[4] as? Double else { return nil }
                return Spot(Point(lat, lon), limit: limit, kind: kind, until: until > 0 ? Date(timeIntervalSince1970: until / 1000) : nil)
            }
        }
        cameras = spots("cams") ?? cameras; events = spots("events") ?? events; checks = spots("checks") ?? checks
        limit = m["limit"] as? Int ?? limit; sound = m["sound"] as? String ?? sound
        if let paint = m["paint"] as? String { car = paint }
        reportsURL = (m["reports"] as? String).flatMap(URL.init(string:)).flatMap { $0.host == "firestore.googleapis.com" ? $0 : nil }
        let wanted = m["running"] as? Bool ?? false
        if wanted != running { wanted ? start() : stop() }
    }

    private func start() {
        running = true; over = false; lookout = Lookout()
        UIApplication.shared.isIdleTimerDisabled = true
        if gps.authorizationStatus == .notDetermined { gps.requestWhenInUseAuthorization() }
        gps.allowsBackgroundLocationUpdates = true; gps.showsBackgroundLocationIndicator = true
        gps.startUpdatingLocation(); checkAllowed()
        let state = DriveAttributes.ContentState(speed: 0, limit: limit)
        let paints = ["f3f4f5", "101113", "8f969c", "4b5157", "b3121d", "1450a8", "e8b400"]
        card = try? Activity.request(attributes: DriveAttributes(car: "car-" + (paints.contains(car) ? car : "f3f4f5")), content: .init(state: state, staleDate: .now + 30))
        reload = Task { [weak self] in while !Task.isCancelled { await self?.loadReports(); try? await Task.sleep(for: .seconds(120)) } }
    }

    private func stop() {
        running = false; gps.stopUpdatingLocation(); gps.allowsBackgroundLocationUpdates = false
        UIApplication.shared.isIdleTimerDisabled = false
        reload?.cancel(); reload = nil
        let old = card; card = nil; shown = nil
        Task { await old?.end(nil, dismissalPolicy: .immediate) }
    }

    private func loadReports() async {
        guard let url = reportsURL else { return }
        var ask = URLRequest(url: url); ask.httpMethod = "POST"; ask.httpBody = reportsQuery(now: .now); ask.setValue("application/json", forHTTPHeaderField: "Content-Type")
        guard let (data, answer) = try? await URLSession.shared.data(for: ask), (answer as? HTTPURLResponse)?.statusCode == 200, let list = checkpoints(from: data, now: .now) else { return }
        checks = list
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations list: [CLLocation]) {
        guard running, let fix = list.last, fix.horizontalAccuracy >= 0 else { return }
        if UIApplication.shared.applicationState != .background { onFix?(fix) }
        guard fix.horizontalAccuracy <= 50, fix.timestamp.timeIntervalSinceNow > -5 else { return }
        let speed = max(0, fix.speed), kmh = Int((speed * 3.6).rounded())
        let near = lookout.see(Point(fix.coordinate.latitude, fix.coordinate.longitude), speed: speed, course: fix.course >= 0 ? fix.course : nil, now: .now, cameras: cameras, live: checks + events)
        let top = near.map { $0.spot.limit > 0 ? min($0.spot.limit, limit) : limit } ?? limit, was = over
        over = kmh > top || (over && kmh > top - 3)
        if let text = near?.warn { say(text) } else if over && !was { say("เร็วเกินกำหนด") }
        show(.init(speed: kmh, limit: top, alert: near?.spot.name, kind: near?.spot.kind, metres: near.map { max(10, Int(($0.distance / 10).rounded()) * 10) }))
    }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) { if running { checkAllowed() } }
    private func checkAllowed() { if [.denied, .restricted].contains(gps.authorizationStatus) { onDenied?() } }
    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {}

    private func show(_ state: DriveAttributes.ContentState) {
        let wait: TimeInterval = state.alert != shown?.alert ? 0 : state == shown ? 15 : 2 // often enough to follow the speed, rarely enough for iOS
        guard let card, Date.now.timeIntervalSince(shownAt) >= wait else { return }
        shown = state; shownAt = .now
        Task { await card.update(.init(state: state, staleDate: .now + 30)) }
    }

    /// The page speaks for itself while it is in front.
    private func say(_ text: String) {
        guard sound != "off", UIApplication.shared.applicationState != .active else { return }
        let line = AVAudioSession.sharedInstance()
        try? line.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers]); try? line.setActive(true)
        let words = AVSpeechUtterance(string: text); words.voice = AVSpeechSynthesisVoice(language: "th-TH")
        voice.stopSpeaking(at: .immediate); voice.speak(words)
    }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
}
