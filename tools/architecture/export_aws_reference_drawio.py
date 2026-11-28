"""Export the single-page, icon-only AWS architecture requested by the user.

Offline: embeds pinned AWS/GitHub PNG assets in both draw.io and SVG outputs.
No application configuration or cloud resources are changed.
"""
from __future__ import annotations

import base64
import hashlib
import html
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ASSETS = Path(__file__).parent / "assets/reference-icons"
OUT = ROOT / "docs/architecture/diagrams"
NAME = "brandtracker-aws-architecture"
WIDTH, HEIGHT = 2520, 1640
INK, BLUE, GREY = "#182433", "#1967b5", "#74818f"
GROUPS, NODES, EDGES, NUMBERS, TEXTS = [], {}, [], [], []


def font(size=18, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf", size)


def group(key, label, x, y, w, h, color, icon=None, dashed=False, parent="1"):
    GROUPS.append(dict(id=key, label=label, x=x, y=y, w=w, h=h, color=color,
                       icon=icon, dashed=dashed, parent=parent))


def node(key, label, asset, x, y, size=76, parent="1", label_width=205, label_size=18):
    NODES[key] = dict(id=key, label=label, asset=asset, x=x, y=y, w=size, h=size,
                      parent=parent, label_width=label_width, label_size=label_size)


def anchor(key, side, offset=.5):
    n = NODES[key]
    x, y, w, h = (n[k] for k in ("x", "y", "w", "h"))
    return {"L": (x, y+h*offset), "R": (x+w, y+h*offset), "T": (x+w*offset, y), "B": (x+w*offset, y+h)}[side]


def edge(key, source, target, sides="RL", via=None, dashed=False, color=INK, arrow=True,
         bidirectional=False, label="", label_box=None, offsets=(.5, .5)):
    a, b = anchor(source, sides[0], offsets[0]), anchor(target, sides[1], offsets[1])
    via = via or []
    assert all(p == q or p[0] == q[0] or p[1] == q[1] for p, q in zip([a, *via], [*via, b])), key
    EDGES.append(dict(id=key, source=source, target=target, sides=sides, via=via,
                      points=[a, *via, b], dashed=dashed, color=color, arrow=arrow,
                      bidirectional=bidirectional, label=label, label_box=label_box, offsets=offsets))


def path_midpoint(points):
    distance = sum(math.dist(a, b) for a, b in zip(points, points[1:])) / 2
    for a, b in zip(points, points[1:]):
        length = math.dist(a, b)
        if length and distance <= length:
            ratio = distance / length
            return a[0]+(b[0]-a[0])*ratio, a[1]+(b[1]-a[1])*ratio
        distance -= length
    return points[-1]


def number(key, value, x, y, blue=False):
    NUMBERS.append(dict(id=key, value=str(value), x=x, y=y, color=BLUE if blue else "#131c27"))


def layout():
    # One node per logical service: replica/AZ details are named, not repeated.
    group("aws", "AWS Cloud", 330, 220, 1820, 1380, "#626b76", "aws")
    group("region", "ap-southeast-1", 680, 260, 1430, 1300, "#169fa9", "region", True, "aws")
    group("vpc", "VPC · 2 Availability Zones", 720, 480, 1350, 840, "#8850c8", "vpc", parent="region")
    group("public", "Public subnets", 750, 540, 220, 720, "#7c9a39", "public", parent="vpc")
    group("private", "Private subnets · 2 AZ", 1010, 540, 1020, 720, "#2c8ea6", "private", parent="vpc")

    # CI/CD stays above the AWS/runtime request path.
    node("dev", "Dev", "user", 80, 60, label_width=120)
    node("github", "GitHub Actions", "github", 330, 60)
    node("ecr", "Amazon ECR", "ecr", 960, 360, parent="region", label_width=185)

    # Left-to-right user traffic: CDN -> ALB -> application -> canonical SQL.
    node("user", "User", "user", 80, 650, label_width=120)
    node("cdn", "CloudFront", "cdn", 440, 650, parent="aws", label_width=180)
    node("dns", "Route 53", "dns", 440, 400, parent="aws", label_width=170)
    node("waf", "AWS WAF", "waf", 440, 910, parent="aws", label_width=160)
    node("alb", "ALB", "alb", 820, 650, parent="public", label_width=130)
    node("api", "ECS Fargate ×2\nAPI · Hangfire", "ecs", 1120, 650,
         parent="private", label_width=260, label_size=16)
    node("sql", "RDS SQL Server\nMulti-AZ", "rds", 1870, 650,
         parent="private", label_width=200, label_size=17)
    edge("dev-ci", "dev", "github", color=BLUE)
    edge("ci-ecr", "github", "ecr", "RT", [(998, 98)], color=BLUE)
    edge("ecr-api", "ecr", "api", "RT", [(1280, 398), (1280, 620), (1158, 620)], color=BLUE)
    edge("user-cdn", "user", "cdn")
    edge("dns-cdn", "dns", "cdn", "RT", [(600, 438), (600, 620), (478, 620)], True, GREY)
    edge("waf-cdn", "waf", "cdn", "RR", [(600, 948), (600, 688)], True, GREY)
    edge("cdn-alb", "cdn", "alb")
    edge("alb-api", "alb", "api")
    edge("api-sql-jobs", "api", "sql", "TT", [(1158, 590), (1908, 590)],
         bidirectional=True, label="Enqueue / Fetch job", label_box=(1400, 560, 450, 24))
    edge("api-sql", "api", "sql", label="Save AI results", label_box=(1405, 660, 340, 24))
    number("request-1", 1, 300, 668)
    number("request-2", 2, 670, 668)
    number("request-3", 3, 1040, 668)
    number("data-4", 4, 1815, 668)

    # AI is a regional managed service; crawl stays in private Fargate tasks.
    node("bedrock", "Amazon Bedrock", "bedrock", 1580, 360, parent="region")
    node("gateway", "AWS Fargate\nAgent Reach · Primary / Backup", "fargate", 1440, 1050,
         parent="private", label_width=300, label_size=16)
    node("discovery", "AWS Cloud Map", "discovery", 1870, 300,
         parent="region", label_width=300, label_size=16)
    node("efs", "EFS Keyring", "efs", 1120, 1050, parent="private", label_width=160)
    edge("api-bedrock", "api", "bedrock", "RL", [(1350, 669), (1350, 398)], offsets=(.25,.5),
         bidirectional=True, label="Prompt / AI result", label_box=(1270, 365, 310, 24))
    edge("api-gateway", "api", "gateway", "RL", [(1320, 707), (1320, 1088)], offsets=(.75,.5),
         bidirectional=True, label="Request / Data", label_box=(1335, 830, 260, 24))
    edge("api-discovery", "api", "discovery", "RT", [(1360, 699.4), (1360, 530), (2080, 530), (2080, 280), (1908, 280)], offsets=(.65,.5),
         dashed=True, color=BLUE, bidirectional=True, label="Discovery", label_box=(1710, 505, 240, 24))
    edge("gateway-discovery", "gateway", "discovery", "TR", [(1478, 1030), (1780, 1030), (1780, 610), (2100, 610), (2100, 338)],
         dashed=True, color=GREY, label="Register", label_box=(1510, 1005, 250, 24))
    edge("api-keyring", "api", "efs", "RT", [(1295, 718.4), (1295, 1000), (1158, 1000)],
         offsets=(.9,.5), dashed=True, color=GREY)
    number("ai-5", 5, 1518, 424)
    number("crawl-6", 6, 1380, 1060)

    # Shared egress corridor, with no perimeter-spanning return loops.
    node("igw", "Internet Gateway", "igw", 2032, 960, parent="vpc", label_width=180, label_size=17)
    node("nat", "NAT Gateway ×2", "nat", 820, 1050, parent="public", label_width=180, label_size=17)
    node("google-login", "Google Login", "google", 2290, 360)
    node("github-login", "GitHub Login", "github", 2290, 580)
    node("gmail-smtp", "Gmail SMTP", "gmail", 2290, 800)
    node("external", "Facebook · Threads\nTikTok · YouTube\nReddit · HN", "internet", 2290, 1160,
         label_width=200, label_size=16)
    edge("gateway-nat", "gateway", "nat", "TR", [(1478, 1020), (1020, 1020), (1020, 1088)], color="#8850c8")
    edge("api-nat", "api", "nat", "LR", [(1000, 688), (1000, 1088)], color="#8850c8")
    edge("nat-igw", "nat", "igw", "TL", [(858, 1010), (980, 1010), (980, 998)], color="#8850c8")
    for key,y in [("google-login",398),("github-login",618),("gmail-smtp",838),("external",1198)]:
        edge("egress-"+key, "igw", key, "RL", [(2170, 998), (2170, y)], color="#8850c8")

    # Compact shared security/operations row; policies do not duplicate arrows.
    for key,label,asset,x in [
        ("iam","AWS IAM","iam",750),
        ("secret","Secrets Manager","secret",1050),
        ("acm","AWS ACM","acm",1350),
        ("cw","CloudWatch","cw",1650),
        ("backup","AWS Backup","backup",1950),
    ]:
        node(key,label,asset,x,1430,64,"region",190,16)
    edge("api-logs", "api", "cw", "RT", [(1310, 726), (1310, 815), (1820, 815), (1820, 1360), (1682, 1360)],
         True, GREY, offsets=(1,.5))
    edge("sql-backup", "sql", "backup", "TT", [(1908, 620), (1800, 620), (1800, 1340), (1982, 1340)], True, GREY)
    edge("efs-backup", "efs", "backup", "RT", [(1260, 1088), (1260, 1385), (1982, 1385)], True, GREY)


def icon_data(key):
    return "data:image/png;base64," + base64.b64encode((ASSETS/(key+".png")).read_bytes()).decode("ascii")


def relative_xy(parent, x, y):
    if parent == "1":
        return x, y
    g = next(g for g in GROUPS if g["id"] == parent)
    return x-g["x"], y-g["y"]


def add_cell(root, key, value, style, parent="1", bounds=None, endpoints=None):
    attrib = dict(id=key, value=value, style=style, parent=parent)
    attrib.update({"vertex":"1"} if bounds else {"edge":"1", "source":endpoints[0], "target":endpoints[1]})
    item = ET.SubElement(root, "mxCell", attrib)
    geometry = ET.SubElement(item, "mxGeometry", {"as":"geometry"})
    if bounds:
        x, y, w, h = bounds
        geometry.attrib.update(x=str(x), y=str(y), width=str(w), height=str(h))
    else:
        geometry.set("relative", "1")
    return item, geometry


def export_drawio():
    doc = ET.Element("mxfile", host="app.diagrams.net", type="device", version="26.0.0")
    diagram = ET.SubElement(doc, "diagram", id=NAME, name="AWS Architecture")
    model = ET.SubElement(diagram, "mxGraphModel", page="1", pageScale="1", pageWidth=str(WIDTH), pageHeight=str(HEIGHT),
                          grid="1", gridSize="10", guides="1", tooltips="1", connect="1", arrows="1", shadow="0", background="#ffffff")
    root = ET.SubElement(model, "root")
    ET.SubElement(root, "mxCell", id="0")
    ET.SubElement(root, "mxCell", id="1", value="Connections", parent="0")
    ET.SubElement(root, "mxCell", id="2", value="Architecture", parent="0")
    for g in GROUPS:
        x, y = relative_xy(g["parent"], g["x"], g["y"])
        add_cell(root, g["id"], "", f"rounded=0;fillColor={g.get('fill','none')};strokeColor={g['color']};strokeWidth=1.8;dashed={int(g['dashed'])};dashPattern=4 4;container=1;collapsible=0;recursiveResize=0;", "2" if g["parent"]=="1" else g["parent"], (x,y,g["w"],g["h"]))
    for e in EDGES:
        ports = [{"L":(0,p), "R":(1,p), "T":(p,0), "B":(p,1)}[side] for side,p in zip(e["sides"],e["offsets"])]
        a, b = ports
        style=f"edgeStyle=none;rounded=0;html=0;strokeColor={e['color']};strokeWidth={e.get('stroke_width',1.8)};dashed={int(e['dashed'])};dashPattern=5 4;endArrow={'block' if e['arrow'] else 'none'};endFill=1;startArrow={'block' if e['bidirectional'] else 'none'};startFill=1;exitX={a[0]};exitY={a[1]};entryX={b[0]};entryY={b[1]};exitPerimeter=0;entryPerimeter=0;jumpStyle=arc;jumpSize=7;fontFamily=Arial;fontSize=16;fontColor={e['color']};labelBackgroundColor=#ffffff;align=center;verticalAlign=middle;whiteSpace=nowrap;"
        _, geo = add_cell(root, e["id"], e["label"], style, endpoints=(e["source"],e["target"]))
        if e["via"]:
            array=ET.SubElement(geo,"Array",{"as":"points"})
            for x,y in e["via"]: ET.SubElement(array,"mxPoint",x=str(x),y=str(y))
        if e["label"]:
            x,y,w,h=e["label_box"]
            middle=path_midpoint(e["points"])
            geo.attrib.update(x="0",y="0")
            ET.SubElement(geo,"mxPoint",{"as":"offset","x":str(x+w/2-middle[0]),"y":str(y+h/2-middle[1])})
    for g in GROUPS:
        offset=12
        if g["icon"]:
            add_cell(root,g["id"]+"-icon","",f"shape=image;imageAspect=0;aspect=fixed;image={icon_data(g['icon']).replace(';base64','')};",g["id"],(0,0,32,32))
            offset=42
        label_width=min(g["w"]-offset-8,math.ceil(font(18).getlength(g["label"]))+4)
        add_cell(root,g["id"]+"-label",g["label"],f"shape=text;html=0;fillColor=#ffffff;strokeColor=none;align=left;verticalAlign=middle;whiteSpace=nowrap;fontFamily=Arial;fontSize=18;fontColor={g['color']};spacing=0;",g["id"],(offset,5,label_width,26))
    for n in NODES.values():
        x,y=relative_xy(n["parent"],n["x"],n["y"])
        add_cell(root,n["id"],"",f"shape=image;imageAspect=0;aspect=fixed;image={icon_data(n['asset']).replace(';base64','')};","2" if n["parent"]=="1" else n["parent"],(x,y,n["w"],n["h"]))
        add_cell(root,n["id"]+"-label",n["label"],f"shape=text;html=0;fillColor=#ffffff;strokeColor=none;align=center;verticalAlign=top;fontFamily=Arial;fontSize={n['label_size']};fontColor={INK};spacing=0;whiteSpace=wrap;",n["id"],((n["w"]-n["label_width"])/2,n["h"]+9,n["label_width"],len(n["label"].splitlines())*24))
    for t in TEXTS:
        add_cell(root,t["id"],t["value"],f"shape=text;html=0;fillColor=none;strokeColor=none;align=center;fontFamily=Arial;fontSize={t['size']};fontStyle=1;fontColor={INK};spacing=0;","region",(*relative_xy("region",t["x"],t["y"]),t["w"],t["h"]))
    for n in NUMBERS:
        radius=n.get("radius",15);size=n.get("font_size",16)
        add_cell(root,n["id"],n["value"],f"ellipse;fillColor={n['color']};strokeColor=#ffffff;strokeWidth=1;fontFamily=Arial;fontSize={size};fontStyle=1;fontColor=#ffffff;align=center;verticalAlign=middle;","2",(n["x"]-radius,n["y"]-radius,radius*2,radius*2))
    ET.indent(doc,space="  ")
    target=OUT/(NAME+".drawio")
    ET.ElementTree(doc).write(target,encoding="utf-8",xml_declaration=True)
    return target


def render():
    image=Image.new("RGB",(WIDTH,HEIGHT),"white")
    draw=ImageDraw.Draw(image)
    svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}"><rect width="100%" height="100%" fill="white"/>']

    def text(value,x,y,width,size=18,color=INK,bold=False):
        for i,line in enumerate(value.splitlines()):
            actual=font(size,bold).getlength(line)
            assert actual <= width, (line,actual,width)
            xx=x+(width-actual)/2
            yy=y+i*24
            draw.rectangle((xx-3,yy-1,xx+actual+3,yy+size+4),fill="white")
            draw.text((xx,yy),line,font=font(size,bold),fill=color)
            svg.append(f'<rect x="{xx-3}" y="{yy-1}" width="{actual+6}" height="{size+5}" fill="white"/><text x="{x+width/2}" y="{yy+size}" text-anchor="middle" font-family="Arial,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}">{html.escape(line)}</text>')

    def line(points,color,width=2,dashed=False,arrow=False,start_arrow=False,svg_width=1.8,tip_size=11):
        for a,b in zip(points,points[1:]):
            length=math.dist(a,b)
            if length==0: continue
            if dashed:
                for start in range(0,int(length),14):
                    t1,t2=start/length,min(start+8,length)/length
                    draw.line((a[0]+(b[0]-a[0])*t1,a[1]+(b[1]-a[1])*t1,a[0]+(b[0]-a[0])*t2,a[1]+(b[1]-a[1])*t2),fill=color,width=width)
            else: draw.line((a,b),fill=color,width=width)
        svg.append(f'<polyline points="'+" ".join(f"{x},{y}" for x,y in points)+f'" fill="none" stroke="{color}" stroke-width="{svg_width}"'+(' stroke-dasharray="8 6"' if dashed else '')+'/>')
        tips=[]
        if arrow: tips.append(points[-2:])
        if start_arrow: tips.append(list(reversed(points[:2])))
        for a,b in tips:
            angle=math.atan2(b[1]-a[1],b[0]-a[0])
            tri=[b,(b[0]-tip_size*math.cos(angle-.4),b[1]-tip_size*math.sin(angle-.4)),(b[0]-tip_size*math.cos(angle+.4),b[1]-tip_size*math.sin(angle+.4))]
            draw.polygon(tri,fill=color)
            svg.append('<polygon points="'+" ".join(f"{x},{y}" for x,y in tri)+f'" fill="{color}"/>')

    def icon(key,x,y,w,h):
        asset=Image.open(ASSETS/(key+".png")).convert("RGBA").resize((int(w),int(h)),Image.Resampling.LANCZOS)
        image.paste(asset,(int(x),int(y)),asset)
        svg.append(f'<image x="{x}" y="{y}" width="{w}" height="{h}" href="{icon_data(key)}"/>')

    for g in GROUPS:
        x,y,w,h=(g[k] for k in ("x","y","w","h"))
        if g.get("fill"):
            draw.rectangle((x,y,x+w,y+h),fill=g["fill"])
            svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{g["fill"]}"/>')
        line([(x,y),(x+w,y),(x+w,y+h),(x,y+h),(x,y)],g["color"],dashed=g["dashed"])
    for e in EDGES: line(e["points"],e["color"],width=max(1,round(e.get("stroke_width",1.8))),dashed=e["dashed"],arrow=e["arrow"],start_arrow=e["bidirectional"],svg_width=e.get("stroke_width",1.8),tip_size=e.get("arrow_size",11))
    for g in GROUPS:
        xx=g["x"]+12
        if g["icon"]:
            icon(g["icon"],g["x"],g["y"],32,32)
            xx=g["x"]+42
        labelwidth=font(18).getlength(g["label"])
        text(g["label"],xx,g["y"]+6,labelwidth,18,g["color"])
    for n in NODES.values():
        icon(n["asset"],n["x"],n["y"],n["w"],n["h"])
        text(n["label"],n["x"]+(n["w"]-n["label_width"])/2,n["y"]+n["h"]+9,n["label_width"],n["label_size"])
    for t in TEXTS: text(t["value"],t["x"],t["y"],t["w"],t["size"],bold=True)
    for e in EDGES:
        if e["label"]:
            x,y,w,h=e["label_box"]
            text(e["label"],x,y,w,16,e["color"])
    for n in NUMBERS:
        x,y=n["x"],n["y"];radius=n.get("radius",15);size=n.get("font_size",16)
        draw.ellipse((x-radius,y-radius,x+radius,y+radius),fill=n["color"],outline="white",width=1)
        w=font(size,True).getlength(n["value"])
        draw.text((x-w/2,y-size*.625),n["value"],font=font(size,True),fill="white")
        svg.append(f'<circle cx="{x}" cy="{y}" r="{radius}" fill="{n["color"]}" stroke="white"/><text x="{x}" y="{y+size*.3125}" text-anchor="middle" fill="white" font-family="Arial,sans-serif" font-size="{size}" font-weight="700">{n["value"]}</text>')
    svg.append("</svg>")
    (OUT/(NAME+".svg")).write_text("\n".join(svg),encoding="utf-8")
    # Publish the preview atomically, including when a viewer still has the old PNG open.
    staged=OUT/(NAME+".rendering.png")
    image.save(staged)
    staged.replace(OUT/(NAME+".png"))


