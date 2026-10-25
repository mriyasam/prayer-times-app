import Foundation

@MainActor
final class AppModel: ObservableObject {
    @Published var prayerTimes: [PrayerTime] = []
    @Published var prayerStatuses: [PrayerName: PrayerStatus] = [:]
    @Published var workSessions: [WorkSession] = []
    @Published var adhanAlerts = true
    @Published var workReminders = true
    @Published var soundEnabled = true
    @Published var vibrationEnabled = true
    @Published var temperatureUnit = "°F"
    @Published var workStartMinutes = 9 * 60
    @Published var workEndMinutes = 17 * 60
    @Published var remindBeforeMinutes = 10

    private let defaults = UserDefaults.standard
    private let sharedDefaults = UserDefaults(suiteName: "group.com.example.DarulIlm")

    init() {
        load()
        refreshPrayerTimes()
    }

    var activeWorkSession: WorkSession? {
        workSessions.first(where: { $0.clockOut == nil })
    }

    var nextPrayer: PrayerTime? {
        prayerTimes.first(where: { $0.date > Date() }) ?? prayerTimes.first
    }

    func refreshPrayerTimes(for date: Date = Date()) {
        prayerTimes = PrayerSchedule.sample(for: date)
        writeWidgetSnapshot()
    }

    func setStatus(_ status: PrayerStatus, for prayer: PrayerName) {
        prayerStatuses[prayer] = status
        persist()
    }

    func toggleClock() {
        if let index = workSessions.firstIndex(where: { $0.clockOut == nil }) {
            workSessions[index].clockOut = Date()
        } else {
            workSessions.insert(WorkSession(clockIn: Date()), at: 0)
        }
        persist()
    }

    func persist() {
        defaults.set(try? JSONEncoder().encode(prayerStatuses), forKey: "prayerStatuses")
        defaults.set(try? JSONEncoder().encode(workSessions), forKey: "workSessions")
        defaults.set(adhanAlerts, forKey: "adhanAlerts")
        defaults.set(workReminders, forKey: "workReminders")
        defaults.set(soundEnabled, forKey: "soundEnabled")
        defaults.set(vibrationEnabled, forKey: "vibrationEnabled")
        defaults.set(temperatureUnit, forKey: "temperatureUnit")
        defaults.set(workStartMinutes, forKey: "workStartMinutes")
        defaults.set(workEndMinutes, forKey: "workEndMinutes")
        defaults.set(remindBeforeMinutes, forKey: "remindBeforeMinutes")
    }

    private func load() {
        if let data = defaults.data(forKey: "prayerStatuses"),
           let decoded = try? JSONDecoder().decode([PrayerName: PrayerStatus].self, from: data) {
            prayerStatuses = decoded
        }
        if let data = defaults.data(forKey: "workSessions"),
           let decoded = try? JSONDecoder().decode([WorkSession].self, from: data) {
            workSessions = decoded
        }
        if defaults.object(forKey: "adhanAlerts") != nil { adhanAlerts = defaults.bool(forKey: "adhanAlerts") }
        if defaults.object(forKey: "workReminders") != nil { workReminders = defaults.bool(forKey: "workReminders") }
        if defaults.object(forKey: "soundEnabled") != nil { soundEnabled = defaults.bool(forKey: "soundEnabled") }
        if defaults.object(forKey: "vibrationEnabled") != nil { vibrationEnabled = defaults.bool(forKey: "vibrationEnabled") }
        temperatureUnit = defaults.string(forKey: "temperatureUnit") ?? temperatureUnit
        workStartMinutes = defaults.object(forKey: "workStartMinutes") as? Int ?? workStartMinutes
        workEndMinutes = defaults.object(forKey: "workEndMinutes") as? Int ?? workEndMinutes
        remindBeforeMinutes = defaults.object(forKey: "remindBeforeMinutes") as? Int ?? remindBeforeMinutes
    }

    private func writeWidgetSnapshot() {
        guard let nextPrayer else { return }
        sharedDefaults?.set(nextPrayer.name.rawValue, forKey: "nextPrayerName")
        sharedDefaults?.set(nextPrayer.date, forKey: "nextPrayerDate")
    }
}

