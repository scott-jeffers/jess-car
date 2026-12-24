# Jess Car for iPhone

The website, wrapped as an iPhone app with [Capacitor](https://capacitorjs.com). The one thing the app adds is Bluetooth: Safari has none, so the app supplies it and the site's code reader (`js/obd.js`) runs unchanged.

| Path | What it is |
|---|---|
| `build.mjs` | Copies the site into `www/` and adds the files below |
| `src/web-bluetooth.js` | The part of Web Bluetooth the site uses, backed by the iPhone's Bluetooth |
| `src/picker.js` | "Choose your reader" sheet |
| `ios/` | Xcode project (app icon, permission messages) |
| `test/` | Runs the real code reader over the Bluetooth layer with a fake reader |

Needs Node 24. `npm ci`, `npm test`, then `npm run sync`. On a Mac, open `ios/App/App.xcodeproj`.

No Mac: `.github/workflows/ios.yml` builds the app on GitHub's Mac, starts it in an iPhone simulator and saves screenshots. The simulator has no Bluetooth, so reading codes needs a real iPhone and reader.

**Not done yet:** signing and TestFlight upload (needs an Apple Developer membership), and a test with a real reader.
