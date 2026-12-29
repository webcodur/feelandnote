import {sameReservation} from './lib/same-reservation.mjs';
// One background native-editor transaction. No model calls or prose generation.
// --article=<prepared JSON> [--apply] [--review] . Default: insert/check without saving.
import fs from 'node:fs';
import {formattedTextHtml,BODY_STYLE_VERSION} from './lib/formatted-text.mjs';
import {textsDigest,articleTexts} from './lib/body-baseline.mjs';
import {preserveNativeTags,sameSavedPublishSettings} from './lib/preserve-native-tags.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {ASSETS} from '../blog-assets.mjs';
import {getBrowser} from './lib/browser.mjs';
import {createExistingEditor} from './lib/existing-editor.mjs';
import {compileUnifiedArticle,UNIFIED_ARTICLE,textPresentation,canonicalHttpHref,servicePostUrl,isVerifiedSelectionOnlyInstitution,unifiedFlow,opLinks,linkHtml} from './lib/unified-article.mjs';
import {readParagraphPresentation,assertParagraphPresentation} from './lib/unified-typography.mjs';
import {prepareImages,clearBody,leaveFullListTable,centerTitle,assertCenteredTitle,centerDividers} from './apply-institution-revisions.mjs';
import {editorialReservation} from './apply-editorial-changes.mjs';
import {readSnapshot,setRepresentative,closePublishPanel} from './repair-institution-images.mjs';
import {insertImage,insertDivider,insertQuote} from './publish-drafts.mjs';
import {assertPublishOptions} from './lib/publish-options.mjs';
import {createEditorialEditor} from './lib/editorial-editor.mjs';
import {verifyUnifiedPublic} from './lib/unified-public.mjs';
import {savePreparedPreview} from './lib/unified-preview.mjs';
import {listTableHtml,PERSON_FULL_LIST} from './lib/person-full-list.mjs';
import {compileCuratedGuide,CURATED_GUIDE} from './lib/curated-guide-article.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),read=f=>JSON.parse(fs.readFileSync(f,'utf8')),write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function assertUnifiedSnapshot(article,snapshot,table,prepared,anchorTargets={}){
 const text=article.operations.filter(o=>['text','link'].includes(o.kind)&&o.placement!=='cover-caption'&&!o.quote).map(o=>o.text);
 if(snapshot.title!==article.title||!same(snapshot.text,text))throw Error('Complete unified title/body differs');
 const expectedFlow=unifiedFlow(article).map(o=>['image','table'].includes(o.kind)?{kind:o.kind}:o.kind==='imageStrip'?{kind:o.kind,count:o.indexes.length}:o);
 const actualFlow=snapshot.flow.flatMap(o=>o.kind==='se-text'?(o.paragraphs??[]).filter(Boolean).map(text=>({kind:'text',text})):o.kind==='image'?[{kind:'image'}]:o.kind==='imageStrip'?[{kind:'imageStrip',count:o.sources.length}]:o.kind==='se-horizontalLine'?[{kind:'divider'}]:o.kind==='se-table'?[{kind:'table'}]:o.kind==='se-quotation'?[{kind:'quote',paragraphs:(o.paragraphs??[]).filter(t=>t!=='출처 입력')}]:[{kind:o.kind}]);
 if(!same(expectedFlow,actualFlow))throw Error('Unified component order/type differs or legacy media remain');
 const wantedTables=article.operations.filter(o=>o.kind==='table').flatMap(o=>[o.columns,...o.rows]);if(!same(table,wantedTables))throw Error('Complete selection or reading list table differs');
 const links=article.operations.filter(o=>o.kind==='link').flatMap(opLinks).map(o=>({text:o.text,href:canonicalHttpHref(o.href.startsWith('#')?anchorTargets[o.href]:o.href)}));
 if(!same(snapshot.links.map(l=>({text:l.text,href:canonicalHttpHref(l.href)})),links))throw Error('Visible link labels or destinations differ');
 const images=article.operations.filter(o=>o.kind==='image');for(const [i,op]of images.entries()){const next=article.operations[article.operations.indexOf(op)+1],caption=next?.placement==='cover-caption'?[next.text]:[];if(!same(snapshot.images[i]?.caption,caption))throw Error('Cover purchase caption differs');}if(images.length!==snapshot.images.length||images.length!==prepared.length)throw Error('Unified image count differs');
 for(const [i,image]of snapshot.images.entries()){if(!image.src.includes(prepared[i].marker)||(images[i].strip?image.componentKind!=='imageStrip':Number(image.width)!==images[i].width||image.align!=='se-section-align-center')||image.naturalWidth<=0||image.naturalWidth>prepared[i].widthOriginal||Math.abs(image.naturalHeight-image.naturalWidth*prepared[i].heightOriginal/prepared[i].widthOriginal)>1||image.representative!==(i===0))throw Error('Unified image identity, geometry, alignment or representative differs');}
}
// 표의 회색 줄(국내에서 읽을 수 없는 책). 뒤쪽 muted 줄과 제자리 mutedRows 줄이 글자색까지 원고와 같은지 본다. 빈 칸(저자 없음 등)은 글자 상자가 없어 건너뛴다(26.11.16 인하대 실측).
export async function assertMutedRows(page,article){
 const gray='rgb('+PERSON_FULL_LIST.mutedColor.slice(1).match(/../g).map(h=>parseInt(h,16)).join(', ')+')';
 const wanted=article.operations.filter(o=>o.kind==='table').flatMap(o=>o.rows.map((_,k)=>k>=o.rows.length-(o.muted??0)||(o.mutedRows??[]).includes(k)));
 const actual=await page.$$eval('.se-component.se-table',(tables,gray)=>tables.flatMap(t=>[...t.querySelectorAll('tr')].slice(1).map(r=>[...r.querySelectorAll('td')].filter(td=>td.textContent.replace(/\u200b/g,'').trim()).every(td=>{const spans=[...td.querySelectorAll('span')].filter(s=>s.textContent.replace(/​/g,'').trim());return spans.length>0&&spans.every(s=>getComputedStyle(s).color===gray);}))),gray);
 if(!same(actual,wanted))throw Error('Gray rows for works unavailable in Korean differ');
}
export async function assertTypography(page,article){
 const actual=await page.evaluate(readParagraphPresentation,'.se-component.se-text:not(.se-documentTitle) .se-text-paragraph, .se-component.se-quotation .se-text-paragraph, .se-component.se-image .se-caption .se-text-paragraph');assertParagraphPresentation(article,actual);
}
export function fragment(ops) {
 return ops.map(op => {
  const presentation = textPresentation(op);
  const style = `font-family:나눔고딕,sans-serif;font-size:${presentation.size}px;line-height:1.7;text-align:${presentation.align};`;
  let value = esc(op.text).replace(/\n/g, '<br>');
  if (op.kind === 'link') value = linkHtml(op, esc);
  else if (op.formattedText) value = formattedTextHtml(op.text, presentation, op.quoteCarry);
  const gap = presentation.gapBefore ? '<p><span style="font-size:16px">\u200b</span></p>'.repeat(op.gapLines ?? 1) : '';
  return gap + `<p style="${style}"><span style="font-size:${presentation.size}px;font-weight:${presentation.bold ? 700 : 400};color:${presentation.color};${presentation.background ? 'background-color:' + presentation.background + ';' : ''}">${presentation.bold ? '<strong>' + value + '</strong>' : value}</span></p>`;
 }).join('');
}
const clipboardPages=new WeakMap();
async function nativeClipboard(page,html){const clipboard=clipboardPages.get(page);if(!clipboard)throw Error('Owned background clipboard page required');await clipboard.evaluate(async html=>{const text=new DOMParser().parseFromString(html,'text/html').body.textContent;await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([text],{type:'text/plain'})})]);},html);}
async function selectedText(page){await page.evaluate(async()=>{try{await navigator.clipboard.writeText('');}catch{}}).catch(()=>{});await sleep(250);await page.keyboard.down('Control');await page.keyboard.press('KeyC');await page.keyboard.up('Control');await sleep(500);let value='';for(let attempt=0;attempt<10;attempt++){value=await page.evaluate(async()=>(await navigator.clipboard.readText()).replace(/\u200b/g,'').trim());if(value)return value;await sleep(200);}return value;}
async function appendPosition(page){
 const point=await page.evaluate(()=>{const component=[...document.querySelectorAll('.se-component:not(.se-documentTitle)')].at(-1),p=component?.querySelector('.se-text-paragraph:last-child');if(!component?.classList.contains('se-text')||!p)throw Error('A final native text paragraph is required');p.scrollIntoView({block:'center',behavior:'instant'});const r=p.getBoundingClientRect();return{x:r.left+5,y:r.top+r.height/2};});
 await page.mouse.click(point.x,point.y);await page.keyboard.press('End');
 // 비운 본문의 빈 문단에는 편집기 안내 문구(.se-placeholder)가 뜬다. 입력 내용이 아니므로 빼고 본다.
 const blank=await page.evaluate(()=>{const p=[...document.querySelectorAll('.se-component.se-text:not(.se-documentTitle) .se-text-paragraph')].at(-1),s=getSelection();if(!s?.isCollapsed||!p?.contains(s.anchorNode))return false;const copy=p.cloneNode(true);copy.querySelectorAll('.se-placeholder').forEach(e=>e.remove());return !copy.textContent.replace(/\u200b/g,'').trim();});
 if(!blank)throw Error('Append caret is not inside the final empty paragraph');
}
async function insertCoverCaption(page,op){
 const image=await page.$$eval('.se-component.se-image',nodes=>{const n=nodes.at(-1);n.scrollIntoView({block:'center',behavior:'instant'});const r=n.querySelector('img').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});
 await page.mouse.click(image.x,image.y);await sleep(150);
 const point=await page.$$eval('.se-component.se-image',nodes=>{const p=nodes.at(-1).querySelector('.se-caption .se-text-paragraph');if(!p||p.textContent.replace(/\u200b/g,'').trim()&&!p.querySelector('.se-placeholder'))throw Error('An empty native image caption is required');p.scrollIntoView({block:'center',behavior:'instant'});const r=p.getBoundingClientRect();if(!r.height)throw Error('Native image caption is hidden');return{x:r.left+r.width/2,y:r.top+r.height/2};});
 await page.mouse.click(point.x,point.y);await nativeClipboard(page,fragment([op]));await page.keyboard.down('Control');await page.keyboard.press('KeyV');await page.keyboard.up('Control');
 await page.waitForFunction(text=>[...document.querySelectorAll('.se-component.se-image')].at(-1)?.querySelector('.se-caption .se-text-paragraph')?.textContent.replace(/\u200b/g,'').trim()===text,{timeout:5000},op.text);
}
async function normalizeTypography(page,article){
 // 전체 선택은 인용 상자 밖 문단에서 시작한다. 인용 상자 안에서 누르면 그 상자만 잡힌다.
 const native=createEditorialEditor(page),first=article.operations.find(o=>o.kind==='text'&&!o.quote);if(!first)throw Error('First body text operation missing');
 try{await native.selectParagraph(first.text);}catch{const paragraph=await page.$('.se-component.se-text:not(.se-documentTitle) .se-text-paragraph');if(!paragraph)throw Error('First body paragraph missing');await paragraph.evaluate(p=>p.scrollIntoView({block:'center',behavior:'instant'}));await paragraph.click();await paragraph.dispose();}
 await sleep(250);await page.keyboard.down('Control');await page.keyboard.press('KeyA');await page.keyboard.up('Control');await sleep(500);
 const selected=await selectedText(page);
 if(!selected.includes(first.text)||!selected.includes(article.operations.filter(o=>o.kind==='text').at(-1).text)||selected.split('\n').includes(article.title))throw Error('Complete native body selection required for typography: '+JSON.stringify({length:selected.length,head:selected.slice(0,100),tail:selected.slice(-180)}));
 await native.fontSize(UNIFIED_ARTICLE.font.body);await native.clickControl('.se-toolbar-item-align .se-property-toolbar-drop-down-button');await sleep(100);
 const left=await page.evaluate(()=>{const e=[...document.querySelectorAll('button')].find(e=>e.offsetParent&&e.textContent.trim().startsWith('왼쪽 정렬'));if(!e)throw Error('Left alignment control missing');const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});await page.mouse.click(left.x,left.y);await sleep(150);
 const occurrences=new Map();for(const op of article.operations.filter(o=>['text','link'].includes(o.kind))){const occurrence=occurrences.get(op.text)??0;occurrences.set(op.text,occurrence+1);if(op.quote){await native.selectParagraph(op.text,{occurrence});if(await selectedText(page)!==op.text)throw Error('Contents quote selection differs: '+op.text);await native.fontSize(UNIFIED_ARTICLE.font.body);}
  if(op.role!=='body'&&op.placement!=='cover-caption'){await native.selectParagraph(op.text,{occurrence});if(await selectedText(page)!==op.text)throw Error('Typography selection differs: '+op.text);await native.fontSize(textPresentation(op).size);}
  const s=textPresentation(op),actual=await page.evaluate(readParagraphPresentation,'.se-component.se-text:not(.se-documentTitle) .se-text-paragraph, .se-component.se-quotation .se-text-paragraph, .se-component.se-image .se-caption .se-text-paragraph'),p=actual.filter(p=>p.text===op.text)[occurrence];
  if(!p||p.weights.some(w=>(w>=600)!==s.bold)){await native.selectParagraph(op.text,{occurrence});if(await selectedText(page)!==op.text)throw Error('Bold selection differs');await page.keyboard.down('Control');await page.keyboard.press('KeyB');await page.keyboard.up('Control');await sleep(100);}
  if(op.align!=='left'&&op.placement!=='cover-caption')await native.alignParagraph(op.text,op.align,{occurrence});}
}
async function centerImages(page){
 const ids=await page.$$eval('.se-component.se-image',nodes=>nodes.map(n=>n.id));
 for(const id of ids)for(let attempt=0;attempt<4;attempt++){
  if(await page.$eval('[id="'+id+'"]',n=>!!n.querySelector('.se-section-align-center')))break;
  const point=await page.$eval('[id="'+id+'"] img',n=>{n.scrollIntoView({block:'center',behavior:'instant'});const r=n.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});await page.mouse.click(point.x,point.y);await sleep(150);
  const hit=await page.evaluate(()=>{const b=[...document.querySelectorAll('button.se-context-toolbar-cycle-toggle-button')].find(b=>b.offsetParent&&/se-align-center/.test(b.className));if(!b)return false;b.click();return true;});if(!hit)throw Error('Native image alignment control missing');await sleep(300);
 }
 if(await page.$$eval('.se-component.se-image',nodes=>nodes.some(n=>!n.querySelector('.se-section-align-center'))))throw Error('Centered media required');
}
// 편집기의 사진 나란히 놓기는 사진을 다른 사진 위로 끌어 놓아야 생긴다(여러 장 첨부 창에는 개별·콜라주·슬라이드뿐이고 콜라주는 한 줄 2장).
// 끌어 온 사진은 대상 사진 앞에 들어가므로 뒤에서부터 붙인다. 끄는 동안 편집기가 사진을 줄이고 스크롤해 좌표는 매번 다시 잰다.
// 놓기 표시(se-drop-indicator)가 켜진 채 대상 한가운데에서 놓아야 묶인다(26.11.15 실측).
export async function mergeStrip(page,markers){
 const ids=await page.$$eval('.se-component.se-image',(nodes,n)=>nodes.slice(-n).map(e=>e.id),markers.length);
 // 묶음은 본문 폭으로 커져 높이 1000 화면에서는 위 사진이 밀려난다. 묶는 동안만 화면을 늘린다.
 const viewport=page.viewport();await page.setViewport({width:viewport?.width??1400,height:1800});
 const target=()=>page.evaluate(()=>{const r=[...document.querySelectorAll('.se-component.se-image, .se-component.se-imageStrip')].at(-1).querySelector('img.se-image-resource').getBoundingClientRect();return{l:r.left,t:r.top,w:r.width,h:r.height};});
 try{for(let k=ids.length-2;k>=0;k--){
  await page.evaluate(id=>{document.getElementById(id).scrollIntoView({block:'start',behavior:'instant'});scrollBy(0,-220);},ids[k]);await sleep(400);
  const a=await page.evaluate(id=>{const r=document.getElementById(id).querySelector('img.se-image-resource').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};},ids[k]);
  await page.mouse.move(a.x,a.y);await page.mouse.down();
  let b=await target();for(let i=1;i<=20;i++){await page.mouse.move(a.x+(b.l+6-a.x)*i/20,a.y+(b.t+b.h/2-a.y)*i/20);await sleep(40);}
  for(let i=0;i<4;i++){b=await target();await page.mouse.move(b.l+6+i%2,b.t+b.h/2);await sleep(150);}
  for(let i=0;i<3;i++){b=await target();await page.mouse.move(b.l+b.w/2+i%2,b.t+b.h/2);await sleep(150);}
  await sleep(500);await page.mouse.up();
  const want=markers.slice(k);
  await page.waitForFunction(want=>{const c=[...document.querySelectorAll('.se-component.se-imageStrip')].at(-1),src=c?[...c.querySelectorAll('img.se-image-resource')].map(i=>i.getAttribute('src')||''):[];return src.length===want.length&&want.every((m,i)=>src[i].includes(m));},{timeout:10000},want).catch(()=>{throw Error('Image strip merge failed at '+(k+1)+'/'+markers.length);});
  await sleep(800);
 }}finally{await page.setViewport(viewport);}
}
export async function populateUnifiedEditor(page,article,prepared,dir){
 clipboardPages.set(page,page);const editor=createExistingEditor(page);
 const cdp=await page.createCDPSession();await cdp.send('DOM.enable');await cdp.send('Page.enable');cdp.on('Page.fileChooserOpened',event=>{cdp.__chooser=event;});await cdp.send('Page.setInterceptFileChooserDialog',{enabled:true});let batch=[],batchIndex=0,imageIndex=0;
  async function flush(){if(!batch.length)return;await appendPosition(page);const html=fragment(batch),wanted=batch.map(o=>o.text),before=await page.$$eval('.se-component.se-text:not(.se-documentTitle) .se-text-paragraph',ps=>ps.filter(p=>{const c=p.cloneNode(true);c.querySelectorAll('.se-placeholder').forEach(e=>e.remove());return c.textContent.replace(/\u200b/g,'').trim();}).length);fs.writeFileSync(path.join(dir,'fragment-'+(batchIndex++)+'.html'),html);await nativeClipboard(page,html);await page.keyboard.down('Control');await page.keyboard.press('KeyV');await page.keyboard.up('Control');await page.waitForFunction(({wanted,before})=>{const ps=[...document.querySelectorAll('.se-component.se-text:not(.se-documentTitle) .se-text-paragraph')].map(p=>{const c=p.cloneNode(true);c.querySelectorAll('.se-placeholder').forEach(e=>e.remove());return c.textContent.replace(/\u200b/g,'').trim();}).filter(Boolean);return ps.length>=before+wanted.length&&wanted.every(t=>ps.includes(t));},{timeout:10000},{wanted,before});await page.keyboard.press('End');await page.keyboard.press('Enter');batch=[];}

  const nativeOps=article.operations,imageOps=nativeOps.filter(o=>o.kind==='image');
  let quoteRun=[];try{for(const op of nativeOps){if(op.quote){await flush();quoteRun.push(op);continue;}if(quoteRun.length){await insertQuote(page,quoteRun.map(o=>o.text).join('\n'));quoteRun=[];}if(op.placement==='cover-caption'){await flush();await insertCoverCaption(page,op);continue;}if(['text','link'].includes(op.kind)){batch.push(op);continue;}await flush();if(op.kind==='image'){const image=prepared.images[imageIndex++];await insertImage(page,cdp,image.url,image.width,image.name,{file:image.file,waitForState:true});if(op.strip&&nativeOps[nativeOps.indexOf(op)+1]?.strip!==op.strip){const members=prepared.images.slice(0,imageIndex).filter((_,i)=>imageOps[i].strip===op.strip);await mergeStrip(page,members.map(m=>m.marker));}}else if(op.kind==='divider')await insertDivider(page,{waitForState:true});else if(op.kind==='table'){const tables=await page.$$eval('.se-component.se-table',n=>n.length);const tableHtml=listTableHtml(op);await nativeClipboard(page,tableHtml);await page.keyboard.down('Control');await page.keyboard.press('KeyV');await page.keyboard.up('Control');await page.waitForFunction(n=>document.querySelectorAll('.se-component.se-table').length===n+1,{timeout:15000},tables);await leaveFullListTable(page);};}await flush();}finally{await cdp.detach();}
  write(path.join(dir,'inserted.json'),await readSnapshot(page));await editor.imageSizes(article.operations.filter(o=>o.kind==='image'&&!o.strip).length);await centerDividers(page);await setRepresentative(page,(await readSnapshot(page)).images[0].id);
  await centerTitle(page);await assertCenteredTitle(page);
  await normalizeTypography(page,article);await centerImages(page);await centerDividers(page);
}
export async function applyUnifiedArticle(file,{apply=false,review=false}={}){
 const article=read(file),dir=path.join(path.dirname(file),article.logNo+'-native-'+Date.now());fs.mkdirSync(dir);const material=read(path.join(path.dirname(file),article.logNo+'-material.json'));
 const guide=article.version===CURATED_GUIDE.version,compile=guide?compileCuratedGuide:compileUnifiedArticle;
 if(!same(compile(material),article))throw Error('Article differs from its source material/compiler');
 if(!review&&isVerifiedSelectionOnlyInstitution(material)){
  const out=path.dirname(file);review=!fs.readdirSync(out).filter(f=>/^\d+-native-verified\.json$/.test(f)).some(f=>{const receipt=read(path.join(out,f)),paired=path.join(out,f.replace('-native-verified.json','-article.json'));if(!receipt.saved||!receipt.verified||!fs.existsSync(paired))return false;const saved=read(paired);return saved.kind==='curated'&&saved.sources.length===0&&saved.policyHash===article.policyHash&&receipt.articleHash===saved.articleHash;});
 }
 const registry=path.join(ASSETS,'naver-blog/posts.json'),posts=read(registry),matches=posts.filter(p=>String(p.logNo)===article.logNo);if(matches.length!==1||matches[0].kind!==article.kind||!['ok','check'].includes(matches[0].link))throw Error('Exact active registry target required');const post=matches[0];
 if(servicePostUrl(post)!==article.serviceUrl)throw Error('Service identity differs');
 if(article.title!==post.title&&!(material.titleRevision?.before===post.title&&material.titleRevision.after===article.title&&['restore-existing-title-structure','curated-guide-format'].includes(material.titleRevision.reason)))throw Error('Existing title must be preserved; exact approved title restoration required');
 // This template treats a logo as an ordinary first picture; the legacy helper's
 // separate logo branch belongs to its former revision/asset contract.
 const target={post,revision:{target:new URL(article.serviceUrl).pathname},plan:{images:article.operations.filter(o=>o.kind==='image').map(o=>({...o,role:o.role==='logo'?'portrait':o.role}))}};
 const prepared=await prepareImages(target,dir);savePreparedPreview(article,prepared.images,path.dirname(file));const {browser,launched}=await getBrowser({background:true,protocolTimeout:60000}),page=await browser.newPage();let saved=false,step='open';
 page.on('dialog',d=>(d.type()==='beforeunload'?d.accept():d.dismiss()).catch(()=>{}));await page.setViewport({width:1440,height:1000});const focus=await page.createCDPSession();await focus.send('Emulation.setFocusEmulationEnabled',{enabled:true});await browser.defaultBrowserContext().overridePermissions('https://blog.naver.com',['clipboard-read','clipboard-sanitized-write']);clipboardPages.set(page,page);const editor=createExistingEditor(page);
 const table=()=>page.$$eval('.se-component.se-table tr',rows=>rows.map(r=>[...r.querySelectorAll('td,th')].map(c=>c.innerText.replace(/\u200b/g,'').trim())));
 try{
  const original=await editor.openTarget({...post,body:undefined});await assertPublishOptions(page,{preserve:original.state});await closePublishPanel(page,editor);const before=await readSnapshot(page,{waitForImages:false});write(path.join(dir,'before.json'),{post,original,snapshot:before,table:await table()});fs.writeFileSync(path.join(dir,'before.html'),await page.$$eval('.se-component',nodes=>nodes.map(e=>e.outerHTML).join('\n')));
  step='clipboard-check';await nativeClipboard(page,'<p>clipboard readiness</p>');step='clear';await clearBody(page,post.title);step='insert';if(article.title!==post.title){const {replaceTitle}=await import('./apply-institution-revisions.mjs');await replaceTitle(page,post.title,article.title);}await populateUnifiedEditor(page,article,prepared,dir);const anchorTargets={};
  const expectedReservation=editorialReservation(original.reservation,post.title,article.title),ready=await readSnapshot(page);assertUnifiedSnapshot(article,ready,await table(),prepared.images,anchorTargets);await assertTypography(page,article);await assertMutedRows(page,article);
  await page.$eval('.se-documentTitle',p=>p.scrollIntoView({block:'center',behavior:'instant'}));await page.screenshot({path:path.join(dir,'ready-top.png')});await page.$$eval('.se-text-paragraph',ps=>ps.find(p=>p.textContent.trim()==='목차')?.scrollIntoView({block:'center',behavior:'instant'}));await page.screenshot({path:path.join(dir,'ready-contents.png')});const firstReview=article.operations.find(o=>o.text==='감상 배경');if(firstReview){await page.$$eval('.se-text-paragraph',(nodes,t)=>nodes.find(p=>p.textContent.replace(/\u200b/g,'').trim()===t)?.scrollIntoView({block:'center',behavior:'instant'}),firstReview.text);await page.screenshot({path:path.join(dir,'ready-reading.png')});}
  const readyFile=path.join(path.dirname(file),article.logNo+'-native-ready.json'),token=crypto.randomBytes(16).toString('hex');write(readyFile,{articleHash:article.articleHash,dir,token,saved:false,verified:true,reviewRequired:review});console.log(JSON.stringify({stage:'ready',logNo:article.logNo,dir,reviewRequired:review,modelCalls:0}));
  if(!apply)return;
  if(review){const until=Date.now()+600000;while(!fs.existsSync(path.join(dir,'screen-reviewed'))&&Date.now()<until)await sleep(500);if(!fs.existsSync(path.join(dir,'screen-reviewed'))||fs.readFileSync(path.join(dir,'screen-reviewed'),'utf8')!==token)throw Error('Native screen review missing');}
  step='publish-options';await editor.click('button[class*=publish_btn]');await assertPublishOptions(page,{preserve:original.state});const currentSettings=await preserveNativeTags(page,editor,original.state);if(!same(currentSettings,original.state))throw Error('Publish settings changed before save: '+JSON.stringify({before:original.state,actual:currentSettings}));
  step='save';await editor.click('button[class*=confirm_btn]');saved=true;await page.waitForFunction(id=>location.href.includes(id)&&location.href.includes('isAfterUpdateOnly=true'),{timeout:30000},article.logNo);
  step='reopen';const reopened=await editor.openTarget({...post,title:article.title,body:undefined});await assertPublishOptions(page,{preserve:original.state});if(!sameSavedPublishSettings(reopened.state,original.state,article)||!sameReservation(reopened.reservation,expectedReservation))throw Error('Saved settings or reservation differ');await closePublishPanel(page,editor);const after=await readSnapshot(page);assertUnifiedSnapshot(article,after,await table(),prepared.images,anchorTargets);await assertTypography(page,article);await assertMutedRows(page,article);
  step='public-verification';const publicResult=reopened.reservation?{status:'reserved-not-public'}:await verifyUnifiedPublic(browser,article,{anchorTargets,nativeImages:after.images,dir});
  const receipt={logNo:article.logNo,articleHash:article.articleHash,verified:true,saved:true,snapshot:after,table:await table(),settings:reopened.state,reservation:reopened.reservation,anchorTargets,publicResult,dir,modelCalls:0};write(path.join(path.dirname(file),article.logNo+'-native-verified.json'),receipt);
  const current=read(registry),index=current.findIndex(p=>String(p.logNo)===article.logNo);if(index<0||!same(current[index],post))throw Error('Registry row changed during transaction');current[index]={...current[index],title:article.title,...(article.operations.some(o=>o.anchor==='reading-way')?{readingWay:{...current[index].readingWay,verifiedAt:new Date().toISOString(),via:'unified'}}:{}),[guide?'curatedGuide':'unified']:{articleHash:article.articleHash,version:article.version,verifiedAt:new Date().toISOString(),reserved:!!reopened.reservation},bodyStyle:{version:BODY_STYLE_VERSION,verifiedAt:new Date().toISOString(),...textsDigest(articleTexts(article))}};fs.writeFileSync(registry,JSON.stringify(current,null,2));console.log(JSON.stringify({stage:'saved-and-reopened',logNo:article.logNo,publicVerified:!reopened.reservation,modelCalls:0}));
 }catch(error){write(path.join(dir,'failure.json'),{saved,step,error:String(error)});await readSnapshot(page).then(snapshot=>write(path.join(dir,'failure-snapshot.json'),snapshot)).catch(()=>{});await page.screenshot({path:path.join(dir,'failure.png')}).catch(()=>{});console.error(JSON.stringify({saved,step,error:String(error),dir}));throw error;}
 finally{clipboardPages.delete(page);await focus.detach().catch(()=>{});await page.close().catch(()=>{});await browser.defaultBrowserContext().clearPermissionOverrides().catch(()=>{});if(launched)await browser.close();else await browser.disconnect();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const args=process.argv.slice(2),file=args.find(a=>a.startsWith('--article='))?.slice(10);if(!file||args.some(a=>!a.startsWith('--article=')&&!['--apply','--review'].includes(a)))throw Error('--article=<JSON> [--apply] [--review]');await applyUnifiedArticle(path.resolve(file),{apply:args.includes('--apply'),review:args.includes('--review')});}
