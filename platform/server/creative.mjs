import {effectiveProfilePage} from './profile-config.mjs';
import {resolvePageFonts,fontOptions} from './fonts.mjs';
import {renderNewsCreative} from './news-design.mjs';
import sharp from 'sharp';
import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {outbound} from './net.mjs';
import {AppError} from './errors.mjs';
import {renderProductCreative} from './product-design.mjs';
import {categoryLabel} from './content-policy.mjs';
import {isPlaceholderTitle,hasSalesPillPhrase} from './public-copy.mjs';
export const ratios={'1:1':[1080,1080],'4:5':[1080,1350],'9:16':[1080,1920],'16:9':[1280,720]};
export function rasterImage(bytes){return Buffer.isBuffer(bytes)&&(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||bytes[0]===255&&bytes[1]===216&&bytes[2]===255||bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'||['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString())||bytes.subarray(4,8).toString()==='ftyp'&&['avif','avis','mif1','mif2','msf1'].includes(bytes.subarray(8,12).toString()));}
const escape=s=>String(s||'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
function lines(text,max=27){const words=String(text||'').split(/\s+/),result=[''];for(const word of words){if((result.at(-1)+' '+word).length>max)result.push(word);else result[result.length-1]+=(result.at(-1)?' ':'')+word;}return result.slice(0,4);}
async function typography(text,{width,height,size=48,color='#17242a',weight='bold',page={},role='body'}){
 return sharp({text:{text:`<span foreground="${color}" weight="${weight}">${escape(text)}</span>`,...fontOptions(page,role,size),width,rgba:true,wrap:'word-char',spacing:8}}).resize({width,height,fit:'inside',withoutEnlargement:true}).png().toBuffer();
}
export async function renderCreative({post,page,product,background,sourcePhoto,brandLogo,website}){
 page=effectiveProfilePage(page);
 page={...page,designFonts:await resolvePageFonts(page)};
 const [width,height]=ratios[post.creative.ratio]||ratios['1:1'],accent=page.brand?.color||'#d75f49',news=['news','blog'].includes(post.type)&&!product,portrait=height>width,landscape=width>height,ink=page.profile_config?.typography_config?.palette?.text||(news?'#f7f6ef':'#18262b'),muted=news?'#bcc5c7':'#657377';
 const imageURL=product?.image_url||post.creative.sourceImage;let image=sourcePhoto;
 if(imageURL&&!image){const r=await outbound(imageURL,{maxBytes:12_000_000});if(!r.ok)throw new AppError(502,'The source photo could not be downloaded. Choose another photo or a text-only creative.');image=r.bytes;}
 if(image&&!rasterImage(image)||background&&!rasterImage(background)||brandLogo&&!rasterImage(brandLogo))throw new AppError(400,'Use a PNG, JPEG, WebP or GIF source image.');
 if(product)return applyProfileRendering(await renderProductCreative({post:{...post,creative:{...post.creative,...(page.profile_config?.typography_config?.layout?{style:page.profile_config.typography_config.layout}:{})}},page,product,background,sourcePhoto:image,brandLogo,website,width,height}),page);
 if(news)return applyProfileRendering(await renderNewsCreative({post,page,photo:image,brandLogo,website,width,height}),page);
 const personal=post.seo?.contentEngine?.version==='personal_v1'?post.seo.contentEngine:null;
 if(personal?.discovery){
  const newsPost=isPlaceholderTitle(post.title)?post:{...post,creative:{...post.creative,headline:String(post.title||'').trim()}};
  return applyProfileRendering(await renderNewsCreative({post:newsPost,page,photo:image,brandLogo,website,width,height}),page);
 }
 if(personal?.mode==='QURAN_SCIENCE'){
  const spec=personal.imageSpec||{};
  const rawHeadline=String(post.creative.headline||spec.headline_overlay||'').trim();
  const headline=!isPlaceholderTitle(rawHeadline)?rawHeadline:(!isPlaceholderTitle(post.title)?String(post.title).trim():'');
  const reference=String(spec.reference_overlay||post.creative.referenceOverlay||'').trim();
  const pad=Math.round(width*.08),layers=[];
  let grid='';
  for(let x=54;x<width;x+=54)grid+=`<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="#141414" stroke-opacity=".05"/>`;
  for(let y=54;y<height;y+=54)grid+=`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#141414" stroke-opacity=".05"/>`;
  layers.push({input:Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f9f7f2"/>${grid}</svg>`),left:0,top:0});
  const photoH=Math.round(height*.42),photoY=height-photoH;
  if(background){
   layers.push({input:await sharp(background,{limitInputPixels:40000000}).rotate().resize(width,photoH,{fit:'cover'}).grayscale().png().toBuffer(),left:0,top:photoY});
   layers.push({input:Buffer.from(`<svg width="${width}" height="${Math.round(height*.14)}"><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f9f7f2"/><stop offset="1" stop-color="#f9f7f2" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#fade)"/></svg>`),left:0,top:photoY});
  }else{
   const arch=(cx,w2,h2,fill,op)=>`<path d="M ${cx-w2} ${height} L ${cx-w2} ${height-h2+40} Q ${cx-w2} ${height-h2} ${cx} ${height-h2} Q ${cx+w2} ${height-h2} ${cx+w2} ${height-h2+40} L ${cx+w2} ${height} Z" fill="${fill}" opacity="${op}"/>`;
   layers.push({input:Buffer.from(`<svg width="${width}" height="${height}">${arch(width*.5,width*.20,photoH,'#ddd6c7',.85)}${arch(width*.28,width*.11,photoH*.72,'#e5dfd2',.9)}${arch(width*.72,width*.11,photoH*.72,'#e5dfd2',.9)}<circle cx="${width*.5}" cy="${height*.80}" r="${width*.035}" fill="#b8ae99"/></svg>`),left:0,top:0});
  }
  layers.push({input:await typography('"',{width:140,height:90,size:92,color:'#8a0f0f',weight:'bold',page}),left:pad,top:Math.round(height*.07)});
  if(headline)layers.push({input:await typography(headline,{width:Math.round(width*.84),height:Math.round(height*.36),size:58,color:'#161616',weight:'bold',page,role:'headline'}),left:pad,top:Math.round(height*.17)});
  if(reference){
   const refY=Math.round(height*.55);
   layers.push({input:Buffer.from(`<svg width="240" height="3"><rect width="240" height="3" fill="#161616" opacity=".65"/></svg>`),left:pad,top:refY});
   layers.push({input:await typography('— '+reference,{width:Math.round(width*.8),height:40,size:27,color:'#3d3d3d',page}),left:pad,top:refY+14});
  }
  const name=String(page.brand?.name||page.name||'').trim();
  if(name)layers.push({input:await typography(name,{width:Math.round(width*.4),height:34,size:22,color:background?'#e8eef0':'#8fa3ab',page}),left:Math.round(width*.58),top:height-52});
  return applyProfileRendering({bytes:await sharp({create:{width,height,channels:4,background:'#f9f7f2'}}).composite(layers).jpeg({quality:93,mozjpeg:true}).toBuffer(),width,height,sourcePhotoUsed:!!background,designVersion:'personal-islamic-v1',visibleText:[headline,reference].filter(Boolean)},page);
 }
 if(personal){
  const spec=personal.imageSpec||{};
  const rawHeadline=String(post.creative.headline||spec.headline_overlay||'').trim();
  const headline=!isPlaceholderTitle(rawHeadline)?rawHeadline:(!isPlaceholderTitle(post.title)?String(post.title).trim():'');
  const subline=String(spec.subline_overlay||'').trim(),pad=Math.round(width*.07);
  const motifText=`${spec.visual_concept||''} ${headline} ${post.title||''}`.toLowerCase();
  const motif=/finance|money|business|startup|entrepreneur|ব্যবসা|টাকা/.test(motifText)?'finance':/space|cosmos|astro|satellite|rocket|planet|মহাকাশ/.test(motifText)?'space':/code|coding|agent|\bai\b|artificial|software|developer|automation|terminal|কোড|এজেন্ট/.test(motifText)?'code':'calm';
  const motifSvg=motif==='code'?`<g opacity=".55"><rect x="${width*.58}" y="${height*.16}" width="${width*.34}" height="${height*.30}" rx="18" fill="#0b1c24" fill-opacity=".55" stroke="#67e8f9" stroke-opacity=".45" stroke-width="3"/><circle cx="${width*.62}" cy="${height*.205}" r="7" fill="#67e8f9"/><circle cx="${width*.65}" cy="${height*.205}" r="7" fill="#67e8f9" opacity=".6"/><rect x="${width*.62}" y="${height*.26}" width="${width*.20}" height="10" rx="5" fill="#67e8f9" opacity=".75"/><rect x="${width*.62}" y="${height*.315}" width="${width*.26}" height="10" rx="5" fill="#a5f3fc" opacity=".5"/><rect x="${width*.62}" y="${height*.37}" width="${width*.15}" height="10" rx="5" fill="#67e8f9" opacity=".65"/><circle cx="${width*.80}" cy="${height*.58}" r="34" fill="none" stroke="#67e8f9" stroke-opacity=".5" stroke-width="3"/><circle cx="${width*.80}" cy="${height*.58}" r="8" fill="#67e8f9"/></g>`
   :motif==='finance'?`<g opacity=".6"><rect x="${width*.60}" y="${height*.38}" width="${width*.06}" height="${height*.16}" rx="6" fill="#34d399" opacity=".55"/><rect x="${width*.69}" y="${height*.32}" width="${width*.06}" height="${height*.22}" rx="6" fill="#34d399" opacity=".7"/><rect x="${width*.78}" y="${height*.25}" width="${width*.06}" height="${height*.29}" rx="6" fill="#34d399" opacity=".85"/><path d="M ${width*.58} ${height*.40} L ${width*.72} ${height*.30} L ${width*.82} ${height*.34} L ${width*.92} ${height*.20}" fill="none" stroke="#a7f3d0" stroke-width="5" stroke-linecap="round"/></g>`
   :motif==='space'?`<g fill="#e0f2fe"><circle cx="${width*.70}" cy="${height*.22}" r="5"/><circle cx="${width*.82}" cy="${height*.30}" r="4"/><circle cx="${width*.62}" cy="${height*.36}" r="6"/><circle cx="${width*.88}" cy="${height*.18}" r="3"/><circle cx="${width*.76}" cy="${height*.44}" r="4"/><ellipse cx="${width*.78}" cy="${height*.32}" rx="${width*.16}" ry="${height*.07}" fill="none" stroke="#7dd3fc" stroke-opacity=".5" stroke-width="3" transform="rotate(-18 ${width*.78} ${height*.32})"/><circle cx="${width*.78}" cy="${height*.32}" r="26" fill="#38bdf8" opacity=".75"/></g>`
   :`<circle cx="${width*.82}" cy="${height*.34}" r="${width*.22}" fill="${accent}" opacity=".16"/><circle cx="${width*.68}" cy="${height*.58}" r="${width*.07}" fill="#ffffff" opacity=".08"/>`;
  const layers=[];
  if(background)layers.push({input:await sharp(background,{limitInputPixels:40000000}).resize(width,height,{fit:'cover'}).png().toBuffer(),left:0,top:0});
  else layers.push({input:Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="personal" cx="78%" cy="30%" r="90%"><stop stop-color="#274b57"/><stop offset=".55" stop-color="#14252d"/><stop offset="1" stop-color="#0b151b"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#personal)"/>${motifSvg}</svg>`),left:0,top:0});
  layers.push({input:Buffer.from(`<svg width="${width}" height="${height}"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#000000" stop-opacity=".08"/><stop offset=".55" stop-color="#000000" stop-opacity=".34"/><stop offset="1" stop-color="#000000" stop-opacity=".72"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#shade)"/></svg>`),left:0,top:0});
  layers.push({input:await typography(page.brand?.name||page.name,{width:width-pad*2,height:36,size:24,color:'#8fa3ab',page}),left:pad,top:44});
  const headY=Math.round(height*.30);
  layers.push({input:Buffer.from(`<svg width="76" height="8"><rect width="76" height="8" rx="4" fill="${accent}"/></svg>`),left:pad,top:headY-28});
  if(headline)layers.push({input:await typography(headline,{width:Math.round(width*.84),height:Math.round(height*.30),size:64,color:'#ffffff',weight:'bold',page,role:'headline'}),left:pad,top:headY});
  if(subline)layers.push({input:await typography(subline,{width:Math.round(width*.78),height:52,size:29,color:'#cfdadd',page}),left:pad,top:headY+Math.round(height*.22)});
  if(personal.mode==='PROMO'){
   const pill=String(post.creative.cta||'Message us for details');
   layers.push({input:Buffer.from(`<svg width="420" height="64"><rect width="100%" height="100%" rx="32" fill="${accent}"/></svg>`),left:pad,top:height-150});
   layers.push({input:await typography(pill,{width:380,height:40,size:25,color:'#ffffff',page}),left:pad+20,top:height-138});
  }
  const visibleText=[headline,subline,personal.mode==='PROMO'?String(post.creative.cta||'Message us for details'):''].filter(Boolean);
  return applyProfileRendering({bytes:await sharp({create:{width,height,channels:4,background:'#0b151b'}}).composite(layers).jpeg({quality:93,mozjpeg:true}).toBuffer(),width,height,sourcePhotoUsed:false,designVersion:'personal-v1',visibleText},page);
 }
 const layers=[],pad=Math.round(width*.06),headerY=50;
 const base=`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="studio" cx="75%" cy="36%" r="85%"><stop stop-color="#ffffff"/><stop offset=".62" stop-color="#f1eee5"/><stop offset="1" stop-color="#dce6df"/></radialGradient><linearGradient id="editorial" x2=".7" y2="1"><stop stop-color="#102a30"/><stop offset="1" stop-color="#111a22"/></linearGradient><radialGradient id="shadow"><stop stop-color="#17242a" stop-opacity=".22"/><stop offset="1" stop-color="#17242a" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="${news?'url(#editorial)':'url(#studio)'}"/>${news?`<rect x="${pad}" y="123" width="${width-pad*2}" height="2" fill="#ffffff" opacity=".15"/>`:`<circle cx="${width*.86}" cy="${height*.36}" r="${width*.39}" fill="${accent}" opacity=".065"/><path d="M ${width*.46} ${height*.83} Q ${width*.8} ${height*.61} ${width} ${height*.78} L ${width} ${height} L ${width*.46} ${height} Z" fill="#ffffff" opacity=".3"/>`}</svg>`;
 layers.push({input:Buffer.from(base),left:0,top:0});
 if(background&&!news){layers.push({input:await sharp(background,{limitInputPixels:40000000}).resize(width,height,{fit:'cover'}).png().toBuffer(),left:0,top:0});layers.push({input:Buffer.from(`<svg width="${width}" height="${height}"><defs><linearGradient id="readable"><stop stop-color="#f7f5ed" stop-opacity=".96"/><stop offset=".48" stop-color="#f7f5ed" stop-opacity=".84"/><stop offset="1" stop-color="#f7f5ed" stop-opacity=".12"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#readable)"/></svg>`),left:0,top:0});}
 // Preserve the original logo colours and alpha. A compact contrast plate is
 // chosen from the artwork; no forced recolouring or oversized white sticker.
 let brandX=pad;
 if(brandLogo){
  const originalStats=await sharp(brandLogo,{limitInputPixels:10000000}).stats(),cropped=await sharp(brandLogo,{limitInputPixels:10000000}).trim().png().toBuffer(),stats=await sharp(cropped).stats(),bright=stats.channels.slice(0,3).reduce((sum,c)=>sum+c.mean,0)/3>170,opaque=originalStats.channels.length<4||originalStats.channels[3].min===255,corner=await sharp(cropped).extract({left:0,top:0,width:1,height:1}).removeAlpha().raw().toBuffer(),plate=opaque&&corner[0]+corner[1]+corner[2]<100?'#111111':bright?'#17313a':'#ffffff';
  const logo=await sharp(cropped).resize(104,48,{fit:'inside',withoutEnlargement:false}).png().toBuffer(),m=await sharp(logo).metadata();
  layers.push({input:Buffer.from(`<svg width="128" height="68"><rect width="128" height="68" rx="12" fill="${plate}"/></svg>`),left:pad,top:30});
  layers.push({input:logo,left:pad+Math.round((128-m.width)/2),top:30+Math.round((68-m.height)/2)});brandX=pad+148;
 }
 layers.push({input:await typography(page.brand?.name||page.name,{width:width-brandX-pad,height:42,size:26,color:ink,page}),left:brandX,top:headerY});
 let photo,headline;
 if(news){
  photo=landscape?{x:Math.round(width*.49),y:155,w:Math.round(width*.46),h:height-235}:{x:pad,y:155,w:width-2*pad,h:Math.round(height*.47)};
  headline=landscape?{x:pad,y:225,w:Math.round(width*.37),h:height-330}:{x:pad,y:photo.y+photo.h+48,w:width-2*pad,h:height-photo.y-photo.h-160};
 }else{
  photo=portrait?{x:Math.round(width*.13),y:340,w:Math.round(width*.74),h:Math.round(height*.47)}:{x:Math.round(width*.47),y:Math.round(height*.2),w:Math.round(width*.48),h:Math.round(height*.64)};
  headline=portrait?{x:pad,y:160,w:width-2*pad,h:160}:{x:pad,y:Math.round(height*.24),w:Math.round(width*.38),h:Math.round(height*.3)};
 }
 if(image){
  if(!news)layers.push({input:Buffer.from(`<svg width="${photo.w}" height="100"><defs><radialGradient id="s"><stop stop-color="#17242a" stop-opacity=".2"/><stop offset="1" stop-color="#17242a" stop-opacity="0"/></radialGradient></defs><ellipse cx="${photo.w/2}" cy="50" rx="${photo.w*.45}" ry="38" fill="url(#s)"/></svg>`),left:photo.x,top:Math.min(height-160,photo.y+photo.h-55)});
  const input=sharp(image,{limitInputPixels:40000000}).rotate();if(!news&&(await sharp(image).metadata()).hasAlpha)input.trim();
  const bytes=await input.resize(photo.w,photo.h,{fit:news?'cover':'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
  layers.push({input:bytes,left:photo.x,top:photo.y});
 }
 const rawTitle=String(post.creative.headline||post.title||'').trim();
 const title=!isPlaceholderTitle(rawTitle)?rawTitle:String(post.caption||'').replace(/#[\p{L}\p{M}\p{N}_]+/gu,'').split('\n')[0].trim().slice(0,64);
 if(title)layers.push({input:await typography(title,{width:headline.w,height:Math.max(80,headline.h),size:news?58:56,color:ink,page,role:'headline'}),left:headline.x,top:headline.y});
 if(news){const category=await typography(categoryLabel(post.seo?.category||'general',page.language),{width:Math.round(width*.28),height:40,size:24,color:accent,page});const m=await sharp(category).metadata();layers.push({input:category,left:width-pad-m.width,top:52});}
 let domain=page.creative_policy?.websiteLabel||website?.url||'';try{const u=new URL(domain.includes('://')?domain:'https://'+domain);domain=u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');}catch{domain='';}
 const explicitCta=hasSalesPillPhrase(post.creative.cta)&&post.seo?.contentEngine?.mode!=='PROMO'?'':post.creative.cta;
 const cta=(news&&domain)||explicitCta||(news?(page.language==='English'?'THE STORY, CLEARLY':'সংবাদ সংক্ষেপ'):page.creative_policy?.goal==='sales'?'Explore & order':null);
 const footerY=height-110,footerWidth=Math.min(width-pad*2,news?width-pad*2:420);
 if(!news&&cta)layers.push({input:Buffer.from(`<svg width="${footerWidth}" height="66"><rect width="100%" height="100%" rx="33" fill="#182c31"/></svg>`),left:pad,top:footerY});
 if(cta)layers.push({input:await typography(cta,{width:footerWidth-40,height:40,size:news?23:25,color:news?muted:'#ffffff',page}),left:pad+(news?0:22),top:footerY+17});
 else if(!news){const footer=String(page.brand?.name||page.name||'').trim();if(footer)layers.push({input:await typography(footer,{width:width-pad*2,height:36,size:23,color:muted,page}),left:pad,top:footerY+18});}
 if(news)layers.push({input:Buffer.from(`<svg width="${width}" height="8"><rect width="${width}" height="8" fill="${accent}"/></svg>`),left:0,top:height-8});
 const output=sharp({create:{width,height,channels:4,background:'#ffffff'}}).composite(layers).jpeg({quality:93,mozjpeg:true});
 if(background&&!news)output.withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType></rdf:Description></rdf:RDF></x:xmpmeta>');
 return applyProfileRendering({bytes:await output.toBuffer(),width,height,sourcePhotoUsed:!!image,designVersion:'studio-v5'},page);
}
// Apply common profile framing to specialized product/news layouts as well.
// Existing metadata and dimensions are retained; no source image is fetched here.
export async function applyProfileRendering(result,page){
 const config=page.profile_config?.typography_config||{};
 if(config.padding===undefined&&!config.watermark&&!config.palette&&!config.layout)return result;
 const {width,height}=result,pad=Math.min(config.padding??(config.layout==='minimal'?80:config.layout==='bold'?16:config.layout==='editorial'?32:0),Math.floor(Math.min(width,height)/4)),layers=[];
 layers.push({input:await sharp(result.bytes).resize(width-2*pad,height-2*pad,{fit:'fill'}).png().toBuffer(),left:pad,top:pad});
 if(config.palette?.primary)layers.push({input:Buffer.from(`<svg width="${width}" height="8"><rect width="100%" height="100%" fill="${config.palette.primary}"/></svg>`),left:0,top:0});
 if(config.watermark){
  const mark=await typography(config.watermark,{width:width-32,height:32,size:18,color:config.palette?.text||'#ffffff',page,role:'body'}),meta=await sharp(mark).metadata();
  layers.push({input:mark,left:Math.round((width-meta.width)/2),top:height-meta.height-8});
 }
 const originalMetadata=await sharp(result.bytes).metadata(),output=sharp({create:{width,height,channels:4,background:config.palette?.background||'#17242a'}}).composite(layers).jpeg({quality:94});
 if(originalMetadata.xmp)output.withXmp(Buffer.isBuffer(originalMetadata.xmp)?originalMetadata.xmp.toString('utf8'):String(originalMetadata.xmp));
 const bytes=await output.toBuffer();
 return {...result,bytes,visibleText:[...(result.visibleText||[]),...(config.watermark?[config.watermark]:[])],profileTypographyApplied:true};
}
export async function saveAsset(workspaceId,postId,creative){
 const id=randomUUID(),mime=creative.mime||'image/jpeg',dir=new URL('../.local/assets/'+workspaceId+'/',import.meta.url);await mkdir(dir,{recursive:true});const path=new URL(id+(mime==='video/mp4'?'.mp4':mime==='image/png'?'.png':'.jpg'),dir);await writeFile(path,creative.bytes);return {id,path:fileURLToPath(path),mime,width:creative.width,height:creative.height};
}
