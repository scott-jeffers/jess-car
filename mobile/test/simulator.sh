#!/bin/bash
# Opens the built app in an iPhone simulator, once per screen, and saves screenshots to shots/.
# Each screen is reached by a small script added to a copy of the app, never to the real build.
set -euo pipefail
APP=/tmp/dd/Build/Products/Debug-iphonesimulator/App.app
ID=com.jesscar.app
mkdir -p shots
UDID=$(xcrun simctl list devices available -j | python3 -c 'import json,sys; print(next(d["udid"] for v in json.load(sys.stdin)["devices"].values() for d in v if d["name"].startswith("iPhone")))')
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
shot() { # name, seconds to wait, page script
  rm -rf /tmp/t && mkdir /tmp/t && cp -R "$APP" /tmp/t/App.app
  JS="$3" python3 - <<'P'
import os
p="/tmp/t/App.app/public/index.html"; s=open(p).read()
open(p,"w").write(s.replace("</body>", "<script>addEventListener('load',()=>setTimeout(()=>{"+os.environ["JS"]+"},1500))</script></body>"))
P
  xcrun simctl uninstall "$UDID" $ID || true
  xcrun simctl install "$UDID" /tmp/t/App.app
  xcrun simctl launch "$UDID" $ID
  sleep "$2"
  xcrun simctl launch "$UDID" $ID >/dev/null # fails if the app has crashed
  xcrun simctl io "$UDID" screenshot "shots/$1.png"
}
shot 1-home 25 ""
shot 2-vin 25 "document.querySelector('#vin').value='1HGCV1F30JA000001';document.querySelector('#vin-form button[type=submit]').click()"
shot 3-codes 12 "document.querySelector('[data-tab=codes]').click()"
shot 4-connect 14 "document.querySelector('[data-tab=codes]').click();document.querySelector('#obd-connect').click()"
shot 5-checks 20 "const o={camera:!!navigator.mediaDevices?.getUserMedia,bluetooth:!!navigator.bluetooth?.requestDevice,location:'geolocation' in navigator,secure:isSecureContext,origin:location.origin};const t=async(n,u)=>{try{const r=await fetch(u,{headers:{Accept:'application/json'}});o[n]=r.status}catch(e){o[n]=String(e)}};Promise.all([t('vpic','https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/1HGCV1F30JA000001?format=json'),t('nhtsa','https://api.nhtsa.gov/recalls/recallsByVehicle?make=honda&model=accord&modelYear=2018'),t('epa','https://www.fueleconomy.gov/ws/rest/vehicle/menu/year'),t('bundled',document.querySelector('script[src*=app]').src.replace('js/app.js','data/yards.json'))]).then(()=>{document.body.innerHTML='<pre style=\"font-size:16px;padding:90px 16px\">'+JSON.stringify(o,null,1)+'</pre>'})"
