(() => {
  let host,view,loading=false,sequence=0;
  async function sync(){
    if(document.body.dataset.workspaceRoute!=='admin/system-config'||window.businessSession?.user?.role!=='Admin')return;
    const root=document.querySelector('[data-page="admin"]');if(!root)return;
    if(!host){
      host=document.createElement('section');host.id='system-config';host.dataset.adminPanel='system-config';
      const status=document.createElement('p');status.setAttribute('role','status');
      async function act(kind,action,input){
        if(loading)return;loading=true;view.setBusy(true);view.setError('');const version=++sequence;
        try{await api('/api/admin/system-config/'+encodeURIComponent(kind)+'/'+action,'POST',input);
          if(version!==sequence)return;status.textContent={draft:'Bản nháp đã lưu, chưa áp dụng.',validate:'Server đã xác nhận các giá trị hợp lệ.',publish:'Đã xuất bản. Áp dụng ở lần mở / xử lý tiếp theo.',rollback:'Đã xuất bản phiên bản hoàn tác.'}[action];
          if(action!=='validate'){const model=await api('/api/admin/system-config');if(version===sequence)view.update({...model,selectedKind:kind});}
        }catch(e){if(version===sequence)view.setError(e.message);}finally{loading=false;view.setBusy(false);}
      }
      view=SystemConfigView.create({onDraft:(k,p)=>act(k,'draft',p),onValidate:(k,p)=>act(k,'validate',{expectedRevision:0,...p}),onPublish:(k,p)=>act(k,'publish',p),onRollback:(k,p)=>act(k,'rollback',p),onReload:()=>load()});
      host.append(status,view.element);root.append(host);
    }
    if(!loading)await load();
  }
  async function load(){loading=true;view.setBusy(true);view.setError('');try{view.update(await api('/api/admin/system-config'));}catch(e){view.setError(e.message);}finally{loading=false;view.setBusy(false);}}
  window.addEventListener('brandtracker:page',sync);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync,{once:true});else sync();
})();
