// The packager supplies screens.js and the private widget image catalog before this file.
async function createMetronicFile() {
  await figma.loadAllPagesAsync();
  if (figma.root.children.length !== 1 || figma.currentPage.children.length) {
    throw Error('Hãy chạy trong một file Design mới, trống. File này đã có nội dung.');
  }
  const weights = {400:'Regular',600:'Semi Bold',650:'Semi Bold',700:'Bold'};
  for (const style of new Set(Object.values(weights))) await figma.loadFontAsync({family:'Inter',style});
  const rgb = hex => ({r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255});
  const coll=figma.variables.createVariableCollection('Metronic Demo 10 · BrandTracker');
  const bindings=new Map();
  for(const [name,hex] of Object.entries(colors)) {
    const variable=figma.variables.createVariable('Color/'+name,coll,'COLOR');
    variable.setValueForMode(coll.defaultModeId,rgb(hex)); bindings.set(hex,variable);
  }
  for(const [name,value] of Object.entries({'Radius/Card':12,'Radius/Control':7,'Space/Row':12,'Space/Panel':24,'Motion/PressMs':120,'Motion/TabMs':160,'Motion/DrawerMs':200})){
    const token=figma.variables.createVariable(name,coll,'FLOAT');token.setValueForMode(coll.defaultModeId,value);
  }
  function paints(color) {
    if(!color)return [];
    const paint={type:'SOLID',color:rgb(color)};
    return [bindings.has(color)?figma.variables.setBoundVariableForPaint(paint,'color',bindings.get(color)):paint];
  }
  function frame(page,name,x,y,w,h,component=false) {
    const n=component?figma.createComponent():figma.createFrame();page.appendChild(n);n.name=name;n.resize(w,h);n.x=x;n.y=y;n.fills=paints(colors.paper);n.clipsContent=true;return n;
  }
  function label(parent,value,x,y,w,size,color,weight) {
    const t=figma.createText();parent.appendChild(t);t.fontName={family:'Inter',style:weights[weight]||'Regular'};t.fontSize=size;
    t.characters=value;t.name=value.slice(0,90);t.resize(w,Math.ceil(size*1.4));t.textAutoResize='HEIGHT';t.x=x;t.y=y;t.fills=paints(color);return t;
  }
  function shape(parent,d) {
    if(d.kind==='text')return label(parent,d.text,d.x,d.y,d.w,d.size,d.color,d.weight);
    const box=figma.createRectangle();parent.appendChild(box);box.name=d.name;box.resize(d.w,d.h);box.x=d.x;box.y=d.y;
    box.cornerRadius=d.r||0;box.fills=paints(d.fill);if(d.stroke)box.strokes=paints(d.stroke);
    if(d.link&&!d.fill)box.fills=[{type:'SOLID',color:rgb('#FFFFFF'),opacity:0.001}];return box;
  }
  const rules=figma.currentPage;rules.name='01 · Quy chuẩn';
  const guide=frame(rules,'Quy chuẩn Metronic Demo 10',0,0,1040,1200);
  label(guide,'BrandTracker',36,36,850,16,colors.primary,600);
  label(guide,'Quy chuẩn giao diện',36,73,900,38,colors.ink,700);
  const guideRows=[
    ['Quy trình','Thương hiệu → phản hồi → vấn đề → hành động và căn cứ → kết quả. Hồ sơ CRM thuộc người dùng đã đăng nhập.'],
    ['Lưới và bố cục','Dashboard rộng 12 cột. Desktop có aside; mobile một cột. Inter, thẻ bo 12 px, nút bo 6–8 px; vùng chạm 44 px.'],
    ['Cơ bản và nâng cao','Cơ bản ưu tiên hạn gần nhất. Nâng cao giải thích số đã lưu, kỳ quan sát, nguồn và dữ liệu một phần.'],
    ['Thông báo','Toast xuất hiện sau khi lưu thành công. Giữ lỗi gần trường cần sửa. Drawer có thời điểm, nguồn và đường quay lại hồ sơ.'],
    ['Chuyển động','Hover 120 ms, chuyển tab 160 ms, drawer 200 ms. Reduced motion dùng trạng thái tĩnh.'],
    ['Dữ liệu và quyền','Mỗi số có đơn vị, kỳ và mẫu số. Phân biệt 0, rỗng, lỗi và partial. Map hoặc media cần metadata và quyền truy cập.'],
    ['Kiểm định','Kiểm tra 390, 768 và 1440 px; điều hướng bằng bàn phím; đổi giao diện sáng/tối. Số liệu Mộc Coffee là minh họa.']
  ];
  guideRows.forEach(([a,b],i)=>{const y=155+i*92;label(guide,a,36,y,222,17,colors.ink,600);label(guide,b,285,y,710,16,colors.sub,400);});
  Object.entries(colors).forEach(([name,hex],i)=>{const x=36+(i%6)*165,y=840+Math.floor(i/6)*94;shape(guide,{kind:'box',name,x,y,w:135,h:27,r:6,fill:hex});label(guide,name+' '+hex,x,y+35,155,11,colors.sub,600);});
  const app=figma.createPage();app.name='02 · Màn hình';
  const widgets=figma.createPage();widgets.name='03 · Thư viện widget';
  const dark=darkStyle(layout('advanced',false)), darkRef=frame(rules,'Đối chiếu · Nâng cao · Dark',1100,0,dark.width,dark.height);
  for(const d of dark.items)if(!(d.link&&d.kind==='box'&&!d.fill))shape(darkRef,d);
  const views={},links=[],masters=new Map();
  for(const [i,key] of Object.keys(screens).entries())for(const mobile of [false,true]){
    const view=layout(key,mobile), suffix=mobile?'mobile':'desktop', row=Math.floor(i/3),col=i%3;
    const root=frame(app,suffix+' / '+view.title,col*1960+(mobile?1470:0),row*1010,view.width,view.height);
    views[key+'-'+suffix]=root;
    const placed=new Set();
    for(const d of view.items){
      if(d.component){
        if(placed.has(d.component))continue;
        let master=masters.get(d.component);
        if(!master){
          master=frame(widgets,d.component,(masters.size%4)*420,-860+Math.floor(masters.size/4)*160,d.w,d.h,true);
          master.fills=[];master.cornerRadius=d.r;
          for(const part of view.items.filter(p=>p.component===d.component))shape(master,Object.assign({},part,{x:part.x-d.x,y:part.y-d.y}));
          masters.set(d.component,master);
        }
        const ins=master.createInstance();root.appendChild(ins);ins.x=d.x;ins.y=d.y;placed.add(d.component);continue;
      }
      const n=shape(root,d);if(d.link)links.push({n,to:d.link+'-'+suffix});
    }
  }
  for(const {n,to} of links) {
    await n.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions:[{type:'NODE',destinationId:views[to].id,navigation:'NAVIGATE',transition:null,preserveScrollPosition:false}]}]);
  }
  app.flowStartingPoints=['basic-desktop','basic-mobile','advanced-desktop','admin-desktop'].map(k=>({nodeId:views[k].id,name:views[k].name}));
  let index=0;
  for(const w of widgetBook){
    const root=frame(widgets,w.key+' / '+w.label,(index%8)*345,Math.floor(index/8)*410,323,386,true);
    root.cornerRadius=12;root.strokes=paints(colors.line);root.description=w.target+' · '+w.file+':'+w.line;
    label(root,w.key+'  /  '+w.label,14,13,298,14,colors.ink,600);
    const image=figma.createImage(figma.base64Decode(w.image));const pic=figma.createRectangle();root.appendChild(pic);
    pic.name='Aperçu · '+w.title;pic.x=14;pic.y=43;pic.resize(295,268);
    pic.fills=[{type:'IMAGE',imageHash:image.hash,scaleMode:'FIT'}];
    label(root,w.target,14,319,297,13,colors.primary,600);
    label(root,w.file+' · '+w.line,14,347,297,11,colors.sub,400);index++;
  }
  await figma.setCurrentPageAsync(rules);figma.viewport.scrollAndZoomIntoView([guide]);
  figma.closePlugin(Object.keys(views).length+' màn hình · '+widgetBook.length+' mẫu widget · '+links.length+' liên kết');
}
createMetronicFile().catch(error=>figma.closePlugin(String(error.message||error)));
