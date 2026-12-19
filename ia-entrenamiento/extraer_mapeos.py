"""Extrae pares (foto limpia, máscara de estructuras) de los Excel de mapeo geomecánico.

Uso: python extraer_mapeos.py <carpeta_registro_mapeos> <carpeta_salida>
Solo lee los .xlsx (zipfile); nunca los modifica.
"""
import io, json, math, os, re, sys, unicodedata, zipfile
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont

XDR = '{http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
PR = '{http://schemas.openxmlformats.org/package/2006/relationships}'

MASK_VAL = {'D': 255, 'A': 255, 'F': 128}
DRAW_COL = {'D': (255, 255, 0), 'A': (255, 255, 0), 'F': (255, 0, 0)}


# ---------------------------------------------------------------- utilidades
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_').upper()


def rels(z, path):
    d, f = path.rsplit('/', 1)
    rp = f'{d}/_rels/{f}.rels'
    if rp not in z.namelist():
        return {}
    return {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read(rp)).iter(PR + 'Relationship')}


def resolve(base, target):
    if target.startswith('/'):
        return target.lstrip('/')
    out = []
    for p in (base + '/' + target).split('/'):
        if p == '..':
            out.pop()
        elif p and p != '.':
            out.append(p)
    return '/'.join(out)


def color_of(sp):
    """Color de la línea (hex) o None."""
    ln = sp.find(f'{XDR}spPr/{A}ln')
    if ln is not None:
        if ln.find(f'{A}noFill') is not None:
            return 'none'
        c = ln.find(f'{A}solidFill/{A}srgbClr')
        if c is not None:
            return c.get('val').upper()
        c = ln.find(f'{A}solidFill/{A}schemeClr')
        if c is not None:
            return 'scheme:' + c.get('val')
    c = sp.find(f'{XDR}style/{A}lnRef/{A}schemeClr')
    return 'scheme:' + c.get('val') if c is not None else None


def classify(col):
    if not col or col.startswith('scheme') or col == 'none':
        return None
    r, g, b = int(col[0:2], 16), int(col[2:4], 16), int(col[4:6], 16)
    if r > 180 and g > 180 and b < 120:
        return 'amarillo'
    if r > 180 and g < 90 and b < 90:
        return 'rojo'
    return None


class Xf:
    """Transformación local->hoja (EMU) de una forma, incluyendo grupos padres."""

    def __init__(self, xfrm, parent=None):
        off, ext = xfrm.find(A + 'off'), xfrm.find(A + 'ext')
        self.x, self.y = int(off.get('x')), int(off.get('y'))
        self.cx, self.cy = int(ext.get('cx')), int(ext.get('cy'))
        self.rot = int(xfrm.get('rot', 0)) / 60000.0
        self.fh = xfrm.get('flipH') == '1'
        self.fv = xfrm.get('flipV') == '1'
        self.parent = parent

    def apply(self, u, v):
        """(u,v) en coords locales 0..cx,0..cy -> coords del padre."""
        if self.fh:
            u = self.cx - u
        if self.fv:
            v = self.cy - v
        if self.rot:
            t = math.radians(self.rot)
            dx, dy = u - self.cx / 2, v - self.cy / 2
            u = self.cx / 2 + dx * math.cos(t) - dy * math.sin(t)
            v = self.cy / 2 + dx * math.sin(t) + dy * math.cos(t)
        x, y = self.x + u, self.y + v
        return self.parent.apply_child(x, y) if self.parent else (x, y)


class GrpXf(Xf):
    def __init__(self, xfrm, parent=None):
        super().__init__(xfrm, parent)
        co, ce = xfrm.find(A + 'chOff'), xfrm.find(A + 'chExt')
        self.chx, self.chy = int(co.get('x')), int(co.get('y'))
        self.chcx, self.chcy = max(int(ce.get('cx')), 1), max(int(ce.get('cy')), 1)

    def apply_child(self, x, y):
        u = (x - self.chx) * self.cx / self.chcx
        v = (y - self.chy) * self.cy / self.chcy
        return self.apply(u, v)


