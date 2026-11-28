"""Editable two-AZ AWS target architecture; no runtime/cloud changes.

Reuse the pinned icon and XML/PNG/SVG exporters. All application nodes, boundaries,
ports and orthogonal waypoints are explicit; service labels remain brief.
"""
from __future__ import annotations

import base64
import hashlib
import json
import math
import re
import xml.etree.ElementTree as ET

import export_aws_reference_drawio as d

BLUE = "#2267b2"
AI = "#8750b7"
STORE = "#518126"
OPS = "#8a929d"
INK = "#263547"


def layout():
    d.WIDTH, d.HEIGHT = 3340, 2090
    d.GROUPS.clear(); d.NODES.clear(); d.EDGES.clear(); d.NUMBERS.clear(); d.TEXTS.clear()
    d.group("aws", "AWS Cloud", 210, 180, 2740, 1850, "#6d747d", "aws")
    d.group("region", "Region · ap-southeast-1", 550, 220, 2350, 1770, "#319ba5", "region", True, "aws")
    d.group("vpc", "VPC", 590, 470, 1390, 1150, "#9460cb", "vpc", parent="region")
    for zone, y in (("a", 515), ("b", 1110)):
        d.group("az-"+zone, "Availability Zone "+zone.upper(), 805, y, 1135, 390, "#639cac", dashed=True, parent="vpc")
        d.group("public-"+zone, "Public subnet", 825, y+40, 190, 300, "#7e9c43", "public", parent="az-"+zone)
        d.group("app-"+zone, "Private app subnet", 1060, y+40, 510, 300, "#3894a3", "private", parent="az-"+zone)
        d.group("db-"+zone, "Private DB subnet", 1630, y+40, 280, 300, "#3894a3", "private", parent="az-"+zone)
        base = 650 if zone == "a" else 1250
        d.node("nat-"+zone, "NAT Gateway", "nat", 875, base, 72, "public-"+zone, 170)
        d.node("api-"+zone, "Amazon ECS / Fargate\nAPI · Hangfire", "ecs", 1130, base, 72, "app-"+zone, 220)
        d.node("crawl-"+zone, "ECS / Fargate\nCrawl · "+("Primary" if zone == "a" else "Backup"), "fargate", 1410, base, 72, "app-"+zone, 210)
        d.node("sql-"+zone, "RDS SQL Server\n"+("Primary" if zone == "a" else "Standby"), "rds", 1730, base, 72, "db-"+zone, 210)

    d.group("monitoring", "Monitoring & Cost", 2070, 270, 510, 300, "#a25c9c", dashed=True, parent="region")
    d.node("cloudwatch", "Amazon CloudWatch", "cw", 2110, 365, 72, "monitoring", 190)
    d.node("sns", "Amazon SNS", "sns", 2300, 365, 72, "monitoring", 130)
    d.node("budgets", "AWS Budgets", "budget", 2460, 365, 72, "monitoring", 130)
    d.group("security", "Security", 2650, 280, 210, 1210, "#bc4a5c", dashed=True, parent="region")
    for key, label, asset, y in (("iam", "AWS IAM", "iam", 360), ("secrets", "AWS Secrets\nManager", "secret", 570),
                                  ("kms", "AWS KMS", "kms", 780), ("cloudtrail", "AWS CloudTrail", "trail", 990),
                                  ("acm", "AWS Certificate\nManager", "acm", 1200)):
        d.node(key, label, asset, 2719, y, 72, "security", 185)
    d.group("ai-processing", "AI Processing", 2090, 860, 430, 320, "#299b8d", dashed=True, parent="region")
    d.node("bedrock", "Amazon Bedrock\nConverse", "bedrock", 2270, 950, 72, "ai-processing", 210)
    d.group("storage", "Post Media & File Storage", 1130, 1675, 1450, 270, "#568848", dashed=True, parent="region")
    d.node("s3-media", "Amazon S3\nPost images / files", "s3", 1450, 1745, 80, "storage", 240)
    d.node("s3-exports", "Amazon S3\nReports / Exports", "s3", 1880, 1745, 80, "storage", 230)
    d.node("s3-audit", "Amazon S3\nAudit logs", "s3", 2320, 1745, 80, "storage", 190)

    d.node("user", "User", "user", 65, 945, 72, label_width=140)
    d.node("cloudfront", "Amazon CloudFront", "cdn", 295, 945, 72, "aws", 230)
    d.node("waf", "AWS WAF", "waf", 295, 710, 72, "aws", 170)
    d.node("alb", "Application\nLoad Balancer", "alb", 650, 945, 72, "vpc", 200)
    d.node("igw", "Internet Gateway", "igw", 650, 1505, 64, "vpc", 200)
    d.node("s3-endpoint", "Gateway endpoint\nAmazon S3", "endpoint", 1430, 950, 72, "vpc", 190)
    d.node("bedrock-endpoint", "Interface endpoint\nBedrock Runtime", "endpoint", 1770, 950, 72, "vpc", 200)
    d.node("cloudmap", "AWS Cloud Map", "discovery", 1130, 285, 72, "region", 200)
    d.node("efs", "Amazon EFS\nData Protection keys", "efs", 800, 1745, 80, "region", 245)
    d.node("ecr", "Amazon ECR", "ecr", 1510, 285, 72, "region", 180)
    d.node("developer", "Developer", "user", 65, 55, 72, label_width=160)
    d.node("github", "GitHub Actions", "github", 420, 55, 72, label_width=190)
    d.node("operator", "Operations", "user", 3130, 365, 72, label_width=190)
    d.node("google-login", "Google Login", "google", 3130, 600, 72, label_width=220)
    d.node("github-login", "GitHub Login", "github", 3130, 830, 72, label_width=220)
    d.node("gmail-smtp", "Gmail SMTP", "gmail", 3130, 1060, 72, label_width=220)
    d.node("social", "Social platforms\nFacebook · TikTok\nYouTube · Reddit\nThreads", "internet", 65, 1505, 72, label_width=190)

    # Entry and responses: both AZ application tasks are explicit.
    d.edge("user-ui", "user", "cloudfront", bidirectional=True, color=INK)
    d.edge("edge-alb", "cloudfront", "alb", bidirectional=True, color=INK)
    d.edge("waf-policy", "waf", "cloudfront", "RL", [(440, 746), (440, 890), (260, 890), (260, 981)], dashed=True, color=OPS)
    d.edge("alb-a", "alb", "api-a", "RL", [(1025, 963), (1025, 668)], bidirectional=True, color=INK, offsets=(.25,.25))
    d.edge("alb-b", "alb", "api-b", "RL", [(1000, 999), (1000, 1268)], bidirectional=True, color=INK, offsets=(.75,.25))

    # Workers persist the queue, canonical records/file keys and AI results to SQL.
    d.edge("a-write-sql", "api-a", "sql-a", "TT", [(1184, 610), (1766, 610)], color=INK, offsets=(.75,.5), label="Write / AI results", label_box=(1320, 585, 260, 24))
    d.edge("sql-read-a", "sql-a", "api-a", "LR", [(1620, 704), (1620, 815), (1300, 815), (1300, 686)], color=INK, offsets=(.75,.5), label="Jobs / Read", label_box=(1370, 785, 170, 24))
    d.edge("b-write-sql", "api-b", "sql-a", "TL", [(1184, 1205), (1600, 1205), (1600, 668)], color=INK, offsets=(.75,.25), label="Write / AI results", label_box=(1300, 1178, 250, 24))
    d.edge("sql-read-b", "sql-a", "api-b", "RR", [(1940, 704), (1940, 915), (1270, 915), (1270, 1304)], color=INK, offsets=(.75,.75), label="Jobs / Read", label_box=(1610, 885, 170, 24))
    d.edge("rds-sync", "sql-a", "sql-b", "RR", [(1935, 686), (1935, 1286)], dashed=True, color=INK, label="Sync", label_box=(1940, 1105, 65, 24))

    for zone, base in (("a", 650), ("b", 1250)):
        d.edge("crawl-request-"+zone, "api-"+zone, "crawl-"+zone, offsets=(.25,.25), color=INK, label="Crawl", label_box=(1265, base-7, 105, 24))
        d.edge("crawl-data-"+zone, "crawl-"+zone, "api-"+zone, "LR", offsets=(.75,.75), color=INK,
               label="Data", label_box=(1280, base+28, 75, 24))
        d.edge("native-egress-"+zone, "api-"+zone, "nat-"+zone, "LR", offsets=(.75,.75), bidirectional=True, color="#627083")
        d.edge("gateway-egress-"+zone, "crawl-"+zone, "nat-"+zone, "RL", [(1560, base+36), (1560, base+185), (815, base+185), (815, base+36)],
               offsets=(.5,.5), bidirectional=True, color="#627083")
    d.edge("gateway-fallback", "api-a", "crawl-b", "RL", [(1320, 713), (1320, 1268)],
           offsets=(.875,.25), dashed=True, bidirectional=True, color=BLUE, label="Fallback", label_box=(1325, 1075, 120, 24))
    d.edge("nat-a-igw", "nat-a", "igw", "LR", [(800, 686), (800, 1521)], offsets=(.5,.25), bidirectional=True, color="#627083")
    d.edge("nat-b-igw", "nat-b", "igw", "LR", [(790, 1286), (790, 1553)], offsets=(.5,.75), bidirectional=True, color="#627083")
    d.edge("public-social", "igw", "social", "LR", [(175,1537), (175,1541)], offsets=(.5,.5), bidirectional=True, color=INK,
           label="Public data", label_box=(340, 1507, 170, 24))

    # Regional service discovery returns HTTP gateway addresses to application workers.
    d.edge("dns-a", "cloudmap", "api-a", "LL", [(1020,321), (1020,686)], dashed=True, color=BLUE)
    d.edge("dns-b", "cloudmap", "api-b", "LL", [(1005,321), (1005,1286)], dashed=True, color=BLUE,
           label="DNS", label_box=(1020, 1055, 75, 24))

    # AI request/result are distinct arrows. Application workers perform SQL writes.
    d.edge("ai-a-private", "api-a", "bedrock-endpoint", "RT", [(1260,650), (1260,595), (2010,595), (2010,900), (1806,900)],
           offsets=(0,.5), bidirectional=True, color=AI)
    d.edge("ai-b-private", "api-b", "bedrock-endpoint", "RL", [(1280,1286), (1280,1080), (1695,1080), (1695,1004)],
           offsets=(.5,.75), bidirectional=True, color=AI)
    d.edge("bedrock-prompt", "bedrock-endpoint", "bedrock", offsets=(.25, .25), color=AI, label="Prompt / Evidence", label_box=(2015, 940, 215, 24))
    d.edge("bedrock-result", "bedrock", "bedrock-endpoint", "LR", offsets=(.75,.75), color=AI, label="AI result", label_box=(2070, 1010, 130, 24))

    # S3 is private and regional: file payload in objects, keys/state in SQL.
    d.edge("files-a", "api-a", "s3-endpoint", "RT", [(1290,713), (1290,870), (1466,870)], offsets=(.875,.5), bidirectional=True, color=STORE,
           label="Images / Files", label_box=(1300,875,200,24))
    d.edge("files-b", "api-b", "s3-endpoint", "RR", [(1290,1313), (1290,1090), (1580,1090), (1580,1004)], offsets=(.875,.75), bidirectional=True, color=STORE)
    d.edge("s3-media-objects", "s3-endpoint", "s3-media", "RT", [(1580,968), (1580,1650), (1490,1650)],
           offsets=(.25,.5), bidirectional=True, color=STORE)
    d.edge("s3-export-objects", "s3-endpoint", "s3-exports", "RT", [(1620,986), (1620,1650), (1920,1650)],
           offsets=(.5,.5), bidirectional=True, color=STORE)
    d.edge("trail-s3", "cloudtrail", "s3-audit", "LT", [(2600,1026), (2600,1700), (2360,1700)], dashed=True, color=OPS, label="Audit", label_box=(2440, 1672, 95, 24))
    d.edge("kms-s3", "kms", "s3-media", "LT", [(2620,816), (2620,1665), (1490,1665)], dashed=True, color=OPS)

    # Monitoring is operational, drawn separately from application data.
    d.edge("app-a-logs", "api-a", "cloudwatch", "LL", [(1045,659), (1045,450), (2040,450), (2040,401)], offsets=(.125,.5), dashed=True, color=OPS)
    d.edge("app-b-logs", "api-b", "cloudwatch", "RT", [(1308,1313), (1308,1470), (2000,1470), (2000,340), (2164,340)], offsets=(.875,.75), dashed=True, color=OPS)
    d.edge("sql-metrics", "sql-a", "cloudwatch", "RR", [(1950,659), (1950,480), (2245,480), (2245,383)], offsets=(.125,.25), dashed=True, color=OPS)
    d.edge("watch-alert", "cloudwatch", "sns", color=OPS, dashed=True, label="Alarms", label_box=(2185, 371, 105, 24))
    d.edge("sns-ops", "sns", "operator", "RR", [(2420,383), (2420,525), (3070,525), (3070,401)], offsets=(.25,.5), dashed=True, color=OPS)
    alarm=d.EDGES[-1];alarm["sides"]="RL";alarm["points"][-1]=d.anchor("operator","L",.5)
    d.edge("budget-alert", "budgets", "sns", "TL", [(2496,325), (2265,325), (2265,383)], offsets=(.5,.25), dashed=True, color=OPS)

    # Identity/email stay outside AWS. NAT/IGW is the application's outbound route.
    for key, y, rail, label in (("google-login",636,2965,"OAuth"), ("github-login",866,2980,"OAuth"), ("gmail-smtp",1096,3000,"Email")):
        lane = {"google-login":1630,"github-login":1642,"gmail-smtp":1654}[key]
        d.edge("external-"+key, "igw", key, "RL", [(1000,1553), (1000,lane), (rail,lane), (rail,y)], offsets=(.75,.5),
               bidirectional=key!="gmail-smtp", color="#627083", label=label, label_box=(3010,y-26,110,24))
    d.edge("keys-a", "api-a", "efs", "LR", [(1040,695), (1040,1785)], offsets=(.625,.5), dashed=True, color=OPS)
    d.edge("keys-b", "api-b", "efs", "LR", [(1020,1295), (1020,1660), (940,1660), (940,1785)], offsets=(.625,.5), dashed=True, color=OPS)

    d.edge("dev-ci", "developer", "github", color=BLUE)
    d.edge("ci-images", "github", "ecr", "RT", [(1546,91)], color=BLUE, label="Images", label_box=(925, 64, 130, 24))
    d.edge("deploy-a", "ecr", "api-a", "RL", [(1970,303), (1970,400), (1030,400), (1030,677)], offsets=(.25,.375), dashed=True, color=BLUE)
    d.edge("deploy-b", "ecr", "api-b", "LL", [(1410,321), (1410,415), (1035,415), (1035,1295)], offsets=(.5,.625), dashed=True, color=BLUE)


