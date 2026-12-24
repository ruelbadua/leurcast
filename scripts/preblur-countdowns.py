# Round 162: an SVG blur (or glow: the sharp shape over its blurred copy) on a group of plain, moving circles becomes, for each
# circle, a radial gradient with the blurred profile already in it (a disc convolved with a 2-D Gaussian, worked out here). The
# screen then has nothing to blur each frame. Only groups made of circles alone (no strokes, no scaling) are changed.
# Usage: python3 -I scripts/preblur-countdowns.py <in.svg> <out.svg>, then node scripts/flatten-countdowns.mjs on the result
import re, sys
import numpy as np

_cache = {}
def profile(r, sigma, n):
    key = (r, sigma, n)
    if key in _cache: return _cache[key]
    R = r + 3 * sigma
    step = min(0.05, R / 400)
    g = np.arange(-R - 3 * sigma, R + 3 * sigma + step, step)
    X, Y = np.meshgrid(g, g)
    disc = (X * X + Y * Y <= r * r).astype(float)
    k = np.exp(-(g ** 2) / (2 * sigma * sigma)); k /= k.sum()
    b = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 0, disc)
    b = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 1, b)
    c = int(np.argmin(np.abs(g)))
    ds = np.linspace(0, R, n + 1)
    vals = np.clip(np.interp(ds, g[c:] - g[c], b[c, c:]), 0, 1)
    _cache[key] = (R, ds, vals)
    return _cache[key]

def stops_for(color, r, sigma, glow, n):
    R, ds, vals = profile(r, sigma, n)
    if glow:
        # the sharp circle (as the screen draws it: its edge spread over about a pixel) over its blurred copy
        Rs, dss, svals = profile(r, 0.5, 48)
        sharp = np.interp(ds, dss, svals, right=0.0)
        both = sharp + vals * (1 - sharp)
        pts = [(d / R, float(v)) for d, v in zip(ds, both)]
    else:
        pts = [(d / R, float(v)) for d, v in zip(ds, vals)]
    pts[-1] = (1.0, 0.0)
    return R, ''.join(f'<stop offset="{o:.4f}" stop-color="{color}" stop-opacity="{v:.4f}"/>' for o, v in pts)

TAG = re.compile(r'<(/?)([\w:-]+)([^>]*?)(/?)>', re.S)

def elem_end(s, start):
    m = TAG.match(s, start)
    if m.group(4): return m.end()
    name, depth = m.group(2), 0
    for t in TAG.finditer(s, start):
        if t.group(2) != name or t.group(4): continue
        depth += -1 if t.group(1) else 1
        if depth == 0: return t.end()
    raise ValueError('unclosed ' + name)

def filter_kind(body):
    prims = re.findall(r'<(fe\w+)', body)
    b = re.search(r'<feGaussianBlur\b[^>]*stdDeviation="([\d.]+)"[^>]*?/>', body)
    if not b: return None
    sigma = float(b.group(1))
    if prims == ['feGaussianBlur']: return ('blur', sigma)
    if prims == ['feGaussianBlur', 'feMerge', 'feMergeNode', 'feMergeNode']:
        res = re.search(r'result="(\w+)"', b.group(0))
        nodes = re.findall(r'<feMergeNode\b[^>]*in="(\w+)"', body)
        if res and nodes == [res.group(1), 'SourceGraphic']: return ('glow', sigma)
    return None

OK_ANIM = {'cx', 'cy', 'opacity', 'fill-opacity', 'fill'}

def convertible(seg):
    """Only g, circle and simple animations; no strokes; transforms only move or turn."""
    for t in TAG.finditer(seg):
        name, attrs = t.group(2), t.group(3)
        if name not in ('g', 'circle', 'animate', 'animateTransform'): return False
        if name == 'animateTransform' and 'type="rotate"' not in attrs and 'type="translate"' not in attrs: return False
        if name == 'animate':
            a = re.search(r'attributeName="([\w-]+)"', attrs)
            if not a or a.group(1) not in OK_ANIM: return False
        if re.search(r'\sstroke(-width)?="(?!none)', attrs): return False
        tr = re.search(r'\stransform="([^"]*)"', attrs)
        if tr and re.search(r'scale|matrix|skew', tr.group(1)): return False
        if re.search(r'\s(filter|mask|clip-path|style)=', attrs) and t.start() != 0: return False
    return True