def path_points(sp, xf):
    """Lista de polilíneas (en EMU de hoja) de un custGeom."""
    polys = []
    for path in sp.iter(A + 'path'):
        w = int(path.get('w') or xf.cx or 1) or 1
        h = int(path.get('h') or xf.cy or 1) or 1
        cur = []
        for cmd in path:
            tag = cmd.tag.replace(A, '')
            pts = []
            for pt in cmd.findall(A + 'pt'):
                try:
                    pts.append((float(pt.get('x')), float(pt.get('y'))))
                except (TypeError, ValueError):
                    pass
            if tag == 'moveTo':
                if len(cur) > 1:
                    polys.append(cur)
                cur = pts[:1]
            elif tag == 'lnTo':
                cur += pts
            elif tag in ('cubicBezTo', 'quadBezTo') and cur and pts:
                p0, ctrl = cur[-1], [cur[-1]] + pts
                for i in range(1, 9):  # muestreo de la curva de Bézier
                    t = i / 8
                    pts_t = ctrl
                    while len(pts_t) > 1:
                        pts_t = [((1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1]) for a, b in zip(pts_t, pts_t[1:])]
                    cur.append(pts_t[0])
            elif tag == 'close' and cur:
                cur.append(cur[0])
        if len(cur) > 1:
            polys.append(cur)
    return [[xf.apply(px / w * xf.cx, py / h * xf.cy) for px, py in poly] for poly in polys]


def arc_points(sp, xf):
    adj = {g.get('name'): g.get('fmla') for g in sp.iter(A + 'gd')}
    def ang(n, d):
        m = re.match(r'val (-?\d+)', adj.get(n, '') or '')
        return int(m.group(1)) / 60000.0 if m else d
    a1, a2 = ang('adj1', 270.0), ang('adj2', 0.0)
    sweep = (a2 - a1) % 360 or 360
    pts = []
    for i in range(41):
        a = math.radians(a1 + sweep * i / 40)
        pts.append(xf.apply(xf.cx / 2 + xf.cx / 2 * math.cos(a), xf.cy / 2 + xf.cy / 2 * math.sin(a)))
    return [pts]


def text_of(sp):
    return ''.join(t.text or '' for t in sp.iter(A + 't')).strip()


LABEL_RE = re.compile(r'^\s*([DAFC])\s*(\d*)\s*:+\s*(\d{1,3})\s*°*\s*/\s*(\d{1,3})')


# ------------------------------------------------------------- valores del reporte
# Plantilla SYSTRA "VG" de set-oct 2026 (hoja Hoja1)
MAPA_VG_2026B = {
    'labor_hoja': 'E8', 'codigo_vg': 'A7', 'numero_vg': 'Q10', 'pk_desde': 'A10', 'pk_hasta': 'C10',
    'pk_cobertura_desde': 'E10', 'pk_cobertura_hasta': 'F10', 'cobertura_m': 'G10', 'realizado_revisado': 'A11',
    'hora': 'E11', 'fecha_hoja': 'G11', 'juntas_x': 'Q11', 'juntas_y': 'Q12', 'juntas_z': 'Q13', 'jv': 'Q14',
    'rqd_calc': 'P15', 'rqd': 'Q15', 'gsi': 'G13',
    'q_rqd': 'C17', 'q_jn': 'C18', 'q_jr': 'C19', 'q_ja': 'C20', 'q_jw': 'C21', 'q_srf': 'C22', 'q': 'C23',
    'q_clase': 'W16', 'q_calidad': 'X16',
    'rmr_resistencia': 'G17', 'rmr_rqd': 'G18', 'rmr_espaciamiento': 'G19', 'rmr_persistencia': 'G20',
    'rmr_apertura': 'G21', 'rmr_rugosidad': 'G22', 'rmr_relleno': 'I17', 'rmr_alteracion': 'I18', 'rmr_agua': 'I19',
    'rmr_ajuste_orientacion': 'H22', 'rmr_basico': 'G23', 'rmr_corregido': 'I23',
    'tipo_roca': 'AA27', 'tipo_sostenimiento': 'E25', 'litologia': 'A28', 'ancho_m': 'N2', 'alto_m': 'N3',
    'esr': 'N4', 'avance_m': 'P5', 'observaciones_sostenimiento': 'A80',
}
# Plantilla "VALORACION GEOMECANICA (RMR, BIENIAWSKY)" de ene-mar 2026 (una hoja por progresiva)
MAPA_VG_2026A = {
    'numero_vg': 'P5', 'labor_hoja': 'M3', 'realizado_revisado': 'P3', 'fecha_hoja': 'R3', 'pk_desde': 'M4',
    'pk_hasta': 'M5', 'avance_m': 'E6', 'litologia': 'P6', 'unidad_geotecnica': 'P7',
    'rmr_resistencia': 'D11', 'rmr_rqd': 'D12', 'rmr_espaciamiento': 'D13', 'rmr_persistencia': 'D14',
    'rmr_apertura': 'D15', 'rmr_rugosidad': 'D16', 'rmr_relleno': 'D17', 'rmr_alteracion': 'D18', 'rmr_agua': 'D19',
    'rmr_basico': 'D20', 'rmr_corregido': 'D22', 'tipo_roca': 'I13', 'observaciones_sostenimiento': 'A62',
}
CAMPOS_REPORTE = list(dict.fromkeys(['plantilla'] + list(MAPA_VG_2026B) + list(MAPA_VG_2026A)))


