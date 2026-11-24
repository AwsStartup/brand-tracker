"""Compact AWS overview: blue AZs, User, black numbered arrows and GitHub CI.

This exports diagrams only. Expanded network/IAM/runtime details remain in the
archived two-AZ drawing and the architecture documentation.
"""
from __future__ import annotations

import base64
import hashlib
import json
import re
import xml.etree.ElementTree as ET

import export_aws_reference_drawio as d

INK, AI, STORE, OPS, BLUE = "#263547", "#8750b7", "#518126", "#9099a5", "#2267b2"


def layout():
    d.WIDTH, d.HEIGHT = 2690, 1790
    d.GROUPS.clear(); d.NODES.clear(); d.EDGES.clear(); d.NUMBERS.clear(); d.TEXTS.clear()
    d.group("aws", "AWS Cloud", 65, 150, 2540, 1580, "#6d747d", "aws")
    d.group("region", "Region · ap-southeast-1", 380, 195, 2170, 1485, "#319ba5", "region", True, "aws")
    d.group("vpc", "VPC", 420, 420, 1450, 1140, "#9460cb", "vpc", parent="region")
    for zone, top, base in (("a", 460, 635), ("b", 1040, 1215)):
        d.group("az-"+zone, "Availability Zone "+zone.upper(), 690, top, 1150, 420, "#639cac", dashed=True, parent="vpc")
        d.group("public-"+zone, "Public subnet", 710, top+45, 210, 315, "#7e9c43", "public", parent="az-"+zone)
        d.group("app-"+zone, "Private app subnet", 970, top+45, 540, 315, "#3894a3", "private", parent="az-"+zone)
        d.group("db-"+zone, "Private DB subnet", 1570, top+45, 240, 315, "#3894a3", "private", parent="az-"+zone)
        d.node("nat-"+zone, "NAT Gateway", "nat", 780, base, 72, "public-"+zone, 170)
        d.node("api-"+zone, "Amazon ECS / Fargate\nAPI · Hangfire", "ecs", 1040, base, 72, "app-"+zone, 210)
        d.node("crawl-"+zone, "ECS / Fargate\nCrawl · "+("Primary" if zone=="a" else "Backup"), "fargate", 1320, base, 72, "app-"+zone, 210)
        d.node("sql-"+zone, "RDS SQL Server\n"+("Primary" if zone=="a" else "Standby"), "rds", 1655, base, 72, "db-"+zone, 190)

    d.group("monitoring", "Monitoring & Cost", 1930, 270, 590, 235, "#a25c9c", dashed=True, parent="region")
    d.node("cloudwatch", "Amazon CloudWatch", "cw", 2000, 340, 72, "monitoring", 175)
    d.node("sns", "Amazon SNS", "sns", 2180, 340, 72, "monitoring", 145)
    d.node("budgets", "AWS Budgets", "budget", 2365, 340, 72, "monitoring", 150)
    d.group("security", "Security", 2280, 565, 240, 1000, "#bc4a5c", dashed=True, parent="region")
    for key, label, asset, y in (("iam","AWS IAM","iam",650), ("secrets","AWS Secrets Manager","secret",875),
                                 ("kms","AWS KMS","kms",1160), ("cloudtrail","AWS CloudTrail","trail",1390)):
        d.node(key,label,asset,2365,y,72,"security",220)
    d.group("ai-processing", "AI Processing", 1930, 650, 300, 290, "#299b8d", dashed=True, parent="region")
    d.node("bedrock", "Amazon Bedrock", "bedrock", 2010, 745, 72, "ai-processing", 210)
    d.group("storage", "Media & File Storage", 1930, 1050, 300, 310, "#568848", dashed=True, parent="region")
    d.node("s3", "Amazon S3\nPost images / files", "s3", 2010, 1160, 72, "storage", 220)
    d.node("cloudfront", "Amazon CloudFront", "cdn", 230, 920, 72, "aws", 220)
    d.node("waf", "AWS WAF", "waf", 2365, 600, 72, "security", 110)
    d.node("alb", "Application\nLoad Balancer", "alb", 500, 920, 72, "vpc", 190)
    d.node("ecr", "Amazon ECR", "ecr", 1040, 275, 72, "region", 190)
    d.node("github", "GitHub Actions", "github", 1040, 35, 72, label_width=190)

    # Only essential service relationships; duplex paths replace parallel IO lines.
    d.edge("ci-ecr", "github", "ecr", "LT", [(960,71),(960,230),(1076,230)], color=BLUE)
    d.edge("deploy-a", "ecr", "api-a", "LL", [(930,311),(930,689)], offsets=(.5,.75), dashed=True,color=BLUE)
    d.edge("deploy-b", "ecr", "api-b", "LL", [(930,311),(930,1269)], offsets=(.5,.75), dashed=True,color=BLUE)
    d.edge("edge-alb", "cloudfront", "alb", bidirectional=True,color=INK)
    d.edge("alb-a", "alb", "api-a", "RL", [(940,938),(940,653)], offsets=(.25,.25),color=INK)
    d.edge("alb-b", "alb", "api-b", "RL", [(950,974),(950,1233)], offsets=(.75,.25),color=INK)
    for zone, base in (("a",635),("b",1215)):
        d.edge("api-crawl-"+zone, "api-"+zone, "crawl-"+zone,color=INK)
        d.edge("egress-"+zone, "crawl-"+zone, "nat-"+zone, "TT", [(1374,base-20),(816,base-20)], offsets=(.75,.5),color=OPS)
    d.edge("sql-app-a", "api-a", "sql-a", "TL", [(1094,565),(1540,565),(1540,653)], offsets=(.75,.25),color=INK)
    d.edge("sql-app-b", "api-b", "sql-a", "RL", [(1245,1233),(1245,1065),(1540,1065),(1540,653)], offsets=(.25,.25),color=INK)
    d.edge("rds-sync", "sql-a", "sql-b", "RR", [(1825,671),(1825,1251)], dashed=True,color=OPS)
    d.edge("ai-a", "api-a", "bedrock", "RL", [(1200,644),(1200,600),(1915,600),(1915,781)], offsets=(.125,.5),bidirectional=True,color=AI)
    d.edge("ai-b", "api-b", "bedrock", "RL", [(1190,1269),(1190,1010),(1915,1010),(1915,781)], offsets=(.75,.5),bidirectional=True,color=AI)
    d.edge("files-a", "api-a", "s3", "RL", [(1188,698),(1188,905),(1900,905),(1900,1196)], offsets=(.875,.5),bidirectional=True,color=STORE)
    d.edge("files-b", "api-b", "s3", "RL", [(1205,1278),(1205,1475),(1900,1475),(1900,1196)], offsets=(.875,.5),bidirectional=True,color=STORE)
    d.edge("watch-a", "api-a", "cloudwatch", "RL", [(1160,635),(1160,550),(1885,550),(1885,376)], offsets=(0,.5), dashed=True,color=OPS)
    d.edge("watch-b", "api-b", "cloudwatch", "RL", [(1200,1215),(1200,975),(1885,975),(1885,376)], offsets=(0,.5), dashed=True,color=OPS)
    for key,y in (("iam",790),("secrets",980),("kms",1170),("cloudtrail",1360)):
        d.NODES[key]["y"]=y

    # Reserve a real outside-AWS actor lane; shift the existing composition intact.
    shift=160; d.WIDTH+=shift
    for group in d.GROUPS:
        group["x"]+=shift
        if group["id"] in ("az-a","az-b"): group["fill"]="#e7f3fb"
    for node in d.NODES.values(): node["x"]+=shift
    for edge in d.EDGES:
        edge["via"]=[(x+shift,y) for x,y in edge["via"]]
        edge["points"]=[(x+shift,y) for x,y in edge["points"]]
        edge["color"]="#000000"
        edge.update(stroke_width=1.0,arrow_size=8)
    d.node("user", "User", "user", 50, 920, 72, label_width=140)
    d.edge("user-entry", "user", "cloudfront", bidirectional=True,color="#000000")
    d.EDGES[-1].update(stroke_width=1.0,arrow_size=8)