def intersects(a, b, rect):
    x1,y1,x2,y2=rect
    return ((a[0]==b[0] and x1<a[0]<x2 and max(min(a[1],b[1]),y1)<min(max(a[1],b[1]),y2)) or
            (a[1]==b[1] and y1<a[1]<y2 and max(min(a[0],b[0]),x1)<min(max(a[0],b[0]),x2)))


def place_labels():
    """Keep short I/O captions beside their paths, clear of every other path/text."""
    rectangles=[]
    for node in d.NODES.values():
        rectangles.append((node["x"]-3,node["y"]-3,node["x"]+node["w"]+3,node["y"]+node["h"]+3))
        x=node["x"]+(node["w"]-node["label_width"])/2; y=node["y"]+node["h"]+9
        rectangles.append((x-2,y-2,x+node["label_width"]+2,y+24*len(node["label"].splitlines())+2))
    for group in d.GROUPS:
        x=group["x"]+(42 if group["icon"] else 12); y=group["y"]+5
        rectangles.append((x-2,y-2,x+d.font(18).getlength(group["label"])+6,y+28))
    labelled=[e for e in d.EDGES if e["label"]]
    for edge in labelled:
        x,y,w,h=edge["label_box"]; width=math.ceil(d.font(16).getlength(edge["label"]))+14
        edge["label_box"]=(x+(w-width)/2,y,width,24)
    offsets=sorted(((x,y) for x in range(-96,97,8) for y in range(-64,65,8)),key=lambda p:p[0]**2+2*p[1]**2)
    for edge in labelled:
        x,y,w,h=edge["label_box"]
        for dx,dy in offsets:
            box=(x+dx,y+dy,x+dx+w,y+dy+h)
            if any(max(box[0],r[0])<min(box[2],r[2]) and max(box[1],r[1])<min(box[3],r[3]) for r in rectangles): continue
            if any(intersects(a,b,box) for other in d.EDGES if other is not edge for a,b in zip(other["points"],other["points"][1:])): continue
            edge["label_box"]=(box[0],box[1],w,h); rectangles.append(box); break
        else: raise AssertionError(("No clear connector label position",edge["id"]))