def shared_strings(z):
    if 'xl/sharedStrings.xml' not in z.namelist():
        return []
    return [''.join(t.text or '' for t in si.iter(M + 't')) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(M + 'si')]


def sheet_cells(z, spath, ss):
    out = {}
    for c in ET.fromstring(z.read(spath)).iter(M + 'c'):
        v, t = c.find(M + 'v'), c.get('t')
        if t == 'inlineStr':
            out[c.get('r')] = ''.join(x.text or '' for x in c.iter(M + 't'))
        elif v is not None:
            out[c.get('r')] = ss[int(v.text)] if t == 's' else v.text
    return out


def clean(k, v):
    if v is None:
        return None
    s = str(v).strip()
    if k == 'litologia':
        s = re.sub(r'(?i)^.*?:\s*', '', s) if ':' in s else s
    if k in ('fecha_hoja',):
        if re.fullmatch(r'\d{5}(\.\d+)?', s):  # número de serie de Excel
            import datetime
            return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(s)))).isoformat()
        m = re.search(r'(\d{1,2})/(\d{1,2})/(\d{2,4})', s)
        if m:
            y = int(m.group(3)); y = y + 2000 if y < 100 else y
            return f'{y:04d}-{int(m.group(2)):02d}-{int(m.group(1)):02d}'
        return s
    m = re.fullmatch(r'(-?\d+(?:[.,]\d+)?)\s*(m|Mpa|kg)?', s, re.I)
    if m:
        f = float(m.group(1).replace(',', '.'))
        return round(f, 4)
    return s or None


def read_report(z, spath):
    cs = sheet_cells(z, spath, shared_strings(z))
    if str(cs.get('F17', '')).strip().lower().startswith('resistencia'):
        plantilla, mapa = 'VG_set-oct_2026', MAPA_VG_2026B
    elif 'RESISTENCIA' in str(cs.get('A11', '')).upper():
        plantilla, mapa = 'VG_ene-mar_2026', MAPA_VG_2026A
    else:
        return {'plantilla': 'desconocida'}
    rep = {'plantilla': plantilla}
    for k, ref in mapa.items():
        rep[k] = clean(k, cs.get(ref))
    if isinstance(rep.get('tipo_roca'), str):
        rep['tipo_roca'] = rep['tipo_roca'].replace('-', ' ').strip()
    return rep


def parse_label(txt):
    m = LABEL_RE.match(txt)
    if not m:
        return None
    return {'tipo': m.group(1), 'n': m.group(2), 'dip': int(m.group(3)), 'dipdir': int(m.group(4))}


