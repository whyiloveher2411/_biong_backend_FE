#!/usr/bin/env python3
"""
Render karaoke caption STRIP (transparent band) → .mov (qtrle).

2 chế độ:
  --words <caption-words.json>   # nhóm 4 từ (caption thường)
  --beats <karaoke-beats.json>   # hiển thị TOÀN BỘ content của beat, active từng từ

Nguyên tắc (--beats): TEXT hiển thị lấy từ content audio script của beat; whisper
CHỈ dùng để xác định thời gian. Timing whisper mỗi beat được fit vào đúng độ dài
AUDIO của beat và được giới hạn trong beat đó → không trôi dồn, không lẫn beat.

Từ chỉ được tô active trong đúng khoảng [start,end] của nó; giữa các từ (khoảng
lặng) không tô gì → không "active trước khi đọc".

Không cần libass / browser → chạy được cho mọi độ dài video.
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import tempfile

try:
    from PIL import Image, ImageDraw, ImageFont
except Exception as exc:  # pragma: no cover
    print(json.dumps({"success": False, "message": f"PIL không khả dụng: {exc}"}))
    sys.exit(2)


PAUSE_THRESHOLD = 0.12
GROUP_END_BUFFER = 0.25
PILL_BG = (12, 18, 32, 209)
PILL_RADIUS = 20
PAD_X = 36
PAD_TOP = 16
PAD_BOTTOM = 18
WORD_GAP = 10
COLOR_ACTIVE = (0, 229, 160, 255)
COLOR_INACTIVE = (200, 205, 215, 255)
LINE_HEIGHT_RATIO = 1.2
NORM_RE = re.compile(r"[^\w]", re.UNICODE)
# Thẻ cảm xúc `<...>` (vd. `<gasp>`) — chỉ dành cho TTS, không hiển thị karaoke.
EMOTION_TAG_RE = re.compile(r"<[^<>\n]{1,40}>")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--words")
    group.add_argument("--beats")
    parser.add_argument("--out", required=True)
    parser.add_argument("--width", type=int, required=True)
    parser.add_argument("--height", type=int, required=True)
    parser.add_argument("--band-height", type=int, default=0)
    parser.add_argument("--font", required=True)
    parser.add_argument("--font-size", type=int, default=48)
    parser.add_argument("--max-words", type=int, default=4)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--max-line-width", type=int, default=920)
    parser.add_argument("--keep-temp", action="store_true")
    # Font cho câu caption (voice-mode mixed/none) — mặc định dùng --font.
    parser.add_argument("--caption-font", default="")
    # Kiểu chữ: strip = dải karaoke cả câu (mặc định); pop = 1–3 từ to, hiện dần theo giọng, tên bộ phận / số đổi màu
    # (explainer dựng dần, 27/11/2026). --keywords: JSON list cụm từ luôn tô màu (ngoài cụm sau "đó chính là" và số).
    parser.add_argument("--style", choices=["strip", "pop", "short"], default="strip")
    parser.add_argument("--keywords", default="")
    return parser.parse_args()


def load_json(path: str):
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def normalize_token(text: str) -> str:
    return NORM_RE.sub("", str(text or "").lower())


# ---------------------------------------------------------------------------
# Blocks: {start, end, dur, tokens:[{text, relStart, relEnd}]} (rel = giây trong block)
# ---------------------------------------------------------------------------

def make_groups(words: list[dict], max_words: int) -> list[list[dict]]:
    groups: list[list[dict]] = []
    current: list[dict] = []
    for index, word in enumerate(words):
        current.append(word)
        nxt = words[index + 1] if index + 1 < len(words) else None
        pause = (nxt["start"] - word["end"]) if nxt else 0
        punct = word["text"][-1:] in ".!?,;:…" if word["text"] else False
        if len(current) >= max_words or nxt is None or punct or pause >= PAUSE_THRESHOLD:
            groups.append(list(current))
            current = []
    return groups


def blocks_from_words(words: list[dict], duration: float, max_words: int) -> list[dict]:
    groups = make_groups(words, max_words)
    blocks = []
    for gi, group in enumerate(groups):
        visible_start = max(0.0, group[0]["start"])
        nxt = groups[gi + 1] if gi + 1 < len(groups) else None
        visible_end = duration if nxt is None else min(nxt[0]["start"], group[-1]["end"] + GROUP_END_BUFFER)
        visible_end = max(visible_start + 0.05, visible_end, group[-1]["end"])
        tokens = []
        for wi, word in enumerate(group):
            rel_start = 0.0 if wi == 0 else max(0.0, word["start"] - visible_start)
            rel_end = max(rel_start, word["end"] - visible_start)
            tokens.append({"text": word["text"], "relStart": rel_start, "relEnd": rel_end})
        blocks.append({
            "start": visible_start,
            "end": visible_end,
            "dur": max(0.05, visible_end - visible_start),
            "tokens": tokens,
        })
    return blocks


def align_times(tokens: list[str], whisper: list[dict], dur: float) -> list[tuple[float, float]]:
    """Trả về [(start,end)] theo giây trong beat.

    Whisper START từng từ là chính xác; END của từ cuối thường dính khoảng lặng/
    dấu câu (vd "." chạy tới hết file) → KHÔNG scale theo maxEnd (gây active sớm).
    Dùng start, và end = start của từ kế (từ cuối: min(whisperEnd, độ dài audio)).
    """
    n = len(tokens)
    if n == 0:
        return []
    starts: list[float | None] = [None] * n
    whisper_ends: list[float | None] = [None] * n
    if whisper:
        content_norm = [normalize_token(t) for t in tokens]
        whisper_norm = [normalize_token(w.get("text")) for w in whisper]
        matcher = difflib.SequenceMatcher(None, content_norm, whisper_norm, autojunk=False)
        for a, b, size in matcher.get_matching_blocks():
            for k in range(size):
                if a + k < n and b + k < len(whisper):
                    starts[a + k] = float(whisper[b + k].get("start") or 0)
                    whisper_ends[a + k] = float(whisper[b + k].get("end") or starts[a + k])
    known = [i for i in range(n) if starts[i] is not None]
    if not known:
        step = dur / max(1, n)
        return [(i * step, min(dur, (i + 1) * step)) for i in range(n)]

    for i in range(n):
        if starts[i] is None:
            prev = max((j for j in known if j < i), default=None)
            nxt = min((j for j in known if j > i), default=None)
            if prev is None:
                starts[i] = 0.0
            elif nxt is None:
                starts[i] = starts[prev]
            else:
                frac = (i - prev) / (nxt - prev)
                starts[i] = starts[prev] + (starts[nxt] - starts[prev]) * frac

    # Clamp + đảm bảo tăng dần
    starts = [max(0.0, min(dur, float(s or 0))) for s in starts]
    for i in range(1, n):
        if starts[i] < starts[i - 1]:
            starts[i] = starts[i - 1]

    out = []
    for i in range(n):
        s = starts[i]
        if i + 1 < n:
            e = starts[i + 1]
        else:
            raw_end = whisper_ends[i] if whisper_ends[i] is not None else s
            e = max(s, min(dur, float(raw_end)))
        out.append((s, max(s, e)))

    # Token cuối của whisper thường ôm khoảng lặng/dấu câu (vd "." chạy tới hết
    # file) → chặn active của từ cuối theo độ dài từ trung bình, tránh "active" khi
    # đã đọc xong.
    if n > 0:
        gaps = [starts[i + 1] - starts[i] for i in range(n - 1) if starts[i + 1] - starts[i] > 0.03]
        med = sorted(gaps)[len(gaps) // 2] if gaps else 0.5
        cap = starts[n - 1] + max(0.35, med)
        out[-1] = (starts[n - 1], max(starts[n - 1], min(out[-1][1], cap)))
    return out


SENTENCE_END_RE = re.compile(r"[.!?…:;][\"'”’)]*$")


def caption_sentence_blocks(text: str, start: float, end: float) -> list[dict]:
    """Câu caption (không có giọng): hiện cả câu một lần, đổi theo câu; thời lượng mỗi câu tỉ lệ số chữ."""
    tokens = EMOTION_TAG_RE.sub(" ", text).split()
    if not tokens or end <= start:
        return []
    sentences: list[list[str]] = []
    current: list[str] = []
    for token in tokens:
        current.append(token)
        if SENTENCE_END_RE.search(token) and len(current) >= 3:
            sentences.append(current)
            current = []
    if current:
        if sentences and len(current) < 3:
            sentences[-1].extend(current)
        else:
            sentences.append(current)
    weights = [sum(len(t) + 1 for t in sent) for sent in sentences]
    total = float(sum(weights)) or 1.0
    blocks = []
    cursor = start
    for i, sent in enumerate(sentences):
        dur = (end - start) * weights[i] / total
        s_end = end if i == len(sentences) - 1 else cursor + dur
        blocks.append({
            "start": cursor,
            "end": s_end,
            "dur": max(0.05, s_end - cursor),
            "style": "caption",
            "tokens": [{"text": t, "relStart": 0.0, "relEnd": 0.0} for t in sent],
        })
        cursor = s_end
    return blocks


def blocks_from_beat_parts(beat: dict, start: float, dur: float) -> list[dict]:
    """Beat có phần đọc + phần caption: phần đọc chạy karaoke từng từ, phần caption hiện theo câu."""
    parts = [p for p in (beat.get("parts") or []) if isinstance(p, dict)]
    whisper = [w for w in (beat.get("whisper") or []) if isinstance(w, dict)]
    blocks = []
    for index, part in enumerate(parts):
        p_start = max(0.0, min(dur, float(part.get("start") or 0)))
        p_end = max(p_start, min(dur, float(part.get("end") or dur)))
        if index == len(parts) - 1:
            p_end = dur  # giữ chữ phần cuối tới hết beat
        elif index + 1 < len(parts):
            p_end = max(p_end, min(dur, float(parts[index + 1].get("start") or p_end)))
        text = str(part.get("text") or "").strip()
        if not text or p_end - p_start < 0.05:
            continue
        if part.get("type") == "caption":
            blocks.extend(caption_sentence_blocks(text, start + p_start, start + p_end))
            continue
        tokens = EMOTION_TAG_RE.sub(" ", text).split()
        local = []
        for w in whisper:
            ws = float(w.get("start") or 0)
            if p_start - 0.05 <= ws <= p_end + 0.05 and not w.get("caption"):
                local.append({"text": w.get("text"), "start": ws - p_start, "end": float(w.get("end") or ws) - p_start})
        p_dur = p_end - p_start
        times = align_times(tokens, local, p_dur)
        block_tokens = []
        for i, token in enumerate(tokens):
            s_, e_ = times[i] if i < len(times) else (0.0, 0.0)
            s_ = max(0.0, min(p_dur, s_))
            block_tokens.append({"text": token, "relStart": s_, "relEnd": max(s_, min(p_dur, e_))})
        blocks.append({"start": start + p_start, "end": start + p_end, "dur": p_dur, "tokens": block_tokens})
    return blocks


# Beat dài (explainer: một beat cả đoạn) không in nguyên đoạn: chia theo câu / dấu phẩy.
STRIP_SPLIT_OVER = 14  # khối ngắn hơn giữ nguyên
STRIP_MAX_WORDS = 14


def split_long_block(block: dict) -> list[dict]:
    tokens = block["tokens"]
    if len(tokens) <= STRIP_SPLIT_OVER:
        return [block]
    sentences: list[list[dict]] = [[]]
    for tok in tokens:
        sentences[-1].append(tok)
        if tok["text"][-1:] in ".!?…":
            sentences.append([])
    groups: list[list[dict]] = []
    for sent in filter(None, sentences):
        # câu quá dài: cắt ở dấu phẩy gần giữa nhất, không có thì cắt đôi
        parts = [sent]
        while any(len(x) > STRIP_MAX_WORDS for x in parts):
            i = next(i for i, x in enumerate(parts) if len(x) > STRIP_MAX_WORDS)
            x, half = parts[i], len(parts[i]) / 2
            commas = [k + 1 for k in range(3, len(x) - 4) if x[k]["text"][-1:] in ",;:"]
            cut = min(commas, key=lambda k: abs(k - half)) if commas else int(round(half))
            parts[i:i + 1] = [x[:cut], x[cut:]]
        for part in parts:
            if groups and len(groups[-1]) + len(part) <= STRIP_MAX_WORDS:
                groups[-1] = groups[-1] + part
            else:
                groups.append(part)
    out = []
    for i, group in enumerate(groups):
        g_start = 0.0 if i == 0 else group[0]["relStart"]
        g_end = block["dur"] if i == len(groups) - 1 else groups[i + 1][0]["relStart"]
        g_end = max(g_end, g_start + 0.05)
        out.append({
            "start": block["start"] + g_start,
            "end": block["start"] + g_end,
            "dur": g_end - g_start,
            "tokens": [{"text": t["text"], "relStart": max(0.0, t["relStart"] - g_start),
                        "relEnd": max(0.0, t["relEnd"] - g_start)} for t in group],
        })
    return out


def blocks_from_beats(beats: list[dict]) -> list[dict]:
    blocks = []
    for beat in beats:
        if any(isinstance(p, dict) and p.get("type") == "caption" for p in (beat.get("parts") or [])):
            b_start = float(beat.get("start") or 0)
            b_dur = float(beat.get("duration") or 0)
            if b_dur > 0:
                blocks.extend(blocks_from_beat_parts(beat, b_start, b_dur))
                continue
        content = str(beat.get("content") or "").strip()
        content = EMOTION_TAG_RE.sub(" ", content).strip()
        tokens = content.split()
        start = float(beat.get("start") or 0)
        dur = float(beat.get("duration") or 0)
        if dur <= 0:
            dur = max(0.05, float(beat.get("end") or start) - start)
        if not tokens:
            continue
        times = align_times(tokens, beat.get("whisper") or [], dur)
        block_tokens = []
        for i, token in enumerate(tokens):
            s, e = times[i] if i < len(times) else (0.0, 0.0)
            s = max(0.0, min(dur, s))
            e = max(s, min(dur, e))
            block_tokens.append({"text": token, "relStart": s, "relEnd": e})
        block = {"start": start, "end": start + dur, "dur": dur, "tokens": block_tokens}
        # pop tự chia 1–3 từ
        blocks.extend(split_long_block(block))
    return blocks


# ---------------------------------------------------------------------------
# Pop captions (style=pop): 1–3 words at a time, revealed with the voice, keywords coloured
# ---------------------------------------------------------------------------

POP_MAX_WORDS = 3
POP_MAX_CHARS = 16
POP_GAP_BREAK = 0.3
POP_HOLD = 0.6
POP_FILL = (255, 255, 255, 255)
POP_KEY = (64, 170, 255, 255)
POP_STROKE = (16, 20, 28, 255)
POP_TRAIL_PUNCT = ",.;:…"
# Cụm mở tên bộ phận: từ sau cụm này tới dấu câu (tối đa 5 từ) được tô màu.
POP_NAME_TRIGGERS = [
    ["đó", "chính", "là"], ["đây", "chính", "là"], ["chính", "là"], ["đó", "là"], ["gọi", "là"],
    ["that's", "the"], ["that", "is", "the"], ["this", "is", "the"], ["it's", "called"], ["called"], ["that's"],
]


def keyword_flags(tokens: list[str], extra: list[str]) -> list[bool]:
    norm = [normalize_token(t) for t in tokens]
    raw = [str(t).lower() for t in tokens]
    flags = [bool(re.search(r"\d", t)) for t in tokens]
    i = 0
    while i < len(tokens):
        hit = None
        for trig in POP_NAME_TRIGGERS:
            n = len(trig)
            if [normalize_token(x) for x in raw[i:i + n]] == [normalize_token(x) for x in trig]:
                hit = n
                break
        if hit:
            j = i + hit
            k = 0
            while j < len(tokens) and k < 5:
                flags[j] = True
                k += 1
                if tokens[j][-1:] in ".!?,;:…":
                    break
                j += 1
            i = j + 1
            continue
        i += 1
    for phrase in extra:
        words = [normalize_token(w) for w in str(phrase).split() if normalize_token(w)]
        if not words:
            continue
        for start in range(0, len(norm) - len(words) + 1):
            if norm[start:start + len(words)] == words:
                for j in range(start, start + len(words)):
                    flags[j] = True
    return flags


def pop_blocks(blocks: list[dict], extra_keywords: list[str]) -> list[dict]:
    out: list[dict] = []
    for block in blocks:
        if block.get("style") == "caption" or not block.get("tokens"):
            out.append(block)
            continue
        toks = block["tokens"]
        flags = keyword_flags([t["text"] for t in toks], extra_keywords)
        abs_t = [(block["start"] + t["relStart"], block["start"] + t["relEnd"], t["text"], flags[i]) for i, t in enumerate(toks)]
        groups: list[list[tuple]] = []
        cur: list[tuple] = []
        for i, tok in enumerate(abs_t):
            if cur:
                prev = cur[-1]
                chars = sum(len(x[2]) for x in cur) + len(tok[2])
                if len(cur) >= POP_MAX_WORDS or chars > POP_MAX_CHARS or prev[2][-1:] in ".!?,;:…" or tok[0] - prev[1] >= POP_GAP_BREAK:
                    groups.append(cur)
                    cur = []
            cur.append(tok)
        if cur:
            groups.append(cur)
        block_end = block["start"] + block["dur"]
        for gi, group in enumerate(groups):
            g_start = group[0][0]
            nxt = groups[gi + 1][0][0] if gi + 1 < len(groups) else block_end
            g_end = max(g_start + 0.05, min(nxt, max(group[-1][1], group[-1][0]) + POP_HOLD, block_end))
            tokens = []
            for wi, (ws, we, text, kw) in enumerate(group):
                shown = text.rstrip(POP_TRAIL_PUNCT) or text
                rel_s = 0.0 if wi == 0 else max(0.0, ws - g_start)
                tokens.append({"text": shown, "relStart": rel_s, "relEnd": max(rel_s, min(g_end - g_start, we - g_start)), "kw": kw})
            out.append({"start": g_start, "end": g_end, "dur": g_end - g_start, "tokens": tokens, "style": "pop"})
    return out


def render_pop_state(path, block, layout, active, args, font, band_h):
    """Pop caption: words appear one by one (all after the last one), white with a thick dark edge, keywords coloured."""
    img = Image.new("RGBA", (args.width, band_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    size = getattr(font, "size", args.font_size)
    line_height = int(round(size * 1.15))
    space = draw.textlength(" ", font=font)
    stroke = max(3, size // 9)
    # Only the words already spoken are drawn, and each line is centred on what is visible (no left-hanging half line).
    cursor = 0
    shown_lines = []
    for line in layout["lines"]:
        vis = []
        for token in line:
            if active < 0 or cursor <= active:
                vis.append(token)
            cursor += 1
        if vis:
            shown_lines.append(vis)
    block_h = line_height * len(layout["lines"])
    top = max(0, (band_h - block_h) // 2)
    for li, line in enumerate(shown_lines):
        width = sum(draw.textlength(t["text"], font=font) for t in line) + space * (len(line) - 1)
        x = (args.width - width) / 2
        y = top + li * line_height
        for token in line:
            fill = POP_KEY if token.get("kw") else POP_FILL
            draw.text((x + 2, y + 5), token["text"], font=font, fill=(0, 0, 0, 120), stroke_width=stroke, stroke_fill=(0, 0, 0, 120))
            draw.text((x, y), token["text"], font=font, fill=fill, stroke_width=stroke, stroke_fill=POP_STROKE)
            x += draw.textlength(token["text"], font=font) + space
    img.save(path, "PNG")


# ---------------------------------------------------------------------------
# Short captions (style=short, video dọc): như social-publish/short-overlays.py — IN HOA, 2–3 từ,
# từ đang đọc màu vàng, viền đen dày.
# ---------------------------------------------------------------------------

SHORT_KEY = (255, 214, 0, 255)
SHORT_FONT = "/System/Library/Fonts/Supplemental/Arial Black.ttf"  # thiếu vài dấu tiếng Việt


def short_blocks(blocks: list[dict]) -> list[dict]:
    out: list[dict] = []
    for block in blocks:
        if block.get("style") == "caption" or not block.get("tokens"):
            out.append(block)
            continue
        toks = block["tokens"]
        chunks, cur = [], []
        for i, tok in enumerate(toks):
            cur.append(tok)
            nxt = toks[i + 1] if i + 1 < len(toks) else None
            gap = nxt["relStart"] - tok["relEnd"] if nxt else 9
            if len(cur) >= 3 or tok["text"][-1:] in ".,?!;:…" or gap > 0.3:
                chunks.append(cur)
                cur = []
        if cur:
            chunks.append(cur)
        for ci, ch in enumerate(chunks):
            start = ch[0]["relStart"]
            nxt = chunks[ci + 1][0]["relStart"] if ci + 1 < len(chunks) else block["dur"]
            end = max(start + 0.05, min(nxt, ch[-1]["relEnd"] + 0.45))
            tokens = []
            for wi, t in enumerate(ch):
                # tô vàng từ đầu từ này tới đầu từ sau
                w_end = ch[wi + 1]["relStart"] if wi + 1 < len(ch) else end
                tokens.append({"text": t["text"].strip().upper(), "relStart": max(0.0, t["relStart"] - start),
                               "relEnd": max(0.0, w_end - start)})
            out.append({"start": block["start"] + start, "end": block["start"] + end, "dur": end - start,
                        "tokens": tokens, "style": "short"})
    return out


def render_short_state(path, block, active, args, font, band_h):
    img = Image.new("RGBA", (args.width, band_h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    words = [t["text"] for t in block["tokens"]]
    line = " ".join(words)
    scale = args.width / 1080
    file = SHORT_FONT if os.path.isfile(SHORT_FONT) and all(ord(c) <= 0x24F or c in "…’‘“”—–" for c in line) else font.path
    size = args.font_size
    while True:
        fnt = ImageFont.truetype(file, size)
        if d.textlength(line, font=fnt) <= args.width - 200 * scale or size <= 30:
            break
        size -= 4
    space = d.textlength(" ", font=fnt)
    x = (args.width - sum(d.textlength(w, font=fnt) for w in words) - space * (len(words) - 1)) / 2
    asc, desc = fnt.getmetrics()
    y = (band_h - asc - desc) / 2
    for i, w in enumerate(words):
        d.text((x, y), w, font=fnt, fill=SHORT_KEY if i == active else (255, 255, 255, 255),
               stroke_width=max(3, round(9 * scale)), stroke_fill=(0, 0, 0, 255))
        x += d.textlength(w, font=fnt) + space
    img.save(path, "PNG")


# ---------------------------------------------------------------------------
# Layout / render
# ---------------------------------------------------------------------------

def wrap_lines(draw: ImageDraw.ImageDraw, tokens: list[dict], font, max_width: int, gap: int = WORD_GAP) -> list[list[dict]]:
    lines = []
    line = []
    line_width = 0
    space = draw.textlength(" ", font=font)
    for token in tokens:
        width = draw.textlength(token["text"], font=font)
        extra = width if not line else width + space + gap
        if line and line_width + extra > max_width:
            lines.append(line)
            line = [token]
            line_width = width
        else:
            line.append(token)
            line_width += extra
    if line:
        lines.append(line)
    return lines


def font_for(block, font, caption_font):
    return caption_font if block.get("style") == "caption" and caption_font is not None else font


def compute_layouts(draw, blocks, font, args, caption_font=None):
    max_line_width = min(args.max_line_width, args.width - PAD_X * 2 - 40)
    layouts = []
    max_lines = 1
    for block in blocks:
        bfont = font_for(block, font, caption_font)
        space = draw.textlength(" ", font=bfont)
        gap = 0 if block.get("style") in ("caption", "pop") else WORD_GAP
        lines = wrap_lines(draw, block["tokens"], bfont, max_line_width, gap)
        max_lines = max(max_lines, len(lines))
        widths = []
        for line in lines:
            total = 0
            for idx, token in enumerate(line):
                total += draw.textlength(token["text"], font=bfont)
                if idx < len(line) - 1:
                    total += space + gap
            widths.append(total)
        layouts.append({"lines": lines, "widths": widths})
    return layouts, max_lines


def render_caption_state(path, layout, args, font, band_h):
    """Câu kể chuyện không giọng: chữ sáng, bóng mềm, không pill, không tô từng từ."""
    canvas_w = args.width
    img = Image.new("RGBA", (canvas_w, band_h), (0, 0, 0, 0))
    size = getattr(font, "size", args.font_size)
    line_height = int(round(size * LINE_HEIGHT_RATIO))
    space = ImageDraw.Draw(img).textlength(" ", font=font)
    block_h = line_height * len(layout["lines"])
    top = band_h - block_h - PAD_BOTTOM
    shadow = Image.new("RGBA", (canvas_w, band_h), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow)
    for li, line in enumerate(layout["lines"]):
        x = (canvas_w - layout["widths"][li]) / 2
        y = top + li * line_height
        for token in line:
            for dx, dy in ((0, 3), (2, 3), (-2, 3), (0, 1)):
                sdraw.text((x + dx, y + dy), token["text"], font=font, fill=(0, 0, 0, 150))
            x += sdraw.textlength(token["text"], font=font) + space
    try:
        from PIL import ImageFilter
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=max(2, size // 14)))
    except Exception:  # pragma: no cover
        pass
    img = Image.alpha_composite(img, shadow)
    draw = ImageDraw.Draw(img)
    for li, line in enumerate(layout["lines"]):
        x = (canvas_w - layout["widths"][li]) / 2
        y = top + li * line_height
        for token in line:
            draw.text((x, y), token["text"], font=font, fill=(255, 255, 255, 255), stroke_width=max(1, size // 30), stroke_fill=(0, 0, 0, 120))
            x += draw.textlength(token["text"], font=font) + space
    img.save(path, "PNG")


def render_state(path, block, layout, active, args, font, band_h, empty=False, caption_font=None):
    canvas_w = args.width
    img = Image.new("RGBA", (canvas_w, band_h), (0, 0, 0, 0))
    if empty or not layout["lines"]:
        img.save(path, "PNG")
        return
    if block.get("style") == "caption":
        render_caption_state(path, layout, args, font_for(block, font, caption_font), band_h)
        return
    if block.get("style") == "short":
        render_short_state(path, block, active, args, font, band_h)
        return
    if block.get("style") == "pop":
        render_pop_state(path, block, layout, active, args, font, band_h)
        return
    draw = ImageDraw.Draw(img)
    line_height = int(round(args.font_size * LINE_HEIGHT_RATIO))
    pill_h = line_height * len(layout["lines"]) + PAD_TOP + PAD_BOTTOM
    pill_w = int(min(canvas_w - 24, max(layout["widths"], default=0) + PAD_X * 2))
    pill_x = (canvas_w - pill_w) // 2
    pill_y = band_h - pill_h

    overlay = Image.new("RGBA", (canvas_w, band_h), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    odraw.rounded_rectangle([pill_x + 2, pill_y + 6, pill_x + pill_w + 2, pill_y + pill_h + 6], radius=PILL_RADIUS, fill=(0, 0, 0, 90))
    odraw.rounded_rectangle([pill_x, pill_y, pill_x + pill_w, pill_y + pill_h], radius=PILL_RADIUS, fill=PILL_BG)
    img = Image.alpha_composite(img, overlay)
    draw = ImageDraw.Draw(img)

    space = draw.textlength(" ", font=font)
    cursor = 0
    for line_index, line in enumerate(layout["lines"]):
        x = (canvas_w - layout["widths"][line_index]) / 2
        y = pill_y + PAD_TOP + line_index * line_height
        for token in line:
            color = COLOR_ACTIVE if cursor == active else COLOR_INACTIVE
            draw.text((x + 1, y + 2), token["text"], font=font, fill=(0, 0, 0, 160))
            draw.text((x, y), token["text"], font=font, fill=color)
            x += draw.textlength(token["text"], font=font) + space + WORD_GAP
            cursor += 1
    img.save(path, "PNG")


def build_segments(blocks: list[dict], total_duration: float) -> list[dict]:
    """Segment active chính xác theo [relStart,relEnd] của từng từ; khoảng lặng → active=-1."""
    segments: list[dict] = []
    last = 0.0

    def push(s: float, e: float, block: int, active: int):
        nonlocal last
        s = max(last, s)
        e = max(s, e)
        if e - s > 0.001:
            segments.append({"start": s, "end": e, "block": block, "active": active})
            last = e

    for bi, block in enumerate(blocks):
        if block["start"] > last + 0.001:
            push(last, block["start"], -1, 0)
        for i, token in enumerate(block["tokens"]):
            ws = block["start"] + token["relStart"]
            we = block["start"] + min(token["relEnd"], block["dur"])
            if ws > last + 0.001:
                # Trước từ đầu (khoảng lặng dẫn) → vẫn HIỆN content, chưa tô từ nào.
                push(last, ws, bi, -1)
            if we > last + 0.001:
                push(last, we, bi, i)
        if block["end"] > last + 0.001:
            # Sau từ cuối → vẫn HIỆN content, không tô.
            push(last, min(block["end"], block["start"] + block["dur"]), bi, -1)
    if total_duration > last + 0.001:
        push(last, total_duration, -1, 0)
    return segments


def main() -> int:
    args = parse_args()

    font_path = os.path.abspath(args.font)
    if not os.path.isfile(font_path):
        print(json.dumps({"success": False, "message": f"Thiếu font: {font_path}"}))
        return 2

    if args.words:
        raw = load_json(os.path.abspath(args.words))
        words = raw.get("words") if isinstance(raw, dict) else raw
        words = [
            {"text": str(w.get("text") or "").strip(),
             "start": max(0.0, float(w.get("start") or 0)),
             "end": max(0.0, float(w.get("end") or 0))}
            for w in (words or [])
            if isinstance(w, dict) and str(w.get("text") or "").strip()
        ]
        if not words:
            print(json.dumps({"success": False, "message": "words rỗng"}))
            return 2
        duration = max(w["end"] for w in words)
        blocks = blocks_from_words(words, duration, args.max_words)
    else:
        raw = load_json(os.path.abspath(args.beats))
        beats = raw.get("beats") if isinstance(raw, dict) else raw
        blocks = blocks_from_beats(beats or [])
        if not blocks:
            print(json.dumps({"success": False, "message": "beats rỗng/không có content"}))
            return 2
        duration = max(b["end"] for b in blocks)

    if args.style == "pop":
        extra = []
        if args.keywords:
            try:
                loaded = load_json(os.path.abspath(args.keywords)) if os.path.isfile(args.keywords) else json.loads(args.keywords)
                extra = [str(x) for x in (loaded or []) if str(x).strip()]
            except Exception:  # pragma: no cover
                extra = []
        blocks = pop_blocks(blocks, extra)
        args.max_line_width = int(args.width * 0.86)

    if args.style == "short":
        blocks = short_blocks(blocks)

    temp_dir = tempfile.mkdtemp(prefix="karaoke-strip-")
    empty_png = os.path.join(temp_dir, "empty.png")

    cap = int(args.height * 0.6)
    font_size = args.font_size
    font = ImageFont.truetype(font_path, font_size)
    caption_path = os.path.abspath(args.caption_font) if args.caption_font else ""
    has_caption = any(b.get("style") == "caption" for b in blocks)
    caption_scale = 1.08
    load_caption = (lambda size: ImageFont.truetype(caption_path if caption_path and os.path.isfile(caption_path) else font_path, int(round(size * caption_scale)))) if has_caption else (lambda size: None)
    caption_font = load_caption(font_size)
    probe = Image.new("RGBA", (args.width, args.height), (0, 0, 0, 0))
    pdraw = ImageDraw.Draw(probe)
    layouts, max_lines = compute_layouts(pdraw, blocks, font, args, caption_font)
    needed = max_lines * int(round(font_size * LINE_HEIGHT_RATIO)) + PAD_TOP + PAD_BOTTOM
    if needed > cap and max_lines > 0:
        font_size = max(18, int((cap - PAD_TOP - PAD_BOTTOM) / (max_lines * LINE_HEIGHT_RATIO)))
        font = ImageFont.truetype(font_path, font_size)
        caption_font = load_caption(font_size)
        layouts, max_lines = compute_layouts(pdraw, blocks, font, args, caption_font)
        needed = max_lines * int(round(font_size * LINE_HEIGHT_RATIO)) + PAD_TOP + PAD_BOTTOM

    band_h = max(args.band_height, needed + 8, 60)
    Image.new("RGBA", (args.width, band_h), (0, 0, 0, 0)).save(empty_png, "PNG")

    segments = build_segments(blocks, duration)
    if not segments:
        print(json.dumps({"success": False, "message": "Không dựng được segment"}))
        return 2

    cache: dict[str, str] = {}
    list_lines: list[str] = []

    def png_for(block_index: int, active: int) -> str:
        if block_index < 0:
            return empty_png
        key = f"{block_index}_{active}"
        if key not in cache:
            out = os.path.join(temp_dir, f"cap_{block_index}_{active}.png")
            render_state(out, blocks[block_index], layouts[block_index], active, args, font, band_h, caption_font=caption_font)
            cache[key] = out
        return cache[key]

    for seg in segments:
        png = png_for(seg["block"], seg["active"])
        list_lines.append(f"file '{png}'")
        list_lines.append(f"duration {seg['end'] - seg['start']:.3f}")
    last_seg = segments[-1]
    list_lines.append(f"file '{png_for(last_seg['block'], last_seg['active'])}'")
    list_path = os.path.join(temp_dir, "concat.txt")
    with open(list_path, "w", encoding="utf-8") as handle:
        handle.write("\n".join(list_lines) + "\n")

    out_path = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", list_path,
        "-fps_mode", "cfr", "-r", str(args.fps),
        "-c:v", "qtrle", "-pix_fmt", "argb",
        "-an", out_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0 or not os.path.isfile(out_path):
        print(json.dumps({
            "success": False,
            "message": "ffmpeg encode strip thất bại",
            "log": (result.stderr or "")[-800:],
        }))
        return 3

    if not args.keep_temp:
        try:
            for name in os.listdir(temp_dir):
                os.remove(os.path.join(temp_dir, name))
            os.rmdir(temp_dir)
        except OSError:
            pass

    print(json.dumps({
        "success": True,
        "out": out_path,
        "duration_sec": duration,
        "band_height": band_h,
        "font_size": font_size,
        "blocks": len(blocks),
        "segments": len(segments),
        "states": len(cache) + 1,
    }))
    return 0


if __name__ == "__main__":
    sys.exit(main())
