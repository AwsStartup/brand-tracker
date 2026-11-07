/* Run before styles to avoid a flash of the wrong theme. */
(() => {
  const key='problemradar.theme',root=document.documentElement;
  const system=matchMedia('(prefers-color-scheme: dark)');let saved;
  try{saved=localStorage.getItem(key);}catch{}
  const apply=value=>{
    const theme=['dark','light'].includes(value)?value:system.matches?'dark':'light';
    root.dataset.theme=theme;root.style.colorScheme=theme;
    const button=document.getElementById('theme-toggle');
    if(button){button.textContent=theme==='dark'?'☀':'☾';button.title=button.ariaLabel=theme==='dark'?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối';button.setAttribute('aria-pressed',String(theme==='dark'));}
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0b0d14':'#f5f5f7');
    window.dispatchEvent(new Event('studio-theme-change'));
  };
  apply(saved);
  document.addEventListener('DOMContentLoaded',()=>{
    apply(saved);document.getElementById('theme-toggle').onclick=()=>{saved=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem(key,saved);}catch{}apply(saved);};
  });
  system.addEventListener('change',()=>{if(!saved)apply();});
  window.addEventListener('storage',event=>{if(event.key===key){saved=event.newValue;apply(saved);}});
})();
