/* Original BrandTracker adapter. The MIT renderer is self-hosted, version pinned. */
(() => {
  function create({host,onSelect=()=>{},onClear=()=>{},onState=()=>{},onFailure=()=>{},policy={}}){
    if(typeof ForceGraph3D!=='function')throw Error('Chưa tải được thư viện 3D.');
    const mount=document.createElement('div'),halo=document.createElement('span'),mq=matchMedia('(prefers-reduced-motion: reduce)');
    mount.className='bt-graph-3d';halo.className='bt-graph-3d-selection';halo.hidden=true;halo.setAttribute('aria-hidden','true');
    host.append(mount,halo);host.dataset.dimension='3d';
    let graph,disposed=false,paused=false,preference=policy.motion||'system',nodes=[],edges=[],selected=null,layout='force',timer,settled=false,touched=false;
    try{const stored=localStorage.getItem('problemradar.graph.motion');if(['full','system','reduced'].includes(stored))preference=stored;}catch{}
    const reduced=()=>preference==='reduced'||preference==='system'&&mq.matches;
    const hidden=()=>document.hidden||document.body.dataset.studioPage!=='graph'||!host.isConnected;
    const duration=()=>reduced()?0:180;
    function positionHalo(){
      const n=nodes.find(n=>n.id===selected);if(!n||!graph){halo.hidden=true;return;}
      const p=graph.graph2ScreenCoords(n.x||0,n.y||0,n.z||0);halo.hidden=hidden()||p.x<0||p.y<0||p.x>host.clientWidth||p.y>host.clientHeight;
      halo.style.transform=`translate(${p.x}px,${p.y}px)`;
    }
    function notify(){
      if(disposed)return;const phase=hidden()?'hidden':reduced()?'reduced':paused?'paused':settled?'settled':'running';
      host.dataset.motion=phase;host.dataset.depthExtent=String(nodes.length?Math.max(...nodes.map(n=>n.z||0))-Math.min(...nodes.map(n=>n.z||0)):0);
      onState({state:phase,paused,running:!hidden()&&!reduced()&&!paused&&!settled,reduced:reduced(),motionPreference:preference,dimension:'3d'});
    }
    function sync(){
      if(disposed||!graph)return;clearTimeout(timer);
      graph.linkDirectionalParticles(policy.particles!==false&&!reduced()&&!paused?1:0).cooldownTicks(reduced()||paused?0:180);
      if(hidden()||paused||reduced())graph.pauseAnimation();else graph.resumeAnimation();
      positionHalo();notify();
    }
    // Static/reduced scenes render on interaction only. Source coordinates stay frozen.
    function renderInteraction(){
      if(disposed||hidden())return;graph.resumeAnimation();positionHalo();
      clearTimeout(timer);if(paused||reduced())timer=setTimeout(()=>{if(!disposed){graph.pauseAnimation();positionHalo();}},220);
    }
    function theme(){if(!graph||disposed)return;graph.backgroundColor(document.documentElement.dataset.theme==='dark'?'#111827':'#f8fafc');renderInteraction();}
    try{
      graph=new ForceGraph3D(mount,{controlType:'orbit',rendererConfig:{antialias:true,alpha:false,powerPreference:'low-power'}})
        .showNavInfo(false).numDimensions(3).nodeRelSize(4).nodeResolution(12).nodeOpacity(.95)
        .nodeVal(n=>n.id===selected?Math.max(4,(n.strength||30)/15):Math.max(1.3,(n.strength||30)/30))
        .nodeColor(n=>selected&&n.id!==selected?'#8492a7':n.displayColor||'#3b82f6')
        .nodeLabel(n=>{const label=document.createElement('div');label.textContent=n.label||n.id;label.className='bt-graph-3d-tooltip';return label;})
        .linkSource('from').linkTarget('to').linkWidth(e=>e.type==='EVIDENCE_FOR'?1.2:.65)
        .linkColor(e=>e.type==='CONTRADICTS'?'#e16c7d':e.type==='SIMILAR_TO'?'#9c88e7':'#7893b7').linkOpacity(.55)
        .linkDirectionalParticleWidth(1.2).linkDirectionalParticleSpeed(.004)
        .onNodeClick(n=>onSelect(n)).onBackgroundClick(onClear)
        .onEngineTick(()=>{positionHalo();notify();})
        .onEngineStop(()=>{settled=true;positionHalo();notify();});
      graph.renderer().setPixelRatio(Math.min(devicePixelRatio||1,1.5));graph.controls().enableDamping=false;
      graph.d3Force('link')?.distance(65);graph.d3Force('charge')?.strength(-100);
    }catch(e){mount.remove();halo.remove();throw e;}
    const canvas=graph.renderer().domElement;canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Đồ thị bằng chứng 3D. Kéo để xoay; dùng danh sách văn bản để chọn nút bằng bàn phím.');
    const lost=e=>{e.preventDefault();if(!disposed)onFailure('Kết nối đồ họa bị gián đoạn; đã chuyển sang 2D.');};canvas.addEventListener('webglcontextlost',lost);
    const resize=new ResizeObserver(()=>{if(disposed)return;graph.width(Math.max(1,host.clientWidth)).height(Math.max(200,host.clientHeight));renderInteraction();});resize.observe(host);
    const themed=new MutationObserver(theme);themed.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    const events=['pointerdown','pointermove','pointerup','wheel'];events.forEach(event=>host.addEventListener(event,renderInteraction,{passive:true}));
    const controlChange=()=>{touched=true;positionHalo();};graph.controls().addEventListener('change',controlChange);
    const key=e=>{if(e.key==='Escape')onClear();};canvas.addEventListener('keydown',key);
    document.addEventListener('visibilitychange',sync);window.addEventListener('brandtracker:page',sync);mq.addEventListener('change',sync);
    theme();sync();
    return {
      update(visible){
        const old=new Map(nodes.map(n=>[n.id,n]));const total=visible.nodes.length;
        nodes=visible.nodes.map((n,i)=>{const previous=old.get(n.id),a=i*2.399963,y=1-2*(i+.5)/Math.max(1,total),r=Math.sqrt(1-y*y);return {...n,x:previous?.x??90*r*Math.cos(a),y:previous?.y??90*y,z:previous?.z??90*r*Math.sin(a)};});
        edges=visible.edges.map(e=>({...e}));settled=false;
        graph.warmupTicks(reduced()?0:20).graphData({nodes,links:edges});
        if(layout==='radial')this.setLayout(layout);if(!touched)graph.zoomToFit(0,50);sync();renderInteraction();return nodes;
      },
      fit(){touched=false;graph.zoomToFit(duration(),45);renderInteraction();},
      select(id){selected=id;graph.nodeColor(graph.nodeColor()).nodeVal(graph.nodeVal());positionHalo();renderInteraction();},
      zoomBy(factor){const p=graph.cameraPosition();graph.cameraPosition({x:p.x/factor,y:p.y/factor,z:p.z/factor},undefined,duration());renderInteraction();},
      focusSelected(){const n=nodes.find(n=>n.id===selected);if(n){graph.cameraPosition({x:n.x+70,y:n.y+50,z:n.z+130},n,duration());renderInteraction();}},
      setLayout(value){layout=value;nodes.forEach((n,i)=>{if(value==='radial'){const a=i*2*Math.PI/Math.max(1,nodes.length);n.fx=90*Math.cos(a);n.fy=90*Math.sin(a);n.fz=35*Math.sin(a*2);}else{delete n.fx;delete n.fy;delete n.fz;}});settled=false;graph.d3ReheatSimulation();sync();renderInteraction();},
      setMotionPreference(value){if(!['full','system','reduced'].includes(value))return;preference=value;paused=false;try{localStorage.setItem('problemradar.graph.motion',value);}catch{}sync();renderInteraction();},
      togglePause(){if(reduced()){this.setMotionPreference('full');return;}paused=!paused;if(!paused){settled=false;graph.d3ReheatSimulation();}sync();},
      dispose(){if(disposed)return;disposed=true;clearTimeout(timer);resize.disconnect();themed.disconnect();events.forEach(event=>host.removeEventListener(event,renderInteraction));canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('keydown',key);graph.controls().removeEventListener('change',controlChange);document.removeEventListener('visibilitychange',sync);window.removeEventListener('brandtracker:page',sync);mq.removeEventListener('change',sync);graph.pauseAnimation();graph._destructor();graph.renderer().dispose();graph.renderer().forceContextLoss();mount.remove();halo.remove();host.dataset.motion='disposed';}
    };
  }
  window.GraphMotion3D={create};
})();
