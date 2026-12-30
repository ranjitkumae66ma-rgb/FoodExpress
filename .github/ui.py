"""स्क्रीन पर text जाँचता है (न मिले तो fail); दूसरा argument हो तो उस पर tap करता है"""
import re, subprocess, sys, xml.etree.ElementTree as ET

def adb(*args):
    return subprocess.check_output(['adb', *args]).decode()

adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
nodes = list(ET.fromstring(adb('shell', 'cat', '/sdcard/ui.xml')).iter('node'))
print('screen:', [n.get('text') for n in nodes if n.get('text')])

def find(text):
    for n in nodes:
        if n.get('text') == text:
            return n
    sys.exit('missing: ' + text)

find(sys.argv[1])
if len(sys.argv) > 2:
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', find(sys.argv[2]).get('bounds')))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