# ------------------------------------------------------------- metadatos
def meta_from_name(path, root):
    rel = os.path.relpath(path, root)
    parts = rel.split(os.sep)
    name = os.path.splitext(parts[-1])[0]
    folder = parts[-2] if len(parts) > 2 else ''
    m = re.search(r'(\d{1,2})\s*[._\-]\s*(\d{1,2})\s*[._\-]\s*(\d{2,4})', name)
    fecha = None
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        y = y + 2000 if y < 100 else y
        fecha = f'{y:04d}-{mo:02d}-{d:02d}'
    tm = re.search(r'(?i)(d[ií]a|noche|nohce)', name)
    turno = None if not tm else ('DIA' if tm.group(1).lower().startswith('d') else 'NOCHE')
    cm = re.search(r'(?i)(?:d[ií]a|noche|nohce|norte|turno)[\s,.]*(\d{1,3})\s*[._ ]*$', name)
    correl = str(int(cm.group(1))).zfill(2) if cm else None
    f = norm(folder)
    labor = {'RAMPA_NORTE': 'RP_NORTE', 'RAMPA_SUR': 'RP_SUR'}.get(f, f)
    if not re.match(r'^(RP_|CM|CR|CA)', labor):  # carpetas de mes: usar nombre del archivo
        lm = re.search(r'(?i)VG\s*-\s*(.+?)\s+\d{1,2}\s*[-_.]\s*\d{1,2}\s*[-_.]\s*\d{2,4}', name)
        cand = norm(lm.group(1)) if lm else ''
        if re.search(r'(?i)^r(p|ampa)_?norte', cand) or (not cand and re.search(r'(?i)norte', name)):
            labor = 'RP_NORTE'
        elif re.search(r'(?i)^r(p|ampa)_?sur', cand) or (not cand and re.search(r'(?i)sur', name)):
            labor = 'RP_SUR'
        else:
            labor = re.sub(r'^(C[A-Z]{1,2})_?(\d+)_?', r'\1_\2_', cand).strip('_') if cand else norm(name)
    return {'archivo': rel, 'labor': labor, 'fecha': fecha, 'turno': turno, 'correlativo': correl, 'mes_carpeta': parts[0]}


# ------------------------------------------------------------- imágenes "en celda"
class Rect:
    rot, fh, fv = 0, False, False

    def __init__(self, x, y, cx, cy):
        self.x, self.y, self.cx, self.cy = x, y, cx, cy


def col_idx(ref):
    m = re.match(r'([A-Z]+)(\d+)', ref)
    c = 0
    for ch in m.group(1):
        c = c * 26 + ord(ch) - 64
    return c - 1, int(m.group(2)) - 1  # base 0


