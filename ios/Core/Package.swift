// swift-tools-version:5.9
import PackageDescription
let package = Package(name: "DriveCore", platforms: [.iOS(.v17), .macOS(.v13)],
    products: [.library(name: "DriveCore", targets: ["DriveCore"])],
    targets: [.target(name: "DriveCore"), .testTarget(name: "DriveCoreTests", dependencies: ["DriveCore"], resources: [.copy("cases.json")])])