def convert(seg, sigma, glow, prefix, defs, outer_fill):
    out, last, fills = [], 0, [outer_fill]
    pos = 0
    toks = list(TAG.finditer(seg))
    i = 0
    while i < len(toks):
        t = toks[i]
        closing, name, attrs, selfc = t.group(1), t.group(2), t.group(3), t.group(4)
        if name == 'g':
            if closing: fills.pop()
            elif not selfc:
                f = re.search(r'\sfill="(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))"', attrs); fills.append(f.group(1) if f else fills[-1])
        if name == 'circle' and not closing:
            end = t.end() if selfc else elem_end(seg, t.start())
            whole = seg[t.start():end]
            tail = '' if selfc else whole[len(t.group(0)) - 0:]
            r = float(re.search(r'\sr="([\d.]+)"', attrs).group(1))
            cm = re.search(r'\sfill="(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))"', attrs)
            color = cm.group(1) if cm else fills[-1]
            if not color: raise ValueError('circle without a colour')
            anim = ''
            fa = re.search(r'<animate attributeName="fill" values="([^"]+)" dur="([^"]+)" repeatCount="indefinite"\s*/>', tail)
            if fa:
                anim = f'<animate attributeName="stop-color" values="{fa.group(1)}" dur="{fa.group(2)}" repeatCount="indefinite"/>'
                tail = tail.replace(fa.group(0), '')
            if 'attributeName="fill"' in tail: raise ValueError('a colour change this cannot follow')
            key = f'{"g" if glow else "b"}|{sigma}|{r}|{color.lower()}|{anim}'
            if key not in defs:
                gid = f'{prefix}{len(defs)}'
                R, st = stops_for(color, r, sigma, glow, 16 if anim else 40)
                if anim: st = st.replace('"/>', '">' + anim + '</stop>')
                defs[key] = (gid, R, f'<radialGradient id="{gid}">{st}</radialGradient>')
            gid, R, _ = defs[key]
            na = re.sub(r'\sr="[\d.]+"', f' r="{R:.3f}"', attrs)
            na = re.sub(r'\sfill="#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})"', '', na) + f' fill="url(#{gid})"'
            out.append(seg[last:t.start()]); out.append(f'<circle{na}{"/>" if selfc else ">"}{tail}')
            last = end
            while i < len(toks) and toks[i].start() < end: i += 1
            continue
        i += 1
    out.append(seg[last:])
    return ''.join(out)

def run(s, prefix='pb'):
    filters = {m.group(1): filter_kind(m.group(2)) for m in re.finditer(r'<filter id="([\w-]+)"[^>]*>(.*?)</filter>', s, re.S)}
    defs, done, kept = {}, [], []
    pos = 0
    out = []
    for m in re.finditer(r'<(g|circle)\b([^>]*?)\sfilter="url\(#([\w-]+)\)"([^>]*?)(/?)>', s):
        if m.start() < pos: continue
        kind = filters.get(m.group(3))
        if not kind: continue
        end = elem_end(s, m.start())
        seg = s[m.start():end]
        if '{{' in seg or not convertible(seg) or '<circle' not in seg: kept.append(m.group(3)); continue
        # the group's own fill (inherited by its circles) and the filter come off the group; the circles get the look
        opener = m.group(0)
        new_open = opener.replace(f' filter="url(#{m.group(3)})"', '')
        own_fill = re.search(r'\sfill="(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))"', opener)
        outer = own_fill.group(1) if own_fill else None
        # the parent's fill is not followed here: a circle with no colour of its own and none on its group is left alone
        try:
            body = convert(seg[len(opener):], kind[1], kind[0] == 'glow', prefix, defs, outer) if m.group(1) == 'g' else None
            if m.group(1) == 'circle':
                body = convert(new_open + seg[len(opener):] if not m.group(5) else new_open, kind[1], kind[0] == 'glow', prefix, defs, None)
                new_open = ''
        except ValueError as e:
            kept.append(m.group(3) + ':' + str(e)); continue
        out.append(s[pos:m.start()]); out.append(new_open + body); pos = end
        done.append(m.group(3))
    out.append(s[pos:])
    s = ''.join(out)
    if defs:
        k = s.find('<defs>')
        if k < 0: raise ValueError('no defs')
        s = s[:k + 6] + ''.join(d[2] for d in defs.values()) + s[k + 6:]
    return s, done, kept

def snow_patterns(s, prefix='pbs'):
    """A pattern of circles shown through a blurred rect (falling snow): the circles get the blur, the rect loses it."""
    filters = {m.group(1): filter_kind(m.group(2)) for m in re.finditer(r'<filter id="([\w-]+)"[^>]*>(.*?)</filter>', s, re.S)}
    done = []
    for m in list(re.finditer(r'<rect\b[^>]*fill="url\(#([\w-]+)\)" filter="url\(#([\w-]+)\)"[^>]*/>', s)):
        pid, fid = m.group(1), m.group(2)
        kind = filters.get(fid)
        pm = re.search(r'<pattern id="%s"[^>]*>' % re.escape(pid), s)
        if not kind or kind[0] != 'blur' or not pm: continue
        if s.count(f'url(#{pid})') != 1: continue
        if 'patternTransform' in pm.group(0) and re.search(r'scale|matrix|skew', pm.group(0)): continue
        end = elem_end(s, pm.start())
        inner = s[pm.end():end - len('</pattern>')]
        inner_wo_anim = re.sub(r'<animateTransform attributeName="patternTransform" type="translate"[^>]*/>', '', inner)
        if not convertible('<g>' + inner_wo_anim + '</g>'): continue
        defs = {}
        try: new_inner = convert(inner, kind[1], False, f'{prefix}{len(done)}_', defs, None)
        except ValueError: continue
        s = s[:pm.end()] + '<defs>' + ''.join(d[2] for d in defs.values()) + '</defs>' + new_inner + s[end - len('</pattern>'):]
        s = s.replace(m.group(0), m.group(0).replace(f' filter="url(#{fid})"', ''), 1)
        done.append(pid)
    return s, done

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    s = open(src).read()
    s, snow = snow_patterns(s)
    s, done, kept = run(s)
    open(dst, 'w').write(s)
    print(src.split('/')[-1], 'snow', snow, 'pre-blurred', done, 'kept', kept)
