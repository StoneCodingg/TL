'use strict';
const $ = selector => document.querySelector(selector);
const form = $('.editor form');
const preview = $('#card');
const card = document.createElement('canvas');
card.width = 2000; card.height = 2240;
const save = $('#save');
const controls = ['person','role','phone','mail','web'];
const slots = [];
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

const main = $('main');

function templateFrom(text) {
  const obj = JSON.parse(text);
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

const unlock = $('#unlock');
const password = $('#pass');
const enter = $('#enter');
const reveal = $('#reveal');
const errorHint = $('#passError');
let checking = false;

function showPrompt(title, detail, canUnlock = false) {
  ready = false;
  updateButton();
  main.hidden = true;
  $('#lock').hidden = true;
  $('#accessTitle').textContent = title;
  $('#accessText').textContent = detail;
  $('#access').hidden = false;
  unlock.hidden = !canUnlock;
}

function maskPassword(mask) {
  password.type = mask ? 'password' : 'text';
  reveal.textContent = mask ? '显示' : '隐藏';
  reveal.setAttribute('aria-label', reveal.textContent+'密码');
  reveal.setAttribute('aria-pressed', String(!mask));
}

function packLink(fragment) {
  if (!/^#[A-Za-z0-9_-]{43}$/.test(fragment)) return null;
  const raw = fragment.slice(1).replaceAll('-', '+').replaceAll('_', '/');
  const decoded = atob(raw);
  // Reject alternative encodings with unused bits set.
  return btoa(decoded).slice(0,-1) === raw ? Uint8Array.from(decoded, c=>c.charCodeAt(0)) : null;
}

async function openLink(fragment, secret) {
  const enc = new TextEncoder();
  const bytes = Uint8Array.from(atob(sealedTemplate), c=>c.charCodeAt(0));
  // Existing bookmarks use the original, pre-upgrade link. Never distribute
  // its key in new links: derive the new part in the forward direction only.
  let link = packLink(fragment);
  if (!link || bytes.length < 45) throw new Error('Invalid input');
  if (new URLSearchParams(location.search).get('v') === '2') {
    link = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('TL-v3:'+fragment.slice(1))));
  }
  const pass = enc.encode(secret);
  const material = new Uint8Array(link.length + pass.length);
  material.set(link);
  material.set(pass, link.length);
  pass.fill(0);
  const base = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveKey']);
  material.fill(0);
  const key = await crypto.subtle.deriveKey({
    name:'PBKDF2', salt:bytes.subarray(0,16), iterations:600000, hash:'SHA-256'
  }, base, {name:'AES-GCM', length:256}, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt(
    {name:'AES-GCM', iv:bytes.subarray(16,28)}, key, bytes.subarray(28)
  );
  const data = templateFrom(new TextDecoder().decode(plain));
  new Uint8Array(plain).fill(0);
  return decodeTheme(data);
}

function startTemplate() {
  password.value = '';
  maskPassword(true);
  if (!packLink(location.hash)) {
    showPrompt('请使用专用链接打开','请打开包含 # 和后续字符的完整链接。');
  } else if (!window.crypto?.subtle || typeof sealedTemplate !== 'string') {
    showPrompt('无法加载名片','请通过 HTTPS 打开完整链接，或刷新页面重试。');
  } else {
    showPrompt('请输入访问密码','解锁后即可填写信息并下载名片。',true);
  }
}

async function submitPassword(event) {
  event.preventDefault();
  if (checking || ready || unlock.hidden) return;
  if (!password.value) {
    errorHint.textContent = '请输入访问密码。';
    password.focus();
    return;
  }
  const fragment = location.hash;
  errorHint.textContent = '';
  checking = true;
  enter.disabled = password.disabled = reveal.disabled = true;
  enter.textContent = '正在解锁…';
  const pending = openLink(fragment,password.value);
  password.value = '';
  maskPassword(true);
  try {
    const data = await pending;
    if (location.hash !== fragment) return;
    Card.build(data);
    theme = data;
    ready = true;
    reset();
    $('#access').hidden = true;
    $('#lock').hidden = false;
    main.hidden = false;
    refreshPreview();
    updateButton();
    window.scrollTo(0,0);
  } catch {
    ready = false;
    errorHint.textContent = '密码不正确或链接无效，请重试。';
  } finally {
    checking = false;
    enter.disabled = password.disabled = reveal.disabled = false;
    enter.textContent = '解锁名片';
    if (!ready) password.focus();
  }
}

function lockPage() {
  ready = false;
  main.hidden = true;
  updateButton();
  password.value = '';
  form.reset();
  location.reload();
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
  $('#resetFields').addEventListener('click',reset);
  form.addEventListener('input',()=> { status(); alertUser(); render(); });
  form.addEventListener('submit',event=>event.preventDefault());
  new ResizeObserver(refreshPreview).observe(preview);
  $('#back').addEventListener('click',()=>$('.studio').scrollIntoView({block:'start'}));
  save.addEventListener('click',download);
  unlock.addEventListener('submit',submitPassword);
  reveal.addEventListener('click',()=>{ maskPassword(password.type === 'text'); password.focus(); });
  password.addEventListener('input',()=>{ errorHint.textContent = ''; });
  $('#lock').addEventListener('click',lockPage);
  window.addEventListener('hashchange',lockPage);
  window.addEventListener('pagehide',()=>{
    password.value = '';
    if (ready) main.hidden = true;
  });
  window.addEventListener('pageshow',event=>{ if (event.persisted) lockPage(); });
  try {
    await document.fonts.load('700 128px Montserrat');
    await startTemplate();
  } catch {
    showPrompt('页面加载失败','请刷新页面或在系统浏览器中重试。');
  }
}
init();
