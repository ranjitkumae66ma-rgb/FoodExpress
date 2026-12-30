#!/usr/bin/env bash
# APK इंस्टॉल करके खोलता है, लॉगिन स्क्रीन और भाषा बदलना जाँचता है
set -ex
adb install zesto.apk
adb logcat -c
adb shell monkey -p com.foodexpress.app -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > screen.png
python3 .github/ui.py "OTP भेजें" "English"
sleep 3
adb exec-out screencap -p > screen-english.png
python3 .github/ui.py "Send OTP"
python3 .github/ui.py "Send OTP" "Send OTP"
sleep 3
python3 .github/ui.py "Enter a valid 10-digit mobile number."
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|E ReactNativeJS" logcat.txt; then exit 1; fi
adb shell pidof com.foodexpress.app
