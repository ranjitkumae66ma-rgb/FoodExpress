#!/usr/bin/env bash
# APK इंस्टॉल करके खोलता है; क्रैश होने पर build रुक जाता है
set -ex
adb install zesto.apk
adb logcat -c
adb shell monkey -p com.foodexpress.app -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > screen.png
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|E ReactNativeJS" logcat.txt; then exit 1; fi
adb shell pidof com.foodexpress.app
adb shell uiautomator dump /sdcard/ui.xml
adb shell cat /sdcard/ui.xml | grep "OTP"
