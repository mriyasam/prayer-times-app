import SwiftUI

@main
struct DarulIlmApp: App {
    @StateObject private var model = AppModel()
    @StateObject private var location = LocationManager()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .environmentObject(location)
                .tint(AppTheme.sage)
        }
    }
}

