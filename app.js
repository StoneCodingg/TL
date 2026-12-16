'use strict';
const $ = selector => document.querySelector(selector);
const form = $('form');
const preview = $('#card');
const card = document.createElement('canvas');
card.width = 2000; card.height = 2240;
const save = $('#save');
const controls = ['person','role','phone','mail','web'];
const slots = [];
const generic = {
  mail:'', web:'', company:'', address:'', title:'TL', slogan:['',''], location:'', range:[]
};
let theme, ready = false, exporting = false;
let lastWebsite = '', generated = null;

function loadPicture(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片无法读取'));
    image.src = src;
  });
}

const storageKey = 'TL:local-template:v1';
const embedded = document.getElementById('local-template');

function templateFrom(text) {
  const marker = '<script type="application/json" id="local-template">';
  const start = text.indexOf(marker);
  const raw = start<0 ? text : text.slice(start+marker.length,text.indexOf('</scr'+'ipt>',start));
  const obj = JSON.parse(raw);
  if (obj.version!==1 || typeof obj.logo!=='string' || !obj.logo.includes('<svg') ||
      !/^[A-Za-z0-9+/]+=*$/.test(obj.product) ||
      !['company','mail','web','address','location','title'].every(k=>typeof obj[k]==='string') ||
      !Array.isArray(obj.slogan) || obj.slogan.length!==2 || !Array.isArray(obj.range) ||
      ![...obj.slogan,...obj.range].every(x=>typeof x==='string')) throw new Error('格式不符');
  return obj;
}

async function decodeTheme(data) {
  const [logo,product] = await Promise.all([
    loadPicture('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data.logo)),
    loadPicture('data:image/webp;base64,' + data.product)
  ]);
  return {...data,logo,product};
}

function setTheme(data) {
  theme=data;
  $('#templateBar').hidden = Boolean(embedded);
  $('#pick').hidden = theme!==generic;
  $('#forget').hidden = theme===generic;
  card.height = theme === generic ? 1120 : 2240;
  $('#size').textContent='2000 × '+card.height+' px';
  preview.classList.toggle('single',theme===generic);
  Card.build(theme);
  $('#mail').value=theme.mail;
  $('#web').value=theme.web;
  alertUser();
  render();
}

async function loadProfile(file) {
  if (!file) return;
  try {
    if (file.size>4000000) throw new Error();
    const data=templateFrom(await file.text());
    const activated=await decodeTheme(data);
    setTheme(activated);
    try {
      localStorage.setItem(storageKey,JSON.stringify(data));
      status('已在此浏览器记住模板，个人信息不会保存。');
    } catch { status('模板仅在本次使用，浏览器未允许保存。'); }
  } catch {
    status('无法读取模板，请选用 TL 本地版 HTML 文件。',true);
    alertUser('模板无法读取，请选择 TL 本地版 HTML 文件。');
  }
}

function surface(width, height=width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,width,height);
  return ctx;
}

function websiteCode(value) {
  if (!value) return null;
  if (value === lastWebsite) return generated;
  let url;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value); }
  catch { return null; }
  if (!url.hostname.includes('.') || url.username || url.password || /\s/.test(value)) return null;
  const payload = url.pathname==='/' && !url.search && !url.hash && !value.endsWith('/') ? url.origin : url.href;
  const qr = qrcode(0,'M');
  qr.addData(payload);
  qr.make();
  const count = qr.getModuleCount();
  const step = Math.floor(404/(count+8)), margin = Math.floor((404-step*count)/2);
  const ctx = surface(404);
  ctx.fillStyle = '#080b10';
  for(let y=0; y<count; y++) for(let x=0; x<count; x++) {
    if (qr.isDark(y,x)) ctx.fillRect(margin+x*step,margin+y*step,step,step);
  }
  lastWebsite = value;
  generated = {image:ctx.canvas,label:'WEBSITE'};
  return generated;
}

function decode(ctx) {
  const {width, height} = ctx.canvas;
  const pixels = ctx.getImageData(0,0,width,height);
  return jsQR(pixels.data, width, height);
}

