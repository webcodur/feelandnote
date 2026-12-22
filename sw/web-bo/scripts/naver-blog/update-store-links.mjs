// 표지 설명란의 서점 링크를 서비스 구매 경로가 지금 주는 주소로 맞춘다.
// - 「YES24에서 보기/찾기」 하나뿐인 설명란은 쿠팡 주소를 받으면 「YES24 · 쿠팡」 두 링크로 바꾼다.
// - YES24 링크는 서비스가 수수료가 붙는 애드온 주소를 주면 그 주소로 옮긴다. 일반 상품·검색 주소에는 수수료가 없다.
// - 「작품 상세」가 작품 통합으로 지워진 번호를 가리키면 그 링크 주소를 남은 번호로 옮기고, 서점 주소도 남은 번호로 받는다.
// node scripts/naver-blog/update-store-links.mjs --log=<글번호> --work=<임시 작업 절대경로> [--apply]
// 규칙: docs/project/blog/blog-02-naver-post-format.md.
// 한 번에 한 글이다. 설명란 밖 글자·사진·링크·발행 설정·예약은 저장 전후와 재열기에서 대조한다.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {ASSETS} from '../blog-assets.mjs';
import {getBrowser} from './lib/browser.mjs';
import {createExistingEditor} from './lib/existing-editor.mjs';
import {readSnapshot,closePublishPanel} from './repair-institution-images.mjs';
import {assertPublishOptions} from './lib/publish-options.mjs';
import {readParagraphPresentation} from './lib/unified-typography.mjs';
import {textsDigest} from './lib/body-baseline.mjs';
import {EDITOR_SELECTOR} from './restyle-body.mjs';
import {STORE_LABEL,STORE_CAPTION,YES24_ONLY_CAPTION,storeCaptionHtml,serviceCoupang,serviceYes24,storeLinks,yes24LinkKind} from './lib/store-links.mjs';
import {compileUnifiedArticle,canonicalHttpHref} from './lib/unified-article.mjs';
import {mergedContentIds} from './lib/merged-contents.mjs';

