import os
import time
import urllib.request
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

extra = [u.strip() for u in os.environ.get("FOD_KEEPALIVE_URLS", "").split(",") if u.strip()]
urls = [
    "http://localhost:4000/health",
    "http://localhost:3000",
    *extra,
]

print("Tunnel keepalive daemon started...", flush=True)

while True:
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "FOD-KeepAlive/1.0"})
            with urllib.request.urlopen(req, timeout=8, context=ctx) as resp:
                pass
        except Exception:
            pass
    time.sleep(20)
