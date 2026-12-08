# -*- coding: utf-8 -*-
"""Вырезает саму букву из записи «Буква а.» (вариант 6) → вариант 8. Бесплатно, локально.

Версия 2 (08.12, после отзыва Pavel'а «в некоторых буквах слышно прошлое слово»):
граница ищется по энергии речевой полосы 300–8000 Гц, а не по паузе −40 дБ и не по разметке Whisper.
Разметка Whisper ошибалась на 50–80 мс и резала внутри «ва»; пауза по −40 дБ захватывала
хвост «буквы» (низкий гул ниже 300 Гц тянется до самой буквы).

Алгоритм:
1. Энергия полосы 300–8000 Гц кадрами по 5 мс (окно 20 мс).
2. Провал между словами — самый длинный участок ниже (пик − 32 дБ) в окне [0,25 с; конец − 0,12 с].
3. Начало буквы — конец провала. Для звонких согласных (Б В Г Д Ж З Л М Н Р Й) — смотрим назад:
   если низкая полоса 70–300 Гц поднялась раньше (предозвончение), начало там, но не раньше середины провала.
4. Рез на 8 мс раньше начала, нарастание 8 мс, срез ниже 70 Гц (гул модели), в конце затухание 20 мс.
5. Картинка проверки: спектрограмма исходника с линией реза → audio/буквы-варианты/_проверка/<буква>.png

Запуск:  python cut_letter.py [буквы]      (без аргумента — все, у кого есть -6)
"""
import os, subprocess, sys
import numpy as np

FF = r"C:\Users\1\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0-full_build\bin"
DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "audio", "буквы-варианты")
SR, HOP, WIN = 44100, 0.005, 0.020
VOICED = set("БВГДЖЗЛМНРЙ")


def load(f):
    raw = subprocess.run([FF + r"\ffmpeg.exe", "-v", "error", "-i", f, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def bands(x):
    hop, win = int(SR * HOP), int(SR * WIN)
    w = np.hanning(win)
    freqs = np.fft.rfftfreq(win, 1 / SR)
    hi = (freqs >= 300) & (freqs <= 8000)
    lo = (freqs >= 70) & (freqs < 300)
    H, L, S = [], [], []
    for i in range(0, max(1, len(x) - win), hop):
        sp = np.abs(np.fft.rfft(x[i:i + win] * w)) ** 2
        H.append(10 * np.log10(sp[hi].sum() + 1e-12))
        L.append(10 * np.log10(sp[lo].sum() + 1e-12))
        S.append(sp)
    return np.array(H), np.array(L), np.array(S), freqs


def find_cut(ch, H, L):
    n = len(H)
    t = np.arange(n) * HOP
    dur = n * HOP
    thr = H.max() - 32
    lo_i, hi_i = int(0.25 / HOP), int((dur - 0.12) / HOP)
    best, run_start = None, None
    for i in range(lo_i, hi_i + 1):
        quiet = H[i] < thr
        if quiet and run_start is None:
            run_start = i
        if (not quiet or i == hi_i) and run_start is not None:
            end = i if not quiet else i + 1
            # после паузы должна идти сама буква (≥100 мс речи), иначе это тишина в конце записи
            speech_after = end + 20 <= n and H[end:end + 20].mean() > thr + 8
            if speech_after and (best is None or end - run_start > best[1] - best[0]):
                best = (run_start, end)
            run_start = None
    if best is None:                      # провала нет — самый тихий кадр речевой полосы
        k = lo_i + int(np.argmin(H[lo_i:hi_i]))
        best = (k, k + 1)
    v0, v1 = best
    onset = v1
    if ch in VOICED:                      # предозвончение: низкая полоса поднялась раньше речевой
        lthr = L[v1:min(n, v1 + 40)].max() - 18 if v1 < n else L.max() - 18
        k = v1
        mid = (v0 + v1) // 2
        while k - 1 > max(mid, v1 - 8) and L[k - 1] > lthr:   # не больше 40 мс предозвончения
            k -= 1
        onset = k
    return t[v0], t[v1], onset * HOP


def cut_one(ch, png_dir):
    src = os.path.join(DIR, f"{ch}-6.mp3")
    x = load(src)
    H, L, S, freqs = bands(x)
    v0, v1, onset = find_cut(ch, H, L)
    st = max(0.0, onset - 0.008)
    dur = len(x) / SR
    out = os.path.join(DIR, f"{ch}-8.mp3")
    fo = max(0.0, dur - st - 0.02)
    subprocess.run([FF + r"\ffmpeg.exe", "-v", "error", "-y", "-ss", f"{st:.3f}", "-i", src,
                    "-af", f"highpass=f=70,afade=t=in:d=0.008,afade=t=out:st={fo:.3f}:d=0.02",
                    "-c:a", "libmp3lame", "-b:a", "128k", out], check=True)
    # картинка проверки
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(2, 1, figsize=(9, 4.2), sharex=True, gridspec_kw={"height_ratios": [3, 1.2]})
    sel = freqs <= 6000
    ax[0].imshow(10 * np.log10(S[:, sel].T + 1e-12), origin="lower", aspect="auto", cmap="magma",
                 extent=[0, len(H) * HOP, 0, 6000], vmin=-60, vmax=40)
    t = np.arange(len(H)) * HOP
    ax[1].plot(t, H, label="300–8000 Гц", color="#E53935")
    ax[1].plot(t, L, label="70–300 Гц", color="#1E58C8")
    for a in ax:
        a.axvspan(v0, v1, color="#43A047", alpha=.18)
        a.axvline(st, color="#00E5FF", lw=2)
    ax[0].set_title(f"{ch}: провал {v0:.2f}–{v1:.2f} с, рез {st:.3f} с", fontsize=11)
    ax[1].legend(fontsize=7, loc="upper right")
    fig.tight_layout()
    fig.savefig(os.path.join(png_dir, f"{ch}.png"), dpi=70)
    plt.close(fig)
    return v0, v1, st


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else None
    png_dir = os.path.join(DIR, "_проверка")
    os.makedirs(png_dir, exist_ok=True)
    for name in sorted(os.listdir(DIR)):
        if not (len(name) == 7 and name.endswith("-6.mp3")):
            continue
        ch = name[0]
        if only and ch not in only:
            continue
        v0, v1, st = cut_one(ch, png_dir)
        print(f"{ch}: провал {v0:.3f}–{v1:.3f} с, рез {st:.3f} с")


if __name__ == "__main__":
    main()
