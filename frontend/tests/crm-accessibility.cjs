// Runtime spot audit for opaque CRM surfaces; this is not a full WCAG certification.
module.exports = async function auditCrm(page) {
  return page.locator('#crm-workspace').evaluate(root => {
    const canvas=document.createElement('canvas');
 const context=canvas.getContext('2d',{willReadFrequently:true});
 const rgb=s=>{
  if (s.startsWith('rgb')) return (s.match(/[\d.]+/g)||[]).map(Number);
  context.clearRect(0,0,1,1);
  context.fillStyle=s;
  context.fillRect(0,0,1,1);
  const [r,g,b,a]=context.getImageData(0,0,1,1).data;
  return [r,g,b,a/255];
 };
    const luminance = c => c.slice(0, 3).map(v => {
      const n = v / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
    }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    const background = element => {
      const chain = []; for (let p = element; p; p = p.parentElement) chain.unshift(p);
      return chain.reduce((base, p) => {
        const c = rgb(getComputedStyle(p).backgroundColor), a = c[3] ?? 1;
        return base.map((v, i) => v * (1 - a) + c[i] * a);
      }, [255, 255, 255]);
    };
    const samples = [], failures = [], targets = [];
    for (const e of root.querySelectorAll('*')) {
      const style = getComputedStyle(e), box = e.getBoundingClientRect();
      if (!box.width || !box.height || style.visibility !== 'visible' || e.closest('[hidden]')) continue;
      if (e.matches('button,input,select,textarea') && !e.disabled) {
        targets.push({tag:e.tagName, className:e.className, width:box.width, height:box.height});
      }
      if (e.closest('button:disabled') || e.tagName === 'OPTION' || e.closest('svg')) continue;
      if (![...e.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
      const fg = rgb(style.color), bg = background(e);
      const opaqueFg = bg.map((v, i) => fg[i] * (fg[3] ?? 1) + v * (1 - (fg[3] ?? 1)));
      const l = [luminance(opaqueFg), luminance(bg)].sort((a,b)=>a-b);
      const ratio = (l[1] + .05) / (l[0] + .05);
      const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && +style.fontWeight >= 700);
      const sample = {tag:e.tagName, className:e.className, color:style.color, background:bg,
        ratio:+ratio.toFixed(2), minimum:large ? 3 : 4.5};
      samples.push(sample); if (ratio + .005 < sample.minimum) failures.push(sample);
    }
    return {width:innerWidth,theme:document.documentElement.dataset.theme,samples,failures,targets};
  });
};