def intersects(a,b,rect):
    x1,y1,x2,y2=rect
    return ((a[0]==b[0] and x1<a[0]<x2 and max(min(a[1],b[1]),y1)<min(max(a[1],b[1]),y2)) or
            (a[1]==b[1] and y1<a[1]<y2 and max(min(a[0],b[0]),x1)<min(max(a[0],b[0]),x2)))


def number_edges():
    """Equal relationships across AZs share a number; single links stay unnumbered."""
    families=[("alb-a","alb-b"),("api-crawl-a","api-crawl-b"),("sql-app-a","sql-app-b"),
              ("ai-a","ai-b"),("files-a","files-b"),("egress-a","egress-b"),("watch-a","watch-b"),("deploy-a","deploy-b")]
    numbered=[(value,key) for value,pair in enumerate(families,1) for key in pair]
    assert {key for _,key in numbered}|{"user-entry","edge-alb","ci-ecr","rds-sync"}=={edge["id"] for edge in d.EDGES}
    rectangles=[]; boundaries=[]
    for node in d.NODES.values():
        rectangles.append((node["x"]-6,node["y"]-6,node["x"]+node["w"]+6,node["y"]+node["h"]+6))
        x=node["x"]+(node["w"]-node["label_width"])/2; y=node["y"]+node["h"]+9
        rectangles.append((x-3,y-3,x+node["label_width"]+3,y+24*len(node["label"].splitlines())+3))
    for g in d.GROUPS:
        x=g["x"]+(42 if g["icon"] else 12); y=g["y"]+5
        rectangles.append((x-3,y-3,x+d.font(18).getlength(g["label"])+7,y+29))
        x,y,w,h=(g[k] for k in ("x","y","w","h"))
        perimeter=[(x,y),(x+w,y),(x+w,y+h),(x,y+h),(x,y)]
        boundaries.extend(zip(perimeter,perimeter[1:]))
    chosen=[]
    for value,key in numbered:
        edge=next(e for e in d.EDGES if e["id"]==key)
        segments=sorted(zip(edge["points"],edge["points"][1:]),key=lambda ab:abs(ab[1][0]-ab[0][0])+abs(ab[1][1]-ab[0][1]),reverse=True)
        candidates=[]
        for a,b in segments:
            length=abs(b[0]-a[0])+abs(b[1]-a[1])
            if length<60: continue
            for fraction in (.5,.35,.65,.25,.75,.15,.85):
                x=a[0]+(b[0]-a[0])*fraction; y=a[1]+(b[1]-a[1])*fraction
                candidates.append((x,y))
        for x,y in candidates:
            box=(x-14,y-14,x+14,y+14)
            if any(max(box[0],r[0])<min(box[2],r[2]) and max(box[1],r[1])<min(box[3],r[3]) for r in rectangles):continue
            if any(intersects(a,b,box) for other in d.EDGES if other is not edge for a,b in zip(other["points"],other["points"][1:])):continue
            if any(intersects(a,b,box) for a,b in boundaries):continue
            if any((x-xx)**2+(y-yy)**2<34**2 for xx,yy in chosen):continue
            d.number("step-"+key,value,round(x,1),round(y,1))
            d.NUMBERS[-1].update(color="#000000",edge_id=key,radius=12,font_size=13)
            chosen.append((x,y));break
        else:raise AssertionError(("No clear arrow number position",key))


