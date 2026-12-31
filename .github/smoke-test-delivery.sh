#!/usr/bin/env bash
# डिलीवरी ऐप: इंस्टॉल, सीधा लॉगिन स्क्रीन, भाषा बदलना
set -ex
adb install zesto-delivery.apk
adb logcat -c
adb shell monkey -p com.foodexpress.delivery -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > screen.png
python3 .github/ui.py "English" "English"
sleep 3
python3 .github/ui.py "📤 Share"
adb shell input swipe 500 1500 500 500
sleep 1
adb shell input swipe 500 1500 500 500
sleep 2
python3 .github/ui.py "Send OTP" "Send OTP"
sleep 3
python3 .github/ui.py "Enter a valid 10-digit mobile number."
adb exec-out screencap -p > screen-login.png
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|E ReactNativeJS" logcat.txt; then exit 1; fi
adb shell pidof com.foodexpress.delivery
