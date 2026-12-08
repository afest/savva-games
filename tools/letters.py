# -*- coding: utf-8 -*-
"""Ставит выбранные записи букв в игру.

Записи лежат в audio/буквы-варианты/<буква>-<вариант>.mp3 (страницы сравнения — слушать.html, проблемные.html).
Игра ищет букву по хешу её названия (LETTER в index.html) — скрипт копирует выбранный вариант
в audio/<хеш>.mp3 и дописывает его в audio/index.json. Бесплатно, ничего не генерирует.

Запуск:  python letters.py
"""
import json, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "audio")
SRC = os.path.join(AUDIO, "буквы-варианты")

# название буквы — как в LETTER в index.html (ключ записи)
LETTER = {'А': 'а', 'Б': 'бэ', 'В': 'вэ', 'Г': 'гэ', 'Д': 'дэ', 'Е': 'е', 'Ё': 'ё', 'Ж': 'жэ', 'З': 'зэ', 'И': 'и',
          'Й': 'и краткое', 'К': 'ка', 'Л': 'эль', 'М': 'эм', 'Н': 'эн', 'О': 'о', 'П': 'пэ', 'Р': 'эр', 'С': 'эс',
          'Т': 'тэ', 'У': 'у', 'Ф': 'эф', 'Х': 'ха', 'Ц': 'цэ', 'Ч': 'че', 'Ш': 'ша', 'Щ': 'ща', 'Ъ': 'твёрдый знак',
          'Ы': 'ы', 'Ь': 'мягкий знак', 'Э': 'э', 'Ю': 'ю', 'Я': 'я'}

# какой вариант брать: 1 заглавная · 2 название · 4 v2 · 5 v4 ровно · 6 v4 «Буква …» · 7 v2 «Буква …»
# · 8 — вариант 6 с вырезанным «Буква» (режется по паузе между словами, см. _HANDOFF.md).
# Pavel 08.12: лучше всего второй столбец; Э — первый; А, И, М, Х, Ч — «Буква …» с вырезанным словом.
DEFAULT = 2
LETTER_PICK = {'Э': 1, 'А': 8, 'И': 8, 'М': 8, 'Х': 8, 'Ч': 8}


def hid(t):
    """Тот же хеш, что hid() в игре."""
    h = 5381
    for c in t:
        h = ((h * 33) & 0xFFFFFFFF) ^ ord(c)
    digits, s = "0123456789abcdefghijklmnopqrstuvwxyz", ""
    while h:
        s = digits[h % 36] + s
        h //= 36
    return "p" + (s or "0")


def main():
    idx_path = os.path.join(AUDIO, "index.json")
    ids = set(json.load(open(idx_path, encoding="utf-8")))
    for ch, name in LETTER.items():
        v = LETTER_PICK.get(ch, DEFAULT)
        src = os.path.join(SRC, f"{ch}-{v}.mp3")
        if not os.path.exists(src):
            print("нет записи", ch, v)
            continue
        pid = hid(name)
        shutil.copyfile(src, os.path.join(AUDIO, pid + ".mp3"))
        ids.add(pid)
        print(f"{ch} ← вариант {v}  ({name})")
    json.dump(sorted(ids), open(idx_path, "w", encoding="utf-8"))
    print("в index.json:", len(ids))


if __name__ == "__main__":
    main()
