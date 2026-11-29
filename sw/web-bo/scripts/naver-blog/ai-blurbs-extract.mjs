// 올라간 글의 「책 소개」 문단 묶음을 본문 사본(bodies/<글번호>.html)에서 뽑아 구글 AI 모드 교체 작업의 입력을 만든다. 블로그·DB는 건드리지 않는다.
// 묶음 판정은 restyle-body의 bodyTargets와 같다: 「책 소개」 다음에 이어지는 왼쪽 정렬 본문 크기(15·16px) 문단들.
// 실행(sw/web-bo): node scripts/naver-blog/ai-blurbs-extract.mjs --out=<절대경로 작업 폴더> [--logs=<글번호,…>]
// 결과: intros.json {posts:{logNo:{title,kind,stale,intros:[{book,author,bookId,key,paragraphs}]}}} · books.json {bookId:{title,query,author,keys}}
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {ASSETS} from '../blog-assets.mjs';
import {UNIFIED_ARTICLE} from './lib/unified-article.mjs';
import {blurbKey} from './convert-blurbs-plain.mjs';

const BODY_SIZES=[UNIFIED_ARTICLE.font.body,16];
const decode=s=>s.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/​/g,'').trim();
// 본문 사본의 문단: <p style="font-size:15px;text-align:left">…</p>, 구분선 <hr>.
export function paragraphs(html){
 return [...html.matchAll(/<p style="font-size:(\d+)px;text-align:(\w+)"[^>]*>([\s\S]*?)<\/p>|<hr\s*\/?>/g)].map(m=>m[0].startsWith('<hr')?{kind:'divider'}:{kind:'text',size:Number(m[1]),align:m[2],text:decode(m[3])});
}
const isBody=p=>p.kind==='text'&&p.align==='left'&&BODY_SIZES.includes(p.size)&&p.text;
// 검색어용 제목: 판본·총서 괄호를 떼고 「(원서)」 표시를 뺀다.
export const queryTitle=t=>{let s=t.trim();for(let i=0;i<4;i++)s=s.replace(/\s*\([^()]*\)\s*$/,'').trim();return s||t.trim();};
export const bookIdOf=(title,author)=>crypto.createHash('sha1').update(queryTitle(title).replace(/\s+/g,'')+'|'+String(author).replace(/\s+/g,'')).digest('hex').slice(0,12);

export function extractIntros(html){
 const ps=paragraphs(html),out=[];
 for(let i=0;i<ps.length;i++){
  if(ps[i].text!=='책 소개')continue;
  const group=[];for(let k=i+1;k<ps.length&&isBody(ps[k]);k++)group.push(ps[k].text);
  if(!group.length)continue;
  let h=i-1;while(h>=0&&!(ps[h].kind==='text'&&/『.+』/.test(ps[h].text)&&ps[h].align==='center'))h--;
  if(h<0){out.push({book:null,author:null,paragraphs:group});continue;}
  const book=ps[h].text.match(/『(.+)』/)[1],next=ps[h+1],author=next?.kind==='text'&&next.align==='center'&&next.size===UNIFIED_ARTICLE.font.author&&next.text!=='책 소개'?next.text:'';
  out.push({book,author,paragraphs:group});
 }
 return out;
}

if(import.meta.url===`file:///${process.argv[1].replace(/\\/g,'/')}`){
 const args=process.argv.slice(2),arg=n=>args.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3),out=arg('out'),only=arg('logs')?.split(',');
 if(!out||!path.isAbsolute(out)||args.some(a=>!/^--(out|logs)=/.test(a)))throw Error('--out=<absolute directory> [--logs=<logNo,…>]');
 fs.mkdirSync(out,{recursive:true});
 const dir=path.join(ASSETS,'naver-blog'),posts=JSON.parse(fs.readFileSync(path.join(dir,'posts.json'),'utf8'));
 const result={posts:{}},books={},missing=[],noIntro=[],unknownBook=[];
 for(const p of posts){
  if(!['ok','check'].includes(p.link)||(only&&!only.includes(p.logNo)))continue;
  const file=path.join(dir,'bodies',p.logNo+'.html');if(!fs.existsSync(file)){missing.push(p.logNo);continue;}
  // 본문 사본보다 원장 검증 기록이 새로우면 사본이 낡았을 수 있다. 반영 전에 사본을 다시 받아야 원문 대조가 맞는다.
  const verified=Math.max(0,...['bodyStyle','readingWay','fullList','unified'].map(k=>Date.parse(p[k]?.verifiedAt??'')||0)),stale=verified>fs.statSync(file).mtimeMs;
  const intros=extractIntros(fs.readFileSync(file,'utf8'));if(!intros.length){noIntro.push(p.logNo);continue;}
  result.posts[p.logNo]={title:p.title,kind:p.kind,stale,intros:intros.map(x=>{
   const key=blurbKey(x.paragraphs);if(!x.book){unknownBook.push(p.logNo);return {...x,key,bookId:null};}
   const bookId=bookIdOf(x.book,x.author);const b=books[bookId]??={title:x.book,query:queryTitle(x.book).replace(/\s*\(원서\)\s*$/,''),author:x.author,keys:[]};if(!b.keys.includes(key))b.keys.push(key);
   return {...x,key,bookId};
  })};
 }
 const write=(f,v)=>fs.writeFileSync(path.join(out,f),JSON.stringify(v,null,1));
 write('intros.json',result);write('books.json',books);
 const all=Object.values(result.posts).flatMap(p=>p.intros),stale=Object.entries(result.posts).filter(([,p])=>p.stale).map(([l])=>l);
 const summary={posts:Object.keys(result.posts).length,intros:all.length,uniqueOriginals:new Set(all.map(i=>i.key)).size,books:Object.keys(books).length,multiParagraph:all.filter(i=>i.paragraphs.length>1).length,stalePosts:stale.length,missingBodies:missing,noIntro:noIntro.length,unknownBook:[...new Set(unknownBook)]};
 write('extract-summary.json',{...summary,stale,noIntroLogs:noIntro});console.log(JSON.stringify(summary));
}
