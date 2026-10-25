import Foundation

enum PrayerSchedule {
    // Replace this deterministic starter schedule with an audited calculation
    // library or API before production use.
    static func sample(for date: Date, calendar: Calendar = .current) -> [PrayerTime] {
        let times: [(PrayerName, Int, Int)] = [
            (.fajr, 5, 35),
            (.sunrise, 7, 4),
            (.dhuhr, 12, 18),
            (.asr, 15, 28),
            (.maghrib, 18, 2),
            (.isha, 19, 24)
        ]
        return times.compactMap { name, hour, minute in
            guard let value = calendar.date(bySettingHour: hour, minute: minute, second: 0, of: date) else { return nil }
            return PrayerTime(name: name, date: value)
        }
    }
}

