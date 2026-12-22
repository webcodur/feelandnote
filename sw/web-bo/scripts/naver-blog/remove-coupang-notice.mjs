// 본문 맨 위의 쿠팡 파트너스 고지 한 줄을 뺀다. 표지 설명란의 「YES24 · 쿠팡」 링크는 그대로 둔다.
// node scripts/naver-blog/remove-coupang-notice.mjs --log=<글번호> --work=<임시 작업 절대경로> [--apply]
// 고지 밖 글자·문단 서식·사진·링크·발행 설정·예약을 저장 전후와 재열기에서 대조한다. 한 번에 한 글이다.
import fs from 'node:fs';
import path from 'node:path';
import {ASSETS} from '../blog-assets.mjs';
import {getBrowser} from './lib/browser.mjs';
import {createExistingEditor} from './lib/existing-editor.mjs';
import {readSnapshot,closePublishPanel} from './repair-institution-images.mjs';
import {assertPublishOptions} from './lib/publish-options.mjs';
import {readParagraphPresentation} from './lib/unified-typography.mjs';
import {textsDigest} from './lib/body-baseline.mjs';
import {EDITOR_SELECTOR} from './restyle-body.mjs';
import {COUPANG_NOTICE} from './lib/store-links.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

/** 흐름에서 맨 앞 고지 문단을 뗀다. 고지만 든 글 칸이면 칸째 뗀다 */
export function withoutNotice(flow){
  const i=flow.findIndex(f=>f.paragraphs?.includes(COUPANG_NOTICE));
  if(i<0)return flow;
  const f=flow[i],paragraphs=f.paragraphs.filter(p=>p!==COUPANG_NOTICE);
  return !paragraphs.length&&!f.links?.length?flow.filter((_,j)=>j!==i):flow.map((x,j)=>j===i?{...f,paragraphs}:x);
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TEXTS='.se-component.se-text:not(.se-documentTitle) .se-text-paragraph';
const stable=ps=>ps.map(({text,align,sizes,weights,colors,backgrounds})=>({text,align,sizes,weights,colors,backgrounds}));

function compare(actual,before,presentation,beforePresentation,label){
  const expected={...before,text:before.text.slice(1)};
  for(const key of ['title','text','links','dividers'])if(!same(actual[key],expected[key]))throw Error(`${label}: 전체 글이 다르다 — ${key}`);
  const flow=withoutNotice(before.flow),at=flow.findIndex((f,i)=>!same(f,actual.flow[i]));
  if(!same(actual.flow,flow))throw Error(`${label}: 본문 흐름이 고지를 뺀 상태와 다르다 — ${at}번째 칸 ${JSON.stringify({actual:actual.flow[at],expected:flow[at]}).slice(0,600)}`);
  const identity=i=>({id:i.id,componentKind:i.componentKind,src:i.src,width:i.width,height:i.height,caption:i.caption,representative:i.representative,align:i.align});
  if(!same(actual.images.map(identity),before.images.map(identity)))throw Error(`${label}: 사진·설명란·대표사진이 다르다`);
  if(!same(stable(presentation),stable(beforePresentation.filter(p=>p.text!==COUPANG_NOTICE))))throw Error(`${label}: 고지 밖 문단 서식이 달라졌다`);
}

async function main(){
  const args=process.argv.slice(2),log=args.find(a=>a.startsWith('--log='))?.slice(6),work=args.find(a=>a.startsWith('--work='))?.slice(7),apply=args.includes('--apply');
  if(!/^\d+$/.test(log??'')||!work||!path.isAbsolute(work)||args.some(a=>!/^--(log|work)=/.test(a)&&a!=='--apply'))throw Error('--log=<글번호> --work=<임시 작업 절대경로> [--apply]');
  const dir=path.join(work,log,'remove-notice');fs.mkdirSync(dir,{recursive:true});
  const registry=path.join(ASSETS,'naver-blog','posts.json'),post=JSON.parse(fs.readFileSync(registry,'utf8')).find(p=>String(p.logNo)===log);
  if(!post||!['ok','check'].includes(post.link))throw Error('활성 글이 아니다: '+log);

  const {browser,launched}=await getBrowser({background:true}),page=await browser.newPage();let step='open',saved=false;
  page.on('dialog',d=>(d.type()==='beforeunload'?d.accept():d.dismiss()).catch(()=>{}));
  const presentation=()=>page.evaluate(readParagraphPresentation,EDITOR_SELECTOR);
  try{
    await page.setViewport({width:1440,height:1000});
    const focus=await page.createCDPSession();await focus.send('Emulation.setFocusEmulationEnabled',{enabled:true});await focus.detach();
    const editor=createExistingEditor(page),opened=await editor.openTarget({...post,body:undefined});
    await assertPublishOptions(page,{preserve:opened.state});await closePublishPanel(page,editor);
    step='read';const before=await readSnapshot(page),beforePresentation=await presentation();
    if(before.text[0]!==COUPANG_NOTICE||before.text.filter(t=>t===COUPANG_NOTICE).length!==1){console.log(JSON.stringify({stage:'no-notice',logNo:log}));return;}
    fs.writeFileSync(path.join(dir,'before.json'),JSON.stringify({before,beforePresentation,settings:opened.state,reservation:opened.reservation},null,2));

    step='remove';
    const firstIsNotice=await page.evaluate(()=>{const c=document.querySelector('.se-component:not(.se-documentTitle)');return c?.classList.contains('se-text')&&c.querySelectorAll('.se-text-paragraph').length===1;});
    // 고지 글자 끝에 커서를 두고 글자 수만큼 지운다. 이 편집기는 Shift+Home 선택이 듣지 않는다.
    const end=await page.$eval(TEXTS,p=>{p.scrollIntoView({block:'center',behavior:'instant'});const r=document.createRange();r.selectNodeContents(p);const rects=[...r.getClientRects()].filter(x=>x.width);const last=rects.at(-1);return{x:last.right-2,y:last.top+last.height/2};});
    await page.mouse.move(5,5);await sleep(600);await page.mouse.click(end.x,end.y);await sleep(200);await page.keyboard.press('End');await sleep(100);
    for(let i=0;i<COUPANG_NOTICE.length;i++)await page.keyboard.press('Backspace');
    await sleep(500);
    const emptied=await page.$$eval(TEXTS,ps=>ps[0]?.textContent.replace(/​/g,'').trim()==='');
    if(!emptied)throw Error('고지 줄이 다 지워지지 않았다');
    // 빈 줄에서 Delete를 누르면 고지만 든 칸(인물 글)은 칸째 사라지고, 다음 줄이 이어지는 칸(기관 글)은 다음 줄이 올라온다. Backspace로는 빈 칸이 남는다.
    const count=()=>page.$$eval('.se-component:not(.se-documentTitle)',n=>n.length),n0=await count();
    await page.keyboard.press('Delete');await sleep(700);
    if(firstIsNotice&&await count()!==n0-1)throw Error('빈 칸이 거둬지지 않았다');
    await page.keyboard.press('Escape');

    step='verify-ready';const ready=await readSnapshot(page),readyPresentation=await presentation();
    compare(ready,before,readyPresentation,beforePresentation,'저장 전');
    await page.$eval('.se-documentTitle',e=>e.scrollIntoView({block:'start',behavior:'instant'}));await sleep(300);await page.screenshot({path:path.join(dir,'ready-top.png')});
    if(!apply){console.log(JSON.stringify({stage:'dry-ready',logNo:log}));return;}

    step='save';await editor.click('button[class*=publish_btn]');await assertPublishOptions(page,{preserve:opened.state});
    if(!same(await editor.settings(),opened.state))throw Error('저장 직전 발행 설정이 달라졌다');
    await editor.click('button[class*=confirm_btn]');
    await page.waitForFunction(id=>location.href.includes('logNo='+id)&&location.href.includes('isAfterUpdateOnly=true'),{timeout:30000},log);saved=true;
    step='reopen';const reopened=await editor.openTarget({...post,body:undefined});
    await assertPublishOptions(page,{preserve:opened.state});
    if(!same(reopened.state,opened.state)||!same(reopened.reservation,opened.reservation))throw Error('저장 뒤 발행 설정·예약이 다르다');
    await closePublishPanel(page,editor);
    const after=await readSnapshot(page),afterPresentation=await presentation();compare(after,before,afterPresentation,beforePresentation,'재열기');

    step='registry';const current=JSON.parse(fs.readFileSync(registry,'utf8')),row=current.find(p=>String(p.logNo)===log);
    if(!same(row,post))throw Error('작업 중 원장 행이 바뀌었다');
    fs.copyFileSync(registry,path.join(dir,'posts.before.json'));
    const beforeTexts=textsDigest(beforePresentation.map(p=>p.text)),afterTexts=textsDigest(afterPresentation.map(p=>p.text));
    const ledger={bodyStyle:row.bodyStyle?.textsSha256===beforeTexts.textsSha256?'updated':row.bodyStyle?'baseline-differed-before-edit':'none'};
    if(ledger.bodyStyle==='updated')row.bodyStyle={...row.bodyStyle,verifiedAt:new Date().toISOString(),...afterTexts};
    if(row.coupang)row.coupang={...row.coupang,notice:false,noticeRemovedAt:new Date().toISOString()};
    fs.writeFileSync(registry+'.tmp',JSON.stringify(current,null,2));fs.renameSync(registry+'.tmp',registry);
    fs.writeFileSync(path.join(dir,'applied.json'),JSON.stringify({verified:true,logNo:log,ledger,snapshot:after,settings:reopened.state,reservation:reopened.reservation},null,2));
    console.log(JSON.stringify({stage:'saved-and-reopened',logNo:log,ledger}));
  }catch(error){
    fs.writeFileSync(path.join(dir,'failure.json'),JSON.stringify({step,saved,error:String(error)},null,2));
    await page.screenshot({path:path.join(dir,'failure.png')}).catch(()=>{});throw error;
  }finally{
    await page.close().catch(()=>{});if(launched)await browser.close();else await browser.disconnect();
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(import.meta.filename)){await main();process.exit(0);}
