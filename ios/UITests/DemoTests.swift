import CoreLocation
import XCTest

/// Drives towards a real camera and photographs what the driver would see. It never taps the report button.
final class DemoTests: XCTestCase {
    private let camera = CLLocationCoordinate2D(latitude: 18.25574, longitude: 99.54924), pace = 22.8 // m/s, 82 km/h
    private var metresLeft = 900.0

    private func shoot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a)
    }
    /// Moves slower than the reported speed, so the camera stays ahead long enough to photograph.
    private func drive(_ seconds: Int, step: Double) {
        for _ in 0..<seconds {
            let at = CLLocationCoordinate2D(latitude: camera.latitude - metresLeft / 111_195, longitude: camera.longitude)
            XCUIDevice.shared.location = XCUILocation(location: CLLocation(coordinate: at, altitude: 200, horizontalAccuracy: 5, verticalAccuracy: 5, course: 0, speed: pace, timestamp: .now))
            metresLeft -= step; Thread.sleep(forTimeInterval: 1)
        }
    }
    private func allow(_ owner: XCUIApplication) {
        for word in ["Allow While Using App", "อนุญาตขณะใช้แอป", "Allow", "อนุญาต"] {
            let b = owner.alerts.buttons[word]
            if b.waitForExistence(timeout: 2) { b.tap(); return }
        }
    }

    func testDrive() {
        let app = XCUIApplication(), home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        app.launchArguments = ["-AppleLanguages", "(th)", "-AppleLocale", "th_TH"]
        drive(1, step: 0); app.launch()
        let go = app.webViews.buttons["ออกเดินทาง"]
        XCTAssertTrue(go.waitForExistence(timeout: 60)); Thread.sleep(forTimeInterval: 6)
        shoot("1-start"); go.tap()
        allow(home); allow(app); allow(home); shoot("2-after-permission")
        drive(14, step: 10); shoot("3-driving")
        drive(Int((metresLeft - 420) / 10), step: 10); drive(5, step: 2); shoot("4-camera-ahead")
        XCUIDevice.shared.orientation = .landscapeLeft; drive(5, step: 2); shoot("5-landscape")
        XCUIDevice.shared.orientation = .portrait; drive(3, step: 2)
        XCUIDevice.shared.press(.home); drive(6, step: 2); shoot("6-other-app")
        home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.2); drive(3, step: 2); shoot("7-island-open")
        home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8)).tap(); drive(2, step: 1)
        home.coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.0)).press(forDuration: 0.1, thenDragTo: home.coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.9)))
        drive(4, step: 1); shoot("8-lock-screen"); allow(home)
        drive(75, step: 1) // time for the workflow to photograph the CarPlay window
    }
}
