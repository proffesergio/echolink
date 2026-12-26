import {fontOptions} from './fonts.mjs';
import sharp from 'sharp';
import {categoryLabel} from './content-policy.mjs';
import {productLogo} from './brand.mjs';
const escape=s=>String(s||'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export function newsHeadline(post){
 const title=(post.creative?.headline||post.title||'').trim(),words=title.split(/\s+/),requested=post.creative?.highlight?.trim();
 const highlight=requested&&title.includes(requested)?requested:words.slice(0,Math.max(1,Math.ceil(words.length*.4))).join(' '),color=/^#[a-f0-9]{6}$/i.test(post.creative?.highlightColor||'')?post.creative.highlightColor:'#ffe45a',at=title.indexOf(highlight);
 return {title,highlight,color,markup:escape(title.slice(0,at))+`<span foreground="${color}">${escape(highlight)}</span>`+escape(title.slice(at+highlight.length))};
}
export async function renderNewsCreative({post,page,photo,brandLogo,website,width,height}){
 const layers=[],pad=Math.round(width*.06),landscape=width>height,photoY=Math.round(height*(landscape?.40:.44)),photoH=height-photoY,palette=page.profile_config?.typography_config?.palette||{},ink=palette.text||'#ffffff',paper=palette.background||'#080b0d',headline=newsHeadline({...post,creative:{...post.creative,highlightColor:post.creative?.highlightColor||palette.primary}}),accent=palette.primary||'#173e43',personalEngine=post.seo?.contentEngine?.version==='personal_v1'?post.seo.contentEngine:null;
 const svg=(body,w=width,h=height,left=0,top=0)=>layers.push({input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`),left,top});
 const typographyText=async(text,{width:tw,height:th,size=24,color='#111827',weight='normal',page:pg=page}={})=>sharp({text:{text:`<span foreground="${color}" weight="${weight}">${escape(text)}</span>`,...fontOptions(pg,'body',size),width:tw,rgba:true,wrap:'word-char',spacing:6}}).resize({width:tw,height:th,fit:'inside',withoutEnlargement:true}).png().toBuffer();
 if(personalEngine?.discovery){
  // Personal cover story: full-bleed source photo, truthful source card and a
  // highlighted headline — the editorial-card pattern readers already know,
  // without fabricated social posts, logos or faces.
  const coverCategory=categoryLabel(post.seo?.contentEngine?.discovery?.category||post.seo?.category||'general',personalEngine.language==='en'?'English':page.language);
  const coverDate=new Intl.DateTimeFormat(personalEngine.language==='en'?'en-GB':'bn-BD',{timeZone:page.timezone||'Asia/Dhaka',day:'numeric',month:'short',year:'numeric'}).format(new Date(post.created_at||Date.now()));
  if(photo)layers.push({input:await sharp(photo,{limitInputPixels:40000000}).rotate().resize(width,height,{fit:'cover'}).png().toBuffer(),left:0,top:0});
  else svg(`<defs><radialGradient id="coverbg" cx="75%" cy="25%" r="95%"><stop stop-color="#274b57"/><stop offset=".55" stop-color="#14252d"/><stop offset="1" stop-color="#080b0d"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#coverbg)"/>`);
  svg(`<defs><linearGradient id="coverfade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#080b0d" stop-opacity=".38"/><stop offset=".38" stop-color="#080b0d" stop-opacity=".05"/><stop offset=".62" stop-color="#080b0d" stop-opacity=".45"/><stop offset="1" stop-color="#080b0d" stop-opacity=".92"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#coverfade)"/>`);
  const coverName=await sharp({text:{text:`<span foreground="#9fb3ba" weight="bold">${escape(page.brand?.name||page.name)}</span>`,...fontOptions(page,'body',26,'Segoe UI'),width:Math.round(width*.4),rgba:true}}).png().toBuffer();layers.push({input:coverName,left:pad,top:36});
  const metaText=await sharp({text:{text:`<span foreground="#d7dee2">${escape(coverDate)}\n${escape(coverCategory)}</span>`,...fontOptions(page,'body',22),width:Math.round(width*.4),align:'right',spacing:8,rgba:true}}).png().toBuffer(),mm2=await sharp(metaText).metadata();layers.push({input:metaText,left:width-pad-mm2.width,top:36});
  const sourceTitle=String(post.seo?.contentEngine?.discovery?.sourceTitle||post.title||'').trim();
  let sourceHost='';try{sourceHost=new URL(post.source_url||'').hostname.replace(/^www\./,'');}catch{sourceHost=String(post.seo?.contentEngine?.discovery?.feedName||'');}
  if(sourceTitle){
   const cardW=Math.round(width*.44),cardH=Math.round(height*.20),cardX=width-pad-cardW,cardY=Math.round(height*.30);
   svg(`<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="18" fill="#ffffff" opacity=".96"/>`,cardW,cardH,0,0);
   layers[layers.length-1]={input:Buffer.from(`<svg width="${cardW}" height="${cardH}"><rect width="100%" height="100%" rx="18" fill="#ffffff" opacity=".96"/></svg>`),left:cardX,top:cardY};
   if(sourceHost)layers.push({input:await typographyText(sourceHost,{width:cardW-48,height:32,size:22,color:'#111827',weight:'bold',page}),left:cardX+24,top:cardY+18});
   layers.push({input:await typographyText(sourceTitle,{width:cardW-48,height:cardH-70,size:25,color:'#1f2937',page}),left:cardX+24,top:cardY+52});
  }
  const coverHeadline=await sharp({text:{text:`<span foreground="#ffffff" weight="bold">${headline.markup}</span>`,...fontOptions(page,'headline',56),width:width-pad*2,rgba:true,spacing:10,wrap:'word-char'}}).resize({width:width-pad*2,height:Math.round(height*.26),fit:'inside',withoutEnlargement:true}).png().toBuffer(),chm=await sharp(coverHeadline).metadata();
  layers.push({input:coverHeadline,left:pad,top:height-Math.round(height*.30)-chm.height});
  svg(`<rect width="${width}" height="8" fill="${accent}"/>`,width,8,0,height-8);
  return {bytes:await sharp({create:{width,height,channels:3,background:paper}}).composite(layers).jpeg({quality:94}).toBuffer(),width,height,sourcePhotoUsed:!!photo,brandLogoUsed:false,designVersion:'personal-cover-v1',headlineHighlight:headline.highlight,headlineColor:headline.color,visibleText:[headline.title,coverCategory,sourceTitle].filter(Boolean)};
 }
 svg(`<rect width="100%" height="100%" fill="${paper}"/>`);
 if(photo)layers.push({input:await sharp(photo,{limitInputPixels:40000000}).rotate().resize(width,photoH,{fit:'cover'}).png().toBuffer(),left:0,top:photoY});
 svg(`<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${paper}"/><stop offset=".32" stop-color="${paper}" stop-opacity=".15"/><stop offset=".68" stop-color="${paper}" stop-opacity="0"/><stop offset="1" stop-color="${paper}" stop-opacity=".78"/></linearGradient></defs><rect width="${width}" height="${photoH}" fill="url(#shade)"/>`,width,photoH,0,photoY);
 if(brandLogo){
  const scale=width/1080,logoWidth=Math.round(Math.max(48,Math.min(200,Number(page.brand?.logoLightWidth)||104))*scale);
  // Explicit light artwork takes precedence. Adaptive treatment applies only
  // to the original transparent mark, just as it does on product creatives.
  const prepared=await productLogo(brandLogo,{dark:true,mode:page.brand?.logoLightAssetId?'original':page.brand?.logoMode||'original',width:logoWidth});
  const logo=await sharp(prepared).resize({width:logoWidth,height:Math.round(height*.1),fit:'inside',withoutEnlargement:true}).png().toBuffer();
  layers.push({input:logo,left:pad,top:Math.round(height*.025)});
 }
 else{const logo=await sharp({text:{text:`<span foreground="${personalEngine?'#8fa3ab':ink}" weight="bold">${escape(page.name)}</span>`,...fontOptions(page,'body',27,'Segoe UI'),width:Math.round(width*.4),rgba:true}}).png().toBuffer();layers.push({input:logo,left:pad,top:30});}
 const cardLanguage=personalEngine?.language==='en'||personalEngine?.language==='bn'?personalEngine.language:page.language;
 const category=categoryLabel(post.seo?.category||post.seo?.contentEngine?.discovery?.category||'general',cardLanguage==='en'?'English':cardLanguage),stamp=new Intl.DateTimeFormat(cardLanguage==='en'?'en-GB':'bn-BD',{timeZone:page.timezone||'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'}).format(new Date(post.created_at||Date.now()));
 const meta=await sharp({text:{text:`<span foreground="#bfc8cd">${escape(stamp)}\n${escape(category)}</span>`,...fontOptions(page,'body',22),width:Math.round(width*.55),align:'right',spacing:10,rgba:true}}).png().toBuffer(),mm=await sharp(meta).metadata();layers.push({input:meta,left:width-pad-mm.width,top:Math.round(height*.04)});
 const headingY=Math.round(height*(landscape?.20:.18)),maxH=Math.round(height*(landscape?.32:.30)),heading=await sharp({text:{text:`<span foreground="${ink}" weight="bold">${headline.markup}</span>`,...fontOptions(page,'headline',landscape?48:64),width:width-pad*2,rgba:true,align:'center',spacing:12,wrap:'word-char'}}).resize({width:width-pad*2,height:maxH,fit:'inside',withoutEnlargement:true}).png().toBuffer(),hm=await sharp(heading).metadata();layers.push({input:heading,left:Math.round((width-hm.width)/2),top:headingY});
 let domain=page.creative_policy?.websiteLabel||website?.url||'';try{const u=new URL(domain.includes('://')?domain:'https://'+domain);domain=u.hostname.replace(/^www\./,'');if(domain==='fabrything.com'&&u.pathname.startsWith('/nobleseek'))domain='nobleseek.fabrything.com';}catch{domain='';}
 const pillText=personalEngine?'':page.website_publishing&&page.creative_policy?.linkComments?.enabled?'বিস্তারিত জানতে প্রথম কমেন্ট দেখুন':'সংবাদ আপডেট';
 if(pillText){const pill=await sharp({text:{text:`<span foreground="#172b31" weight="bold">${escape(pillText)}</span>`,...fontOptions(page,'body',24),width:width-pad*2-42,align:'center',rgba:true}}).png().toBuffer(),pm=await sharp(pill).metadata(),pw=pm.width+42,ph=pm.height+22,py=height-115-ph;svg(`<rect width="${pw}" height="${ph}" rx="${ph/2}" fill="#ffffff"/>`,pw,ph,Math.round((width-pw)/2),py);layers.push({input:pill,left:Math.round((width-pm.width)/2),top:py+11});}
 svg(`<rect width="${width}" height="64" fill="${accent}"/>`,width,64,0,height-64);
 if(domain){const footer=await sharp({text:{text:`<span foreground="${ink}">${escape(domain)}</span>`,...fontOptions(page,'body',24,'Segoe UI'),width:width-pad*2,align:'center',rgba:true}}).png().toBuffer(),m=await sharp(footer).metadata();layers.push({input:footer,left:Math.round((width-m.width)/2),top:height-48});}
 const credit=String(page.creative_policy?.editorial?.imageCredit||'').trim();if(photo&&credit){const label=await sharp({text:{text:`<span foreground="#dddddd">${escape(credit)}</span>`,...fontOptions(page,'body',15),width:width-pad*2,align:'right',rgba:true}}).png().toBuffer(),cm=await sharp(label).metadata();layers.push({input:label,left:width-pad-cm.width,top:height-85-cm.height});}
 return {bytes:await sharp({create:{width,height,channels:3,background:paper}}).composite(layers).jpeg({quality:94}).toBuffer(),width,height,sourcePhotoUsed:!!photo,brandLogoUsed:!!brandLogo,designVersion:'studio-v8',headlineHighlight:headline.highlight,highlightColor:headline.color,profilePalette:{background:paper,text:ink,primary:accent},visibleText:[category,headline.title,pillText,domain]};
}
