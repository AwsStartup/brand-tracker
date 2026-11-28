// Source for both the editable Figma frames and the offline HTML preview.
const colors = {header:'#130061',nav:'#F5F6FA',paper:'#FFFFFF',ink:'#071437',sub:'#526078',line:'#DFE3EC',primary:'#005C91',sky:'#009EF7',mint:'#50CD89',pink:'#F1416C',gold:'#FFC700',violet:'#7239EA',pale:'#EAF6FE',green:'#087047',amber:'#865800'};
const nightColors = {header:'#130061',nav:'#151521',paper:'#1E1E2D',ink:'#F5F5FA',sub:'#BAC3D6',line:'#343449',primary:'#2375A5',sky:'#53BEFA',mint:'#50CD89',pink:'#FA7495',gold:'#FFC700',violet:'#A687FA',pale:'#163047',green:'#76DBA9',amber:'#FFD76A'};
function darkStyle(view){
  const map=Object.fromEntries(Object.keys(colors).map(k=>[colors[k],nightColors[k]]));
  // Header and primary buttons need white inverse text in either theme.
  return Object.assign({},view,{items:view.items.map(d=>{
    const n=Object.assign({},d);
    if(n.fill)n.fill=map[n.fill]||n.fill;
    if(n.stroke)n.stroke=map[n.stroke]||n.stroke;
    if(n.color)n.color=n.color===colors.paper?'#FFFFFF':n.color===colors.primary?'#78CCFF':map[n.color]||n.color;
    return n;
  })});
}
const screens = {
  basic:['Tổng quan','Việc cần chú ý','Mở hồ sơ vấn đề','cases'], advanced:['Phân tích','Tổng quan dữ liệu','Xem phản hồi','feedback'],
  brands:['Thương hiệu','Thương hiệu của tôi','Thêm thương hiệu','newbrand'], newbrand:['Thương hiệu','Tạo thương hiệu','Lưu thương hiệu','first'],
  first:['Thu thập','Thêm nguồn đầu tiên','Kiểm tra nguồn','collect'], collect:['Thu thập','Lượt thu thập','Thêm nguồn','first'],
  partial:['Thu thập','Một phần dữ liệu đã lưu','Xem lượt chạy','collect'], feedback:['Phản hồi','Phản hồi đã lưu','Mở hội thoại','thread'],
  thread:['Phản hồi','Ngữ cảnh phản hồi','Mở hồ sơ liên quan','detail'], cases:['Vấn đề','Hồ sơ vấn đề','Xem hồ sơ','detail'],
  board:['Vấn đề','Bảng xử lý vấn đề','Xem danh sách','cases'], detail:['Vấn đề','Thời gian chờ nhận món','Thêm hành động','action'], action:['Vấn đề','Thêm hành động','Lưu hành động','saved'],
  resolve:['Vấn đề','Ghi kết quả xử lý','Xác nhận kết quả','closed'], saved:['Vấn đề','Hành động đã được lưu','Ghi kết quả','resolve'],
  closed:['Vấn đề','Kết quả đã ghi nhận','Về danh sách','cases'], error:['Vấn đề','Hồ sơ đã được cập nhật','Xem lại hồ sơ','detail'],
  explore:['Phân tích','Phân tích vấn đề','Đối chiếu nguồn','thread'], graph:['Phân tích','Liên kết bằng chứng','Xem phản hồi','thread'],
  notices:['Thông báo','Thông báo của tôi','Xem hồ sơ','detail'], account:['Tài khoản','Cài đặt tài khoản','Xem gói dịch vụ','billing'],
  billing:['Tài khoản','Gói dịch vụ','Về tài khoản','account'], admin:['Quản trị','Vận hành hệ thống','Xem lượt chạy','collect'],
  empty:['Thương hiệu','Bắt đầu theo dõi','Tạo thương hiệu','newbrand'], loading:['Tổng quan','Đang tải tổng quan','Về tổng quan','basic']
};
const navigation = [['Tổng quan','basic'],['Thương hiệu','brands'],['Vấn đề','cases'],['Phản hồi','feedback'],['Thu thập','collect'],['Phân tích','explore'],['Thông báo','notices'],['Tài khoản','account']];
const examples = {
  cases:[['BT-018','Thời gian chờ nhận món','Đang xử lý'],['BT-017','Ly mang đi bị rò nước','Mới'],['BT-016','Điểm thưởng cập nhật chậm','Đang xử lý'],['BT-014','Nhạc lớn vào buổi trưa','Đang chờ']],
  feedback:[['YouTube','“Mình đợi gần 20 phút mới nhận món.”','27/11'],['Facebook','“Nắp ly mang đi bị hở.”','26/11'],['TikTok','“Chưa thấy điểm cộng trong ứng dụng.”','25/11']],
  collect:[['RUN-021','YouTube · 24 bình luận đã lưu','Hoàn tất'],['RUN-020','Facebook · 16 bình luận đã lưu','Một phần'],['RUN-019','TikTok · 8 bình luận đã lưu','Hoàn tất']],
  notices:[['Hôm nay','Hành động BT-018 sắp đến hạn','Chưa đọc'],['Hôm qua','Lượt thu thập RUN-020 lưu một phần','Chưa đọc'],['25/11','Đã ghi nhận kết quả BT-011','Đã đọc']],
  admin:[['Thu thập','RUN-020 · kiểm tra giới hạn nguồn','Một phần'],['Phân tích','Đang đợi lượt xử lý tiếp theo','Đang chờ'],['Hạ tầng','Kết nối dịch vụ','Sẵn sàng']]
};
function layout(key, mobile) {
  const [area,title,cta,dest]=screens[key], W=mobile?390:1440, H=mobile?940:920, c=colors, items=[];
  function rect(name,x,y,w,h,fill,r=0,stroke='',link='') {items.push({kind:'box',name,x,y,w,h,fill,r,stroke,link});}
  function tx(value,x,y,w,size=14,color=c.ink,weight=400,link='') {items.push({kind:'text',name:value,x,y,w,h:size*1.4,text:value,size,color,weight,link});}
  function linkBox(name,x,y,w,h,dst){rect(name,x,y,w,h,'',0,'',dst);}
  function button(label,x,y,w,dst){rect(label,x,y,w,42,c.primary,7);tx(label,x+12,y+12,w-20,13,c.paper,600);linkBox(label,x,y,w,42,dst);}
  function panel(label,x,y,w,h){rect(label,x,y,w,h,c.paper,12,c.line);tx(label,x+16,y+14,w-32,17,c.ink,650);}
  const contentX=mobile?16:288, width=mobile?358:1108, gap=mobile?10:16;
  rect('Canvas',0,0,W,H,c.nav);rect('Metronic · Header',0,0,W,mobile?60:75,c.header);
  rect('Logo',mobile?16:26,17,32,32,c.violet,8);tx('B',mobile?26:36,22,22,17,c.paper,700,'basic');
  tx('BrandTracker',mobile?57:68,21,165,20,c.paper,650,'basic');
  tx('Thông báo',mobile?280:1176,25,96,13,c.paper,600,'notices');
  if(!mobile)tx('Tài khoản',1303,25,100,13,c.paper,600,'account');
  const nav=key==='admin'?[['Quản trị','admin']].concat(navigation):navigation;
  if(!mobile){
    rect('Điều hướng',16,92,244,H-118,c.paper,20);
    rect('Hồ sơ minh họa',32,114,212,53,c.nav,9);rect('Monogram',42,124,32,32,c.header,8);
    tx('M',50,132,24,13,c.paper,700);tx('Mộc Coffee',85,123,140,14,c.ink,650);tx('Hồ sơ minh họa',85,145,141,11,c.sub);
    nav.forEach(([name,to],i)=>{const yy=194+i*48;if(name===area)rect(name,31,yy,213,40,c.pale,8);
      rect('Dấu '+name,47,yy+15,10,10,name===area?c.sky:c.line,3);tx(name,72,yy+10,155,14,name===area?c.primary:c.sub,600);linkBox(name,31,yy,213,40,to);});
    tx('Hồ sơ riêng tư',47,H-77,169,12,c.sub);
  }
  const base=mobile?82:107;
  tx(area+'  /  Mộc Coffee',contentX,base,width,12,c.sub,600);
  tx(title,contentX,base+26,width-(mobile?0:252),mobile?24:32,c.ink,700);
  const modeY=base+(mobile?69:80);
  const isAdvanced=['advanced','collect','partial','explore','graph','admin'].includes(key);
  if(key==='basic'||key==='advanced') ['Cơ bản','Nâng cao'].forEach((label,i)=>{const x=contentX+i*94;rect(label,x,modeY,89,36,i===Number(isAdvanced)?c.header:c.paper,7,c.line);tx(label,x+12,modeY+9,71,13,i===Number(isAdvanced)?c.paper:c.sub,600);linkBox(label,x,modeY,89,mobile?44:36,i?'advanced':'basic');});
  else if(key==='cases'||key==='board') button(key==='cases'?'Chế độ bảng':'Chế độ danh sách',contentX,modeY,159,key==='cases'?'board':'cases');
  else tx('Mộc Coffee  ·  Dữ liệu minh họa',contentX,modeY+8,width,13,c.sub);
  if(!mobile)button(cta,contentX+width-198,base+19,198,dest);
  const start=modeY+55;
  function stats(values,y) {
    const w=(width-gap*(values.length-1))/values.length;
    values.forEach(([n,v,col],i)=>{const x=contentX+i*(w+gap), begin=items.length;rect(n,x,y,w,94,c.paper,12,c.line);rect('Dấu chỉ số',x+12,y+14,20,5,col,2);
      tx(n,x+12,y+25,w-18,mobile?11:14,c.sub,600);tx(v,x+12,y+49,w-18,26,c.ink,700);
      for(const d of items.slice(begin))d.component='KPI / '+(mobile?'Mobile':'Desktop')+' / '+n;});
  }
  function list(label,data,y,target){
    const row=mobile?73:60;panel(label,contentX,y,width,64+data.length*row);
    data.forEach(([id,name,status],i)=>{const yy=y+53+i*row;
      rect('Séparateur',contentX+16,yy,width-32,1,c.line);
      tx(id,contentX+17,yy+10,mobile?90:116,12,c.primary,600);
      tx(name,contentX+(mobile?17:150),yy+(mobile?32:10),mobile?width-38:width-345,mobile?13:15,c.ink,600);
      tx(status,contentX+width-(mobile?109:150),yy+10,mobile?97:125,12,c.sub,600);
      linkBox(id,contentX+5,yy,width-10,row,target);});
  }
  function note(label,body,y,target){panel(label,contentX,y,width,109);tx(body,contentX+16,y+52,width-32,mobile?12:15,c.sub);if(target)linkBox(label,contentX,y,width,109,target);}
  function field(label,value,y){tx(label,contentX+16,y,width-32,13,c.sub,600);rect(label,contentX+16,y+25,width-32,43,c.nav,7,c.line);tx(value,contentX+28,y+37,width-55,14,c.ink);}
  function chart(y){
    const w=mobile?width:width*0.59;panel('Phản hồi theo ngày',contentX,y,w,215);
    tx('21–27/11 · bình luận đã lưu',contentX+16,y+42,w-32,12,c.sub);
    const vals=[4,5,9,7,6,10,7], dx=(w-52)/7;
    vals.forEach((v,i)=>{const x=contentX+25+i*dx,h=v*8;rect('Ngày '+(21+i),x,y+169-h,dx*0.45,h,i===5?c.violet:c.sky,4);tx(''+v,x,y+148-h,30,11,c.ink,600);tx(''+(21+i),x,y+179,32,11,c.sub);});
    const x=mobile?contentX:contentX+w+gap, sy=mobile?y+227:y, sw=mobile?width:width-w-gap;
    panel('Nguồn phản hồi',x,sy,sw,190);
    [['YouTube',24,c.sky],['Facebook',16,c.violet],['TikTok',8,c.mint]].forEach(([name,n,col],i)=>{const yy=sy+51+i*43;tx(name,x+16,yy,108,12,c.sub);tx(n+' / 48',x+sw-69,yy,60,12,c.ink,600);rect('Tỷ trọng',x+16,yy+21,sw-32,5,c.nav,2);rect(name,x+16,yy+21,(sw-32)*n/48,5,col,2);});
  }
  const y=start;
  if(key==='basic'){stats([['Đang mở','7',c.sky],['Đang xử lý','3',c.violet],['Đã giải quyết','1',c.mint]],y);list('Việc cần chú ý',examples.cases,y+111,'detail');}
  else if(key==='advanced'){stats([['Đã lưu','48',c.sky],['Nguồn','3',c.violet],['Hồ sơ','8',c.mint]],y);chart(y+110);if(!mobile)list('Lượt thu thập trong kỳ',examples.collect,y+345,'collect');}
  else if(key==='board'){
    ['Mới','Đang xử lý','Đang chờ','Đã giải quyết'].forEach((stage,i)=>{
      const w=mobile?width:(width-3*gap)/4, x=mobile?contentX:contentX+i*(w+gap), top=mobile?y+i*115:y;
      const row=[examples.cases[1],examples.cases[0],examples.cases[3],['BT-011','Sai giờ mở cửa','Đã giải quyết']][i];
      panel(stage,x,top,w,mobile?101:205);rect('Màu trạng thái',x+16,top+50,21,5,[c.sky,c.violet,c.gold,c.mint][i],2);
      tx(row[0],x+45,top+45,w-61,12,c.primary,600);tx(row[1],x+16,top+68,w-28,13,c.ink,600);linkBox(row[0],x,top,w,mobile?101:205,i===3?'closed':'detail');
    });
  } else if(['cases','feedback','collect','notices','admin'].includes(key)){list(title,examples[key],y,dest===key?'detail':dest==='first'?'partial':dest);if(key==='cases')note('Hạn gần nhất','28/11 · BT-018 · Kiểm tra quy trình nhận món',y+(mobile?375:322),'detail');}
  else if(['newbrand','first','action','resolve'].includes(key)){
    const fields={newbrand:[['Tên thương hiệu','Mộc Coffee'],['Lĩnh vực','Cà phê & bán lẻ']],first:[['Loại nguồn','Bài đăng công khai'],['Liên kết','Dán liên kết nguồn']],action:[['Hành động','Đo thời gian chờ tại quầy'],['Hạn thực hiện','28/11/2026']],resolve:[['Kết quả','Đã thử bàn giao món theo số thứ tự'],['Căn cứ','Ghi nhận từ lần theo dõi tiếp theo']]}[key];
    panel(title,contentX,y,width,283);fields.forEach(([l,v],i)=>field(l,v,y+53+i*83));button(cta,contentX+16,y+224,180,dest);
  } else if(key==='detail'||key==='thread'||key==='explore'||key==='graph'){
    const chain={detail:[['Hồ sơ BT-018','Đang xử lý · Vận hành · hạn 28/11','action'],['Căn cứ gốc','“Mình đợi gần 20 phút mới nhận món.”','thread'],['Hành động tiếp theo','Đo thời gian chờ tại quầy','action']],thread:[['YouTube · 27/11','“Mình đợi gần 20 phút mới nhận món.”','feedback'],['Ngữ cảnh','Bình luận trong cuộc thảo luận về giờ cao điểm.','feedback'],['Hồ sơ liên quan','BT-018 · Thời gian chờ nhận món','detail']],explore:[['Vấn đề nổi bật','Thời gian chờ nhận món · 3 nguồn minh họa','detail'],['Diễn giải AI','Có dấu hiệu chậm bàn giao vào giờ cao điểm.','graph'],['Đối chiếu nguyên văn','Mở phản hồi và hội thoại liên quan','thread']],graph:[['BT-018 · Vấn đề','Thời gian chờ nhận món','detail'],['Quan hệ · được dẫn chiếu bởi','Phản hồi YouTube ngày 27/11','thread'],['Quan hệ · có hành động','Đo thời gian chờ tại quầy','action']]}[key];chain.forEach(([l,v,to],i)=>note(l,v,y+123*i,to));
  } else if(key==='brands'){note('Mộc Coffee','Cà phê & bán lẻ · 8 hồ sơ vấn đề',y,'basic');note('Nguồn theo dõi','YouTube, Facebook, TikTok · 48 phản hồi minh họa',y+122,'collect');}
  else if(key==='account'||key==='billing'){note(key==='account'?'Hồ sơ cá nhân':'Gói hiện tại',key==='account'?'Tùy chọn hiển thị và thông báo theo tài khoản.':'Kiểm tra quyền và hạn mức của tài khoản.',y,dest);note(key==='account'?'Tùy chọn thông báo':'Lịch sử sử dụng',key==='account'?'Email · cài đặt theo tài khoản':'Mở phần tài khoản để xem chi tiết.',y+122,dest);}
  else if(key==='loading'){panel('Đang tải',contentX,y,width,228);[0,1,2].forEach(i=>rect('Skeleton',contentX+16,y+57+i*48,width*(0.63+i*0.08),16,c.nav,5));}
  else {const messages={partial:['Đã lưu 16 phản hồi','Nguồn giới hạn truy cập. Có thể xem phần đã lưu.'],saved:['Đã lưu hành động','BT-018 · Đo thời gian chờ tại quầy'],closed:['Đã giải quyết','BT-018 · Kết quả đã được ghi vào lịch sử.'],error:['Xung đột phiên bản','Bản nháp còn nguyên. Mở lại hồ sơ để đối chiếu.'],empty:['Chưa có thương hiệu','Tạo thương hiệu, sau đó thêm liên kết công khai.']};note(messages[key][0],messages[key][1],y,dest);button(cta,contentX,y+125,180,dest);}
  if(mobile){rect('Thanh tác vụ',0,H-100,W,100,c.paper,0,c.line);button(cta,16,H-91,width,dest);[['Tổng quan','basic'],['Vấn đề','cases'],['Phản hồi','feedback'],['Tài khoản','account']].forEach(([l,to],i)=>{tx(l,17+i*94,H-36,84,12,c.primary,600);linkBox(l,i*96,H-47,94,44,to);});}
  return {key,title,width:W,height:H,items};
}
