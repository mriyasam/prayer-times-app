import Foundation

enum PrayerName: String, CaseIterable, Codable, Identifiable {
    case fajr = "Fajr"
    case sunrise = "Sunrise"
    case dhuhr = "Dhuhr"
    case asr = "Asr"
    case maghrib = "Maghrib"
    case isha = "Isha"

    var id: String { rawValue }
    var isTrackable: Bool { self != .sunrise }
}

enum PrayerStatus: String, CaseIterable, Codable, Identifiable {
    case done = "Done"
    case late = "Late"
    case missed = "Missed"

    var id: String { rawValue }
}

struct PrayerTime: Identifiable, Codable, Equatable {
    let name: PrayerName
    let date: Date

    var id: PrayerName { name }
}

struct WorkSession: Identifiable, Codable, Equatable {
    let id: UUID
    let clockIn: Date
    var clockOut: Date?

    init(id: UUID = UUID(), clockIn: Date, clockOut: Date? = nil) {
        self.id = id
        self.clockIn = clockIn
        self.clockOut = clockOut
    }

    var duration: TimeInterval {
        (clockOut ?? Date()).timeIntervalSince(clockIn)
    }
}

