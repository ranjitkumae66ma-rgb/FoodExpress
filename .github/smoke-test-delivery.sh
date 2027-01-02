#!/usr/bin/env bash
# डिलीवरी ऐप: इंस्टॉल, सीधा लॉगिन स्क्रीन, भाषा बदलना
set -ex
swipe_up() {
  size=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1)
  adb shell input swipe $((${size%x*}/2)) $((${size#*x}*3/4)) $((${size%x*}/2)) $((${size#*x}/4)) 400
}
adb install zesto-delivery.apk
adb logcat -c
adb shell monkey -p com.foodexpress.delivery -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > screen.png
python3 .github/ui.py "English" "English"
sleep 3
python3 .github/ui.py "📤 Share"
swipe_up
sleep 1
swipe_up
sleep 2
python3 .github/ui.py "Send OTP" "Send OTP"
sleep 3
swipe_up
sleep 2
python3 .github/ui.py "Enter a valid 10-digit mobile number."
adb exec-out screencap -p > screen-login.png
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|E ReactNativeJS" logcat.txt; then exit 1; fi
adb shell pidof com.foodexpress.delivery