def validate(path):
    doc=ET.parse(path); cells=doc.findall("./diagram/mxGraphModel/root/mxCell")
    ids=[c.get("id") for c in cells]; assert len(ids)==len(set(ids))
    assert len(doc.findall("diagram"))==1
    for c in cells:
        assert not c.get("parent") or c.get("parent") in ids
        if c.get("edge")=="1": assert c.get("source") in d.NODES and c.get("target") in d.NODES
        style=c.get("style","")
        if "shape=image;" in style:
            encoded=style.split("image=data:image/png,",1)[1].split(";",1)[0]
            assert base64.b64decode(encoded,validate=True).startswith(b"\x89PNG")
    collisions=[]; header_collisions=[]; connector_collisions=[]
    for edge in d.EDGES:
        assert edge["points"][0] == d.anchor(edge["source"],edge["sides"][0],edge["offsets"][0]), edge["id"]
        assert edge["points"][-1] == d.anchor(edge["target"],edge["sides"][1],edge["offsets"][1]), edge["id"]
        for a,b in zip(edge["points"],edge["points"][1:]):
            assert a[0]==b[0] or a[1]==b[1], (edge["id"],a,b)
            for n in d.NODES.values():
                if n["id"] not in (edge["source"],edge["target"]) and intersects(a,b,(n["x"]+1,n["y"]+1,n["x"]+n["w"]-1,n["y"]+n["h"]-1)):
                    collisions.append([edge["id"],"icon",n["id"]])
                x=n["x"]+(n["w"]-n["label_width"])/2; y=n["y"]+n["h"]+9
                if intersects(a,b,(x,y,x+n["label_width"],y+24*len(n["label"].splitlines()))): collisions.append([edge["id"],"label",n["id"]])
            for group in d.GROUPS:
                x=group["x"]+(42 if group["icon"] else 12); y=group["y"]+5
                if intersects(a,b,(x,y,x+d.font(18).getlength(group["label"])+4,y+26)):
                    header_collisions.append((edge["id"],group["id"]))
            for other in d.EDGES:
                if other["label"] and other is not edge:
                    x,y,w,h=other["label_box"]
                    if intersects(a,b,(x,y,x+w,y+h)): connector_collisions.append((edge["id"],other["id"]))
    collisions=sorted(set(tuple(x) for x in collisions))
    groups={g["id"]:g for g in d.GROUPS}; aws=groups["aws"]
    for n in d.NODES.values():
        assert 0<=n["x"] and n["x"]+n["w"]<=d.WIDTH
        assert 0<=n["y"] and n["y"]+n["h"]+9+24*len(n["label"].splitlines())<=d.HEIGHT
        assert not re.search(r"(?:×\s*2|\bx2\b|\b(?:443|8080|8091|1433)\b)",n["label"])
        if n["parent"] != "1":
            parent=groups[n["parent"]]
            assert parent["x"] <= n["x"] and n["x"]+n["w"] <= parent["x"]+parent["w"], n["id"]
            assert parent["y"] <= n["y"] and n["y"]+n["h"]+9+24*len(n["label"].splitlines()) <= parent["y"]+parent["h"], n["id"]
    for key in ("google-login","github-login","gmail-smtp","github","social","operator","user","developer"):
        n=d.NODES[key]; assert n["parent"]=="1"
        assert not (aws["x"]<=n["x"] and n["x"]+n["w"]<=aws["x"]+aws["w"] and aws["y"]<=n["y"]<=aws["y"]+aws["h"])
    assert not any(e["target"]=="sql-b" and e["source"]!="sql-a" for e in d.EDGES)
    assert not any(e["source"]=="bedrock" and e["target"].startswith("sql") for e in d.EDGES)
    report={"file":path.name,"pages":1,"canvas":[d.WIDTH,d.HEIGHT],"service_nodes":len(d.NODES),"connectors":len(d.EDGES),
            "architecture_boundaries":len(d.GROUPS),"availability_zones":2,"replica_shorthand":False,"ports_displayed":False,
            "security_region":True,"monitoring_region":True,"ai_processing_region":True,"s3_post_images_files":True,
            "sql_primary_standby":True,"ai_response_returns_to_application":True,"ai_results_written_by_application":True,
            "external_image_dependencies":0,"edge_icon_or_label_collisions":collisions,
            "edge_group_header_collisions":sorted(set(header_collisions)),"edge_connector_label_collisions":sorted(set(connector_collisions)),
            "proposal_only":True,"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
    (d.OUT/(d.NAME+".validation.json")).write_text(json.dumps(report,indent=2),encoding="utf-8")
    return report


if __name__=="__main__":
    layout(); place_labels(); d.OUT.mkdir(parents=True,exist_ok=True)
    path=d.export_drawio(); d.render()
    report=validate(path)
    assert not any(report[key] for key in ("edge_icon_or_label_collisions","edge_group_header_collisions","edge_connector_label_collisions")), report
    print(json.dumps(report,indent=2))
