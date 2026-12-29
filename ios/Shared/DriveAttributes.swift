import ActivityKit

/// What the CarPlay card and the lock screen show.
struct DriveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var speed: Int          // km/h
        var limit: Int          // the lower of the driver's own limit and the camera's
        var alert: String?      // what is ahead, e.g. a camera or a checkpoint
        var kind: String?
        var metres: Int?
    }
    var car: String             // image name
}
