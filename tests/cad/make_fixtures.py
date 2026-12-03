"""캐드(DXF) 검사용 샘플 — ezdxf 로 만든다.  python -I tests/cad/make_fixtures.py <출력폴더>
   ref_<이름>.json 에 ezdxf 가 잰 범위·개수(정답)를 같이 적는다."""
import sys, json, math, os
import ezdxf
from ezdxf import bbox, disassemble
from ezdxf.math import Vec3

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

def build(doc):
    msp = doc.modelspace()
    doc.layers.add('벽체', color=1)
    doc.layers.add('치수', color=3)
    doc.layers.add('글자', color=5)
    doc.layers.add('숨김', color=2).freeze()
    msp.add_line((0, 0), (10000, 0), dxfattribs={'layer': '벽체'})
    msp.add_line((10000, 0), (10000, 6000), dxfattribs={'layer': '벽체'})
    msp.add_lwpolyline([(0, 0, 0, 0, 0), (0, 6000, 0, 0, 0.5), (3000, 6000)], format='xyseb', dxfattribs={'layer': '벽체'})
    msp.add_lwpolyline([(2000, 2000), (4000, 2000), (4000, 3000), (2000, 3000)], close=True, dxfattribs={'layer': '벽체', 'color': 6})
    msp.add_circle((5000, 3000), 500, dxfattribs={'layer': '벽체'})
    msp.add_circle((7000, 3000), 300, dxfattribs={'layer': '벽체', 'extrusion': (0, 0, -1)})   # 거울 원 (중심 x 가 -7000 으로 보여야 함)
    msp.add_arc((8000, 1000), 400, 0, 90, dxfattribs={'layer': '벽체'})
    msp.add_arc((8000, 4000), 400, 0, 90, dxfattribs={'layer': '벽체', 'extrusion': (0, 0, -1)})
    msp.add_ellipse((6000, 5000), major_axis=(800, 0), ratio=0.5, start_param=0, end_param=math.pi, dxfattribs={'layer': '벽체'})
    msp.add_spline([(1000, 4000), (1500, 4800), (2200, 4200), (3000, 5000)], dxfattribs={'layer': '벽체'})
    msp.add_text('1층 평면도', height=250, dxfattribs={'layer': '글자', 'insert': (1000, -800)})
    t = msp.add_text('가운데 정렬', height=200, dxfattribs={'layer': '글자', 'rotation': 30})
    t.set_placement((5000, -800), align=ezdxf.enums.TextEntityAlignment.MIDDLE_CENTER)
    msp.add_mtext(r'{\fArial|b1;굵게}\P둘째 줄 \S1^2; 끝', dxfattribs={'layer': '글자', 'char_height': 150, 'insert': (7000, -500), 'attachment_point': 1})
    msp.add_text('%%c100 철근', height=120, dxfattribs={'layer': '글자', 'insert': (1000, -1300)})
    # 블록 + 속성
    blk = doc.blocks.new('기둥')
    blk.add_lwpolyline([(-200, -200), (200, -200), (200, 200), (-200, 200)], close=True)   # 층 0 → 끼운 층을 물려받음
    blk.add_line((-200, -200), (200, 200), dxfattribs={'color': 0})                        # BYBLOCK
    blk.add_attdef('NO', (0, -350), dxfattribs={'height': 100})
    for i, (x, y, rot, sc) in enumerate([(1000, 1000, 0, 1), (9000, 5000, 45, 2), (3000, 1000, 90, 1.5)]):
        ref = msp.add_blockref('기둥', (x, y), dxfattribs={'layer': '벽체', 'rotation': rot, 'xscale': sc, 'yscale': sc, 'color': 4})
        ref.add_attrib('NO', f'C{i+1}', (x, y - 350 * sc), dxfattribs={'height': 100 * sc})
    # 거울 블록 (x 배율 -1)
    msp.add_blockref('기둥', (9000, 1000), dxfattribs={'layer': '벽체', 'xscale': -1})
    # 치수
    dim = msp.add_linear_dim(base=(0, 7000), p1=(0, 6000), p2=(10000, 6000), dxfattribs={'layer': '치수'})
    dim.render()
    # 채우기 : 솔리드 + 무늬 (호 모서리 시계·반시계)
    h = msp.add_hatch(color=1, dxfattribs={'layer': '벽체'})
    h.paths.add_polyline_path([(2200, 2200), (2600, 2200), (2600, 2600), (2200, 2600)], is_closed=True)
    h2 = msp.add_hatch(color=8, dxfattribs={'layer': '벽체'})
    h2.set_pattern_fill('ANSI31', scale=10)
    ep = h2.paths.add_edge_path()
    ep.add_line((3000, 2200), (3800, 2200))
    ep.add_arc((3800, 2600), 400, -90, 90, ccw=True)
    ep.add_line((3800, 3000), (3000, 3000))
    ep.add_arc((3000, 2600), 400, 90, 270, ccw=True)
    h3 = msp.add_hatch(color=3, dxfattribs={'layer': '벽체'})
    ep3 = h3.paths.add_edge_path()
    ep3.add_line((5000, 1000), (5000, 1600))
    ep3.add_arc((5300, 1600), 300, 180, 0, ccw=False)
    ep3.add_line((5600, 1600), (5600, 1000))
    ep3.add_line((5600, 1000), (5000, 1000))
    # 숨김(얼린) 층, 종이 공간
    msp.add_line((0, 0), (-500, -500), dxfattribs={'layer': '숨김'})
    doc.paperspace().add_line((0, 0), (99999, 99999))
    return doc

def refs(doc):
    msp = doc.modelspace()
    ext = bbox.extents(msp, fast=False)
    layers = {l.dxf.name: {'color': l.dxf.color, 'frozen': l.is_frozen()} for l in doc.layers}
    # 엔티티별 점(가상 엔티티로 풀어서) — 거울 원 중심, 블록 안 선 등
    return {'ext': [ext.extmin.x, ext.extmin.y, ext.extmax.x, ext.extmax.y], 'layers': layers}

for ver, name, enc in [('R2000', 'r2000_cp949', 'cp949'), ('R2018', 'r2018_utf8', None), ('R12', 'r12', 'cp949')]:
    doc = ezdxf.new(ver, setup=True)
    if enc: doc.encoding = enc
    build(doc) if ver != 'R12' else None
    if ver == 'R12':
        msp = doc.modelspace()
        doc.layers.add('벽체', color=1)
        msp.add_line((0, 0), (1000, 0), dxfattribs={'layer': '벽체'})
        msp.add_polyline2d([(0, 0), (0, 500), (500, 500)], dxfattribs={'layer': '벽체'})
        msp.add_text('한글 글자', height=50, dxfattribs={'layer': '벽체', 'insert': (100, 100)})
        msp.add_circle((300, 300), 100, dxfattribs={'layer': '벽체'})
    path = os.path.join(out, name + '.dxf')
    doc.saveas(path)
    with open(os.path.join(out, 'ref_' + name + '.json'), 'w', encoding='utf-8') as f:
        json.dump(refs(ezdxf.readfile(path)), f, ensure_ascii=False, indent=1)
print('ok')