def validate(path):
    tree=ET.parse(path); cells=tree.findall(".//mxCell"); ids=[c.get("id") for c in cells]
    assert len(ids)==len(set(ids)); assert len(tree.findall("diagram"))==1
    for cell in cells:
        assert not cell.get("parent") or cell.get("parent") in ids
        if cell.get("edge")=="1": assert cell.get("value","")=="" and cell.get("source") in d.NODES and cell.get("target") in d.NODES
        if "shape=image;" in cell.get("style",""):
            data=cell.get("style").split("image=data:image/png,",1)[1].split(";",1)[0]
            assert base64.b64decode(data,validate=True).startswith(b"\x89PNG")
    collisions=[]; headers=[]; groups={g["id"]:g for g in d.GROUPS}
    for edge in d.EDGES:
        assert not edge["label"]
        assert edge["points"][0]==d.anchor(edge["source"],edge["sides"][0],edge["offsets"][0])
        assert edge["points"][-1]==d.anchor(edge["target"],edge["sides"][1],edge["offsets"][1])
        for a,b in zip(edge["points"],edge["points"][1:]):
            assert a[0]==b[0] or a[1]==b[1],edge["id"]
            for node in d.NODES.values():
                if node["id"] not in (edge["source"],edge["target"]) and intersects(a,b,(node["x"]+1,node["y"]+1,node["x"]+node["w"]-1,node["y"]+node["h"]-1)):
                    collisions.append([edge["id"],"icon",node["id"]])
                x=node["x"]+(node["w"]-node["label_width"])/2; y=node["y"]+node["h"]+9
                if intersects(a,b,(x,y,x+node["label_width"],y+24*len(node["label"].splitlines()))):collisions.append([edge["id"],"label",node["id"]])
            for g in d.GROUPS:
                x=g["x"]+(42 if g["icon"] else 12);y=g["y"]+5
                if intersects(a,b,(x,y,x+d.font(18).getlength(g["label"])+4,y+26)):headers.append([edge["id"],g["id"]])
    assert [node["id"] for node in d.NODES.values() if node["parent"]=="1"]==["github","user"]
    assert all(edge["color"]=="#000000" for edge in d.EDGES)
    assert len(d.NUMBERS)==16 and {int(n["value"]) for n in d.NUMBERS}==set(range(1,9))
    assert all(sum(n["value"]==str(value) for n in d.NUMBERS)==2 for value in range(1,9))
    assert {n["edge_id"] for n in d.NUMBERS}=={e["id"] for e in d.EDGES}-{"user-entry","edge-alb","ci-ecr","rds-sync"}
    assert all(edge.get("stroke_width")==1.0 for edge in d.EDGES)
    for key in ("az-a","az-b"):
        assert groups[key]["fill"]=="#e7f3fb"
        assert "fillColor=#e7f3fb;" in next(c.get("style","") for c in cells if c.get("id")==key)
    for node in d.NODES.values():
        assert 0<=node["x"] and node["x"]+node["w"]<=d.WIDTH
        assert not re.search(r"(?:×\s*2|\bx2\b|\b(?:443|8080|8091|1433)\b)",node["label"])
        if node["parent"]!="1":
            g=groups[node["parent"]]
            assert g["x"]<=node["x"] and node["x"]+node["w"]<=g["x"]+g["w"],node["id"]
            assert g["y"]<=node["y"] and node["y"]+node["h"]+9+24*len(node["label"].splitlines())<=g["y"]+g["h"],node["id"]
    assert not any(e["target"]=="sql-b" and e["source"]!="sql-a" for e in d.EDGES)
    assert not any(e["source"]=="bedrock" and e["target"].startswith("sql") for e in d.EDGES)
    report={"file":path.name,"pages":1,"canvas":[d.WIDTH,d.HEIGHT],"diagram_nodes":len(d.NODES),"service_nodes":len(d.NODES)-1,"actors":["User"],"connectors":len(d.EDGES),
            "labelled_connectors":0,"availability_zones":2,"external_services":["GitHub Actions"],"ports_displayed":False,
            "number_markers":len(d.NUMBERS),"relationship_families":8,"numbered_edges":{str(value):[n["edge_id"] for n in d.NUMBERS if n["value"]==str(value)] for value in range(1,9)},"all_arrows_black":True,"arrow_stroke_width":1.0,"az_background":"#e7f3fb",
            "security_region":True,"monitoring_region":True,"ai_processing_region":True,"s3_post_images_files":True,
            "edge_icon_or_label_collisions":sorted(set(tuple(x) for x in collisions)),"edge_group_header_collisions":sorted(set(tuple(x) for x in headers)),
            "external_image_dependencies":0,"proposal_only":True,"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
    (d.OUT/(d.NAME+".validation.json")).write_text(json.dumps(report,indent=2),encoding="utf-8")
    return report


if __name__=="__main__":
    layout();number_edges();path=d.export_drawio();d.render();report=validate(path)
    print(json.dumps(report,indent=2))
    assert not report["edge_icon_or_label_collisions"] and not report["edge_group_header_collisions"],report
