import CoreLocation
import XCTest
@testable import DarulIlm

final class QiblaCalculatorTests: XCTestCase {
    func testLondonBearingIsApproximately119Degrees() {
        let london = CLLocationCoordinate2D(latitude: 51.5074, longitude: -0.1278)
        XCTAssertEqual(QiblaCalculator.bearing(from: london), 119, accuracy: 2)
    }
}

