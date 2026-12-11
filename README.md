# Planets for Kids 🚀

A 3D solar system for small children, as an Android app: tap a planet and a little rocket flies you there.

The earlier Windows version (Java, jMonkeyEngine) is no longer maintained. Its last state is the tag [`desktop-final`](../../tree/desktop-final), and the [v1.0.0 release](../../releases/tag/v1.0.0) still has its download.

It is a small web page (Three.js) shown full screen inside an Android app. The app asks for no permissions,
not even internet: every file comes from inside the app.

## Layout

| Path | What it is |
|------|------------|
| `app/src/main/assets/www/` | The simulation: `index.html`, `style.css`, `app.js`, `textures.js`, `three.module.min.js` (Three.js r160, MIT) |
| `app/src/main/java/.../MainActivity.java` | Shows the page full screen and serves its files |
| `store/` | Play Store texts, icon, feature graphic and screenshots |
| `PRIVACY.md` | Privacy policy |
| `upload-key.jks`, `keystore.properties` | Google Play upload key and its password. **Not in git. Keep a backup.** |

## Build

Needs JDK 17 or newer and the Android SDK (path in `local.properties`).

```bash
./gradlew bundleRelease     # app/build/outputs/bundle/release/app-release.aab  (for Google Play)
./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk     (to install directly)
```

For every new upload to Google Play, raise `versionCode` in `app/build.gradle` by one.

## Try the page in a desktop browser

```bash
cd app/src/main/assets/www && python3 -m http.server 8765
```

Then open `http://localhost:8765`. Add `?select=3&lang=de` to start at Earth in German.

## Test on the emulator

```bash
~/Android/Sdk/emulator/emulator -avd planets -gpu swiftshader_indirect
~/Android/Sdk/platform-tools/adb install -r app/build/outputs/apk/release/app-release.apk
```

## Support

If your kids had fun with this, you can [buy me a coffee on Ko-fi](https://ko-fi.com/arthur9366) ☕

## License

[MIT](LICENSE). Three.js, which the app includes, is also MIT.
