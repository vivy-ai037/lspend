#!/usr/bin/env python3
import os
import requests

FISH_API_KEY = os.getenv("FISH_API_KEY", "sk-fish-92cAPLn4FEjK8pfwIkC6nkrmd120gc0c0bKECmUZJ344Zmvtm")

headers = {
    "Authorization": f"Bearer {FISH_API_KEY}",
    "Content-Type": "application/json",
}

payload = {
    "text": "測試 WAV 格式語音，你好呀我係 Vivy",
    "model": "71148d4a209d4f29bf1e5d9b6e5e6a7b",
    "format": "wav",
    "stream": False,
    "normalize": True,
    "latency": "normal",
}

resp = requests.post("https://api.fish.audio/v1/tts", headers=headers, json=payload, timeout=30)
resp.raise_for_status()

with open("/tmp/fish_tts_test.wav", "wb") as f:
    f.write(resp.content)

print("WAV 生成成功，大小:", len(resp.content), "bytes")
