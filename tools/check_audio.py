# -*- coding: utf-8 -*-
"""Проверка озвучки: каждую запись распознаёт Whisper и сравнивает с текстом фразы,
плюс ищет обрыв в конце (у eleven_v4 бывает: после последнего слова нет тишины).

Запуск:  python check_audio.py <папка-audio>
Пишет <папка>/проверка.json и печатает подозрительные записи. Бесплатно (локально, процессор).
"""
import difflib, glob, json, os, re, subprocess, sys

FFMPEG = r"C:\Users\1\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0-full_build\bin\ffmpeg.exe"


def norm(s):
    s = re.sub(r"\[[^\]]*\]", " ", s).lower().replace("ё", "е")
    s = re.sub(r"[^а-яa-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def tail_ok(path):
    """Есть ли в конце файла тишина ≥0,05 с по −60 дБ (признак, что фраза не оборвана)."""
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", path, "-af", "silencedetect=n=-60dB:d=0.05", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    starts = re.findall(r"silence_start: ([0-9.]+)", r.stderr)
    ends = re.findall(r"silence_end: ([0-9.]+)", r.stderr)
    if not starts:
        return False
    if len(starts) > len(ends):                        # последняя тишина не закрыта — длится до конца файла
        return True
    # ffmpeg 9 закрывает тишину и на конце файла: тогда её конец совпадает с концом записи
    d = re.search(r"Duration: (\d+):(\d+):([0-9.]+)", r.stderr)
    dur = int(d.group(1)) * 3600 + int(d.group(2)) * 60 + float(d.group(3)) if d else 0
    return float(starts[-1]) < float(ends[-1]) and abs(float(ends[-1]) - dur) < 0.04


def main():
    folder = sys.argv[1]
    text = json.load(open(os.path.join(folder, "фразы-текст.json"), encoding="utf-8"))
    from faster_whisper import WhisperModel
    m = WhisperModel("small", device="cpu", compute_type="int8")
    res, bad = {}, []
    files = sorted(glob.glob(os.path.join(folder, "p*.mp3")))
    for i, f in enumerate(files, 1):
        pid = os.path.basename(f)[:-4]
        want = text.get(pid, "")
        segs, _ = m.transcribe(f, language="ru", beam_size=1)
        got = " ".join(s.text.strip() for s in segs)
        sim = difflib.SequenceMatcher(None, norm(want), norm(got)).ratio()
        tail = tail_ok(f)
        res[pid] = {"text": want, "heard": got, "sim": round(sim, 2), "tail_ok": tail}
        # звуки букв и одиночные слова Whisper слышит плохо — их не браковать по сходству
        short = len(norm(want)) <= 6
        if (sim < 0.7 and not short) or not tail:
            bad.append(pid)
        if i % 40 == 0:
            print(f"проверено {i}/{len(files)}", flush=True)
    json.dump(res, open(os.path.join(folder, "проверка.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"проверено {len(files)}, подозрительных {len(bad)}")
    for pid in bad:
        r = res[pid]
        print(f"  {pid} sim={r['sim']} хвост={'ок' if r['tail_ok'] else 'ОБРЫВ'} | ждали: {r['text']} | слышно: {r['heard']}")


if __name__ == "__main__":
    main()
