/* Authenticated integration bridge — Metronic v9.5.0 Tailwind Demo 10 Shell & Component Showcase. */
(() => {
  const version='20261128-metronic95-feature-tier1';
  const descriptions={overview:'Điều hành tổng thể doanh thu, khách hàng, chất lượng AI và tiến độ thu thập dữ liệu.',customers:'Quản lý tài khoản, phân quyền truy cập và cấp mã khôi phục đã xác minh.',plans:'Thiết lập gói dịch vụ, ghế Business, chiến dịch ưu đãi và cổng thanh toán VietQR / VNPay.',orders:'Theo dõi vòng đời đơn hàng, thời hạn gói và quyền truy cập đã cấp.',payments:'Kiểm tra chứng từ chuyển khoản trước khi đối soát và kích hoạt quyền.',audit:'Truy vết lịch sử thao tác quản trị, cấu hình và đối soát bảo mật.',operations:'Mô phỏng chi phí biên và cấu trúc định giá gói dịch vụ.','system-config':'Quản trị thông số hệ thống, chính sách thương mại, mô hình AI và nội dung giao diện (CMS).',collection:'Điều hành cổng API Free Trial, kho phiên Cookie/Playwright, nhập URL/lô, sức khỏe nguồn, lịch quét nền và khôi phục dữ liệu.',measurement:'Theo dõi chất lượng câu trả lời, độ phủ mẫu và chi phí vận hành AI.','ai-calls':'Giám sát từng lượt gọi LLM/Embedding, độ trễ và lượng token tiêu thụ.',email:'Theo dõi hàng đợi gửi email thông báo và trạng thái SMTP.',widgets:'Danh mục thành phần chuẩn Metronic v9.5.0 Tailwind Demo 10 dành riêng cho cổng Quản trị.'};
  const modules={'business-operations':'operations','research-measurement':'measurement','provider-calls':'ai-calls','admin-email-outbox':'email','system-config':'system-config'};
  let root=null,handle=null,mount=null,stash=null,bundle=null,actor=null,epoch=0,signature='',busy=false,error='',message='',refreshing=null,queued=false,lastPage=null;
  const permitted=()=>window.businessSession?.user?.role==='Admin';
  const selected=()=>BrandTrackerRoutes.resolve(document.body.dataset.workspaceRoute);
  const visible=()=>permitted()&&root&&!root.hidden&&selected().page==='admin';
  function navigate(page){if(!Object.hasOwn(descriptions,page)||!permitted())return false;showPage(page==='overview'?'admin':'admin/'+page);return true;}

  function collect(){
    if(!handle)return;
    const activeAdminPage=selected().adminPage;
    for(const node of [...root.children,...stash.children]){
      if(node===mount||node===stash||!(node instanceof HTMLElement))continue;
      let page=node.dataset.adminPanel||modules[node.id];
      if(node.matches('#bt-v95-overview-hero,#studio-analytics,#admin-readiness,#business-kpis,.analytics-management-heading'))page='overview';
      const slot=page?root.querySelector('[data-admin-slot="'+page+'"]'):null;
      if(slot&&node.parentElement!==slot){slot.append(node);if(node.matches('details')&&page===activeAdminPage)node.open=true;}
      else if(!slot&&node.parentElement!==stash)stash.append(node);
    }
    const sourcesSection=document.querySelector('[data-page="sources"]');
    const collectionSlot=root.querySelector('[data-admin-slot="collection"]');
    if(sourcesSection&&collectionSlot){
      if(sourcesSection.parentElement!==collectionSlot)collectionSlot.append(sourcesSection);
      const hideSources=activeAdminPage!=='collection';
      if(sourcesSection.hidden!==hideSources)sourcesSection.hidden=hideSources;
    }
    for(const node of root.querySelectorAll('[data-admin-panel]')){const hide=node.dataset.adminPanel!==activeAdminPage;if(node.hidden!==hide)node.hidden=hide;}
    for(const slot of root.querySelectorAll('[data-admin-slot]')){
      const isCurrent=slot.dataset.adminSlot===activeAdminPage;
      for(const child of slot.children){
        if(isCurrent){
          if(child.matches('details')&&!child.open)child.open=true;
          child.dispatchEvent(new CustomEvent('bt:admin-panel-activate'));
          child.dispatchEvent(new CustomEvent('bt:admin-activate'));
        }else{
          child.dispatchEvent(new CustomEvent('bt:admin-panel-deactivate'));
          child.dispatchEvent(new CustomEvent('bt:admin-deactivate'));
        }
      }
    }
    for(const node of root.querySelectorAll('[data-admin-tab]'))node.setAttribute('aria-pressed',String(node.dataset.adminTab===activeAdminPage));
  }
  function ensureKeeniconsV95(){
    if(document.querySelector('link[data-v95-keenicons]'))return;
    const ki=document.createElement('link');
    ki.rel='stylesheet';
    ki.href='/admin-v95/keenicons/keenicons-scoped.css?v='+version;
    ki.dataset.v95Keenicons='';
    ki.onload=()=>{document.documentElement.dataset.v95Icons='ready';};
    document.head.append(ki);
  }
  function loadBundle(){
    ensureKeeniconsV95();
    if(window.BrandTrackerAdminUi)return Promise.resolve();if(bundle)return bundle;
    bundle=new Promise((resolve,reject)=>{
      const css=document.createElement('link');css.rel='stylesheet';css.href='/admin/admin.css?v='+version;css.dataset.adminIsland='';
      const script=document.createElement('script');script.src='/admin/admin.js?v='+version;script.dataset.adminIsland='';
      let styleReady=false,scriptReady=false;const done=()=>{if(styleReady&&scriptReady&&window.BrandTrackerAdminUi)resolve();};
      const fail=()=>{css.remove();script.remove();bundle=null;reject(Error('Chưa tải được giao diện quản trị. Hãy mở lại trang để thử lại.'));};
      css.onload=()=>{styleReady=true;done();};script.onload=()=>{scriptReady=true;done();};css.onerror=script.onerror=fail;document.head.append(css,script);
    });return bundle;
  }
  async function refresh(){
    if(!visible())return;if(refreshing)return refreshing;
    const owner=actor,ticket=epoch,page=selected().adminPage;busy=true;error='';paint();
    refreshing=(async()=>{try{await loadAdmin();}catch(e){if(ticket===epoch&&owner===actor&&visible()&&selected().adminPage===page){error=e.message;throw e;}}finally{if(ticket===epoch&&owner===actor){busy=false;refreshing=null;paint();}}})();
    return refreshing;
  }
  function props(){const route=selected();return {page:route.adminPage,title:route.title,description:descriptions[route.adminPage],userName:window.businessSession?.user?.name||'Quản trị viên',theme:document.documentElement.dataset.theme==='dark'?'dark':'light',busy,message,error,onNavigate:navigate,onWorkspace:()=>showPage('brands'),onAccount:()=>showPage('account'),onTheme:()=>document.getElementById('theme-toggle').click(),onRefresh:refresh,onSlotsReady:()=>{collect();root.dataset.adminReady='true';}};}
  function paint(){if(!handle||!visible())return;const next=props(),key=JSON.stringify([actor,next.page,next.title,next.userName,next.theme,busy,message,error]);if(key!==signature){signature=key;handle.update(next);}collect();}
  function leave(){document.body.classList.remove('bt-admin-active');}
  function release(){
    if(handle){
      const sourcesSection=root.querySelector('[data-page="sources"]');
      if(sourcesSection&&root.parentElement){sourcesSection.hidden=true;root.parentElement.append(sourcesSection);}
      for(const slot of root.querySelectorAll('[data-admin-slot]'))root.append(...slot.childNodes);
      handle.dispose();handle=null;mount.remove();stash.replaceWith(...stash.childNodes);mount=stash=null;
    }
    signature='';busy=false;message=error='';refreshing=null;leave();
  }
  async function sync(){
    root=document.querySelector('[data-page="admin"]');if(!root)return;
    const owner=window.businessSession?.user?.id||null;
    if(actor!==owner||handle&&!permitted()){epoch++;if(handle){release();window.BrandTrackerAdminUi?.disposeRecords();for(const id of ['admin-users','admin-orders','admin-payments','admin-audit'])document.getElementById(id)?.replaceChildren();root.querySelectorAll('.business-secret').forEach(n=>n.remove());}actor=owner;}
    if(!visible()){leave();return;}
    if(lastPage!==selected().adminPage){lastPage=selected().adminPage;message=error='';}
    const ticket=epoch,captured=actor;
    try{await loadBundle();}catch(e){if(visible()&&captured===actor){error=e.message;document.getElementById('message').textContent=error;}return;}
    if(ticket!==epoch||captured!==actor||!visible())return;
    document.body.classList.add('bt-admin-active');root.classList.add('bt-admin-workspace');
    if(!handle){
      stash=document.createElement('div');stash.hidden=true;stash.inert=true;stash.dataset.adminStash='';stash.append(...root.childNodes);
      mount=document.createElement('div');mount.className='bt-admin-react';root.append(stash,mount);
      handle=window.BrandTrackerAdminUi.createShell(mount,props());window.BrandTrackerAdmin=Object.freeze({navigate});collect();root.dataset.adminReady='true';
      refresh().catch(()=>{});
    }
    paint();
  }
  function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;sync().catch(e=>{if(visible()){error=e.message;paint();}});});}
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  new MutationObserver(()=>{const dark=document.documentElement.dataset.theme==='dark';const shellEl=root?.querySelector('.bt-admin-shell');if(shellEl){shellEl.classList.toggle('dark',dark);shellEl.dataset.theme=dark?'dark':'light';}paint();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  const notice=document.getElementById('message');if(notice)new MutationObserver(()=>{if(visible()){message=notice.textContent.trim();paint();}}).observe(notice,{childList:true,subtree:true,characterData:true});
  window.addEventListener('brandtracker:page',schedule);schedule();
})();
