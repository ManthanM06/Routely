# TranzMetMMR mobile

This is the SDK 58 Expo Router client for the existing planner. MapLibre requires a development build. Expo Go cannot load the native module.

## Android setup

Use Node 24, JDK 17, Android Studio with SDK platform tools, and an Android Virtual Device or a USB debugging device. On Linux with the default SDK location, configure the shell before running adb or the Android build.

```sh
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
adb devices -l
```

Start an AVD from Device Manager or connect and authorize a USB device. Run these commands from the repository root in separate terminals. Use npm ci once after checkout or a lockfile change.

**Primary server**

```sh
npm --prefix Backend ci
npm --prefix Backend run dev
```

**Optional 80 mm simulator**

```sh
node Mobile/scripts/flood.cjs
```

**Android emulator**

```sh
cd Mobile
npm ci
npm run android
```

**USB device** (instead of the emulator commands)

```sh
adb reverse tcp:3000 tcp:3000
adb reverse tcp:3001 tcp:3001
adb reverse tcp:8081 tcp:8081
cd Mobile
npm ci
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3000 npx expo run:android --device
```

For subsequent JS-only sessions run `npm start` in Mobile. With USB, keep the reverse tunnels and run `EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3000 npm start -- --localhost`. Rebuild after plugin or native dependency changes. For iOS, use a Mac with Xcode and run `npm run ios`.

## Connections

Android emulators default to 10.0.2.2 and iOS simulators to 127.0.0.1. For Wi-Fi put the development computer's reachable LAN address in Mobile/.env.local and restart Metro. Supply the origin without an /api suffix.

```dotenv
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:3000
EXPO_PUBLIC_FLOOD_API_URL=http://192.168.1.20:3001
```

Use a trusted private network. These development servers have shared, unauthenticated write endpoints. APP_ENV=production disables the development Android cleartext setting. Use HTTPS for deployed services. EXPO_PUBLIC_MAP_STYLE_URL may point at a MapLibre style JSON. The default is OpenFreeMap Positron or Dark, selected by device theme. ArcGIS supplies landmark suggestions and resolution. Station search uses /api/v1/stations. Map tiles and new landmark searches require a connection.

## Contract and data

The versioned types in src/types/v2.ts match [the frozen backend contract](../Backend/api/V2.md). Sorting is local. The 160 mm and Mega Block switches are request-scoped. The backend's 80 mm event uses a separate process on port 3001 because writing to the main disruptions endpoint would replace all users' events. The client checks that the simulation is present before planning. Overrides with a custom primary port must also set EXPO_PUBLIC_FLOOD_API_URL. Reports go to the selected planner and use the zero-based index in the full trip. They are process-local.

For the tested road distances, set MMR_ROADS in Backend/.env.local to the absolute path of the compiled regional binary. See [network instructions](../Backend/scripts/NETWORK.md). Without that file the backend may use geometric estimates. Scheduled trips are generated unless a compiled timetable is configured. Confirm platform assignments at the station.

AsyncStorage keeps the last eight searches and up to thirty saved journeys including their route data per server, plus a station directory. Open Saved to see a snapshot or use Plan again to refresh. No new offline routing is performed. Coordinates persist locally in unencrypted app storage. Clear app storage to reset all local history.

## Verification and device handoff

```sh
cd Mobile
npm run check
npx expo-doctor
npx expo config --type introspect
npx expo export --platform android
cd ..
npx impeccable detect Mobile/src/
```

The college fixture captures the two real 08:30 v2 alternatives with street coordinate arrays shortened to endpoints for offline tests. Native rendering, gestures and GPS require the following device checks.

1. With the app installed, run `npx agent-device devices --platform android`, then `npx agent-device open in.tranzmet.mmr --platform android` and `npx agent-device snapshot --platform android`.
2. Deny location and search Umesh Nagar, Dombivli West to Smt. Indira Gandhi College of Engineering, Ghansoli. Select 08:30 IST. Compare ₹45 and ₹10, the Thane FOB hint and door side. Drag through all three positions. Check camera framing after switching routes.
3. Save the walking option, enable airplane mode and reopen it from Saved. Confirm the offline status. Restore connectivity and replan.
4. Plan Dombivli East to Andheri West. Check 80 mm with the isolated simulator, then 160 mm and the Metro alternative. Confirm no Dadar rail option in the closure. Check Mega Block separately.
5. For Phase 3 review small-screen keyboard overlap, dark map legibility, tab and sheet focus order, large text, screen reader announcements, reduced motion, and platform confidence labels on hardware. Capture screenshots and reproduction steps for any failures.
