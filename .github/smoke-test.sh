#!/usr/bin/env bash
# APK इंस्टॉल करके खोलता है, लॉगिन स्क्रीन और भाषा बदलना जाँचता है
set -ex
# एमुलेटर की स्क्रीन के हिसाब से स्क्रॉल
size=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1)
W=${size%x*}; H=${size#*x}
swipe_up() { adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 400; }
swipe_down() { adb shell input swipe $((W/2)) $((H/4)) $((W/2)) $((H*3/4)) 400; }
adb install zesto.apk
adb logcat -c
adb shell monkey -p com.foodexpress.app -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > screen.png
# पहली स्क्रीन पर पैनल, फिर लॉगिन
python3 .github/ui.py "मालिक" "English"
sleep 3
adb exec-out screencap -p > screen-english.png
python3 .github/ui.py "🏪  Owner / Admin" "🏪  Owner / Admin"
sleep 3
swipe_up
sleep 1
swipe_up
sleep 2
python3 .github/ui.py "Send OTP" "Send OTP"
sleep 3
# लॉगिन कार्ड का संदेश बटन के नीचे आता है
swipe_up
sleep 2
python3 .github/ui.py "Enter a valid 10-digit mobile number."
swipe_down
sleep 1
swipe_down
sleep 1
swipe_down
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
