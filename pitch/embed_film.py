"""Embed the launch film on slide 1 of a Slidev PPTX export, set to start automatically.
Usage: python embed_film.py <in.pptx> <out.pptx> [poster.jpg]"""
import sys
from pptx import Presentation
from lxml import etree

P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
src, dst = sys.argv[1], sys.argv[2]
prs = Presentation(src)
s = prs.slides[0]
mov = s.shapes.add_movie("keynote/public/film.mp4", 0, 0, prs.slide_width, prs.slide_height,
                         poster_frame_image=(sys.argv[3] if len(sys.argv) > 3 else "keynote/public/film-poster.jpg"), mime_type="video/mp4")
sp = mov.shape_id
timing = f'''<p:timing xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>
<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>
<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>
<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>
<p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="afterEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>
<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="6" dur="24500" fill="hold"/><p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:cmd>
</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>
<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>
<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>
<p:video><p:cMediaNode vol="80000"><p:cTn id="7" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cMediaNode></p:video>
</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'''
el = s._element
for old in el.findall(P + "timing"):
    el.remove(old)
ext = el.find(P + "extLst")
new = etree.fromstring(timing)
ext.addprevious(new) if ext is not None else el.append(new)
prs.save(dst)
print("saved", dst, len(prs.slides), "slides")
