# -*- coding: utf-8 -*-
"""Озвучка фраз игры голосом Pavel'а (ElevenLabs, клон «Павел 5», eleven_v4).

Запуск:  python voice.py <фразы.json> <папка-выхода> [stability] [v4|v2]
фразы.json — {"id": "текст с тегами [excited] …", ...}; на каждую фразу — <id>.mp3.
Уже озвученные файлы пропускаются (повторный запуск не тратит знаки).

ПЛАТНО: каждый запуск тратит знаки подписки Pavel'а. Запускать только после его «да».
Ключ — ELEVEN_API_KEY_PAVEL из key.env движка, читается анкером (без анкера совпадёт чужой ключ).
"""
import json, os, re, sys, time
import requests

ENGINE = r"D:\Vault\1-Projects\AI content generation"
VOICE = "xyyGXKiyaUQ2RVlc18bA"          # «Павел 5» — голос по умолчанию на v4 (карточка 3-канон/персонажи/pavel.md)
MODEL = "eleven_v4"
# stability 0.35 вместо обычных 0.7: нужна яркая детская подача, теги эмоций слушаются сильнее
SETTINGS = {"stability": 0.35, "similarity_boost": 0.75, "use_speaker_boost": True}


def proxies_from_registry():
    """requests не видит системный прокси Windows (VPN Karing) — берём его из реестра."""
    if os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy"):
        return None
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Internet Settings") as k:
            if winreg.QueryValueEx(k, "ProxyEnable")[0]:
                server = winreg.QueryValueEx(k, "ProxyServer")[0]
                return {"https": f"http://{server}", "http": f"http://{server}"}
    except OSError:
        pass
    return None


def main():
    if len(sys.argv) < 3:
        sys.exit("Запуск: python voice.py <фразы.json> <папка-выхода> [stability]")
    phrases = json.load(open(sys.argv[1], encoding="utf-8"))
    out = sys.argv[2]
    if len(sys.argv) > 3:                       # для букв — ровнее и чётче (0.6), для фраз игры — 0.35
        SETTINGS["stability"] = float(sys.argv[3])
    model = MODEL
    if len(sys.argv) > 4 and sys.argv[4] == "v2":   # multilingual_v2 ровнее на одиночных буквах, без вздохов
        model = "eleven_multilingual_v2"
        SETTINGS.pop("use_speaker_boost", None)
    os.makedirs(out, exist_ok=True)
    env = open(os.path.join(ENGINE, "key.env"), encoding="utf-8").read()
    m = re.search(r"^ELEVEN_API_KEY_PAVEL\s*=\s*(\S+)", env, re.M)
    if not m:
        sys.exit("В key.env нет ELEVEN_API_KEY_PAVEL")
    s = requests.Session()
    s.headers.update({"xi-api-key": m.group(1).strip(), "Content-Type": "application/json"})
    px = proxies_from_registry()
    if px:
        s.proxies.update(px)
    todo = [(pid, t) for pid, t in phrases.items() if not os.path.exists(os.path.join(out, f"{pid}.mp3"))]
    print(f"всего фраз {len(phrases)}, озвучить {len(todo)}", flush=True)
    sent, done, failed = 0, 0, []

    def one(item):
        pid, text = item
        for attempt in range(3):
            try:
                r = s.post(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}",
                           json={"text": text, "model_id": model, "voice_settings": SETTINGS},
                           params={"output_format": "mp3_44100_128"}, timeout=180)
                if r.status_code == 200:
                    open(os.path.join(out, f"{pid}.mp3"), "wb").write(r.content)
                    return pid, text, None
                if r.status_code in (429, 500, 502, 503):
                    time.sleep(4 * (attempt + 1)); continue
                return pid, text, f"{r.status_code} {r.text[:200]}"
            except requests.RequestException as e:
                err = repr(e)[:120]; time.sleep(3)
        return pid, text, "сеть: " + err if 'err' in locals() else "повторы кончились"

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:              # Creator держит до 5 одновременных запросов
        for pid, text, err in ex.map(one, todo):
            done += 1
            if err:
                failed.append(pid); print(f"ОШИБКА {pid}: {err}", flush=True)
            else:
                sent += len(text)
            if done % 20 == 0 or done == len(todo):
                print(f"прогресс {done}/{len(todo)}", flush=True)
    # список записанных — игра по нему решает, играть запись или синтез
    ids = sorted(f[:-4] for f in os.listdir(out) if f.endswith(".mp3"))
    json.dump(ids, open(os.path.join(out, "index.json"), "w", encoding="utf-8"))
    print("отправлено знаков:", sent, "| ошибок:", len(failed), "| в index.json:", len(ids), flush=True)


if __name__ == "__main__":
    main()
