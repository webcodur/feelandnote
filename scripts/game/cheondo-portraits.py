"""천도 인물 그림 — 발주서 만들기와 잘라 넣기.
  plan <명부.json> <발주 이름>   여섯 명씩 참고 그림과 발주서를 만든다(이미 넣은 인물은 뺀다)
  cut  [묶음,...]               받은 그림을 여섯 칸으로 잘라 게임 폴더에 넣고 명단을 새로 쓴다
  scenes                        장면 그림을 줄여 넣는다
받는 일은 gemini-art.ego.mjs가 한다. 화풍 기준 그림은 ref/style.png 한 장이다."""
import io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

D = 'D:/feelandnote/game-assets/cheondo/'
WEB = 'C:/project/feelandnote/sw/web/'
OUT = WEB + 'public/images/game/suikoden/heroes/'
LIST = WEB + 'src/lib/game/suikoden/painted.ts'
FULL, SMALL = 400, 128
# 얼굴을 그리지 않는 인물(신앙상 이유)과, 사진이 남은 근현대 인물은 새로 그리지 않는다
NO_FACE = {'무함마드'}
LAST_BIRTH = 1870
CLASS_EN = {'general': 'military commander', 'official': 'statesman or ruler', 'strategist': 'thinker', 'saint': 'spiritual teacher', 'ranger': 'adventurer', 'artist': 'artist', 'artisan': 'maker or scientist'}

PROMPT = """Generate an image. Landscape 3:2. A character portrait sheet for a grand-strategy video game about gathering heroes from all of history: exactly six separate square portraits in a strict 3-column, 2-row grid, equal cells, each cell filled edge to edge, thin black gaps between cells.
Two pictures are attached. The FIRST shows the six people in the same reading order as the cells. Keep each person's age, sex, facial structure, hair, facial hair, headgear and costume identity from the matching cell so they stay recognizable, but REPAINT every one completely as a game character illustration, not a photo. The SECOND is only the style reference: match its brush contours, palette, lighting, framing and finish exactly, and do not copy any person, costume or pose from it.
Art style: East Asian ink-and-colour painting carried into modern game illustration. Confident calligraphic brush contours of varying thickness, visible dry-brush strokes in hair, beard and cloth, faces modelled with soft layered washes, mineral pigments on dark silk, sparing gold-leaf accents on metal, one low warm key light from the upper left with deep shadow on the far side.
Staging for every cell: head, neck, both shoulders and upper chest, three-quarter turn, the head occupies about 45 percent of the cell height, eyes on the upper third, the whole headgear inside the cell with space above it. Clothing is historically right for the person. Vary turn direction, chin height and expression from cell to cell so that each temperament reads at a glance. The background is a plain dark ink wash with a few soft wisps of mist in one accent colour, a different colour for each cell; no scenery, no text, no letters, no seals, no borders.
The six people in reading order:
"""


def rows(path):
    j = json.load(io.open(path, encoding='utf8'))
    return j['rows'] if isinstance(j, dict) else j


def existing():
    return {f[:-5] for f in os.listdir(OUT) if f.endswith('.webp')} if os.path.isdir(OUT) else set()


