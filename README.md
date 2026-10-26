# Darul Ilm for iPhone

Prayer times, prayer tracking, Qibla, and work timesheets for iPhone. The active zero-cost version lives in `expo-app/` and runs in Expo Go. A native SwiftUI/WidgetKit prototype is preserved at the repository root for possible future App Store work.

## Test free on an iPhone with Expo Go

1. Install **Expo Go** from the iPhone App Store.
2. Put the iPhone and development computer on the same Wi-Fi network.
3. From `expo-app/`, run `npm install` once and then `npx expo start --lan`.
4. Scan the terminal QR code with the iPhone Camera app and open it in Expo Go.
5. Allow location access when Darul Ilm asks. Location is used locally for prayer times and Qibla.

Implemented in the Expo version:

- Offline prayer calculations using Muslim World League parameters
- Shafi and Hanafi Asr selection
- Live iPhone location and Qibla compass
- Daily prayer completion tracking stored on the phone
- Work clock-in/out history stored on the phone
- Work schedule and preference settings

The development computer must be running Expo while testing through Expo Go. A standalone TestFlight/App Store build requires Apple Developer Program membership.

## Native prototype

## Requirements

- macOS with Xcode 16 or newer
- iOS 17 or newer
- An Apple Developer Program membership for device distribution and TestFlight
- XcodeGen (`brew install xcodegen`)

## Open the project

1. Change the two placeholder bundle identifiers in `project.yml` from `com.example...` to identifiers owned by your Apple Developer account.
2. Change `group.com.example.DarulIlm` in both entitlement files to the matching App Group you create in Apple Developer.
3. Add a complete `AppIcon.appiconset` under `Resources/Assets.xcassets` before archiving.
4. Run `xcodegen generate` from this directory.
5. Open `DarulIlm.xcodeproj`, select your development team for both targets, and run on an iPhone.

## TestFlight

1. Create the app record in App Store Connect with the same bundle identifier.
2. In Xcode, select **Any iOS Device (arm64)**, then **Product > Archive**.
3. In Organizer, choose **Distribute App > App Store Connect > Upload**.
4. After processing, add the build to an internal TestFlight group. External testing requires Apple's beta review.

## What is implemented

- Five-tab SwiftUI interface matching the reviewed prototype
- Location permission flow and live compass heading
- Qibla bearing calculation to the Kaaba
- Local prayer schedule provider with a clean replacement point for an API or calculation library
- Daily prayer status tracking
- Work clock-in/out with local history
- Persisted notification, work-hour, and temperature preferences
- WidgetKit extension reading the shared next-prayer snapshot

## Production work still required

- Replace the sample prayer schedule with an audited calculation library or trusted API.
- Add local notification scheduling and Adhan audio that follows Apple notification rules.
- Add geofencing only after the user explicitly enables workplace reminders.
- Add Sign in with Apple if Google sign-in remains available, to satisfy App Store account-login expectations.
- Add privacy policy, support URL, final icons, screenshots, and App Store metadata.

