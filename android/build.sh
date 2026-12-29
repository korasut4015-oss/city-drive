#!/bin/bash
# Builds city-drive.apk. Needs: aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk-headless
# Keep key.jks: Android only installs an update signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf build; mkdir -p build/assets build/classes
cp -r ../{index.html,config.js,logos.js,trip.js,car.js,three.min.js,city.bin,scene-space.jpg,scene-dusk.jpg,cameras.json,cameras-osm.json,manifest.webmanifest,icon-180.png,icon-512.png,fonts} build/assets/
cp ../icon-512.png res/drawable/icon.png
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d build/classes $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A build/assets -I $JAR -F build/raw.apk
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 build/raw.apk build/aligned.apk
[ -f key.jks ] || keytool -genkeypair -keystore key.jks -storepass citydrive -alias app -keyalg RSA -keysize 2048 -validity 10000 -dname CN=CityDrive
apksigner sign --ks key.jks --ks-pass pass:citydrive --min-sdk-version 24 --out ../city-drive.apk build/aligned.apk
apksigner verify --min-sdk-version 24 --verbose ../city-drive.apk