const LINKS='.se-component:not(.se-documentTitle) a[href], .se-component:not(.se-documentTitle) .se-link[data-href]';
const CONTENT=/^https:\/\/feelandnote\.com\/content\/([^/?#]+)(?:[?#]|$)/i;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/** 문서 순서의 링크 [{componentId, caption, text, href}]에서 YES24 링크를 든 설명란과 그 책의 「작품 상세」 작품 번호를 짝짓는다. coupang은 이미 「YES24 · 쿠팡」인지다 */
export function storeTargets(anchors){
  const targets=[];
  anchors.forEach((a,index)=>{
    if(!a.caption)return;
    const single=YES24_ONLY_CAPTION.test(a.text);
    if(!single&&!(a.text===STORE_LABEL.yes24&&yes24LinkKind(a.href)))return;
    const inCaption=anchors.filter(o=>o.caption&&o.componentId===a.componentId);
    if(inCaption[0]!==a||(single?inCaption.length!==1:inCaption.length!==2||inCaption[1].text!==STORE_LABEL.coupang))throw Error('설명란 링크 구성이 다르다: '+a.componentId);
    let contentId=null;
    for(const next of anchors.slice(index+1)){
      if(next.caption&&next.componentId!==a.componentId)break;
      const m=!next.caption&&next.text==='작품 상세'&&next.href?.match(CONTENT);
      if(m){contentId=m[1];break;}
    }
    if(!contentId)throw Error('설명란 뒤에 작품 상세 링크가 없다: '+a.componentId);
    targets.push({componentId:a.componentId,index,yes24Href:a.href,contentId,coupang:!single});
  });
  return targets;
}

/** 지워진 작품 번호를 가리키는 「작품 상세」 링크 — 주소만 옮길 링크 [{kind:'detail', index, componentId, caption, href, nextHref, contentId, nextId}] */
export function detailRelinks(anchors,merged){
  return anchors.flatMap((a,index)=>{
    const id=!a.caption&&a.text==='작품 상세'&&a.href?.match(CONTENT)?.[1];
    if(!id||!merged.has(id))return [];
    const url=new URL(a.href),nextId=merged.get(id);url.pathname='/content/'+nextId;
    return [{kind:'detail',index,componentId:a.componentId,caption:false,href:a.href,nextHref:url.href,contentId:id,nextId}];
  });
}

/** 저장 뒤 있어야 할 상태 — changes의 설명란은 두 링크가 되고, moves의 링크는 주소만 바뀐다 */
export function expectedSnapshot(before,changes,moves=[]){
  const byIndex=new Map(changes.map(c=>[c.index,c])),moved=new Map(moves.map(m=>[m.index,m]));
  const links=before.links.flatMap((l,i)=>byIndex.has(i)?[{text:STORE_LABEL.yes24,href:byIndex.get(i).yes24Href},{text:STORE_LABEL.coupang,href:byIndex.get(i).coupangHref}]:moved.has(i)?[{...l,href:moved.get(i).nextHref}]:[l]);
  const ids=new Set(changes.map(c=>c.componentId));
  const images=before.images.map(img=>ids.has(img.id)?{...img,caption:[STORE_CAPTION]}:img);
  // 본문 흐름의 글 칸도 링크 주소를 들고 있다(설명란 링크는 없다). 옮긴 「작품 상세」 주소만 바뀐다.
  const nextHref=new Map(moves.filter(m=>m.kind==='detail').map(m=>[m.href,m.nextHref]));
  const flow=before.flow.map(f=>f.links?.some(l=>nextHref.has(l.href))?{...f,links:f.links.map(l=>nextHref.has(l.href)?{...l,href:nextHref.get(l.href)}:l)}:f);
  return {...before,links,images,flow};
}

/** 현행 통합 원고 초안을 바뀐 서점 주소·작품 번호로 다시 만든다. 초안이 지금 글의 원고가 아니면 null. 다시 만든 원고는 설명란과 「작품 상세」 주소만 달라야 한다 */
export function storeDraft(draft,row,changes,moves,at){
  const compiled=compileUnifiedArticle(draft.unifiedMaterial);
  if(compiled.articleHash!==draft.unifiedArticle?.articleHash||compiled.articleHash!==row.unified?.articleHash)return null;
  const material=structuredClone(draft.unifiedMaterial),captions=compiled.operations.filter(o=>o.placement==='cover-caption'),wantedCaption=new Map();
  const detail=moves.filter(m=>m.kind==='detail'),detailHref=new Map(detail.map(m=>[canonicalHttpHref(m.href),m.nextHref]));
  for(const m of detail){
    const book=material.books?.find(b=>b.content_id===m.contentId);
    if(!book)throw Error('원고 재료에 옮길 책이 없다: '+m.contentId);
    book.content_id=m.nextId;
  }
  const bookAt=id=>{const i=material.books?.findIndex(b=>b.content_id===id);if(!(i>=0)||!captions[i])throw Error('원고 재료에 같은 책이 없다: '+id);return i;};
  const yes24=url=>({url,kind:'product',resolver:'service-purchase',resolvedAt:at});
  for(const c of changes){
    const i=bookAt(c.contentId),o=captions[i];
    if(canonicalHttpHref(o.href)!==canonicalHttpHref(c.fromYes24Href))throw Error('원고의 YES24 주소가 글과 다르다: '+c.contentId);
    material.books[i].coupang={url:c.coupangHref,resolver:'service-purchase',resolvedAt:at};
    const href=c.yes24Href===c.fromYes24Href?o.href:new URL(c.yes24Href).href;
    if(href!==o.href)material.books[i].yes24=yes24(c.yes24Href);
    wantedCaption.set(o,{...o,text:STORE_CAPTION,href,links:storeLinks(href,new URL(c.coupangHref).href)});
  }
  for(const m of moves.filter(m=>m.kind==='yes24')){
    const i=bookAt(m.contentId),o=captions[i];
    if(canonicalHttpHref(o.href)!==canonicalHttpHref(m.href)||o.links?.length!==2)throw Error('원고의 YES24 주소가 글과 다르다: '+m.contentId);
    material.books[i].yes24=yes24(m.nextHref);
    const href=new URL(m.nextHref).href;
    wantedCaption.set(o,{...o,href,links:storeLinks(href,o.links[1].href)});
  }
  const article=compileUnifiedArticle(material);
  const wanted=compiled.operations.map(o=>wantedCaption.get(o)??(o.kind==='link'&&o.text==='작품 상세'&&detailHref.has(canonicalHttpHref(o.href))?{...o,href:detailHref.get(canonicalHttpHref(o.href))}:o));
  if(!same(article.operations,wanted))throw Error('다시 만든 원고가 설명란·작품 상세 밖에서도 달라졌다');
  return {material,article};
}

function compareSnapshot(actual,expected,label){
  for(const key of ['title','text','links','dividers'])if(!same(actual[key],expected[key]))throw Error(`${label}: 전체 글이 다르다 — ${key}`);
  if(!same(actual.flow,expected.flow))throw Error(`${label}: 본문 흐름이 다르다`);
  const identity=i=>({id:i.id,componentKind:i.componentKind,src:i.src,width:i.width,height:i.height,naturalWidth:i.naturalWidth,naturalHeight:i.naturalHeight,caption:i.caption,representative:i.representative,align:i.align});
  if(!same(actual.images.map(identity),expected.images.map(identity)))throw Error(`${label}: 사진·설명란·대표사진이 다르다`);
}

async function main(){
  const args=process.argv.slice(2),log=args.find(a=>a.startsWith('--log='))?.slice(6),work=args.find(a=>a.startsWith('--work='))?.slice(7),apply=args.includes('--apply');
  if(!/^\d+$/.test(log??'')||!work||!path.isAbsolute(work)||args.some(a=>!/^--(log|work)=/.test(a)&&a!=='--apply'))throw Error('--log=<글번호> --work=<임시 작업 절대경로> [--apply]');
  const dir=path.join(work,log);fs.mkdirSync(dir,{recursive:true});
  const registry=path.join(ASSETS,'naver-blog','posts.json'),posts=JSON.parse(fs.readFileSync(registry,'utf8')),post=posts.find(p=>String(p.logNo)===log);
  if(!post||!['ok','check'].includes(post.link))throw Error('활성 글이 아니다: '+log);

  const {browser,launched}=await getBrowser({background:true}),page=await browser.newPage();let step='open',saved=false;
  page.on('dialog',d=>(d.type()==='beforeunload'?d.accept():d.dismiss()).catch(()=>{}));
  const anchors=()=>page.$$eval(LINKS,nodes=>nodes.map(a=>({componentId:a.closest('.se-component')?.id??null,caption:!!a.closest('.se-caption'),text:a.textContent.replace(/\u200b/g,'').trim(),href:a.getAttribute('href')??a.getAttribute('data-href')})));
  const captionStyle=id=>page.evaluate(readParagraphPresentation,`.se-component[id="${id}"] .se-caption .se-text-paragraph`);
  const editorTexts=async()=>textsDigest((await page.evaluate(readParagraphPresentation,EDITOR_SELECTOR)).map(p=>p.text));
  const clip=html=>page.evaluate(async html=>{const text=new DOMParser().parseFromString(html,'text/html').body.textContent;await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([text],{type:'text/plain'})})]);},html);
  const paste=async()=>{await page.keyboard.down('Control');await page.keyboard.press('KeyV');await page.keyboard.up('Control');};
  async function copiedSelection(){await page.evaluate(async()=>{try{await navigator.clipboard.writeText('');}catch{}});await sleep(250);await page.keyboard.down('Control');await page.keyboard.press('KeyC');await page.keyboard.up('Control');await sleep(500);for(let i=0;i<10;i++){const v=await page.evaluate(async()=>(await navigator.clipboard.readText()).replace(/\u200b/g,'').trim());if(v)return v;await sleep(200);}return '';}
  try{
    await page.setViewport({width:1440,height:1000});
    const focus=await page.createCDPSession();await focus.send('Emulation.setFocusEmulationEnabled',{enabled:true});await focus.detach();
    await browser.defaultBrowserContext().overridePermissions('https://blog.naver.com',['clipboard-read','clipboard-sanitized-write']);
    const editor=createExistingEditor(page),opened=await editor.openTarget({...post,body:undefined});
    await assertPublishOptions(page,{preserve:opened.state});await closePublishPanel(page,editor);
    step='read';const before=await readSnapshot(page),beforeAnchors=await anchors(),beforeTexts=await editorTexts();
    const merged=await mergedContentIds(beforeAnchors.flatMap(a=>!a.caption&&a.text==='작품 상세'&&a.href?.match(CONTENT)?.[1]||[]));
    const moves=detailRelinks(beforeAnchors,merged),changes=[],skipped=[],yes24={addon:0,other:0};
    for(const t of storeTargets(beforeAnchors).map(t=>merged.has(t.contentId)?{...t,contentId:merged.get(t.contentId)}:t)){
      const addon=await serviceYes24(t.contentId),yes24Href=addon??t.yes24Href;
      if(t.coupang){
        if(addon&&addon!==t.yes24Href)moves.push({kind:'yes24',index:t.index,componentId:t.componentId,caption:true,href:t.yes24Href,nextHref:addon,contentId:t.contentId});
        yes24[yes24LinkKind(yes24Href)==='addon'?'addon':'other']++;continue;
      }
      // YES24 하나뿐인 설명란은 쿠팡 주소를 받을 때만 두 링크로 바꾸고, 그때 YES24도 애드온으로 맞춘다.
      const coupangHref=await serviceCoupang(t.contentId);
      if(!coupangHref){skipped.push({...t,why:'서비스가 두 번 모두 쿠팡 주소를 주지 않았다'});yes24[yes24LinkKind(t.yes24Href)==='addon'?'addon':'other']++;continue;}
      changes.push({...t,fromYes24Href:t.yes24Href,yes24Href,coupangHref,captionStyle:await captionStyle(t.componentId)});
      yes24[yes24LinkKind(yes24Href)==='addon'?'addon':'other']++;
    }
    moves.sort((a,b)=>a.index-b.index);
    const expected=expectedSnapshot(before,changes,moves);
    fs.writeFileSync(path.join(dir,'plan.json'),JSON.stringify({logNo:log,title:post.title,changes:changes.map(({captionStyle,...c})=>c),moves,skipped,yes24,before,beforeTexts,settings:opened.state,reservation:opened.reservation},null,2));
    if(!changes.length&&!moves.length){
      // 글은 그대로여도 원장에는 확인한 YES24 상태를 적는다.
      if(apply){const current=JSON.parse(fs.readFileSync(registry,'utf8')),row=current.find(p=>String(p.logNo)===log);row.yes24={verifiedAt:new Date().toISOString(),...yes24};fs.writeFileSync(registry+'.tmp',JSON.stringify(current,null,2));fs.renameSync(registry+'.tmp',registry);}
      console.log(JSON.stringify({stage:'nothing-to-change',logNo:log,skipped:skipped.length,yes24}));return;
    }

    // 주소만 옮기는 링크(「작품 상세」, 두 링크 설명란의 YES24)는 편집기 링크 입력창에서 바꾼다. 글자·서식은 그대로다.
    for(const m of moves){
      step=m.kind+'-link '+m.contentId;
      const found=await page.$$eval(LINKS,(nodes,{id,href,caption})=>nodes.filter(a=>a.closest('.se-component')?.id===id&&!!a.closest('.se-caption')===caption&&(a.getAttribute('href')??a.getAttribute('data-href'))===href).map(a=>{a.scrollIntoView({block:'center',behavior:'instant'});const b=a.getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+b.height/2,p:a.closest('.se-text-paragraph')?.id};}),{id:m.componentId,href:m.href,caption:m.caption});
      if(found.length!==1||!found[0].p)throw Error('주소를 옮길 링크를 하나로 찾지 못했다: '+m.kind+' '+m.contentId);
      const para=`.se-component[id="${m.componentId}"] p[id="${found[0].p}"]`;
      // 링크 입력창은 본문 글이면 위 도구막대, 사진 설명란이면 사진 옆 도구막대에 열린다. 보이는 것을 값으로 고른다.
      const visible=selector=>page.evaluateHandle(selector=>[...document.querySelectorAll(selector)].find(e=>e.offsetParent)??null,selector);
      const field='input.se-custom-layer-link-input',inputHas=async v=>(await page.waitForFunction((s,v)=>{
        // 입력창은 주소의 %-부호와 +를 풀어 보여 준다. 양쪽을 풀어서 견준다.
        const plain=x=>{try{return decodeURIComponent(x.replace(/\+/g,' '));}catch{return x;}};
        return [...document.querySelectorAll(s)].find(i=>i.offsetParent&&plain(i.value)===plain(v))??false;
      },{timeout:8000},field,v)).asElement();
      const paraLinks=()=>page.evaluate(para=>[...document.querySelectorAll(`${para} .se-link[data-href], ${para} a[href]`)].map(a=>a.getAttribute('href')??a.getAttribute('data-href')),para);
      const styleBefore=await page.evaluate(readParagraphPresentation,para),linksAfter=(await paraLinks()).map(h=>h===m.href?m.nextHref:h);
      await page.mouse.click(found[0].x,found[0].y);await sleep(600);
      const button=(await visible('button.se-link-toolbar-button.se-is-has-value')).asElement();
      if(!button)throw Error('링크 입력 단추가 보이지 않는다: '+m.contentId);
      await button.click();
      await (await inputHas(m.href)).click();await page.keyboard.down('Control');await page.keyboard.press('KeyA');await page.keyboard.up('Control');
      await page.keyboard.type(m.nextHref);await inputHas(m.nextHref);
      const apply=(await page.evaluateHandle((s,v)=>[...document.querySelectorAll(s)].find(i=>i.offsetParent&&i.value===v)?.closest('.se-context-toolbar-custom-layer-container,.se-property-toolbar-custom-layer-container')?.querySelector('button.se-custom-layer-link-apply-button')??null,field,m.nextHref)).asElement();
      if(!apply)throw Error('링크 입력 확인 단추가 없다: '+m.contentId);
      await apply.click();
      await page.waitForFunction(({para,hrefs})=>JSON.stringify([...document.querySelectorAll(`${para} .se-link[data-href], ${para} a[href]`)].map(a=>a.getAttribute('href')??a.getAttribute('data-href')))===JSON.stringify(hrefs),{timeout:8000},{para,hrefs:linksAfter});
      const styleAfter=await page.evaluate(readParagraphPresentation,para);
      if(!same(styleAfter,styleBefore))throw Error('링크 문단 서식이 달라졌다: '+JSON.stringify({before:styleBefore,after:styleAfter}));
      await page.keyboard.press('Escape');await sleep(300);
    }

    for(const c of changes){
      step='caption '+c.componentId;
      const image=await page.$eval(`.se-component[id="${c.componentId}"] img.se-image-resource`,img=>{img.scrollIntoView({block:'center',behavior:'instant'});const r=img.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});
      await page.mouse.click(image.x,image.y);await sleep(300);
      // 설명란 글자의 첫 글자 왼쪽 바깥에서 끝 글자 오른쪽 바깥까지 끌어 고른다(세 번 클릭은 링크 설명란을 고르지 못한다)
      const caption=await page.$eval(`.se-component[id="${c.componentId}"] .se-caption .se-text-paragraph`,p=>{
        const walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())if(walker.currentNode.textContent.replace(/\u200b/g,'').trim()&&!walker.currentNode.parentElement.closest('.se-placeholder'))nodes.push(walker.currentNode);
        if(!nodes.length)throw Error('설명란 글자가 없다');
        const range=document.createRange();range.setStart(nodes[0],nodes[0].textContent.search(/[^\u200b]/));const last=nodes.at(-1);range.setEnd(last,last.textContent.replace(/\u200b+$/,'').length);
        const rects=[...range.getClientRects()];if(rects.length!==1||!rects[0].height)throw Error('설명란이 한 줄로 보이지 않는다');
        const r=rects[0];return{x1:r.left-1,x2:r.right+1,y:r.top+r.height/2};
      });
      await page.mouse.click(caption.x2,caption.y);await sleep(700);
      await page.mouse.move(caption.x1,caption.y);await page.mouse.down();await page.mouse.move(caption.x2,caption.y,{steps:8});await page.mouse.up();await sleep(300);
      const selected=await copiedSelection();
      if(!YES24_ONLY_CAPTION.test(selected))throw Error('설명란 선택이 다르다: '+JSON.stringify(selected));
      await clip(storeCaptionHtml(c.yes24Href,c.coupangHref));await paste();
      await page.waitForFunction(({id,text,hrefs})=>{const p=document.querySelector(`.se-component[id="${id}"] .se-caption .se-text-paragraph`),links=[...(p?.querySelectorAll('a[href],.se-link[data-href]')??[])].map(a=>a.getAttribute('href')??a.getAttribute('data-href'));return p?.textContent.replace(/\u200b/g,'').trim()===text&&JSON.stringify(links)===JSON.stringify(hrefs);},{timeout:8000},{id:c.componentId,text:STORE_CAPTION,hrefs:[c.yes24Href,c.coupangHref]});
      const [b]=c.captionStyle,[a]=await captionStyle(c.componentId);
      if(!a||a.align!==b.align||a.sizes.some(n=>n!==b.sizes[0])||a.weights.some(w=>w<600)||a.runs.filter(r=>[STORE_LABEL.yes24,STORE_LABEL.coupang].includes(r.text.trim())).some(r=>r.color!==b.colors[0]))throw Error('설명란 서식이 달라졌다: '+JSON.stringify({before:b,after:a}));
    }
    await page.keyboard.press('Escape');
    step='verify-ready';const ready=await readSnapshot(page);compareSnapshot(ready,expected,'저장 전');
    const readyTexts=await editorTexts();
    await page.$eval('.se-documentTitle',e=>e.scrollIntoView({block:'start',behavior:'instant'}));await sleep(300);await page.screenshot({path:path.join(dir,'ready-top.png')});
    for(const [i,c] of changes.entries()){await page.$eval(`.se-component[id="${c.componentId}"]`,e=>e.scrollIntoView({block:'center',behavior:'instant'}));await sleep(300);await page.screenshot({path:path.join(dir,`ready-${i}.png`)});}
    for(const [i,m] of moves.entries()){await page.$$eval(LINKS,(nodes,href)=>nodes.find(a=>(a.getAttribute('href')??a.getAttribute('data-href'))===href)?.scrollIntoView({block:'center',behavior:'instant'}),m.nextHref);await sleep(300);await page.screenshot({path:path.join(dir,`ready-${m.kind}-${i}.png`)});}
    if(!apply){console.log(JSON.stringify({stage:'dry-ready',logNo:log,changes:changes.length,moves:moves.length,skipped:skipped.length,yes24}));return;}

    step='save';await editor.click('button[class*=publish_btn]');await assertPublishOptions(page,{preserve:opened.state});
    if(!same(await editor.settings(),opened.state))throw Error('저장 직전 발행 설정이 달라졌다');
    await editor.click('button[class*=confirm_btn]');
    await page.waitForFunction(id=>location.href.includes('logNo='+id)&&location.href.includes('isAfterUpdateOnly=true'),{timeout:30000},log);saved=true;
    step='reopen';const reopened=await editor.openTarget({...post,body:undefined});
    await assertPublishOptions(page,{preserve:opened.state});
    if(!same(reopened.state,opened.state)||!same(reopened.reservation,opened.reservation))throw Error('저장 뒤 발행 설정·예약이 다르다');
    await closePublishPanel(page,editor);
    const after=await readSnapshot(page);compareSnapshot(after,expected,'재열기');
    const afterTexts=await editorTexts();if(!same(afterTexts,readyTexts))throw Error('재열기 본문 지문이 저장 전과 다르다');

    // 원장: 검증 지문을 옮기고 쿠팡 반영 상태를 적는다. 기존 기준이 지금 글과 맞았을 때만 지문을 옮긴다.
    step='registry';const ledger={};
    const current=JSON.parse(fs.readFileSync(registry,'utf8')),row=current.find(p=>String(p.logNo)===log);
    if(!same(row,post))throw Error('작업 중 원장 행이 바뀌었다');
    fs.copyFileSync(registry,path.join(dir,'posts.before.json'));
    if(row.bodyStyle?.textsSha256===beforeTexts.textsSha256){row.bodyStyle={...row.bodyStyle,verifiedAt:new Date().toISOString(),...afterTexts};ledger.bodyStyle='updated';}
    else ledger.bodyStyle=row.bodyStyle?'baseline-differed-before-edit':'none';
    // 다시 돌린 글은 앞서 바꾼 설명란 수에 이번 수를 더한다.
    row.coupang={verifiedAt:new Date().toISOString(),captions:(row.coupang?.captions??0)+changes.length,skipped:skipped.length};
    // YES24 설명란 링크 가운데 수수료가 붙는 애드온 주소의 수와 나머지(서비스가 판매 중 상품을 못 찾은 책) 수.
    row.yes24={verifiedAt:row.coupang.verifiedAt,...yes24};
    // 현행 통합 원고 초안도 새 글에 맞춘다. 원고가 지금 글과 맞지 않던 초안은 건드리지 않는다.
    for(const name of ['celeb-drafts.json','drafts.json']){
      const file=path.join(ASSETS,'naver-blog',name),drafts=JSON.parse(fs.readFileSync(file,'utf8')),draft=drafts.find(d=>String(d.logNo)===log&&d.format==='unified'&&d.unifiedMaterial);
      if(!draft||!row.unified)continue;
      const next=storeDraft(draft,row,changes,moves,row.coupang.verifiedAt);if(!next){ledger.unified='stored-article-not-current';break;}
      fs.copyFileSync(file,path.join(dir,name.replace('.json','.before.json')));
      draft.unifiedMaterial=next.material;draft.unifiedArticle=next.article;row.unified={...row.unified,articleHash:next.article.articleHash,verifiedAt:row.coupang.verifiedAt};
      fs.writeFileSync(file+'.tmp',JSON.stringify(drafts,null,2));fs.renameSync(file+'.tmp',file);ledger.unified='updated';break;
    }
    fs.writeFileSync(registry+'.tmp',JSON.stringify(current,null,2));fs.renameSync(registry+'.tmp',registry);
    fs.writeFileSync(path.join(dir,'applied.json'),JSON.stringify({verified:true,logNo:log,changes:changes.map(({captionStyle,...c})=>c),moves,skipped,yes24,ledger,snapshot:after,settings:reopened.state,reservation:reopened.reservation},null,2));
    console.log(JSON.stringify({stage:'saved-and-reopened',logNo:log,changes:changes.length,moves:moves.length,skipped:skipped.length,yes24,ledger}));
  }catch(error){
    fs.writeFileSync(path.join(dir,'failure.json'),JSON.stringify({step,saved,error:String(error)},null,2));
    await page.screenshot({path:path.join(dir,'failure.png')}).catch(()=>{});throw error;
  }finally{
    await browser.defaultBrowserContext().clearPermissionOverrides().catch(()=>{});
    await page.close().catch(()=>{});if(launched)await browser.close();else await browser.disconnect();
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){await main();process.exit(0);}