async function importCode(file) {
  if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('请选择 PNG、JPG 或 WebP 图片。');
  if (file.size > 10*1024*1024) throw new Error('图片超过 10 MB，请换一张较小的图片。');
  const src = URL.createObjectURL(file);
  let picture;
  try { picture = await loadPicture(src); }
  catch { throw new Error('图片无法读取，请重新选择。'); }
  finally { URL.revokeObjectURL(src); }

  const factor = Math.min(1,1600/Math.max(picture.width, picture.height));
  const scan = surface(Math.max(1,Math.round(picture.width*factor)), Math.max(1,Math.round(picture.height*factor)));
  scan.imageSmoothingQuality = 'high';
  scan.drawImage(picture, 0, 0, scan.canvas.width, scan.canvas.height);
  const result = decode(scan);
  let left=0, top=0, width=scan.canvas.width, height=scan.canvas.height;
  let padding=20;
  if (result) {
    // Extract only the code, retaining its original branding and quiet zone.
    const corners = ['topLeftCorner','bottomLeftCorner','bottomRightCorner','topRightCorner'].map(k=>result.location[k]);
    const xs = corners.map(c=>c.x), ys = corners.map(c=>c.y);
    left = Math.max(0,Math.min(...xs)-2);
    top = Math.max(0,Math.min(...ys)-2);
    width = Math.min(scan.canvas.width,Math.max(...xs)+2)-left;
    height = Math.min(scan.canvas.height,Math.max(...ys)+2)-top;
    padding = Math.ceil(404*4/(result.version*4+25));
  } else if (Math.max(width,height)/Math.min(width,height)>1.25 || Math.min(width,height)<65) {
    throw new Error('未识别到二维码，请裁出清晰的方形二维码后重试。');
  }
  const out = surface(404);
  const scale = (404-2*padding) / Math.max(width,height);
  const w=Math.round(width*scale), h=Math.round(height*scale);
  out.imageSmoothingEnabled = scale < 1;
  out.imageSmoothingQuality = 'high';
  out.drawImage(scan.canvas,left,top,width,height,Math.floor((404-w)/2),Math.floor((404-h)/2),w,h);
  const check = decode(out);
  if (result && (!check || check.data !== result.data)) throw new Error('缩小后无法可靠识别，请换用清晰的二维码原图。');
  return {image:out.canvas, verified:Boolean(check)};
}

function alertUser(text='') {
  $('#problem').textContent=text;
}
function status(text='',error=false) {
  $('#message').textContent = text;
  $('#message').classList.toggle('error',error);
}
function updateButton() {
  save.disabled = !ready || exporting || slots.some(slot=>slot.busy);
}
function getFields() {
  return Object.fromEntries(controls.map(name=>[name, $('#'+name).value.trim()]));
}
function render() {
  if (!ready) return;
  const fields = getFields();
  const codes = slots.filter(slot=>slot.code).map(slot=>({...slot.code,label:slot.label}));
  const untouched = !fields.person && !fields.phone && !fields.role && !codes.length &&
    fields.mail === theme.mail && fields.web === theme.web;
  if (untouched) {
    fields.person = 'Alex Chen';
    fields.role = 'Sales Manager';
    fields.phone = '+86 138 0000 0000';
    if (theme===generic) { fields.mail='alex@example.com'; fields.web='example.com'; }
  }
  const fallback = !codes.length && websiteCode(fields.web);
  if (fallback) codes.push(fallback);
  $('#hint').textContent = codes.some(c=>c.verified===false)
    ? '有图片未能自动识别，请先扫码确认。'
    : fallback ? '未上传时使用官网二维码'
    : codes.length ? '点击图片可更换二维码，请在使用前扫码确认。'
    : fields.web ? '请检查官网地址，暂时无法生成二维码。' : '填写官网或上传二维码即可添加。';
  Card.paint(card,fields,theme,codes);
  preview.setAttribute('aria-label',card.getAttribute('aria-label'));
  refreshPreview();
}

