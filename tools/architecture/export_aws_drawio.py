"""Generate editable, self-contained BrandTracker AWS architecture pages.

No cloud resources are created. Standard draw.io AWS4 shapes are used for service
icons; PNG/SVG companion previews use service monograms for offline portability.
"""
from __future__ import annotations

import html
import json
import math
from pathlib import Path
import textwrap
import xml.etree.ElementTree as ET

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs/architecture/diagrams"
W, H = 2600, 1660
C = dict(ink="#163047", muted="#53677c", line="#73869b", net="#7c3aed", compute="#ed8106",
         data="#5b8f20", security="#c52d53", observe="#ce2585", app="#2474c4", white="#ffffff")
PAGES = []


def font(size, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf", size)


def lines(value, width, size=14):
    result = []
    for para in value.split("\n"):
        words, current = para.split(), ""
        for word in words:
            candidate = (current + " " + word).strip()
            if current and font(size).getlength(candidate) > width:
                result.append(current)
                current = word
            else:
                current = candidate
        result.append(current)
    return result


class Page:
    def __init__(self, key, name, title, subtitle):
        self.key, self.name, self.title, self.subtitle = key, name, title, subtitle
        self.boxes, self.cards, self.edges, self.texts = [], {}, [], []
        self.text("title", title, 40, 25, 2300, 48, 32, True)
        self.text("subtitle", subtitle, 42, 82, 2480, 42, 16)
        self.text("status", "THIẾT KẾ ĐỀ XUẤT • CHƯA TRIỂN KHAI AWS", 1650, 31, 900, 32, 15, True, C["security"])
        PAGES.append(self)

    def box(self, key, title, x, y, w, h, color="net", fill="#ffffff", dashed=True):
        self.boxes.append(dict(id=key, title=title, x=x, y=y, w=w, h=h, color=C.get(color, color), fill=fill, dashed=dashed))
        return key

    def card(self, key, title, body, x, y, w=300, h=116, color="app", icon=None, badge=None):
        self.cards[key] = dict(id=key, title=title, body=body, x=x, y=y, w=w, h=h,
                               color=C.get(color, color), icon=icon, badge=badge or key.upper()[:3])
        return key

    def text(self, key, value, x, y, w, h, size=14, bold=False, color=None):
        self.texts.append(dict(id=key, value=value, x=x, y=y, w=w, h=h, size=size, bold=bold, color=color or C["muted"]))

    def edge(self, key, source, target, label="", sides="RL", via=None, dashed=False, color="line", label_at=None):
        a, b = self.cards[source], self.cards[target]
        def anchor(card, side):
            x, y, w, h = (card[k] for k in ("x", "y", "w", "h"))
            return {"R": (x+w,y+h/2), "L":(x,y+h/2), "T":(x+w/2,y), "B":(x+w/2,y+h)}[side]
        start, end = anchor(a,sides[0]), anchor(b,sides[1])
        if via is None:
            if start[0] == end[0] or start[1] == end[1]: via=[]
            elif sides[0] in "RL": via=[((start[0]+end[0])/2,start[1]),((start[0]+end[0])/2,end[1])]
            else: via=[(start[0],(start[1]+end[1])/2),(end[0],(start[1]+end[1])/2)]
        points=[start,*via,end]
        if label and label_at is None:
            i=max(range(len(points)-1),key=lambda i:math.dist(points[i],points[i+1]))
            label_at=((points[i][0]+points[i+1][0])/2,(points[i][1]+points[i+1][1])/2-12)
        self.edges.append(dict(id=key,source=source,target=target,label=label,sides=sides,via=via,points=points,
                               dashed=dashed,color=C.get(color,color),label_at=label_at))

    def foot(self, column, heading, body):
        x=40+column*850
        self.box("foot"+str(column),heading,x,1435,820,170,"#64748b","#f6f8fb",False)
        self.text("footbody"+str(column),body,x+18,1480,784,110,14)


def overview():
    p=Page("01", "01 • AWS Deployment", "BrandTracker | AWS deployment architecture",
           "Phương án 2 AZ • Region đề xuất: ap-southeast-1 (Singapore) • Giữ modular monolith ASP.NET Core 10 + Hangfire + SQL Server")
    p.box("cloud","AWS CLOUD — ACCOUNT / ENVIRONMENT RIÊNG",270,145,1960,1250,"#64748b",dashed=False)
    p.box("region","REGION • ap-southeast-1 — minh họa, cần chốt region / edition / sizing",700,195,1490,1000,"#00a7ad","#ffffff")
    p.box("edge","GLOBAL EDGE",305,195,355,690,"net","#faf8ff")
    p.box("vpc","VPC • 10.20.0.0/16",730,270,1430,885,"net")
    p.box("pub","PUBLIC SUBNETS • ALB đa AZ + NAT riêng mỗi AZ",760,330,1370,175,"data","#f5f9ee")
    p.box("aza","AVAILABILITY ZONE A • Private application subnet",760,540,655,355,"#00a7ad","#eff9fb")
    p.box("azb","AVAILABILITY ZONE B • Private application subnet",1475,540,655,355,"#00a7ad","#eff9fb")
    p.box("dbs","PRIVATE DATA SUBNET GROUP • không public IP / không route Internet",760,935,1370,185,"data","#f6f9ef")
    p.box("ops","SECURITY, OPERATIONS & RECOVERY — dịch vụ cấp region/account",305,1230,1885,135,"#96a1b0","#fbfcfd")
    p.card("user","Người dùng / Admin","Trình duyệt web\nCookie + CSRF",35,425,200,110,"app",badge="USER")
    p.card("dns","Amazon Route 53","brandtracker.example\nAlias DNS → CloudFront",330,255,300,115,"net","route_53","DNS")
    p.card("cdn","Amazon CloudFront","Một origin ALB; UI cùng API\nCache static; /api không cache",330,425,300,125,"net","cloudfront","CDN")
    p.card("waf","AWS WAF","Web ACL gắn CloudFront\nManaged rules + rate limits",330,620,300,115,"security","waf","WAF")
    p.card("tls","AWS Certificate Manager","CloudFront: us-east-1\nALB: ap-southeast-1",330,770,300,95,"security","certificate_manager","TLS")
    p.card("alb","Application Load Balancer","HTTPS 443 → target IP:8080\nHealth: /health/ready",790,380,335,100,"net","elastic_load_balancing","ALB")
    p.card("nata","NAT Gateway A + EIP","Outbound HTTPS từ AZ A\nKhông dùng để né rate limit",1195,380,310,100,"net",badge="NAT")
    p.card("natb","NAT Gateway B + EIP","Outbound HTTPS từ AZ B\nRoute cùng Availability Zone",1575,380,310,100,"net",badge="NAT")
    p.card("apia","Amazon ECS / Fargate • API task A","ASP.NET + static UI + Hangfire\nNode / Chromium trong app image",795,600,580,110,"compute","fargate","APP")
    p.card("apib","Amazon ECS / Fargate • API task B","Cùng image / DB / keyring\nScale sau kiểm thử SQL leases",1510,600,580,110,"compute","fargate","APP")
    p.card("gwa","Fargate • crawl-primary","Python Agent Reach gateway\nHTTP private :8091 + API key",795,755,580,110,"compute","fargate","GW1")
    p.card("gwb","Fargate • crawl-backup","Cổng dự phòng riêng tiến trình\nCùng upstream vẫn có lỗi chung",1510,755,580,110,"compute","fargate","GW2")
    p.card("rds","Amazon RDS • SQL Server","Primary; database BrandTracker\nEF data + Hangfire SQL storage",790,995,370,100,"data","rds","SQL")
    p.card("standby","RDS Multi-AZ standby","Failover managed; không đọc trực tiếp\nEdition / engine cần xác minh",1210,995,400,100,"data","rds","HA")
    p.card("efs","Amazon EFS • keyring","Data Protection shared path\nEncrypted + access point + TLS",1660,995,440,100,"data","elastic_file_system","EFS")
    p.card("ext","Nguồn dữ liệu công khai","Facebook • Threads • TikTok\nYouTube • Reddit • HN / archive",2270,505,290,125,"app",badge="WEB")
    p.card("ai","AI / dịch vụ bên ngoài","OpenAI hoặc Gemini (opt-in)\nHTTPS; quota + timeout",2270,745,290,115,"observe",badge="API")
    p.card("iam","IAM + Secrets Manager","Roles riêng; không key trong image",330,1280,430,78,"security","secrets_manager","SEC")
    p.card("logs","Amazon CloudWatch","Logs • metrics • alarms → SNS",800,1280,420,78,"observe","cloudwatch","OBS")
    p.card("backup","AWS Backup + RDS backups","RDS snapshots / PITR + EFS backup",1260,1280,430,78,"data","backup","BAK")
    p.card("s3","Amazon S3 + CloudTrail","Access/audit logs; bucket private",1730,1280,420,78,"data","s3","S3")
    p.card("ci","GitHub Actions → ECR / ECS","Build đã có; CD AWS cần bổ sung\nOIDC; immutable image digest",2250,205,315,140,"compute","ecr","CI")
    p.edge("f1","user","cdn","1 · HTTPS",label_at=(274,459))
    p.edge("f2","dns","cdn","DNS",sides="BT",dashed=True)
    p.edge("f3","waf","cdn","Web ACL",sides="RR",via=[(648,677.5),(648,487.5)],dashed=True,color="security",label_at=(650,590))
    p.edge("f4","cdn","alb","2 · HTTPS origin",via=[(680,487),(680,430)],label_at=(703,456))
    p.edge("f5","alb","apia","3 · HTTP :8080",sides="BT",via=[(957.5,525),(1085,525)],label_at=(1090,580))
    p.edge("f6","alb","apib","3 · HTTP :8080",sides="RT",via=[(1145,430),(1145,520),(1800,520)],label_at=(1800,580))
    p.edge("f7","apia","gwa","4 · JSON private",sides="BT")
    p.edge("f8","apib","gwb","4 · JSON private",sides="BT")
    p.edge("f9","apia","rds","5 · SQL TLS :1433",sides="LB",via=[(742,655),(742,1140),(975,1140)],label_at=(654,918))
    p.edge("f10","apib","rds","5 · cùng DB endpoint",sides="RB",via=[(2140,655),(2140,1160),(975,1160)],label_at=(1530,1160))
    p.edge("f11","rds","standby","Sync / failover",dashed=True,color="data",label_at=(1185,1027))
    p.edge("f12","apib","efs","NFS TLS :2049",sides="RB",via=[(2118,655),(2118,1130),(1880,1130)],dashed=True,color="data",label_at=(2000,1130))
    p.edge("f13","nata","ext","6 · HTTPS egress",sides="RT",via=[(1540,430),(1540,365),(2240,365),(2240,470),(2415,470)],label_at=(2390,470))
    p.edge("f14","natb","ai","6 · HTTPS egress",sides="RT",via=[(2240,430),(2240,700),(2415,700)],label_at=(2410,686))
    p.edge("f15","ci","apib","7 · rollout",sides="LR",via=[(2210,275),(2210,655)],dashed=True,color="compute",label_at=(2210,390))
    p.foot(0,"LUỒNG CHÍNH", "1 HTTPS → 2 CloudFront/ALB → 3 API tasks → 4 gateway tùy chọn → 5 SQL canonical.\n6 Internet outbound qua NAT theo AZ. 7 CI/CD được mô tả ở trang 04.")
    p.foot(1,"RANH GIỚI TRIỂN KHAI", "Toàn bộ hạ tầng AWS trên trang là đề xuất, chưa provision. UI được .NET phục vụ cùng origin, không có S3 React frontend. Không cần Lambda, DynamoDB, Cognito hoặc SQS để chạy code hiện tại.")
    p.foot(2,"CHÚ GIẢI", "Nét liền: request / dữ liệu. Nét đứt: policy / sync / điều khiển. Cam: compute; tím: networking; xanh lá: storage; hồng: observability/security. Chi tiết SG, routes và endpoints ở trang 02.")


def network():
    p=Page("02","02 • Network & Security","BrandTracker | Network, identity & security boundaries",
           "Sơ đồ IP minh họa • Hai AZ / NAT theo AZ • Task không public IP • Security group là stateful; không mở SQL ra Internet")
    p.box("vpc","VPC 10.20.0.0/16 • DNS hostnames / DNS resolution enabled",40,160,1760,1035,"net")
    for x,suffix,public,app,db in [(70,"A","10.20.0.0/24","10.20.10.0/24","10.20.20.0/24"),(945,"B","10.20.1.0/24","10.20.11.0/24","10.20.21.0/24")]:
        p.box("az"+suffix,"AZ "+suffix,x,220,825,930,"#00a7ad")
        p.box("pub"+suffix,"PUBLIC • "+public,x+25,280,775,190,"data","#f4f8ec")
        p.box("app"+suffix,"PRIVATE APP • "+app,x+25,515,775,330,"#00a7ad","#edf8fc")
        p.box("db"+suffix,"PRIVATE DB • "+db,x+25,885,775,225,"data","#f3f8eb")
        p.card("nat"+suffix,"NAT Gateway "+suffix,"Elastic IP; route → IGW\nPublic RT: 0.0.0.0/0 → IGW",x+400,335,365,100,"net",badge="NAT")
        p.card("alb"+suffix,"ALB subnet attachment","Một ALB trải cả AZ A + B\nSG-ALB: TLS 443 từ CloudFront",x+45,335,305,100,"net","elastic_load_balancing","ALB")
        p.card("api"+suffix,"API + Hangfire task "+suffix,"SG-APP · ingress 8080 từ ALB\nPrivate RT: default → NAT "+suffix,x+45,570,335,110,"compute","fargate","APP")
        p.card("gw"+suffix,"Crawl gateway task "+suffix,"SG-CRAWL · 8091 chỉ từ SG-APP\nAWS Cloud Map: private DNS",x+420,570,345,110,"compute","fargate","GW")
        p.card("vpce"+suffix,"Interface endpoint ENIs","ECR API / ECR DKR / Logs / Secrets\nSG-VPCE: 443 từ APP/CRAWL",x+45,725,720,90,"net","vpc_privatelink","VPCe")
        p.card("sql"+suffix,"RDS SQL Server • "+("primary" if suffix=="A" else "standby"),("SG-DB · 1433 chỉ từ SG-APP" if suffix=="A" else "Managed failover; không query standby trực tiếp")+"\nDB subnet RT: local; không default Internet",x+45,945,720,115,"data","rds","SQL")
        p.edge("a"+suffix,"alb"+suffix,"api"+suffix,"TCP 8080",sides="BT")
        p.edge("b"+suffix,"api"+suffix,"gw"+suffix,"TCP 8091")
        if suffix=="A":p.edge("cA","apiA","sqlA","TCP 1433 / TLS",sides="LB",via=[(x+35,625),(x+35,1080),(x+405,1080)],label_at=(x+185,1080))
        p.edge("d"+suffix,"gw"+suffix,"nat"+suffix,"HTTPS outbound",sides="TT",via=[(x+592,490),(x+787,490),(x+787,315),(x+582,315)],label_at=(x+733,497))
    p.box("controls","REGIONAL / GLOBAL SECURITY SERVICES",1840,160,720,1035,"security","#fffafb")
    for args in [
        ("edge","CloudFront + WAF + ACM","Origin restriction: prefix list + secret header\n/api bypass cache; forward session + CSRF",1875,225,650,110,"net","cloudfront","EDGE"),
        ("igw","Internet Gateway","Gắn VPC; chỉ public subnet có route trực tiếp\nPrivate tasks ra mạng qua NAT, không qua IGW trực tiếp",1875,370,650,100,"net",None,"IGW"),
        ("iam","IAM roles / GitHub OIDC","Execution role: image pull, awslogs, secret injection\nTask role: EFS access; quyền ứng dụng tối thiểu",1875,505,650,110,"security","iam","IAM"),
        ("secret","AWS Secrets Manager + KMS","DB credentials / gateway key / AI keys / SMTP\nARN-scoped; rotation → rollout task mới",1875,650,650,100,"security","secrets_manager","KEY"),
        ("efs","Amazon EFS access point","Data Protection dùng chung cho mọi API replica\nSG-EFS: NFS 2049 chỉ SG-APP; encrypt + TLS",1875,785,650,100,"data","elastic_file_system","EFS"),
        ("s3ep","S3 gateway endpoint","Associate private app route tables\nECR image layers / buckets theo endpoint policy",1875,920,650,100,"net",None,"S3 EP"),
        ("discovery","AWS Cloud Map","Private namespace: brandtracker.internal\nHTTP primary / backup :8091; đăng ký ECS task IP",1875,1055,650,100,"net","cloud_map","DNS")]:p.card(*args)
    p.edge("cB","apiB","sqlA","Cùng RDS endpoint · TCP 1433 / TLS",sides="LB",via=[(930,625),(930,1180),(475,1180)],label_at=(750,1180))
    p.edge("sync","sqlA","sqlB","RDS Multi-AZ managed replication",sides="BB",via=[(475,1128),(1350,1128)],dashed=True,color="data",label_at=(1130,1128))
    p.box("rules","SECURITY GROUP / ROUTE CHECKLIST",40,1240,2520,140,"#9aa9b9","#f8fafc",False)
    p.text("ruletxt","SG-ALB ← TCP 443 từ CloudFront origin-facing prefix list; origin header + ALB listener rule.   SG-APP ← TCP 8080 chỉ SG-ALB.\nSG-CRAWL ← TCP 8091 chỉ SG-APP.   SG-DB ← TCP 1433 chỉ SG-APP / migration task.   SG-EFS ← TCP 2049 chỉ SG-APP.\nSG-VPCE ← TCP 443 từ APP/CRAWL.   Outbound tới social/AI vẫn cần NAT. Egress allowlist theo cơ chế thực thi phù hợp; SG không lọc domain.",60,1280,2470,85,15)
    p.foot(0,"VÌ SAO KHÔNG THÊM COGNITO?", "Code hiện dùng BusinessUser + cookie + CSRF + SQL ownership. Dùng IAM cho AWS service identities, không thay lớp account bằng Cognito khi chưa có adapter/migration xác thực.")
    p.foot(1,"SESSIONS & KEYRING", "EFS chỉ dùng chung keyring ASP.NET Data Protection theo path cấu hình. Browser sessions là secret riêng được operator cấp đúng quyền, không đồng bộ profile cá nhân hoặc mặc định chia sẻ tenant.")
    p.foot(2,"ĐIỀU KIỆN ĐỂ MỞ PRODUCTION", "Kiểm tra DNS / ACM / origin restriction / SQL TLS cert. Hardening DB principals + Hangfire schema bootstrap. Canary 2 API replicas để kiểm chứng leases/cancel/cooldown và giới hạn nền tảng.")


def runtime():
    p=Page("03","03 • Runtime & Data Flow","BrandTracker | Application, crawl failover & evidence pipeline",
           "Các module dưới đây là code hiện có được đóng gói lên ECS/Fargate • Bố trí container và dịch vụ AWS là phương án deploy")
    p.box("client","CLIENT / PRESENTATION",40,160,470,1140,"app","#f5f9ff")
    p.box("api","FARGATE API TASK • TopProblem.Api + Infrastructure + Core",550,160,1085,1140,"compute","#fffaf3")
    p.box("gw","PRIVATE CRAWL GATEWAY SERVICES",1675,160,445,765,"compute","#fffaf3")
    p.box("sql","RDS SQL SERVER • SYSTEM OF RECORD",2160,160,400,1140,"data","#f4f9ed")
    p.card("browser","BrandTracker Web UI","Brand / Collect / Feedback / AI / CRM\nVanilla JS + React/Twenty Admin\nCùng origin /api; polling chỉ đọc",75,235,400,145,"app",badge="WEB")
    p.card("identity","Hồ sơ đã duyệt / nhập tay","BrandIdentityProfiles + revisions\nSnapshot bất biến theo owner\nTên trùng cần review ngữ cảnh",75,465,400,140,"app",badge="ID")
    p.card("review","Reader / Graph / Evidence Lab","Giữ post/comment/parent/permalink\nNgười duyệt chọn evidence anchors\nMissing context luôn hiện rõ",75,785,400,145,"app",badge="LAB")
    p.card("crm","CRM native / người dùng","Brand → Case → Action → Resolution\nEvidence / notes / activity timeline\nKhông tự gán AI finding thành case",75,1080,400,145,"app",badge="CRM")
    p.card("guard","1 • Request & ownership boundary","BusinessAccess / cookie / CSRF / role\nQuota + idempotency + brand scope\nWorkspace membership / stamp checks",590,235,1000,135,"security",badge="AUTH")
    p.card("jobs","2 • Hangfire SQL-backed jobs","default: crawl / analysis\nscheduler: TopicFollow / collection\nnotifications: email; maintenance recovery",590,425,465,145,"compute",badge="JOB")
    p.card("search","3 • Native search / source clients","SocialSearch: Node + Chromium\nReddit API; source-specific adapters\nURL validation trước khi tạo crawl",1125,425,465,145,"compute",badge="SRC")
    p.card("lease","4 • Crawl execution controls","CrawlExecutionLease: budget / fencing\nSQL SourceGovernor: pacing / pause\nCancel + revoke trước request / commit",590,625,465,145,"security",badge="LOCK")
    p.card("router","5 • Gateway router / decorator","Native trước; fallback lỗi phù hợp\nCircuit breaker per process\nCursor pin: provider + source + post",1125,625,465,145,"compute",badge="GW")
    p.card("store","6 • Atomic page transaction","ContentStore + versions / hash / metrics\nContent + checkpoint + admission\nSuppression và workspace grant giữ nguyên",590,830,1000,135,"data",badge="TX")
    p.card("ai","7 • Retrieval → review → synthesis","Lexical + exact SQL vectors (+ semantic tùy chọn)\nStructured extraction / quote checks / counterevidence\nOpenAI hoặc Gemini opt-in; AI mặc định tắt local",590,1025,1000,150,"observe",badge="AI")
    p.card("primary","Agent Reach primary","Python + yt-dlp / public web\nPOST /v1/execute :8091\nAPI key; deadline; schema v1",1710,235,375,155,"compute",badge="GW1")
    p.card("backup","Agent Reach backup","Khác process / endpoint\nChỉ dùng khi primary lỗi hợp lệ\nCùng upstream ≠ độc lập nguồn",1710,455,375,155,"compute",badge="GW2")
    p.card("external","Internet via NAT","YouTube / Reddit / social\nExa web discovery; AI APIs\nKhông bypass login/429/challenge",1710,715,375,150,"net",badge="WEB")
    p.card("content","Canonical content","Contents / ContentRevisions\nMetricSnapshots / signal labels\nSource ID dùng chung provider",2190,235,340,165,"data",badge="RAW")
    p.card("runs","Durable orchestration","CrawlRuns / LiveResearchRuns\nSourceGateStates / snapshots\nHangfire schema / schedules",2190,460,340,160,"data",badge="RUN")
    p.card("access","Access & audit","Users / Workspaces / Memberships\nCollectionItems / ContentGrants\nCrawlScope / AnalysisScope",2190,690,340,165,"security",badge="ACL")
    p.card("analysis","Derived intelligence","AnalysisRuns / units / mentions\nEmbedding / extraction cache\nAnswers / traces / provider usage",2190,925,340,160,"data",badge="AI DB")
    p.card("crmdb","Owned CRM data","CrmBrands / Cases / Actions\nEvidence / Activities / revisions\nComposite owner foreign keys",2190,1140,340,125,"data",badge="CRM")
    p.edge("r1","browser","guard","HTTPS / JSON")
    p.edge("r2","identity","guard","snapshot selector",sides="RT",via=[(525,535),(525,205),(1090,205)],dashed=True,color="app",label_at=(800,205))
    p.edge("r3","guard","jobs","enqueue + reserve",sides="BT",via=[(1090,395),(822.5,395)],label_at=(950,395))
    p.edge("r4","jobs","search","native query")
    p.edge("r5","jobs","lease","run lease",sides="BT")
    p.edge("r6","search","router","fallback opt-in",sides="BT")
    p.edge("r7","lease","router","authorize budget")
    p.edge("r8","router","primary","JSON request",sides="RT",via=[(1652,697),(1652,210),(1897,210)],label_at=(1753,210))
    p.edge("r9","router","backup","fallback",sides="RL",via=[(1650,697),(1650,532)],dashed=True,color="compute",label_at=(1644,600))
    p.edge("r10","primary","external","HTTPS",sides="RR",via=[(2105,312),(2105,790)],label_at=(2105,650))
    p.edge("r11","backup","external","HTTPS",sides="BT")
    p.edge("r12","lease","store","page fence",sides="BT",via=[(822.5,795),(1090,795)],label_at=(964,795))
    p.edge("r13","store","content","upsert + metrics",sides="RT",via=[(2140,897),(2140,210),(2360,210)],label_at=(2290,210))
    p.edge("r14","store","access","grant transaction",sides="RT",via=[(2148,897),(2148,655),(2360,655)],label_at=(2360,655))
    p.edge("r15","jobs","runs","jobs + checkpoint",sides="RT",via=[(1075,497),(1075,405),(2360,405)],dashed=True,color="data",label_at=(1850,405))
    p.edge("r16","store","ai","fresh evidence",sides="BT")
    p.edge("r17","ai","analysis","results / trace",sides="RL",via=[(2130,1100),(2130,1005)],label_at=(1950,1100))
    p.edge("r18","review","ai","approved anchors",sides="RB",via=[(530,857),(530,1210),(1090,1210)],label_at=(835,1210))
    p.edge("r19","crm","guard","CRM HTTPS / CSRF",sides="RL",via=[(540,1152.5),(540,302.5)],label_at=(535,1040))
    p.edge("r20","guard","crmdb","CRM handlers · owner-scoped CRUD",sides="RB",via=[(1640,302.5),(1640,1360),(2360,1360)],label_at=(1870,1360))
    p.edge("r21","ai","external","AI HTTPS via NAT",sides="RB",via=[(1645,1100),(1645,940),(1897.5,940)],label_at=(1790,940))
    p.foot(0,"COVERAGE & FAILOVER", "Agent Reach bổ sung discovery 5 nguồn và metadata YouTube; chưa thay crawler bình luận Facebook/TikTok/Threads. Provider khác có quyền có thể nối cùng hợp đồng HTTP. Không tự nhận đã lấy toàn bộ hội thoại.")
    p.foot(1,"DỪNG CHUỖI KHI CẦN", "429 / Retry-After, 401/403, login, challenge, budget, revoked workspace, not-found và cursor sai: dừng/giữ tiến độ. Không đổi gateway để né hạn chế. Cursor đã có luôn đi đúng provider; overflow replay/dedupe.")
    p.foot(2,"DATA PROTECTION", "SQL là nguồn chuẩn; vectors/graphs là dẫn xuất. Nội dung đổi/xóa/suppressed làm mất hiệu lực cache và bằng chứng liên quan. Query/job đều kiểm tra grant; Admin không có quyền vượt owner CRM. Không cần SQS / DynamoDB.")


def operations():
    p=Page("04","04 • CI-CD, Backup & Operations","BrandTracker | Delivery, observability & recovery",
           "GitHub Actions build/check hiện có • OIDC, ECR deploy, IAM policies, dashboards và backup plans cần triển khai qua IaC / rollout có kiểm soát")
    p.box("delivery","DELIVERY PIPELINE — GITHUB → AWS",40,160,2520,410,"compute","#fffaf4")
    cols=[75,490,905,1320,1735,2150]
    for args in [
        ("git","1 • GitHub repository","Branch / PR / protected environment\nKhông có AWS long-lived keys",cols[0],240,345,135,"app",None,"GIT"),
        ("test","2 • Actions quality gates",".NET build/tests + SQL integration\nBrowser/UI + evaluation + pin checks",cols[1],240,345,135,"app",None,"CI"),
        ("oidc","3 • GitHub OIDC → IAM","Trust giới hạn repo / branch / env\nPush/deploy roles tách production",cols[2],240,345,135,"security","iam","IAM"),
        ("ecr","4 • Amazon ECR","API+browser image; gateway image\nImmutable tags/digests + scan",cols[3],240,345,135,"compute","ecr","ECR"),
        ("migrate","5 • ECS one-off migration","Backup trước; chạy --migrate\nPrincipal schema riêng; lock migration",cols[4],240,345,135,"compute","ecs","MIG"),
        ("ecs","6 • ECS rolling deployment","Fargate API + primary/backup GW\nHealth checks + deployment rollback",cols[5],240,345,135,"compute","fargate","ECS")]:p.card(*args)
    for n,(a,b) in enumerate(zip(["git","test","oidc","ecr","migrate"],["test","oidc","ecr","migrate","ecs"])):p.edge("d"+str(n),a,b,"",color="compute")
    p.card("iac","AWS CloudFormation / IaC","VPC, ALB, ECS, RDS, SG, IAM, endpoints, alarms\nĐề xuất mới; repo chưa có stack AWS deploy hoàn chỉnh",75,425,1175,100,"compute","cloudformation","IaC")
    p.text("release_note","Migration không rollback tự động cùng image. Dùng expand/contract; rollout canary và thử concurrency trước khi tăng replicas.\nECS services cần ổn định private DNS và shared keyring; secrets rotation yêu cầu redeploy task.",1335,432,1175,88,15)
    p.box("observe","OBSERVABILITY & ALERTING",40,615,1225,660,"observe","#fff7fc")
    p.box("restore","DATA PROTECTION & RECOVERY",1305,615,1255,660,"data","#f6faef")
    p.card("runtime","ECS / ALB / RDS","HTTP 5xx / latency / task health\nDB CPU / connections / storage\nBrowser/GW deadline và memory",75,695,340,150,"compute","ecs","RUN")
    p.card("cw","Amazon CloudWatch","awslogs + Container Insights tùy chọn\nDashboard + log retention + metric filters\nApp/GW metrics cần instrumentation",500,695,350,150,"observe","cloudwatch","CW")
    p.card("alarm","CloudWatch Alarms → SNS","Ngưỡng theo baseline thực tế\nNotify operator / email webhook\nKhông log query/cookie/key/body",920,695,310,150,"observe",None,"SNS")
    p.card("trail","AWS CloudTrail","Audit AWS control plane\nTách với BusinessAudit trong SQL\nS3 bucket policy / encryption",75,945,340,150,"observe","cloudtrail","AUD")
    p.card("logbucket","Amazon S3 • access/audit logs","ALB / CloudFront / CloudTrail logs\nBlock public access; lifecycle\nBật delivery policy cho từng nguồn",500,945,350,150,"data","s3","S3")
    p.card("budget","AWS Budgets / cost review","RDS license / ALB / NAT / egress\nCloudWatch retention / AI/provider\nBudget alerts; chưa chốt sizing",920,945,310,150,"data",None,"COST")
    p.card("rds","Amazon RDS SQL Server","Canonical data + CRM + grants\nRDS automated backups / PITR\nManual snapshot trước migration",1340,695,345,150,"data","rds","DB")
    p.card("efs","Amazon EFS • keyring","Data Protection keys persistent\nBackup độc lập với app image\nAccess point / encrypt / least privilege",1760,695,345,150,"data","elastic_file_system","KEY")
    p.card("vault","AWS Backup vault","EFS recovery points + RDS snapshots\nKMS / retention theo chính sách\nBackup role / vault policy riêng",2180,695,345,150,"data","backup","BAK")
    p.card("restoredb","Restore isolated database","DB mới; không ghi đè production\nMigration + integrity / grants checks\nDeletion/suppression reconciliation",1340,955,345,150,"data","rds","DR")
    p.card("drill","Restore drill / validation","SQL + keyring + owner scopes\nĐo RPO/RTO trước cam kết SLO\nKhông tự khôi phục tombstone",1760,955,345,150,"security",None,"TEST")
    p.card("cutover","Controlled cutover","Dừng writers / xác nhận dữ liệu\nĐổi config → rollout → health/smoke\nGiữ đường rollback có kiểm soát",2180,955,345,150,"compute","ecs","OPS")
    p.edge("o1","runtime","cw","logs / metrics")
    p.edge("o2","cw","alarm","alarm",dashed=True,color="observe")
    p.edge("o3","trail","logbucket","audit events")
    p.edge("o4","rds","vault","snapshots",sides="TT",via=[(1512,665),(2352,665)],dashed=True,color="data",label_at=(1925,665))
    p.edge("o5","efs","vault","backup",dashed=True,color="data")
    p.edge("o6","rds","restoredb","PITR / snapshot restore",sides="BT")
    p.edge("o7","restoredb","drill","verify")
    p.edge("o8","drill","cutover","approve / switch")
    p.text("cw_note","Application metrics đề xuất: tỷ lệ Partial / source cooldown / tuổi observation / queue age / gateway errors / số request budget.\nCounters gateway hiện process-local; SQL SourceGovernor, lease và checkpoint bền qua restart.",75,1150,1140,85,14)
    p.text("dr_note","RDS snapshots/PITR do RDS quản lý; không vẽ app tự ghi .bak trực tiếp lên S3. Backup RDS không thay backup keyring.\nChính sách retention, cross-region copy, vault lock và DR region cần quyết định riêng trước khi bật.",1340,1150,1170,85,14)
    p.foot(0,"TRẠNG THÁI HIỆN TẠI / ĐỀ XUẤT", "Đã có: code .NET, Dockerfiles, gateway contracts, quality CI và local SQL. Cần thêm: IaC AWS, OIDC, image registry, release workflow, metrics/export, backup plan, SG policies và production smoke.")
    p.foot(1,"DEPLOY GATES", "SQL edition/version/features, app principal + Hangfire DDL, multi-replica leases, EFS keyring, session handling, upstream access rights và provider budget. Không bật AI/email/checkout nếu chưa có cấu hình và nghiệm thu.")
    p.foot(2,"NGUYÊN TẮC VẬN HÀNH", "HA hạ tầng không bảo đảm crawler luôn lấy được dữ liệu social. Hai gateway cùng Exa/yt-dlp/egress vẫn có lỗi chung. Muốn tăng coverage cần provider độc lập có quyền, đo freshness và giữ trạng thái thiếu dữ liệu.")


def cell(root, key, style, x=None, y=None, w=None, h=None, value="", parent="1", vertex=True, **attrs):
    elem=ET.SubElement(root,"mxCell",dict(id=key,value=value,style=style,parent=parent,**({"vertex":"1"} if vertex else {"edge":"1"}),**attrs))
    geo=ET.SubElement(elem,"mxGeometry",dict(**({"x":str(x),"y":str(y),"width":str(w),"height":str(h)} if vertex else {"relative":"1"}),**{"as":"geometry"}))
    return elem,geo


def export_drawio():
    doc=ET.Element("mxfile",host="app.diagrams.net",modified="2026-11-17T00:00:00.000Z",agent="BrandTracker architecture exporter",version="26.0.0",type="device")
    for p in PAGES:
        dia=ET.SubElement(doc,"diagram",id="brandtracker-aws-"+p.key,name=p.name)
        model=ET.SubElement(dia,"mxGraphModel",dx="2600",dy="1660",grid="1",gridSize="10",guides="1",tooltips="1",connect="1",arrows="1",fold="1",page="1",pageScale="1",pageWidth=str(W),pageHeight=str(H),math="0",shadow="0",background="#ffffff")
        root=ET.SubElement(model,"root");ET.SubElement(root,"mxCell",id="0");ET.SubElement(root,"mxCell",id="1",parent="0")
        for b in p.boxes:
            cell(root,b["id"],f"rounded=0;whiteSpace=wrap;html=0;fillColor={b['fill']};strokeColor={b['color']};strokeWidth=1.4;dashed={int(b['dashed'])};dashPattern=5 4;verticalAlign=top;align=left;spacingTop=12;spacingLeft=14;fontFamily=Arial;fontSize=16;fontStyle=1;fontColor={b['color']};",b["x"],b["y"],b["w"],b["h"],b["title"],connectable="0")
        for e in p.edges:
            anchors={"L":(0,.5),"R":(1,.5),"T":(.5,0),"B":(.5,1)}
            a,b=anchors[e["sides"][0]],anchors[e["sides"][1]]
            style=f"edgeStyle=orthogonalEdgeStyle;rounded=0;html=0;strokeColor={e['color']};strokeWidth=1.7;endArrow=block;endFill=1;dashed={int(e['dashed'])};exitX={a[0]};exitY={a[1]};entryX={b[0]};entryY={b[1]};exitPerimeter=1;entryPerimeter=1;"
            _,geo=cell(root,e["id"],style,vertex=False,source=e["source"],target=e["target"])
            if e["via"]:
                arr=ET.SubElement(geo,"Array",{"as":"points"})
                for x,y in e["via"]:ET.SubElement(arr,"mxPoint",x=str(x),y=str(y))
        for c in p.cards.values():
            cell(root,c["id"],f"rounded=1;arcSize=8;html=0;fillColor=#ffffff;strokeColor={c['color']};strokeWidth=1.3;",c["x"],c["y"],c["w"],c["h"])
            if c["icon"]:
                style=f"shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.{c['icon']};fillColor={c['color']};gradientColor=none;strokeColor=#ffffff;outlineConnect=0;html=0;"
                cell(root,c["id"]+"-icon",style,14,18,48,48,parent=c["id"],connectable="0")
            else:
                cell(root,c["id"]+"-icon",f"rounded=0;fillColor={c['color']};strokeColor=none;fontColor=#ffffff;fontFamily=Arial;fontSize=13;fontStyle=1;html=0;",14,18,48,48,c["badge"],parent=c["id"],connectable="0")
            title_lines=lines(c["title"],c["w"]-88,16)
            th=len(title_lines)*20
            cell(root,c["id"]+"-title","shape=text;html=0;strokeColor=none;fillColor=none;align=left;verticalAlign=top;fontFamily=Arial;fontSize=16;fontStyle=1;fontColor="+C["ink"]+";whiteSpace=wrap;spacing=0;",76,15,c["w"]-88,th,"\n".join(title_lines),parent=c["id"],connectable="0")
            body_lines=lines(c["body"],c["w"]-88,14)
            cell(root,c["id"]+"-body","shape=text;html=0;strokeColor=none;fillColor=none;align=left;verticalAlign=top;fontFamily=Arial;fontSize=14;fontColor="+C["muted"]+";whiteSpace=wrap;spacing=0;",76,20+th,c["w"]-88,c["h"]-th-28,"\n".join(body_lines),parent=c["id"],connectable="0")
        texts=list(p.texts)
        for e in p.edges:
            if e["label"]:
                x,y=e["label_at"];width=min(420,max(75,font(13).getlength(e["label"])+14))
                texts.append(dict(id=e["id"]+"-label",value=e["label"],x=x-width/2,y=y-10,w=width,h=24,size=13,bold=False,color=e["color"],back=True))
        for t in texts:
            cell(root,t["id"],f"shape=text;html=0;fillColor={'#ffffff' if t.get('back') else 'none'};strokeColor=none;align=left;verticalAlign=top;whiteSpace=wrap;fontFamily=Arial;fontSize={t['size']};fontStyle={int(t['bold'])};fontColor={t['color']};spacing=0;",t["x"],t["y"],t["w"],t["h"],t["value"],connectable="0")
    ET.indent(doc,space="  ")
    path=OUT/"brandtracker-aws-deployment.drawio"
    ET.ElementTree(doc).write(path,encoding="utf-8",xml_declaration=True)
    return path


def render(p):
    image=Image.new("RGB",(W,H),"white");d=ImageDraw.Draw(image)
    parts=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><rect width="100%" height="100%" fill="white"/>']
    def rect(x,y,w,h,fill,stroke,radius=0,width=1):
        d.rounded_rectangle((x,y,x+w,y+h),radius,fill,outline=stroke,width=width)
        parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>')
    def text(value,x,y,width,size=14,bold=False,color=C["muted"]):
        for n,line in enumerate(lines(value,width,size)):
            yy=y+n*(size+5);d.text((x,yy),line,font=font(size,bold),fill=color)
            parts.append(f'<text x="{x}" y="{yy+size}" font-family="Arial,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}">{html.escape(line)}</text>')
    for b in p.boxes:
        rect(b["x"],b["y"],b["w"],b["h"],b["fill"],b["color"])
        text(b["title"],b["x"]+14,b["y"]+12,b["w"]-28,16,True,b["color"])
    for e in p.edges:
        pts=e["points"]
        for a,b in zip(pts,pts[1:]):
            if e["dashed"]:
                length=math.dist(a,b)
                for start in range(0,int(length),12):
                    t1,t2=start/length,min(start+7,length)/length
                    d.line((a[0]+(b[0]-a[0])*t1,a[1]+(b[1]-a[1])*t1,a[0]+(b[0]-a[0])*t2,a[1]+(b[1]-a[1])*t2),fill=e["color"],width=2)
            else:d.line([a,b],fill=e["color"],width=2)
        a,b=pts[-2:];ang=math.atan2(b[1]-a[1],b[0]-a[0]);tri=[b,(b[0]-10*math.cos(ang-.4),b[1]-10*math.sin(ang-.4)),(b[0]-10*math.cos(ang+.4),b[1]-10*math.sin(ang+.4))];d.polygon(tri,fill=e["color"])
        coords=" ".join(f"{x},{y}" for x,y in pts)
        parts.append(f'<polyline points="{coords}" fill="none" stroke="{e["color"]}" stroke-width="1.7"'+(' stroke-dasharray="7 5"' if e["dashed"] else '')+'/>'+f'<polygon points="'+" ".join(f"{x},{y}" for x,y in tri)+f'" fill="{e["color"]}"/>')
    for c in p.cards.values():
        x,y,w,h=(c[k] for k in ("x","y","w","h"));rect(x,y,w,h,"white",c["color"],6)
        rect(x+14,y+18,48,48,c["color"],c["color"])
        bw=font(12,True).getlength(c["badge"]);text(c["badge"],x+38-bw/2,y+33,60,12,True,"white")
        tl=lines(c["title"],w-88,16);text("\n".join(tl),x+76,y+15,w-88,16,True,C["ink"])
        text(c["body"],x+76,y+20+len(tl)*20,w-88,14)
    for e in p.edges:
        if e["label"]:
            x,y=e["label_at"];ww=font(13).getlength(e["label"])+12;rect(x-ww/2,y-10,ww,24,"white","white");text(e["label"],x-ww/2+6,y-8,ww,13,color=e["color"])
    for t in p.texts:text(t["value"],t["x"],t["y"],t["w"],t["size"],t["bold"],t["color"])
    parts.append('</svg>')
    image.save(OUT/(p.key+"-preview.png"))
    (OUT/(p.key+"-preview.svg")).write_text("\n".join(parts),encoding="utf-8")
    return image


def validate(path):
    doc=ET.parse(path)
    report={"file":path.name,"pages":[],"warnings":[]}
    for p,dia in zip(PAGES,doc.findall("diagram")):
        cells=dia.findall("./mxGraphModel/root/mxCell");ids=[c.get("id") for c in cells]
        assert len(ids)==len(set(ids)),"Duplicate cell IDs"
        for c in cells:
            if c.get("edge")=="1":assert c.get("source") in ids and c.get("target") in ids
        for c in p.cards.values():
            assert c["x"]>=0 and c["y"]>=0 and c["x"]+c["w"]<=W and c["y"]+c["h"]<=H
            th=len(lines(c["title"],c["w"]-88,16))*20
            used=20+th+len(lines(c["body"],c["w"]-88,14))*19
            if used>c["h"]-8:report["warnings"].append(f"{p.key}/{c['id']}: text needs {used+8}px, card height {c['h']}")
        report["pages"].append(dict(name=p.name,cells=len(cells),services=len(p.cards),edges=len(p.edges)))
    assert not report["warnings"],json.dumps(report["warnings"],ensure_ascii=False)
    (OUT/"validation.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    return report


if __name__=="__main__":
    OUT.mkdir(parents=True,exist_ok=True)
    overview();network();runtime();operations()
    file=export_drawio();report=validate(file)
    images=[render(page) for page in PAGES]
    montage=Image.new("RGB",(1300,830),"#e5eaf0")
    for n,im in enumerate(images):montage.paste(im.resize((650,415)),((n%2)*650,(n//2)*415))
    montage.save(OUT/"overview-preview.png")
    print(json.dumps(report,ensure_ascii=False,indent=2))
