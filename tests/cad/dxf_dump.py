"""DXF 하나를 ezdxf 로 열어 검사(audit)하고 그림 요소를 JSON 으로 내보낸다 — tests/test-1203.mjs 가 부른다.
   python -I -X utf8 tests/cad/dxf_dump.py <파일.dxf> [<그림.png>]
   두 번째 인자를 주면 ezdxf 가 그린 모습(matplotlib)을 PNG 로 남긴다(눈으로 확인용)."""
import sys, json
import ezdxf

path = sys.argv[1]
doc = ezdxf.readfile(path)
auditor = doc.audit()
msp = doc.modelspace()
ents = []
for e in msp:
    t = e.dxftype()
    o = {'type': t, 'layer': e.dxf.layer, 'color': e.dxf.get('color', 256)}
    if t == 'LINE':
        o['pts'] = [[e.dxf.start.x, e.dxf.start.y], [e.dxf.end.x, e.dxf.end.y]]
    elif t == 'POLYLINE':
        o['pts'] = [[v.dxf.location.x, v.dxf.location.y] for v in e.vertices]
        o['closed'] = e.is_closed
        o['width'] = e.dxf.get('default_start_width', 0)
        o['bulges'] = [v.dxf.get('bulge', 0) for v in e.vertices]
    elif t == 'CIRCLE':
        o['c'] = [e.dxf.center.x, e.dxf.center.y]; o['r'] = e.dxf.radius
    elif t == 'SOLID':
        o['pts'] = [[e.dxf.vtx0.x, e.dxf.vtx0.y], [e.dxf.vtx1.x, e.dxf.vtx1.y], [e.dxf.vtx2.x, e.dxf.vtx2.y], [e.dxf.vtx3.x, e.dxf.vtx3.y]]
    elif t == 'TEXT':
        o['text'] = e.dxf.text; o['h'] = e.dxf.height; o['rot'] = e.dxf.get('rotation', 0)
        o['p'] = [e.dxf.insert.x, e.dxf.insert.y]
        o['align'] = [e.dxf.get('halign', 0), e.dxf.get('valign', 0)]
        o['ap'] = [e.dxf.align_point.x, e.dxf.align_point.y] if e.dxf.hasattr('align_point') else None
        o['style'] = e.dxf.get('style', 'Standard')
    ents.append(o)
layers = {l.dxf.name: l.dxf.color for l in doc.layers}
styles = {s.dxf.name: s.dxf.font for s in doc.styles}
out = {'version': doc.dxfversion, 'errors': len(auditor.errors), 'fixes': len(auditor.fixes),
       'error_msgs': [str(x.message) for x in auditor.errors][:10], 'layers': layers, 'styles': styles, 'ents': ents}
if len(sys.argv) > 2:
    import matplotlib
    matplotlib.use('Agg')
    from ezdxf.addons.drawing import matplotlib as dm
    dm.qsave(msp, sys.argv[2], bg='#FFFFFF', dpi=110)
print(json.dumps(out, ensure_ascii=False))