def plan(path):
    """path는 {id,name,title,cls,nat,female,birth,death,avatar} 목록. 중요한 순서대로 온다"""
    people = [p for p in rows(path) if p['avatar'] and p['name'] not in NO_FACE and (p['birth'] is None or p['birth'] <= LAST_BIRTH) and p['id'] not in existing()]
    book_path = D + 'job/groups.json'
    book = json.load(io.open(book_path, encoding='utf8')) if os.path.exists(book_path) else {}
    planned = {x for g in book.values() for x in g}
    people = [p for p in people if p['id'] not in planned]
    style = D + 'ref/style.png'
    start = len(book)
    items = []

    def load(p):
        req = urllib.request.Request(p['avatar'], headers={'User-Agent': 'Mozilla/5.0'})
        return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=40).read())).convert('RGB').resize((512, 512), Image.LANCZOS)

    for n in range(0, len(people) - 5, 6):
        group = people[n:n + 6]
        key = f'h{start + n // 6:03d}'
        with ThreadPoolExecutor(6) as pool:
            faces = list(pool.map(load, group))
        sheet = Image.new('RGB', (1536, 1024))
        for i, face in enumerate(faces):
            sheet.paste(face, (i % 3 * 512, i // 3 * 512))
        ref = f'{D}ref/{key}.jpg'
        sheet.save(ref, quality=92)
        lines = []
        for i, p in enumerate(group, 1):
            life = ' to '.join('unknown' if y is None else f'{-y} BC' if y < 0 else str(y) for y in (p['birth'], p['death']))
            lines.append(f"{i}. {p['name']} ({p['title']}), {'woman' if p['female'] else 'man'}, {CLASS_EN[p['cls']]}, country code {p['nat']}, {life}.")
        items.append({'key': key, 'prompt': PROMPT + '\n'.join(lines), 'files': [ref, style]})
        book[key] = [p['id'] for p in group]
    json.dump(book, io.open(book_path, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    return items


def spans(dark, parts):
    """어두운 틈으로 나뉜 칸의 경계. 틈이 안 보이면 똑같이 나눈다"""
    size = len(dark)
    edges = [0]
    for i in range(1, parts):
        mid = size * i // parts
        near = range(mid - size // 40, mid + size // 40)
        hit = [x for x in near if dark[x]]
        edges += [min(hit), max(hit) + 1] if hit else [mid, mid]
    edges.append(size)
    return [(edges[i * 2], edges[i * 2 + 1]) for i in range(parts)]


# 합전 마당 땅의 밝기 상한(0~255)
FIELD_LIGHT = 112
# 제미니 별표: 그림 크기마다 (농도 지도, 왼쪽 위 자리). 2496×1664는 계정에 따라 없거나 큰 것·작은 것이 얹힌다
STARS = {(1248, 832): [('star-alpha.png', (1094, 678))], (2496, 1664): [('gem-logo-96.png', (2336, 1504)), ('gem-logo-48.png', (2352, 1520))]}
STAR_LIKE = 0.8


def star_map(name):
    im = Image.open(D + 'ref/' + name)
    return np.asarray(im).astype(float) / 65535 if im.mode.startswith('I') else np.asarray(im.convert('RGB').convert('L')).astype(float) / 255


def star_score(gray, a, at):
    """그 자리가 별표와 닮은 정도(1이면 똑같다). 큰 명암은 빼고 견준다"""
    x, y = at
    h, w = a.shape
    fine = np.asarray(gray).astype(float) - np.asarray(gray.filter(ImageFilter.GaussianBlur(60))).astype(float)
    p, m = fine[y:y + h, x:x + w], a - a.mean()
    p = p - p.mean()
    return float((m * p).sum() / np.sqrt((m * m).sum() * (p * p).sum() + 1e-9))


def clean(src):
    """제미니 별표를 지운 그림"""
    im = Image.open(src).convert('RGB')
    stars = [(star_map(name), at) for name, at in STARS.get(im.size, [])]
    if len(stars) > 1:
        gray = im.convert('L')
        score, n = max((star_score(gray, a, at), n) for n, (a, at) in enumerate(stars))
        # 없는 별표를 빼면 어두운 별이 파인다
        stars = [stars[n]] if score >= STAR_LIKE else []
    if not stars:
        return im
    a, (x, y) = stars[0]
    h, w = a.shape
    a = a[..., None]
    px = np.asarray(im).astype(float)
    px[y:y + h, x:x + w] = (px[y:y + h, x:x + w] - 255 * a) / (1 - a)
    return Image.fromarray(np.clip(px, 0, 255).round().astype(np.uint8))


def scenes():
    """장면 그림(s-*.png)을 줄여 넣는다. field-는 합전 마당, 나머지는 이야기"""
    base = WEB + 'public/images/game/suikoden/'
    n = 0
    for f in sorted(os.listdir(D + 'raw')):
        if not f.startswith('s-') or not f.endswith('.png'):
            continue
        name = f[2:-4]
        folder, name = ('fields', name[6:]) if name.startswith('field-') else ('story', name)
        os.makedirs(base + folder, exist_ok=True)
        im = clean(D + 'raw/' + f)
        width = 1600 if name in ('title', 'win', 'fallen', 'timeout', 'pro-1', 'pro-2', 'pro-3', 'duel') or folder == 'fields' else 1000
        if folder == 'fields':
            # 위에 글자와 부대가 얹힌다 — 땅이 밝으면(눈밭) 눌러 준다
            light = float(np.asarray(im.convert('L'))[im.height // 2:].mean())
            if light > FIELD_LIGHT:
                im = Image.fromarray((np.asarray(im) * (FIELD_LIGHT / light)).astype(np.uint8))
        im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(f'{base}{folder}/{name}.webp', quality=80, method=6)
        n += 1
    print('넣은 장면', n)


def cut(only):
    os.makedirs(OUT + 's', exist_ok=True)
    book = json.load(io.open(D + 'job/groups.json', encoding='utf8'))
    skip = set(json.load(io.open(D + 'job/skip.json', encoding='utf8'))) if os.path.exists(D + 'job/skip.json') else set()
    for key, ids in book.items():
        src = f'{D}raw/{key}.png'
        if (only and key not in only) or not os.path.exists(src):
            continue
        im = clean(src)
        a = np.asarray(im).max(axis=2)
        xs, ys = spans((a < 40).mean(axis=0) > 0.97, 3), spans((a < 40).mean(axis=1) > 0.97, 2)
        for i, hid in enumerate(ids):
            if hid in skip:
                continue
            (x0, x1), (y0, y1) = xs[i % 3], ys[i // 3]
            pad = max(2, (x1 - x0) // 150)
            x0, x1, y0, y1 = x0 + pad, x1 - pad, y0 + pad, y1 - pad
            side = min(x1 - x0, y1 - y0)
            cx = (x0 + x1 - side) // 2
            cell = im.crop((cx, y0, cx + side, y0 + side))
            cell.resize((FULL, FULL), Image.LANCZOS).save(f'{OUT}{hid}.webp', quality=82, method=6)
            cell.resize((SMALL, SMALL), Image.LANCZOS).save(f'{OUT}s/{hid}.webp', quality=78, method=6)
    ids = sorted(existing())
    body = ''.join(f"  '{x}',\n" for x in ids)
    io.open(LIST, 'w', encoding='utf8', newline='\n').write('// 천도 — 게임 그림이 있는 인물. scripts/game/cheondo-portraits.py가 쓴다. 손으로 고치지 않는다.\n\nexport const PAINTED: ReadonlySet<string> = new Set([\n' + body + '])\n')
    print('넣은 인물', len(ids))


if __name__ == '__main__':
    if sys.argv[1] == 'plan':
        items = plan(sys.argv[2])
        json.dump({'out': D + 'raw', 'items': items}, io.open(f'{D}job/heroes-{sys.argv[3]}.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print('묶음', len(items))
    elif sys.argv[1] == 'scenes':
        scenes()
    else:
        cut(set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None)
