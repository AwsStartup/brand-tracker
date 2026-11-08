(function(global){
  'use strict';

  function formatUtcVi(val){
    if(val===null||val===undefined||val==='') return 'Chưa ghi nhận';
    var d=null;
    if(typeof val==='string'){
      var s=val.trim();
      if(!s) return 'Chưa ghi nhận';
      var t=Date.parse(s);
      if(isNaN(t)) return 'Chưa ghi nhận';
      d=new Date(t);
    }else if(typeof val==='number'){
      if(!Number.isFinite(val)||val<=0) return 'Chưa ghi nhận';
      d=new Date(val);
    }else if(val instanceof Date){
      d=val;
    }else{
      return 'Chưa ghi nhận';
    }
    if(!d||isNaN(d.getTime())) return 'Chưa ghi nhận';
    try{
      return new Intl.DateTimeFormat('vi-VN',{
        year:'numeric',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
      }).format(d);
    }catch(_){return 'Chưa ghi nhận';}
  }

  function createSvg(w,h,vb,items){
    var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width',String(w));
    svg.setAttribute('height',String(h));
    svg.setAttribute('viewBox',vb);
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('fill','none');
    for(var i=0;i<items.length;i++){
      var it=items[i];
      var el=document.createElementNS('http://www.w3.org/2000/svg',it.t||'path');
      if(it.a){
        for(var k in it.a){
          if(Object.prototype.hasOwnProperty.call(it.a,k)) el.setAttribute(k,it.a[k]);
        }
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function iconRefresh(){
    return createSvg(14,14,'0 0 24 24',[
      {t:'path',a:{d:'M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}},
      {t:'path',a:{d:'M3 3v5h5',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}},
      {t:'path',a:{d:'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}},
      {t:'path',a:{d:'M16 16h5v5',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}}
    ]);
  }
  function iconReady(){
    return createSvg(14,14,'0 0 16 16',[
      {t:'circle',a:{cx:'8',cy:'8',r:'7',stroke:'currentColor','stroke-width':'1.5'}},
      {t:'path',a:{d:'M4.5 8.2l2.3 2.3 4.7-4.7',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round'}}
    ]);
  }
  function iconCooling(){
    return createSvg(14,14,'0 0 16 16',[
      {t:'circle',a:{cx:'8',cy:'8',r:'7',stroke:'currentColor','stroke-width':'1.5'}},
      {t:'rect',a:{x:'5.5',y:'5',width:'1.8',height:'6',rx:'0.8',fill:'currentColor'}},
      {t:'rect',a:{x:'8.7',y:'5',width:'1.8',height:'6',rx:'0.8',fill:'currentColor'}}
    ]);
  }
  function iconBusy(){
    return createSvg(14,14,'0 0 16 16',[
      {t:'circle',a:{cx:'8',cy:'8',r:'7',stroke:'currentColor','stroke-width':'1.5'}},
      {t:'path',a:{d:'M8 4.5V8l2.5 1.5',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round'}}
    ]);
  }
  function iconUnobserved(){
    return createSvg(14,14,'0 0 16 16',[
      {t:'circle',a:{cx:'8',cy:'8',r:'7',stroke:'currentColor','stroke-width':'1.5','stroke-dasharray':'2 2'}},
      {t:'line',a:{x1:'5',y1:'8',x2:'11',y2:'8',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round'}}
    ]);
  }
  function iconInfo(){
    return createSvg(14,14,'0 0 16 16',[
      {t:'circle',a:{cx:'8',cy:'8',r:'7',stroke:'currentColor','stroke-width':'1.5'}},
      {t:'circle',a:{cx:'8',cy:'5.2',r:'0.9',fill:'currentColor'}},
      {t:'line',a:{x1:'8',y1:'7.5',x2:'8',y2:'11.5',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round'}}
    ]);
  }

  function getStatusConfig(state){
    var s=(typeof state==='string')?state.trim():'';
    if(s==='Ready'){
      return {key:'ready',label:'Sẵn sàng theo bộ điều phối',cls:'bt-source-health__badge--ready',icon:iconReady};
    }
    if(s==='CoolingDown'){
      return {key:'cooling',label:'Tạm nghỉ',cls:'bt-source-health__badge--cooling',icon:iconCooling};
    }
    if(s==='Busy'){
      return {key:'busy',label:'Đang có tác vụ',cls:'bt-source-health__badge--busy',icon:iconBusy};
    }
    return {key:'unobserved',label:'Chưa ghi nhận',cls:'bt-source-health__badge--unobserved',icon:iconUnobserved};
  }

  function computeMetricTotal(rows,field){
    if(!Array.isArray(rows)||rows.length===0) return null;
    var sum=0,hasValid=false;
    for(var i=0;i<rows.length;i++){
      var r=rows[i];
      if(r&&Number.isSafeInteger(r[field])&&r[field]>=0){
        sum+=r[field];
        hasValid=true;
      }else{return null;}
    }
    return hasValid?sum:null;
  }

  function createSourceHealthView(options){
    var opts=options||{};
    var onRefresh=opts.onRefresh;
    var isDisposed=false,isBusyState=false,wasFocusedBeforeBusy=false;

    var root=document.createElement('div');
    root.className='bt-source-health';
    root.setAttribute('role','region');
    root.setAttribute('aria-label','Bảng điều phối nguồn thu thập');

    var header=document.createElement('header');
    header.className='bt-source-health__header';

    var titleGroup=document.createElement('div');
    titleGroup.className='bt-source-health__title-group';

    var h2=document.createElement('h2');
    h2.className='bt-source-health__title';
    h2.textContent='Điều phối nguồn thu thập';
    titleGroup.appendChild(h2);

    var subtext=document.createElement('p');
    subtext.className='bt-source-health__subtext';
    subtext.textContent='Thời gian tạm nghỉ được lưu trên server. Lượt thu thập chưa hoàn tất có thể cần tạo lại sau khi nguồn sẵn sàng.';
    titleGroup.appendChild(subtext);
    header.appendChild(titleGroup);

    var actions=document.createElement('div');
    actions.className='bt-source-health__actions';

    var refreshBtn=document.createElement('button');
    refreshBtn.type='button';
    refreshBtn.className='bt-source-health__refresh-btn';
    refreshBtn.setAttribute('aria-label','Làm mới trạng thái');

    var rIcon=iconRefresh();
    rIcon.classList.add('bt-source-health__refresh-icon');
    refreshBtn.appendChild(rIcon);

    var rLabel=document.createElement('span');
    rLabel.className='bt-source-health__refresh-label';
    rLabel.textContent='Làm mới trạng thái';
    refreshBtn.appendChild(rLabel);

    actions.appendChild(refreshBtn);
    header.appendChild(actions);
    root.appendChild(header);

    var progressBar=document.createElement('div');
    progressBar.className='bt-source-health__progress-bar';
    progressBar.setAttribute('aria-hidden','true');
    progressBar.hidden=true;

    var progressLine=document.createElement('div');
    progressLine.className='bt-source-health__progress-line';
    progressBar.appendChild(progressLine);
    root.appendChild(progressBar);

    var errorEl=document.createElement('div');
    errorEl.className='bt-source-health__error';
    errorEl.setAttribute('role','alert');
    errorEl.hidden=true;
    root.appendChild(errorEl);

    var metaBar=document.createElement('div');
    metaBar.className='bt-source-health__meta';

    var sMeta=document.createElement('div');
    sMeta.className='bt-source-health__meta-item';
    var sLbl=document.createElement('span');
    sLbl.className='bt-source-health__meta-label';
    sLbl.textContent='Ghi nhận máy chủ · ';
    sMeta.appendChild(sLbl);
    var sVal=document.createElement('span');
    sVal.className='bt-source-health__meta-value';
    sVal.textContent='Chưa ghi nhận';
    sMeta.appendChild(sVal);
    metaBar.appendChild(sMeta);

    var rMeta=document.createElement('div');
    rMeta.className='bt-source-health__meta-item';
    var rLbl=document.createElement('span');
    rLbl.className='bt-source-health__meta-label';
    rLbl.textContent='Phiên bản chính sách · ';
    rMeta.appendChild(rLbl);
    var rVal=document.createElement('span');
    rVal.className='bt-source-health__meta-value';
    rVal.textContent='Chưa ghi nhận';
    rMeta.appendChild(rVal);
    metaBar.appendChild(rMeta);
    root.appendChild(metaBar);

    var notice=document.createElement('div');
    notice.className='bt-source-health__notice';
    notice.setAttribute('role','note');
    var nIcon=iconInfo();
    nIcon.classList.add('bt-source-health__notice-icon');
    notice.appendChild(nIcon);
    var nText=document.createElement('span');
    nText.className='bt-source-health__notice-text';
    nText.textContent='Sẵn sàng theo bộ điều phối cho biết nguồn đã qua thời gian tạm nghỉ nội bộ. Trạng thái truy cập và đăng nhập cần được xác nhận ở lần thu thập tiếp theo.';
    notice.appendChild(nText);
    root.appendChild(notice);

    var summary=document.createElement('div');
    summary.className='bt-source-health__summary';
    summary.setAttribute('aria-label','Tổng hợp lượt điều phối');

    var summaryCards=[
      {k:'observedOperations',t:'Lượt qua bộ điều phối'},
      {k:'rateLimitedOperations',t:'Lượt bị giới hạn'},
      {k:'deniedOperations',t:'Lượt bị từ chối'},
      {k:'challengeOperations',t:'Lượt cần xác minh'}
    ];
    var summaryEls={};
    for(var si=0;si<summaryCards.length;si++){
      var c=summaryCards[si];
      var sc=document.createElement('div');
      sc.className='bt-source-health__summary-card';
      var sct=document.createElement('div');
      sct.className='bt-source-health__summary-title';
      sct.textContent=c.t;
      sc.appendChild(sct);
      var scv=document.createElement('div');
      scv.className='bt-source-health__summary-value';
      scv.textContent='Chưa ghi nhận';
      sc.appendChild(scv);
      summaryEls[c.k]=scv;
      summary.appendChild(sc);
    }
    root.appendChild(summary);

    var explanation=document.createElement('p');
    explanation.className='bt-source-health__summary-explanation';
    explanation.textContent='Thống kê chỉ gồm tác vụ đi qua bộ điều phối này. Một tìm kiếm trình duyệt và một lần tải HTTP đều tính một thao tác. Lịch sử thu thập cũ vẫn ở mục Phản hồi.';
    root.appendChild(explanation);

    var tableWrapper=document.createElement('div');
    tableWrapper.className='bt-source-health__table-wrapper';

    var table=document.createElement('table');
    table.className='bt-source-health__table';

    var caption=document.createElement('caption');
    caption.className='bt-source-health__sr-only';
    caption.textContent='Danh sách trạng thái điều phối các nguồn thu thập';
    table.appendChild(caption);

    var thead=document.createElement('thead');
    var headTr=document.createElement('tr');
    var colTitles=['Nguồn','Trạng thái điều phối','Thời điểm kế tiếp','Ghi nhận gần nhất','Kết quả gần nhất'];
    for(var ci=0;ci<colTitles.length;ci++){
      var th=document.createElement('th');
      th.scope='col';
      th.textContent=colTitles[ci];
      headTr.appendChild(th);
    }
    thead.appendChild(headTr);
    table.appendChild(thead);

    var tbody=document.createElement('tbody');
    table.appendChild(tbody);
    tableWrapper.appendChild(table);
    root.appendChild(tableWrapper);

    function setBusy(busy){
      if(isDisposed) return;
      isBusyState=Boolean(busy);
      refreshBtn.disabled=isBusyState;
      refreshBtn.setAttribute('aria-disabled',isBusyState?'true':'false');
      root.setAttribute('aria-busy',isBusyState?'true':'false');
      progressBar.hidden=!isBusyState;
      if(!isBusyState&&wasFocusedBeforeBusy){
        wasFocusedBeforeBusy=false;
        try{refreshBtn.focus();}catch(_){}
      }
    }

    function setError(text){
      if(isDisposed) return;
      if(text&&typeof text==='string'&&text.trim().length>0){
        errorEl.textContent=text.trim();
        errorEl.hidden=false;
      }else{
        errorEl.textContent='';
        errorEl.hidden=true;
      }
    }

    function onRefreshClick(){
      if(isDisposed||isBusyState) return;
      if(typeof onRefresh!=='function') return;
      wasFocusedBeforeBusy=(document.activeElement===refreshBtn);
      setError('');
      setBusy(true);
      var promise;
      try{
        promise=onRefresh();
      }catch(err){
        setBusy(false);
        setError((err&&err.message)?err.message:'Đã xảy ra lỗi khi làm mới trạng thái.');
        return;
      }
      if(promise&&typeof promise.then==='function'){
        promise.then(function(){
          if(!isDisposed) setBusy(false);
        }).catch(function(err){
          if(!isDisposed){
            setBusy(false);
            setError((err&&err.message)?err.message:'Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
          }
        });
      }else{
        setBusy(false);
      }
    }
    refreshBtn.addEventListener('click',onRefreshClick);

    function renderTableRows(rows){
      while(tbody.firstChild) tbody.removeChild(tbody.firstChild);
      if(!Array.isArray(rows)||rows.length===0){
        var tr=document.createElement('tr');
        tr.className='bt-source-health__empty-row';
        var td=document.createElement('td');
        td.className='bt-source-health__empty-cell';
        td.setAttribute('colspan','5');
        td.textContent='Chưa ghi nhận nguồn thu thập nào trong hệ thống.';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }
      for(var i=0;i<rows.length;i++){
        var row=rows[i]||{};
        var rTr=document.createElement('tr');
        rTr.className='bt-source-health__row';

        var tdSrc=document.createElement('td');
        tdSrc.className='bt-source-health__cell bt-source-health__cell--source';
        tdSrc.setAttribute('data-label','Nguồn');
        var nm=(typeof row.name==='string'&&row.name.trim())?row.name.trim():'';
        var sc=(typeof row.source==='string'&&row.source.trim())?row.source.trim():'';
        var nmEl=document.createElement('div');
        nmEl.className='bt-source-health__source-name';
        nmEl.textContent=nm||sc||'Chưa ghi nhận';
        tdSrc.appendChild(nmEl);
        if(nm&&sc&&nm!==sc){
          var scEl=document.createElement('div');
          scEl.className='bt-source-health__source-id';
          scEl.textContent=sc;
          tdSrc.appendChild(scEl);
        }
        rTr.appendChild(tdSrc);

        var tdSt=document.createElement('td');
        tdSt.className='bt-source-health__cell bt-source-health__cell--state';
        tdSt.setAttribute('data-label','Trạng thái điều phối');
        var stConf=getStatusConfig(row.state);
        var bdg=document.createElement('span');
        bdg.className='bt-source-health__badge '+stConf.cls;
        var bIcon=document.createElement('span');
        bIcon.className='bt-source-health__badge-icon';
        bIcon.appendChild(stConf.icon());
        bdg.appendChild(bIcon);
        var bLbl=document.createElement('span');
        bLbl.className='bt-source-health__badge-text';
        bLbl.textContent=stConf.label;
        bdg.appendChild(bLbl);
        tdSt.appendChild(bdg);
        if(row.reasonLabel&&typeof row.reasonLabel==='string'&&row.reasonLabel.trim()){
          var reEl=document.createElement('div');
          reEl.className='bt-source-health__cell-reason';
          reEl.textContent=row.reasonLabel.trim();
          tdSt.appendChild(reEl);
        }
        rTr.appendChild(tdSt);

        var tdNx=document.createElement('td');
        tdNx.className='bt-source-health__cell bt-source-health__cell--next';
        tdNx.setAttribute('data-label','Thời điểm kế tiếp');
        var nxEl=document.createElement('span');
        nxEl.className='bt-source-health__cell-value';
        nxEl.textContent=formatUtcVi(row.notBeforeUtc);
        tdNx.appendChild(nxEl);
        rTr.appendChild(tdNx);

        var tdOb=document.createElement('td');
        tdOb.className='bt-source-health__cell bt-source-health__cell--observed';
        tdOb.setAttribute('data-label','Ghi nhận gần nhất');
        var obEl=document.createElement('span');
        obEl.className='bt-source-health__cell-value';
        obEl.textContent=formatUtcVi(row.lastObservedUtc);
        tdOb.appendChild(obEl);
        rTr.appendChild(tdOb);

        var tdOt=document.createElement('td');
        tdOt.className='bt-source-health__cell bt-source-health__cell--outcome';
        tdOt.setAttribute('data-label','Kết quả gần nhất');
        var otEl=document.createElement('span');
        otEl.className='bt-source-health__cell-value';
        otEl.textContent=(row.lastOutcomeLabel&&typeof row.lastOutcomeLabel==='string'&&row.lastOutcomeLabel.trim())?row.lastOutcomeLabel.trim():'Chưa ghi nhận';
        tdOt.appendChild(otEl);
        rTr.appendChild(tdOt);

        tbody.appendChild(rTr);
      }
    }

    function update(model){
      if(isDisposed) return;
      var m=(model&&typeof model==='object')?model:{};
      sVal.textContent=formatUtcVi(m.serverUtc);
      if(m.policyRevision!==undefined&&m.policyRevision!==null&&String(m.policyRevision).trim()!==''){
        rVal.textContent=String(m.policyRevision).trim();
      }else{
        rVal.textContent='Chưa ghi nhận';
      }
      var rows=Array.isArray(m.rows)?m.rows:[];
      for(var i=0;i<summaryCards.length;i++){
        var c=summaryCards[i];
        var el=summaryEls[c.k];
        if(el){
          var total=computeMetricTotal(rows,c.k);
          el.textContent=(total!==null)?total.toLocaleString('vi-VN'):'Chưa ghi nhận';
        }
      }
      renderTableRows(rows);
    }

    function dispose(){
      if(isDisposed) return;
      isDisposed=true;
      refreshBtn.removeEventListener('click',onRefreshClick);
      if(root.parentNode) root.parentNode.removeChild(root);
    }

    renderTableRows([]);

    return {
      element:root,
      update:update,
      setBusy:setBusy,
      setError:setError,
      dispose:dispose
    };
  }

  function createSourceGateHint(){
    var isDisposed=false;
    var root=document.createElement('div');
    root.className='bt-source-gate-hint';
    root.setAttribute('role','status');
    root.setAttribute('aria-live','polite');
    root.hidden=true;

    var iconBox=document.createElement('span');
    iconBox.className='bt-source-gate-hint__icon-box';
    iconBox.setAttribute('aria-hidden','true');
    root.appendChild(iconBox);

    var content=document.createElement('div');
    content.className='bt-source-gate-hint__content';

    var stateEl=document.createElement('span');
    stateEl.className='bt-source-gate-hint__state';
    content.appendChild(stateEl);

    var timeEl=document.createElement('span');
    timeEl.className='bt-source-gate-hint__time';
    content.appendChild(timeEl);

    var reasonEl=document.createElement('span');
    reasonEl.className='bt-source-gate-hint__reason';
    content.appendChild(reasonEl);

    var noteEl=document.createElement('span');
    noteEl.className='bt-source-gate-hint__snapshot-note';
    noteEl.textContent='(Ảnh chụp trạng thái từ bộ điều phối)';
    content.appendChild(noteEl);
    root.appendChild(content);

    function update(model){
      if(isDisposed) return;
      if(!model||typeof model!=='object'||!model.state){
        root.hidden=true;
        return;
      }
      var st=String(model.state).trim();
      if(st==='Ready'||st==='Unobserved'){
        root.hidden=true;
        return;
      }
      if(st==='CoolingDown'){
        root.hidden=false;
        root.className='bt-source-gate-hint bt-source-gate-hint--cooling';
        while(iconBox.firstChild) iconBox.removeChild(iconBox.firstChild);
        iconBox.appendChild(iconCooling());
        stateEl.textContent='Nguồn đang tạm nghỉ';
        var ft=formatUtcVi(model.notBeforeUtc);
        if(ft!=='Chưa ghi nhận'){
          timeEl.textContent='Có thể thử lại sau '+ft;
          timeEl.hidden=false;
        }else{
          timeEl.textContent='';
          timeEl.hidden=true;
        }
        if(model.reasonLabel&&typeof model.reasonLabel==='string'&&model.reasonLabel.trim()){
          reasonEl.textContent=model.reasonLabel.trim();
          reasonEl.hidden=false;
        }else{
          reasonEl.textContent='';
          reasonEl.hidden=true;
        }
        return;
      }
      if(st==='Busy'){
        root.hidden=false;
        root.className='bt-source-gate-hint bt-source-gate-hint--busy';
        while(iconBox.firstChild) iconBox.removeChild(iconBox.firstChild);
        iconBox.appendChild(iconBusy());
        stateEl.textContent='Đang có tác vụ trên nguồn';
        timeEl.textContent='';
        timeEl.hidden=true;
        if(model.reasonLabel&&typeof model.reasonLabel==='string'&&model.reasonLabel.trim()){
          reasonEl.textContent=model.reasonLabel.trim();
          reasonEl.hidden=false;
        }else{
          reasonEl.textContent='';
          reasonEl.hidden=true;
        }
        return;
      }
      root.hidden=true;
    }

    function dispose(){
      if(isDisposed) return;
      isDisposed=true;
      if(root.parentNode) root.parentNode.removeChild(root);
    }

    return {
      element:root,
      update:update,
      dispose:dispose
    };
  }

  global.SourceHealthView={create:createSourceHealthView};
  global.SourceGateHint={create:createSourceGateHint};
})(typeof window!=='undefined'?window:this);