def incell_picture(z, spath, droot):
    """Foto colocada dentro de una celda (richData). Devuelve (media, Rect EMU) o None."""
    names = z.namelist()
    if 'xl/richData/rdrichvalue.xml' not in names:
        return None
    sx = ET.fromstring(z.read(spath))
    cell = next((c for c in sx.iter(M + 'c') if c.get('vm')), None)
    if cell is None:
        return None
    XR = '{http://schemas.microsoft.com/office/spreadsheetml/2017/richdata}'
    bks = list(ET.fromstring(z.read('xl/metadata.xml')).find(M + 'futureMetadata'))
    rvb = bks[int(cell.get('vm')) - 1].find(f'.//{XR}rvb')
    rv = list(ET.fromstring(z.read('xl/richData/rdrichvalue.xml')))[int(rvb.get('i'))]
    rel_i = int(rv.find(XR + 'v').text)
    relx = list(ET.fromstring(z.read('xl/richData/richValueRel.xml')))[rel_i]
    target = rels(z, 'xl/richData/richValueRel.xml')[relx.get(R + 'id')]
    media = resolve('xl/richData', target)
    # rango (celda combinada)
    c0, r0 = col_idx(cell.get('r'))
    c1, r1 = c0, r0
    for mc in sx.iter(M + 'mergeCell'):
        a, b = mc.get('ref').split(':')
        ca, ra = col_idx(a); cb, rb = col_idx(b)
        if ca == c0 and ra == r0:
            c1, r1 = cb, rb
    # geometría de columnas/filas (px Excel: MDW=7) -> EMU
    fmt = sx.find(M + 'sheetFormatPr')
    dcw = float(fmt.get('defaultColWidth', 9.140625)) if fmt is not None else 9.140625
    drh = float(fmt.get('defaultRowHeight', 15)) if fmt is not None else 15
    widths = {}
    for col in sx.iter(M + 'col'):
        for i in range(int(col.get('min')) - 1, int(col.get('max'))):
            widths[i] = float(col.get('width'))
    heights = {int(r.get('r')) - 1: float(r.get('ht')) for r in sx.iter(M + 'row') if r.get('ht')}
    hidden_r = {int(r.get('r')) - 1 for r in sx.iter(M + 'row') if r.get('hidden') == '1'}
    def colw(i):
        w = widths.get(i, dcw)
        return int(((256 * w + int(128 / 7)) / 256) * 7) * 9525
    def rowh(i):
        return 0 if i in hidden_r else round(heights.get(i, drh) * 12700)
    colx = lambda i: sum(colw(k) for k in range(i))
    rowy = lambda i: sum(rowh(k) for k in range(i))
    # calibración con las anclas reales del dibujo (offset medio)
    dxs, dys = [], []
    for anc in droot:
        frm = anc.find(XDR + 'from')
        xf = anc.find(f'.//{A}xfrm')
        if frm is None or xf is None or xf.find(A + 'off') is None or xf.get('rot'):
            continue
        ci, co = int(frm.find(XDR + 'col').text), int(frm.find(XDR + 'colOff').text)
        ri, ro = int(frm.find(XDR + 'row').text), int(frm.find(XDR + 'rowOff').text)
        dxs.append(int(xf.find(A + 'off').get('x')) - co - colx(ci))
        dys.append(int(xf.find(A + 'off').get('y')) - ro - rowy(ri))
    med = lambda v: sorted(v)[len(v) // 2] if v else 0
    x0, y0 = colx(c0) + med(dxs), rowy(r0) + med(dys)
    W, H = colx(c1 + 1) - colx(c0), rowy(r1 + 1) - rowy(r0)
    iw, ih = Image.open(io.BytesIO(z.read(media))).size
    s = min(W / iw, H / ih)
    cx, cy = iw * s, ih * s
    # Excel centra la imagen en la celda (márgenes mínimos)
    return media, Rect(x0 + (W - cx) / 2, y0 + (H - cy) / 2, cx, cy), cell.get('r')


# ------------------------------------------------------------- proceso
def walk(node, parent_xf, out):
    """Recorre anclas/grupos y junta pics y formas con su transformación."""
    for el in node:
        tag = el.tag.replace(XDR, '')
        if tag == 'grpSp':
            gx = el.find(f'{XDR}grpSpPr/{A}xfrm')
            name = el.find(f'{XDR}nvGrpSpPr/{XDR}cNvPr')
            g = GrpXf(gx, parent_xf) if gx is not None and gx.find(A + 'chOff') is not None else parent_xf
            out.append(('grp', el, g, name.get('name') if name is not None else ''))
            walk(el, g, out)
        elif tag in ('sp', 'cxnSp', 'pic'):
            x = el.find(f'{XDR}spPr/{A}xfrm')
            if x is None or x.find(A + 'off') is None:
                continue
            nm = el.find(f'.//{XDR}cNvPr')
            out.append((tag, el, Xf(x, parent_xf), nm.get('name') if nm is not None else '', parent_xf is not None))


def process_drawing(z, dpath, meta, base_id, outdir, log, reporte, spath):
    drels = rels(z, dpath)
    root = ET.fromstring(z.read(dpath))
    items = []
    for anc in root:
        walk(anc, None, items)
    pics = []
    for it in items:
        if it[0] != 'pic':
            continue
        _, el, xf, name, _ = it
        blip = el.find(f'.//{A}blip')
        rid = blip.get(R + 'embed') if blip is not None else None
        if rid not in drels:
            continue
        media = resolve(dpath.rsplit('/', 1)[0], drels[rid])
        pics.append((xf.cx * xf.cy, el, xf, name, media))
    def es_logo(p):
        try:
            w, h = Image.open(io.BytesIO(z.read(p[4]))).size
        except Exception:
            return True
        return p[2].cx < 2_000_000 or w * h < 120_000 or max(w, h) > 3.5 * min(w, h)
    pics = sorted((p for p in pics if not es_logo(p)), key=lambda p: -p[0])
    origen_foto = 'dibujo'
    if not pics:  # solo logos: buscar foto "en celda"
        ic = incell_picture(z, spath, root)
        if ic is None:
            return None
        media, pxf, celda = ic
        pel, origen_foto = None, f'celda {celda}'
    else:
        _, pel, pxf, pname, media = pics[0]
    try:
        img = Image.open(io.BytesIO(z.read(media)))
        img.load()
    except Exception as e:
        log.append(f'{meta["archivo"]}: imagen {media} ilegible ({e.__class__.__name__})')
        return None
    img = img.convert('RGB')
    W0, H0 = img.size
    src = pel.find(f'.//{A}srcRect') if pel is not None else None
    l = t = r = b = 0.0
    if src is not None:
        l, t, r, b = (int(src.get(k, 0)) / 100000 for k in ('l', 't', 'r', 'b'))
    if pxf.fh:
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    if pxf.fv:
        img = img.transpose(Image.FLIP_TOP_BOTTOM)
    # recorte visible (srcRect); valores negativos = relleno, se limitan a la imagen
    box = (max(0, round(l * W0)), max(0, round(t * H0)), min(W0, round((1 - r) * W0)), min(H0, round((1 - b) * H0)))
    if box != (0, 0, W0, H0):
        img = img.crop(box)
    W, H = img.size
    # coordenadas de la foto mostrada en la hoja (EMU) -> pixeles de la imagen recortada
    sx0, sx1 = (l * W0 - box[0]), ((1 - r) * W0 - box[0])
    sy0, sy1 = (t * H0 - box[1]), ((1 - b) * H0 - box[1])
    rot = pxf.rot

    def to_px(X, Y):
        u, v = X - pxf.x, Y - pxf.y
        if rot:
            tt = math.radians(-rot)
            dx, dy = u - pxf.cx / 2, v - pxf.cy / 2
            u = pxf.cx / 2 + dx * math.cos(tt) - dy * math.sin(tt)
            v = pxf.cy / 2 + dx * math.sin(tt) + dy * math.cos(tt)
        return (sx0 + u / pxf.cx * (sx1 - sx0), sy0 + v / pxf.cy * (sy1 - sy0))

    def inside(pts, margin=0.05):
        mx, my = W * margin, H * margin
        n = sum(1 for x, y in pts if -mx <= x <= W + mx and -my <= y <= H + my)
        return n >= max(1, len(pts) * 0.5)

    lines, contorno, labels, otros = [], [], [], []
    for it in items:
        if it[0] not in ('sp', 'cxnSp'):
            continue
        _, el, xf, name, in_group = it
        txt = text_of(el)
        if el.find(f'{XDR}nvSpPr/{XDR}cNvSpPr').get('txBox') == '1' if el.find(f'{XDR}nvSpPr/{XDR}cNvSpPr') is not None else False:
            pass
        lab = parse_label(txt)
        if lab:
            c = to_px(*xf.apply(xf.cx / 2, xf.cy / 2))
            if inside([c], 0.10):
                lab.update(texto=txt, centro=[round(c[0], 1), round(c[1], 1)])
                labels.append(lab)
            continue
        geom = el.find(f'.//{A}prstGeom')
        prst = geom.get('prst') if geom is not None else None
        col = color_of(el)
        # el "Arco" amarillo es una estructura trazada en curva (lleva su rótulo D/A), no el contorno
        if el.find(f'.//{A}custGeom') is not None or prst in ('line', 'straightConnector1', 'arc'):
            if prst == 'arc':
                polys = arc_points(el, xf)
            elif prst in ('line', 'straightConnector1'):
                polys = [[xf.apply(0, 0), xf.apply(xf.cx, xf.cy)]]
            else:
                polys = path_points(el, xf)
            for poly in polys:
                pts = [to_px(*p) for p in poly]
                if not inside(pts):
                    continue
                cls = classify(col)
                rec = {'color': col, 'nombre': name, 'forma': 'arco' if prst == 'arc' else 'linea',
                       'puntos': [[round(x, 1), round(y, 1)] for x, y in pts]}
                if cls:
                    rec['clase_color'] = cls
                    lines.append(rec)
                else:
                    otros.append(rec)
    if not lines and not otros and not labels:
        log.append(f'{meta["archivo"]} [{base_id}]: foto sin líneas ni rótulos')

    # asociar rótulos a líneas (codicioso por distancia, respetando el tipo por color)
    def dist(p, poly):
        best = 1e18
        for (x1, y1), (x2, y2) in zip(poly, poly[1:]):
            dx, dy = x2 - x1, y2 - y1
            L = dx * dx + dy * dy or 1e-9
            tt = max(0, min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / L))
            best = min(best, math.hypot(p[0] - x1 - tt * dx, p[1] - y1 - tt * dy))
        return best
    # quitar rótulos duplicados (mismo texto y posición)
    uniq = {}
    for lb in labels:
        uniq.setdefault((lb['texto'], round(lb['centro'][0] / 5), round(lb['centro'][1] / 5)), lb)
    labels = list(uniq.values())
    allines = lines + otros
    pairs = []
    for i, ln in enumerate(allines):
        for j, lb in enumerate(labels):
            d = dist(lb['centro'], [tuple(p) for p in ln['puntos']])
            cc = ln.get('clase_color')
            ok = (cc == 'rojo' and lb['tipo'] == 'F') or (cc == 'amarillo' and lb['tipo'] in 'DAC') or cc is None
            pairs.append((d + (0 if ok else 1e6), i, j))
    pairs.sort()
    used_l, used_b, assign = set(), set(), {}
    for d, i, j in pairs:
        if i in used_l or j in used_b or d >= 1e6:
            continue
        used_l.add(i); used_b.add(j); assign[i] = (j, d)

    estructuras = []
    for i, ln in enumerate(allines):
        lb = labels[assign[i][0]] if i in assign else None
        cc = ln.get('clase_color')
        tipo = lb['tipo'] if lb else None
        if cc == 'rojo':
            tipo = 'F'
        elif cc == 'amarillo' and tipo not in ('D', 'A'):
            tipo = tipo if tipo == 'C' else 'D'
        e = {'tipo': tipo, 'forma': ln['forma'], 'color': ln['color'], 'color_estandar': cc is not None, 'puntos': ln['puntos'],
             'rotulo': lb['texto'] if lb else None, 'dip': lb['dip'] if lb else None, 'dipdir': lb['dipdir'] if lb else None,
             'dist_rotulo_px': round(assign[i][1], 1) if i in assign else None}
        estructuras.append(e)

    # ------------------------------------------------ salidas
    os.makedirs(outdir, exist_ok=True)
    img.save(os.path.join(outdir, f'{base_id}_limpia.jpg'), quality=95)
    lw = max(2, round(W * 0.01))
    mask = Image.new('L', (W, H), 0)
    md = ImageDraw.Draw(mask)
    ann = img.copy()
    ad = ImageDraw.Draw(ann)
    try:
        font = ImageFont.truetype('arialbd.ttf', max(14, W // 40))
    except OSError:
        font = ImageFont.load_default()
    for e in estructuras:
        pts = [tuple(p) for p in e['puntos']]
        val = MASK_VAL.get(e['tipo'] or 'D', 255)
        md.line(pts, fill=val, width=lw, joint='curve')
        col = DRAW_COL.get(e['tipo'] or 'D') if e['color_estandar'] else (0, 112, 192)
        ad.line(pts, fill=col, width=lw, joint='curve')
    for c in contorno:
        ad.line([tuple(p) for p in c['puntos']], fill=(0, 255, 255), width=max(1, lw // 2))
    for lb in labels:
        x, y = lb['centro']
        ad.text((x, y), lb['texto'], fill=(255, 255, 255), font=font, anchor='mm', stroke_width=2, stroke_fill=(0, 0, 0))
    mask.save(os.path.join(outdir, f'{base_id}_mascara.png'))
    ann.save(os.path.join(outdir, f'{base_id}_anotada.jpg'), quality=85)
    info = dict(meta, id=base_id, foto_original_px=[W0, H0], foto_px=[W, H], recorte_srcRect=[l, t, r, b],
                media=media, origen_foto=origen_foto, grosor_mascara_px=lw, valores_mascara={'diaclasa_D_A': 255, 'falla_F': 128},
                estructuras=estructuras, reporte=reporte,
                rotulos_sin_linea=[lb['texto'] for j, lb in enumerate(labels) if j not in used_b])
    with open(os.path.join(outdir, f'{base_id}.json'), 'w', encoding='utf-8') as f:
        json.dump(info, f, ensure_ascii=False, indent=1)
    return info


def process_file(path, root, outdir, log, used_ids):
    meta = meta_from_name(path, root)
    z = zipfile.ZipFile(path)
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    wrels = rels(z, 'xl/workbook.xml')
    results = []
    sheets = list(wb.iter(M + 'sheet'))
    consolidado = len(sheets) > 3 or meta['fecha'] is None
    for s in sheets:
        if re.fullmatch(r'Hoja([2-9]|\d\d)', s.get('name')) or (consolidado and s.get('name') == 'Hoja1'):
            continue  # hojas auxiliares/copias (en la plantilla set-oct la ficha es Hoja1)
        spath = resolve('xl', wrels[s.get(R + 'id')])
        for t in rels(z, spath).values():
            if 'drawings/drawing' not in t or not t.endswith('.xml'):
                continue
            dpath = resolve(spath.rsplit('/', 1)[0], t)
            rep = read_report(z, spath)
            m = dict(meta, hoja=s.get('name'))
            if consolidado:  # libros mensuales: una hoja por progresiva
                m['fecha'] = rep.get('fecha_hoja') if re.fullmatch(r'\d{4}-\d\d-\d\d', str(rep.get('fecha_hoja'))) else None
                nvg = rep.get('numero_vg')
                m['correlativo'] = str(int(nvg)) if isinstance(nvg, float) else None
                pid = '_'.join(x for x in (meta['labor'], (m['fecha'] or norm(meta['mes_carpeta'])).replace('-', ''),
                                           'VG' + m['correlativo'] if m['correlativo'] else norm(s.get('name'))) if x)
            else:
                nvg = rep.get('numero_vg')
                if m['correlativo'] is None and isinstance(nvg, float):
                    m['correlativo'] = str(int(nvg)).zfill(2)
                if m['fecha'] is None and re.fullmatch(r'\d{4}-\d\d-\d\d', str(rep.get('fecha_hoja'))):
                    m['fecha'] = rep['fecha_hoja']
                pid = '_'.join(x for x in (meta['labor'], (m['fecha'] or '').replace('-', ''), m['turno'], m['correlativo']) if x)
            pid = PREFIJO + norm(pid)
            k, base = 2, pid
            while pid in used_ids:
                pid = f'{base}_v{k}'; k += 1
            info = process_drawing(z, dpath, m, pid, outdir, log, rep, spath)
            if info:
                used_ids.add(pid)
                results.append(info)
    if not results:
        log.append(f'{meta["archivo"]}: sin foto de frente')
    return results


PREFIJO = ''


def main():
    global PREFIJO
    root, outdir = sys.argv[1], sys.argv[2]
    PREFIJO = sys.argv[3] if len(sys.argv) > 3 else ''
    files = []
    for dp, _, fs in os.walk(root):
        files += [os.path.join(dp, f) for f in fs if f.lower().endswith('.xlsx') and not f.startswith('~$')]
    files.sort()
    log, used, allinfo = [], set(), []
    for p in files:
        try:
            allinfo += process_file(p, root, outdir, log, used)
        except Exception as e:
            log.append(f'{os.path.relpath(p, root)}: ERROR {e.__class__.__name__}: {e}')
    resumen = {'excel_total': len(files), 'fotos_extraidas': len(allinfo),
               'con_lineas': sum(1 for i in allinfo if i['estructuras']),
               'estructuras_por_tipo': {}, 'no_estandar_color': 0, 'sin_rotulo': 0, 'incidencias': log}
    for i in allinfo:
        for e in i['estructuras']:
            k = e['tipo'] or '?'
            resumen['estructuras_por_tipo'][k] = resumen['estructuras_por_tipo'].get(k, 0) + 1
            resumen['no_estandar_color'] += 0 if e['color_estandar'] else 1
            resumen['sin_rotulo'] += 0 if e['rotulo'] else 1
    import csv
    base_cols = ['id', 'archivo', 'hoja', 'labor', 'fecha', 'turno', 'correlativo', 'n_estructuras', 'n_diaclasas', 'n_fallas']
    with open(os.path.join(outdir, 'reporte.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(base_cols + CAMPOS_REPORTE)
        for i in allinfo:
            es = i['estructuras']
            row = [i['id'], i['archivo'], i.get('hoja'), i['labor'], i['fecha'], i['turno'], i['correlativo'], len(es),
                   sum(e['tipo'] in ('D', 'A') for e in es), sum(e['tipo'] == 'F' for e in es)]
            w.writerow(row + [i['reporte'].get(k) for k in CAMPOS_REPORTE])
    resumen['por_tipo_roca'] = {}
    for i in allinfo:
        k = str(i['reporte'].get('tipo_roca'))
        resumen['por_tipo_roca'][k] = resumen['por_tipo_roca'].get(k, 0) + 1
    resumen['con_rmr'] = sum(1 for i in allinfo if isinstance(i['reporte'].get('rmr_corregido'), float))
    resumen['con_q'] = sum(1 for i in allinfo if isinstance(i['reporte'].get('q'), float))
    fechas = sorted(i['fecha'] for i in allinfo if i['fecha'])
    resumen['rango_fechas'] = [fechas[0], fechas[-1]] if fechas else None
    with open(os.path.join(outdir, '_resumen.json'), 'w', encoding='utf-8') as f:
        json.dump(resumen, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in resumen.items() if k != 'incidencias'}, ensure_ascii=False, indent=1))
    print('incidencias:', len(log))
    for l in log:
        print('  -', l)


if __name__ == '__main__':
    main()
