#!/usr/bin/env bash
# APK इंस्टॉल करके खोलता है, लॉगिन स्क्रीन और भाषा बदलना जाँचता है
set -ex
adb install zesto.apk
adb logcat -c
adb shell monkey -p com.foodexpress.app -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > screen.png
# पहली स्क्रीन पर पैनल, फिर लॉगिन
python3 .github/ui.py "मालिक" "English"
sleep 3
adb exec-out screencap -p > screen-english.png
python3 .github/ui.py "Customer" "Customer"
sleep 3
adb shell input swipe 500 1500 500 500
sleep 1
adb shell input swipe 500 1500 500 500
sleep 2
python3 .github/ui.py "Send OTP" "Send OTP"
sleep 3
# लॉगिन कार्ड का संदेश बटन के नीचे आता है
adb shell input swipe 500 1500 500 500
sleep 2
python3 .github/ui.py "Enter a valid 10-digit mobile number."
adb shell input swipe 500 500 500 1800
sleep 1
adb shell input swipe 500 500 500 1800
sleep 1
adb shell input swipe 500 500 500 1800
sleep 2
# शेयर बटन से Android की शेयर स्क्रीन खुलनी चाहिए
python3 .github/ui.py "📤 Share" "📤 Share"
sleep 5
adb shell dumpsys activity activities | grep -i -E "chooser|resolver"
adb shell input keyevent KEYCODE_BACK
sleep 2
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|E ReactNativeJS" logcat.txt; then exit 1; fi
adb shell pidof com.foodexpress.app
