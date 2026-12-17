#!/usr/bin/env python3
"""Fish Audio TTS 測試腳本"""
import os
import sys
import requests

FISH_API_KEY = os.getenv("FISH_API_KEY")
FISH_API_URL = "https://api.fish.audio/v1/tts"

# 使用統一的 Voice ID (與 Hermes config 一致)
DEFAULT_VOICE_ID = "faccba1a8ac54016bcfc02761285e67f"
DEFAULT_MODEL = "s3-pro-free"

def tts(text, voice_id=DEFAULT_VOICE_ID, model=DEFAULT_MODEL, output="/tmp/fish_tts_test.mp3", format="mp3"):
    if not FISH_API_KEY:
        print("❌ 錯誤：未設定 FISH_API_KEY 環境變數")
        print("   請先執行：export FISH_API_KEY=你的_API_KEY")
        return False

    headers = {
        "Authorization": f"Bearer {FISH_API_KEY}",
        "Content-Type": "application/json",
    }

    payload = {
        "text": text,
        "voice_id": voice_id,
        "model": model,
        "format": format,
        "stream": False,
        "normalize": True,
        "latency": "normal",
    }

    print(f"🎤 正在呼叫 Fish Audio TTS...")
    print(f"   模型：{model}")
    print(f"   格式：{format}")
    print(f"   文字：{text}")
    
    try:
        resp = requests.post(FISH_API_URL, headers=headers, json=payload, timeout=30)
        resp.raise_for_status()
        
        with open(output, "wb") as f:
            f.write(resp.content)
        
        file_size = os.path.getsize(output)
        print(f"✅ 語音已生成：{output}")
        print(f"   檔案大小：{file_size} bytes")
        return True
    except requests.exceptions.HTTPError as e:
        if resp.status_code == 401:
            print("❌ 認證失敗：API Key 可能錯誤或已過期")
        elif resp.status_code == 403:
            print("❌ 權限不足：API Key 沒有 TTS 權限")
        else:
            print(f"❌ HTTP 錯誤 {resp.status_code}：{e}")
        return False
    except Exception as e:
        print(f"❌ 發生錯誤：{e}")
        return False

if __name__ == "__main__":
    text = sys.argv[1] if len(sys.argv) > 1 else "呢筆已記入喎 HK$65，記得留住 30% 儲蓄目標呀"
    voice_id = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_VOICE_ID
    model = sys.argv[3] if len(sys.argv) > 3 else DEFAULT_MODEL
    fmt = sys.argv[4] if len(sys.argv) > 4 else "mp3"
    success = tts(text, voice_id, model, format=fmt)
    sys.exit(0 if success else 1)
