'use strict';

// Both the preview and the downloaded image use this 2 × (2000 × 1120) canvas.
const Card = (() => {
  const navy = '#071940', lime = '#e3fa3c';
  const icons = {
    phone: 'M6.6 10.8a15.7 15.7 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.27.2 2.48.57 3.6a1 1 0 0 1-.25 1Z',
    mail: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2Zm0 4 8 5 8-5V6l-8 5-8-5Z',
    web: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 17.94A8 8 0 0 1 4.25 10L9 14.7V17a2 2 0 0 0 2 2Zm6.9-2.52A2 2 0 0 0 16 16h-1v-3a1 1 0 0 0-1-1H8.7v-2H11a1 1 0 0 0 1-1V7h2a2 2 0 0 0 2-2v.07a8 8 0 0 1 1.9 12.35Z',
    pin: 'M12 2a7.1 7.1 0 0 0-7.1 7.1C4.9 14.4 12 22 12 22s7.1-7.6 7.1-12.9A7.1 7.1 0 0 0 12 2Zm0 4.4a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4Z'
  };
  const fontFamily = 'Montserrat, "PingFang SC", "Microsoft YaHei", sans-serif';
  let base;

  function dot(ctx,x,y,r,color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Keep the requested tracking, scaling only the fields that would collide.
  function type(ctx, text, x, y, maxWidth, size, weight, color, em=0, align='left') {
    if (!text) return;
    ctx.save();
    ctx.textAlign = align;
    ctx.fillStyle = color;
    const setFont = px => {
      ctx.font = weight + ' ' + px + 'px ' + fontFamily;
      ctx.letterSpacing = (em * px) + 'px';
    };
    setFont(size);
    const width = ctx.measureText(text).width;
    if (width > maxWidth) setFont(Math.floor(size * maxWidth / width));
    ctx.fillText(text, x, y, maxWidth);
    ctx.restore();
  }

  function contact(ctx, kind, value, y) {
    dot(ctx, 188, y, 44, '#e3fa3c1c');
    ctx.save();
    ctx.translate(164, y-24);
    ctx.scale(2, 2);
    ctx.fillStyle = lime;
    ctx.fill(new Path2D(icons[kind]), 'evenodd');
    ctx.restore();
    ctx.font = '450 30px ' + fontFamily;
    if ((kind === 'mail' || kind === 'web') && ctx.measureText(value).width > 740) {
      const at = value.indexOf('@');
      const cut = at > value.length*.32 && at < value.length*.68 ? at : Math.floor(value.length/2);
      type(ctx, value.slice(0,cut), 264, y-5, 740, 32, 450, '#f4f6fd');
      type(ctx, value.slice(cut), 264, y+34, 740, 32, 450, '#f4f6fd');
    } else {
      type(ctx, value, 264, y+15, 740, 40, 450, '#f4f6fd');
    }
  }

  function build(theme) {
    base = document.createElement('canvas');
    base.width = 2000; base.height = 2240;
    const ctx = base.getContext('2d');
    ctx.beginPath();
    ctx.roundRect(0,0,2000,theme.logo ? 2240 : 1120,56);
    ctx.clip();
    const blue = ctx.createLinearGradient(0,0,1750,1120);
    blue.addColorStop(0,'#061743');
    blue.addColorStop(0.55,'#030f36');
    blue.addColorStop(1,'#102857');
    ctx.fillStyle = blue;
    ctx.fillRect(0,0,2000,1120);
    ctx.fillStyle = lime;
    ctx.fillRect(0,0,2000,12);
    const white = ctx.createLinearGradient(0,1120,2000,2240);
    white.addColorStop(0,'#fcfcf9');
    white.addColorStop(1,'#f0f3f6');
    ctx.fillStyle = white;
    ctx.fillRect(0,1120,2000,1120);

    if (theme.logo) {
      const width = 584;
      ctx.drawImage(theme.logo,1856-width,112,width,width * theme.logo.height / theme.logo.width);
    } else {
      type(ctx, 'TL',1856,241,450,128,750,'white',0,'right');
    }
    type(ctx, theme.company,1856,356,900,35,400,'#dce2f1',.01,'right');

    if (theme.product) {
      // Transparent product render. Its front corner sits at the bottom trim.
      ctx.save();
      ctx.imageSmoothingQuality = 'high';
      const glow = ctx.createRadialGradient(1500,770,0,1500,770,615);
      glow.addColorStop(0,'#719de459');
      glow.addColorStop(1,'#719de400');
      ctx.fillStyle = glow;
      ctx.fillRect(850,140,1150,980);
      ctx.drawImage(theme.product,924,393,1140,760);
      ctx.restore();
    }
    type(ctx,theme.title,144,1308,1700,42,700,navy,.22);
    type(ctx,theme.slogan[0],144,1408,1690,56,300,navy);
    type(ctx,theme.slogan[1],144,1476,1690,56,600,navy);
    type(ctx,theme.location,144,1544,1700,38,400,'#60728b',.1);
    theme.range.forEach((item,i) => {
      dot(ctx,152,1846 + i*64,8,'#98b21a');
      type(ctx,item,188,1860 + i*64,772,38,400,'#33425b');
    });
  }

  function paint(canvas, fields, theme, codes) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(base,0,0);
    type(ctx,fields.person.toUpperCase(),144,256,1040,128,700,'#fafbf7',.04);
    const role = fields.role.toUpperCase();
    if (role.length>29 && role.includes(' ')) {
      const split = role.indexOf(' ', Math.floor(role.length/2)-5);
      if (split>=0) {
        type(ctx,role.slice(0,split),144,356,765,38,600,lime,.16);
        type(ctx,role.slice(split+1),144,411,765,38,600,lime,.16);
      } else type(ctx,role,144,356,765,42,600,lime,.12);
    } else type(ctx,role,144,356,765,42,600,lime,.22);
    const rows = [['phone',fields.phone], ['mail',fields.mail], ['web',fields.web], ['pin',theme.address]].filter(r => r[1]);
    rows.forEach(([kind,value], i) => contact(ctx, kind, value,1016-(rows.length-1-i)*111));
    const single = !theme.logo;
    const side = single && codes.length===2 ? 350 : 404;
    const top = single ? 980-side : 1664;
    codes.forEach(({image,label},i) => {
      const x = 1856-side-(codes.length-1-i)*(side+26);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x,top,side,side,18);
      ctx.clip();
      ctx.fillStyle = 'white';
      ctx.fillRect(x,top,side,side);
      ctx.imageSmoothingEnabled = single;
      ctx.drawImage(image,x,top,side,side);
      ctx.restore();
      type(ctx,label,x+side/2,top+side+58,side,32,500,single?'#dbe4f5':'#49576b',.105,'center');
    });
    canvas.setAttribute('aria-label',[fields.person,fields.role, ...rows.map(row => row[1]), ...codes.map(c=>c.label)].join(' · '));
  }
  return {build,paint};
})();