def validate(path):
    doc=ET.parse(path)
    assert len(doc.findall("diagram"))==1
    cells=doc.findall("./diagram/mxGraphModel/root/mxCell")
    ids=[c.get("id") for c in cells]
    assert len(ids)==len(set(ids))
    for c in cells:
        if c.get("parent"): assert c.get("parent") in ids
        style=dict(item.split("=",1) for item in c.get("style","").split(";") if "=" in item)
        if style.get("shape")=="image":
            data=style["image"]
            assert data.startswith("data:image/png,")
            assert base64.b64decode(data.split(",",1)[1],validate=True).startswith(b"\x89PNG\r\n\x1a\n")
        if c.get("edge")=="1":
            assert c.get("source") in NODES and c.get("target") in NODES
            expected=next(e for e in EDGES if e["id"]==c.get("id"))
            assert c.get("value")==expected["label"]
            assert (style.get("startArrow")=="block")==expected["bidirectional"]
    for n in NODES.values():
        assert 0<=n["x"]<WIDTH and n["x"]+n["w"]<=WIDTH
        assert 0<=n["y"]<HEIGHT and n["y"]+n["h"]+9+24*len(n["label"].splitlines())<=HEIGHT
    aws=next(g for g in GROUPS if g["id"]=="aws")
    def inside_aws(n):
        return aws["x"]<=n["x"] and n["x"]+n["w"]<=aws["x"]+aws["w"] and aws["y"]<=n["y"] and n["y"]+n["h"]<=aws["y"]+aws["h"]
    external_keys=["github","google-login","github-login","gmail-smtp","external"]
    assert inside_aws(NODES["bedrock"]) and NODES["bedrock"]["parent"]=="region"
    assert all(not inside_aws(NODES[key]) and NODES[key]["parent"]=="1" for key in external_keys)
    assert all("OpenAI" not in n["label"] and "Gemini" not in n["label"] for n in NODES.values())
    collisions=[]
    def intersects(a,b,rect):
        x1,y1,x2,y2=rect
        return ((a[0]==b[0] and x1<a[0]<x2 and max(min(a[1],b[1]),y1)<min(max(a[1],b[1]),y2)) or
                (a[1]==b[1] and y1<a[1]<y2 and max(min(a[0],b[0]),x1)<min(max(a[0],b[0]),x2)))
    for e in EDGES:
        for a,b in zip(e["points"],e["points"][1:]):
            for n in NODES.values():
                if n["id"] not in [e["source"],e["target"]] and intersects(a,b,(n["x"]+1,n["y"]+1,n["x"]+n["w"]-1,n["y"]+n["h"]-1)):
                    collisions.append((e["id"],"icon",n["id"]))
                x=n["x"]+(n["w"]-n["label_width"])/2;y=n["y"]+n["h"]+9
                if intersects(a,b,(x,y,x+n["label_width"],y+24*len(n["label"].splitlines()))):
                    collisions.append((e["id"],"label",n["id"]))
            for g in GROUPS:
                offset=42 if g["icon"] else 12
                x,y=g["x"]+offset,g["y"]+5
                if intersects(a,b,(x,y,x+font(18).getlength(g["label"])+4,y+26)):
                    collisions.append((e["id"],"header",g["id"]))
            for other in EDGES:
                if other["id"]!=e["id"] and other["label"]:
                    x,y,w,h=other["label_box"]
                    if intersects(a,b,(x,y,x+w,y+h)):
                        collisions.append((e["id"],"edge-label",other["id"]))
    assert not collisions,collisions
    by_id={e["id"]:e for e in EDGES}
    visible_labels=[c.get("value", "") for c in cells]
    assert not any(term in label.lower() for label in visible_labels
                   for term in ("443","8091","1433","tcp","https","/v1/execute","brandtracker.internal","same application tasks"))
    assert all(len(e["label"].split())<=5 for e in EDGES)
    assert by_id["api-sql-jobs"]["source"]=="api" and by_id["api-sql-jobs"]["target"]=="sql" and by_id["api-sql-jobs"]["bidirectional"]
    assert by_id["api-gateway"]["label"]=="Request / Data" and by_id["api-gateway"]["bidirectional"]
    assert by_id["api-bedrock"]["bidirectional"] and by_id["api-bedrock"]["label"]=="Prompt / AI result"
    assert "AI results" in by_id["api-sql"]["label"]
    assert by_id["api-discovery"]["target"]=="discovery" and by_id["gateway-discovery"]["source"]=="gateway"
    assert NODES["discovery"]["parent"]=="region"
    assert not any({e["source"],e["target"]} in ({"gateway","sql"},{"bedrock","sql"}) for e in EDGES)
    report=dict(file=path.name,pages=1,service_nodes=len(NODES),connectors=len(EDGES),
                architecture_boundaries=len(GROUPS),number_markers=len(NUMBERS),explanatory_cards=0,
                external_image_dependencies=0,bedrock_inside_aws=True,external_ai_removed=True,
                external_services_outside_aws=external_keys,edge_icon_or_label_collisions=collisions,
                labelled_connectors=sum(bool(e["label"]) for e in EDGES),
                api_workers_cohosted=True,ports_displayed=False,short_io_labels=True,
                agent_transport="Request / Data",
                agent_discovery="AWS Cloud Map",
                bedrock_response_to_application=True,ai_results_persisted_by_application_to_sql=True,
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),warnings=[])
    (OUT/(NAME+".validation.json")).write_text(json.dumps(report,indent=2),encoding="utf-8")
    return report


if __name__=="__main__":
    OUT.mkdir(parents=True,exist_ok=True)
    layout()
    target=export_drawio()
    render()
    print(json.dumps(validate(target),indent=2))