// Downsample for the screen, retaining the full-resolution canvas for export.
function refreshPreview() {
  if (!ready) return;
  const w = Math.min(card.width, Math.round(preview.getBoundingClientRect().width * devicePixelRatio));
  if (!w) return;
  if (preview.width !== w || preview.height !== Math.round(w*card.height/card.width)) {
    preview.width = w;
    preview.height = Math.round(w*card.height/card.width);
  }
  const ctx = preview.getContext('2d');
  ctx.clearRect(0,0,w,preview.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(card,0,0,w,preview.height);
}

function makeSlot(id, title, label) {
  const element = $('#slot').content.firstElementChild.cloneNode(true);
  const input = element.querySelector('input');
  const thumb = element.querySelector('canvas');
  const remove = element.querySelector('button');
  const upload = element.querySelector('.drop svg');
  const caption = element.querySelector('span');
  const slot = {label,code:null,busy:false,version:0};
  slots.push(slot);
  input.id=id;
  input.setAttribute('aria-label','上传'+title+'二维码');
  remove.setAttribute('aria-label','移除'+title+'二维码');
  caption.textContent = title;
  $('.slots').append(element);

  function show(code) {
    slot.code = code;
    thumb.hidden = remove.hidden = !code;

    upload.toggleAttribute('hidden',!!code);
    const ctx = thumb.getContext('2d');
    ctx.clearRect(0,0,thumb.width,thumb.height);
    if (code) ctx.drawImage(code.image,0,0,thumb.width,thumb.height);
  }
  slot.clear = () => {
    slot.version++;
    slot.busy = false;
    caption.textContent = title;
    input.value = '';
    show(null);
    updateButton();
    render();
  };
  async function receive(file) {
    if (!file) return;
    const version = ++slot.version;
    slot.busy = true;
    caption.textContent='正在识别…';
    alertUser(); status(); updateButton();
    try {
      const code = await importCode(file);
      if (slot.version===version) show(code);
    } catch (error) {
      if (slot.version===version) alertUser(title+' · '+error.message);
    } finally {
      if (slot.version===version) {
        slot.busy=false;
        caption.textContent=title;
        updateButton(); render();
      }
    }
  }
  input.addEventListener('change',()=> { receive(input.files[0]); input.value=''; });
  remove.addEventListener('click',()=> { slot.clear(); alertUser(); status(); input.focus(); });
  element.addEventListener('dragover',event=> { event.preventDefault(); element.classList.add('drag'); });
  element.addEventListener('dragleave',()=> element.classList.remove('drag'));
  element.addEventListener('drop',event=> {
    event.preventDefault(); element.classList.remove('drag');
    receive(event.dataTransfer.files[0]);
  });
}

function reset() {
  form.reset();
  $('#mail').value = theme.mail;
  $('#web').value = theme.web;
  slots.forEach(slot => slot.clear());
  lastWebsite=''; generated=null;
  alertUser(); status(); render();
}

async function download() {
  if (save.disabled) return;
  const fields = getFields();
  if (!fields.person) {
    status('请先填写姓名',true);
    $('#person').focus();
    if(!$('#person').value) $('#person').reportValidity();
    alertUser('请填写姓名后再下载。');
    return;
  }
  if (fields.web && !websiteCode(fields.web)) {
    status('请检查官网地址',true);
    $('#web').focus();
    alertUser('请填写有效的官网地址，或清空官网一栏。');
    return;
  }
  exporting=true;
  updateButton();
  try {
    render();
    // Snapshot before the next keystroke or file selection.
    const blob = await new Promise(resolve=>card.toBlob(resolve,'image/png'));
    if (!blob) throw new Error();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download='TL-'+fields.person.replace(/[\\/:*?"<>|]/g,'_')+'.png';
    a.href=url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    status('名片已生成，请核对联系方式和二维码。');
  } catch {
    status('图片生成失败，请换用系统浏览器重试。',true);
  } finally { exporting=false; updateButton(); }
}

async function init() {
  makeSlot('wechat','微信','微信');
  makeSlot('whatsapp','WhatsApp','WHATSAPP');
  try {
    await document.fonts.load('700 128px Montserrat');
    let data = generic;
    if (embedded) data=await decodeTheme(templateFrom(embedded.textContent));
    else {
      try {
        const saved=localStorage.getItem(storageKey);
        if (saved) data=await decodeTheme(templateFrom(saved));
      } catch { /* continue with the generic design if storage is unavailable */ }
    }
    setTheme(data);
    ready=true;
    reset();
    updateButton();
    $('#resetFields').addEventListener('click',reset);
    form.addEventListener('input',()=> { status(); alertUser(); render(); });
    form.addEventListener('submit',event=>event.preventDefault());
    new ResizeObserver(refreshPreview).observe(preview);
    $('#back').addEventListener('click',()=>$('.studio').scrollIntoView({block:'start'}));
    save.addEventListener('click',download);
    $('#profile').addEventListener('change',event=>{
      loadProfile(event.target.files[0]);
      event.target.value='';
    });
    $('#forget').addEventListener('click',()=>{
      try { localStorage.removeItem(storageKey); }
      catch { status('无法清除浏览器存储，请检查浏览器设置。',true); return; }
      setTheme(generic);
      status('已移除本机模板。');
    });
    if (theme===generic) status('首次使用可载入 TL 本地版 HTML，浏览器只记住模板。');
  } catch {
    status('模板未能加载，请刷新重试。',true);
    alertUser('请在系统浏览器中打开。');
  }
}
init();
