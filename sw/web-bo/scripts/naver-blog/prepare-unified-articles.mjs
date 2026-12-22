// Read-only service extraction + deterministic composition. No model/browser calls.
// node scripts/naver-blog/prepare-unified-articles.mjs --out=<OS temp dir> --ids=<logNo,...>
// 신규 인물 글: --new=<slug> --out=<인물별 폴더>. 원장에 없는 인물을 글 번호 0으로 준비한다(0-material.json). 책 소개 요약·조립·발행은 기존 글과 같은 도구로 잇는다.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createClient} from '../../../../packages/db/src/index.mjs';
import {ASSETS} from '../blog-assets.mjs';
import {restoredPersonTitle} from './lib/restored-person-title.mjs';
import {parseRevisionBody} from './apply-institution-revisions.mjs';
import {compileUnifiedArticle,renderUnifiedArticle,UNIFIED_ARTICLE} from './lib/unified-article.mjs';
import {personFullList} from './lib/person-full-list.mjs';
import {curatedFullList,readReviewedLabels} from './lib/curated-full-list.mjs';
import {renderPersonShelfCard} from './lib/person-shelf-card.mjs';
import puppeteer from 'puppeteer';
import crypto from 'node:crypto';
import {hasEligibleBlogReview,compareBlogReviewPriority} from './lib/blog-review-eligibility.mjs';
import {serviceCoupang,yes24LinkKind} from './lib/store-links.mjs';
const root=path.resolve(import.meta.dirname,'../../../..'),assets=path.join(ASSETS,'naver-blog');
for(const f of [path.join(root,'.env'),path.join(root,'sw/web-bo/.env')])if(fs.existsSync(f))for(const line of fs.readFileSync(f,'utf8').split(/\r?\n/)){const m=line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^["']|["']$/g,'');}
const db=createClient(process.env.NEXT_PUBLIC_DB_API_URL,process.env.DB_SECRET_KEY),read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const yes24Requests=new Map();
export async function resolveYes24(book){
 if(!yes24Requests.has(book.content_id))yes24Requests.set(book.content_id,(async()=>{
  try{const response=await fetch('https://feelandnote.com/api/books/purchase/'+encodeURIComponent(book.content_id)+'?locale=ko&seller=yes24',{redirect:'manual',signal:AbortSignal.timeout(15000)}),location=response.headers.get('location');if(!location)return null;const target=new URL(location,response.url),kind=yes24LinkKind(target.href);
   // 서비스는 수수료가 붙는 애드온 주소(apis.yes24.com/a/…)를 준다. 이것을 상품으로 받아야 검색 주소로 떨어지지 않는다.
   if(kind==='addon'||kind==='product')return{url:target.href,kind:'product',resolver:'service-purchase',resolvedAt:new Date().toISOString()};
   if(kind==='search')return{url:target.href,kind:'search',resolver:'service-purchase',resolvedAt:new Date().toISOString()};
  }catch{}return null;
 })());return yes24Requests.get(book.content_id);
}
// 쿠팡 주소도 서비스 구매 경로가 정한다(lib/store-links.mjs). 못 받으면 설명란은 YES24 하나로 남는다.
const coupangRequests=new Map();
export async function resolveCoupang(book){
 if(!coupangRequests.has(book.content_id))coupangRequests.set(book.content_id,serviceCoupang(book.content_id).then(url=>url?{url,resolver:'service-purchase',resolvedAt:new Date().toISOString()}:null,()=>null));
 return coupangRequests.get(book.content_id);
}
async function query(q){const {data,error}=await q;if(error)throw Error(JSON.stringify(error));return data;}
async function chunks(table,fields,key,values,filter=q=>q){const rows=[];for(let i=0;i<values.length;i+=100)rows.push(...await query(filter(db.from(table).select(fields).in(key,values.slice(i,i+100)))));return rows;}
function prepared(post){return ['celeb-revisions','revisions','remaining-institution-revisions','legacy-celeb-revisions'].flatMap(d=>{const f=path.join(assets,d,post.logNo+'.json');return fs.existsSync(f)?[{file:f,revision:read(f)}]:[];}).sort((a,b)=>Number(b.revision.editorial===true)-Number(a.revision.editorial===true))[0];}
function preparedBlurbs(source){const result=new Map();if(!source)return result;try{const p=parseRevisionBody(source.revision);for(const [i,review]of source.revision.dbReviews.entries()){const cover=p.covers[i],quote=p.quotes[i];if(!cover||!quote)continue;const text=p.operations.filter(op=>op.kind==='text'&&op.lineIndex>cover.line&&op.lineIndex<quote.line).map(op=>op.line.trim()).filter(t=>t&&!t.startsWith('[')&&t!=='책 소개').join('\n\n');if(text)result.set(review.content_id,{text,source:source.file});}}catch{}return result;}
export async function personMaterial(post,source,selection,{includeReadingWay=Boolean(post.readingWay)}={}){
 const pathSlug=post.url?new URL(post.url).pathname.match(/^\/celeb\/([a-z0-9.-]+)\/?$/)?.[1]:null,slug=post.slug||pathSlug||source?.revision.target?.split('/').at(-1);if(!slug||(post.slug&&pathSlug&&post.slug!==pathSlug))throw Error('Exact person service identity required');const c=await query(db.from('celebs').select('id,slug,nickname,nickname_en,title,profession,portrait_url,avatar_url,reading_way').eq('slug',slug).single());
 const readingWay=includeReadingWay&&c.reading_way?.trim()?{text:c.reading_way,source:'celebs:'+c.id+':reading_way'}:null;
 const results=await Promise.allSettled([query(db.from('celeb_contents').eq('status','FINISHED').select('id,celeb_id,content_id,review,source_url').eq('celeb_id',c.id).eq('visibility','public')),query(db.from('celeb_dialogues').select('lines').eq('celeb_id',c.id).maybeSingle()),query(db.from('celeb_explanations').select('plain_text').eq('profile_id',c.id).maybeSingle())]);
 for(const result of results)if(result.status==='rejected')throw result.reason;
 const guide=results[2].value?.plain_text?.trim();if(!guide)throw Error('Existing service person guide required; BIO fallback is disabled');
 const isDomestic=b=>!!b?.isbn&&b?.sources?.title!=='translated';
 const relations=results[0].value,types=await chunks('contents','id,type','id',relations.map(r=>r.content_id)),bookIds=types.filter(t=>t.type==='BOOK').map(t=>t.id),locales=await chunks('content_locales','content_id,title,creator,description,thumbnail_url,isbn,sources','content_id',bookIds,q=>q.eq('locale','ko'));
 const blurbs=preparedBlurbs(source),preferred=[...new Set((source?.revision.dbReviews??[]).map(r=>r.content_id))],candidates=relations.filter(r=>bookIds.includes(r.content_id)&&r.review?.trim()&&r.source_url&&(String(post.logNo)!=='0'||hasEligibleBlogReview(r.review))).map(r=>({...r,...locales.find(l=>l.content_id===r.content_id)})).filter(b=>b.thumbnail_url&&b.title&&b.creator).map(b=>{const domestic=isDomestic(b),title=(!domestic&&!b.title.includes('원서'))?`${b.title} (원서)`:b.title;return {...b,title,isDomestic:domestic};}).sort((a,b)=>{const ai=preferred.indexOf(a.content_id),bi=preferred.indexOf(b.content_id);return (b.isDomestic?1:0)-(a.isDomestic?1:0)||(String(post.logNo)==='0'?compareBlogReviewPriority(a,b):0)||(ai<0?1e6:ai)-(bi<0?1e6:bi)||String(a.content_id).localeCompare(String(b.content_id));});
 const reusable=preferred.length===Math.min(UNIFIED_ARTICLE.maxBooks,candidates.length)&&preferred.every(id=>candidates.some(b=>b.content_id===id)),selectionPending=!selection&&!reusable&&candidates.length>UNIFIED_ARTICLE.maxBooks;const chosenIds=selection??(reusable?preferred:candidates.map(b=>b.content_id));

 if(chosenIds.some(id=>!candidates.some(b=>b.content_id===id)))throw Error('Reviewed book selection no longer matches current public service records');
 const books=chosenIds.map(id=>candidates.find(b=>b.content_id===id)).map(b=>({...b,coverUrl:b.thumbnail_url,introduction:blurbs.get(b.content_id)?.text,introductionSource:blurbs.get(b.content_id)?.source}));
 await Promise.allSettled(books.slice(0,UNIFIED_ARTICLE.maxBooks).map(async b=>{b.yes24=await resolveYes24(b);b.coupang=await resolveCoupang(b);}));
 const englishRows=await chunks('content_locales','content_id,title,creator,sources','content_id',bookIds,q=>q.eq('locale','en'));
 const fullList={...personFullList(bookIds.map(id=>({content_id:id,ko:locales.find(l=>l.content_id===id),en:englishRows.find(l=>l.content_id===id)})),books.map(b=>b.content_id)),source:'celeb_contents:'+c.id};
 const shelfCard={name:c.nickname,title:c.title||'',avatarUrl:c.avatar_url||c.portrait_url,portraitUrl:c.portrait_url||c.avatar_url,serviceUrl:'https://feelandnote.com/celeb/'+c.slug,total:bookIds.length,available:fullList.available.length,unavailable:fullList.unavailable.length,covers:fullList.contentIds.map(id=>locales.find(l=>l.content_id===id)).filter(l=>l?.thumbnail_url).map(l=>({url:l.thumbnail_url,title:l.title}))};
 const quote=results[1].value?.lines?.quote;
 const restoredTitle=restoredPersonTitle(post.title,c,bookIds.length);
 return {logNo:post.logNo,kind:'celeb',title:restoredTitle,libraryFunnel:true,...(restoredTitle!==post.title?{titleRevision:{before:post.title,after:restoredTitle,reason:'restore-existing-title-structure'}}:{}),serviceUrl:'https://feelandnote.com/celeb/'+c.slug,subject:{id:c.id,name:c.nickname,imageUrl:c.portrait_url,profession:c.title||'',introduction:guide,introductionSource:'celeb_explanations:'+c.id+':plain_text',...(readingWay?{readingWay}:{})},books,fullList,shelfCard,...(typeof quote==='string'&&quote.trim()?{closingLine:{kind:'service_line',text:quote.trim()}}:{}),selection:{totalServiceBooks:bookIds.length,eligibleBooks:candidates.length,selected:books.map(b=>b.content_id),method:selectionPending?'pending':reusable?'existing-reviewed-selection':'all-service-books'}};
}
async function institutionMaterial(post,source){
 const revision=source?.revision,pathname=new URL(post.url).pathname,match=pathname.match(/^\/library\/curated\/([^/]+)\/([^/]+)$/);if(!match)throw Error('Exact curator/list service identity required');
 const curator=await query(db.from('curators').select('id,slug,name,description,logo_url').eq('slug',match[1]).single()),list=await query(db.from('curated_lists').select('id,curator_id,slug,title,description,source_url,is_annual,is_ranked').eq('curator_id',curator.id).eq('slug',match[2]).single());
 const items=[];for(let offset=0;;offset+=1000){const page=await query(db.from('curated_list_items').select('id,content_id,raw_title,raw_creator,year,rank,sort_order').eq('list_id',list.id).eq('hidden',false).order('sort_order',{ascending:true}).order('id',{ascending:true}).range(offset,offset+999));items.push(...page);if(page.length<1000)break;}
 const contentIds=[...new Set(items.map(i=>i.content_id).filter(Boolean))],locales=await chunks('content_locales','content_id,title,creator,description,thumbnail_url,isbn,sources','content_id',contentIds,q=>q.eq('locale','ko')),relations=await chunks('celeb_contents','id,celeb_id,content_id,review,source_url,visibility','content_id',contentIds,q=>q.eq('visibility','public').eq('status','FINISHED'));
 const people=await chunks('celebs','id,nickname,title,avatar_url,publication_status','id',[...new Set(relations.map(r=>r.celeb_id))]),blurbs=preparedBlurbs(source),preferred=[...new Set((revision?.dbReviews??[]).map(r=>r.content_id))];
 const isCuratedDomestic=b=>!!b?.isbn&&b?.sources?.title!=='translated';
 const books=contentIds.flatMap(id=>{const b=locales.find(l=>l.content_id===id),notes=relations.filter(r=>r.content_id===id&&r.review?.trim()&&r.source_url).flatMap(r=>{const p=people.find(p=>p.id===r.celeb_id&&p.publication_status==='active'&&p.avatar_url);return p?[{...r,person:{name:p.nickname,title:p.title,avatar_url:p.avatar_url}}]:[];});if(!b?.thumbnail_url||!notes.length)return[];const prior=(revision?.dbReviews??[]).map(r=>r.review_id??r.id);notes.sort((a,b)=>(prior.includes(a.id)?0:1)-(prior.includes(b.id)?0:1)||a.id.localeCompare(b.id));const domestic=isCuratedDomestic(b),title=(!domestic&&!b.title.includes('원서'))?`${b.title} (원서)`:b.title;return [{...b,title,isDomestic:domestic,coverUrl:b.thumbnail_url,introduction:blurbs.get(id)?.text,introductionSource:blurbs.get(id)?.source,reviews:notes.slice(0,2)}];}).sort((a,b)=>{const ai=preferred.indexOf(a.content_id),bi=preferred.indexOf(b.content_id);return (b.isDomestic?1:0)-(a.isDomestic?1:0)||(ai<0?1e6:ai)-(bi<0?1e6:bi)||String(a.content_id).localeCompare(String(b.content_id));});
 const usablePreferred=preferred.filter(id=>books.some(b=>b.content_id===id)),reusable=usablePreferred.length===Math.min(UNIFIED_ARTICLE.maxBooks,books.length),selectionPending=!reusable&&books.length>UNIFIED_ARTICLE.maxBooks,chosen=reusable?usablePreferred.map(id=>books.find(b=>b.content_id===id)):books;
 const {columns,rows}=curatedFullList(list,items,id=>locales.find(l=>l.content_id===id),readReviewedLabels());
 await Promise.allSettled(chosen.slice(0,UNIFIED_ARTICLE.maxBooks).map(async b=>{b.yes24=await resolveYes24(b);b.coupang=await resolveCoupang(b);}));
 if(!post.curatedIntro?.trim())throw Error('Reviewed institution introduction required in the registry; the service description is not a blog introduction: '+post.logNo);
 return {logNo:post.logNo,kind:'curated',title:post.title,serviceUrl:post.url,subject:{name:curator.name,imageUrl:revision?.target===pathname&&revision?.logoAsset?.original_url||curator.logo_url,introduction:post.curatedIntro},books:chosen,fullList:{columns,rows,source:'curated_lists:'+list.id},selection:{eligibleBooks:books.length,selected:selectionPending?[]:chosen.map(b=>b.content_id),method:selectionPending?'pending':reusable?'existing-reviewed-selection':'all-eligible-books'}};
}
// 책장 카드는 로그인이 필요 없으므로 네이버 작업 브라우저와 따로 띄운 임시 브라우저로 찍고, 파일 해시를 원고 재료에 고정한다.
let cardBrowser=null;
async function renderShelfCard(material,out){
 cardBrowser??=puppeteer.launch({headless:true});const browser=await cardBrowser,page=await browser.newPage();
 try{const file=path.join(out,material.logNo+'-shelf-card.png');await renderPersonShelfCard(page,material.shelfCard,file);Object.assign(material.shelfCard,{file,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')});}
 finally{await page.close();}
}
export async function prepareUnifiedArticles({out,ids,selections={},readingWay=false,newSlug=null}){
 if(!path.isAbsolute(out))throw Error('Absolute output directory required');fs.mkdirSync(out,{recursive:true});
 const all=read(path.join(assets,'posts.json')).filter(p=>['celeb','curated'].includes(p.kind)&&['ok','check'].includes(p.link)),posts=newSlug?[{logNo:'0',kind:'celeb',slug:newSlug,title:'',url:'https://feelandnote.com/celeb/'+newSlug,readingWay:true}]:ids?all.filter(p=>ids.includes(String(p.logNo))):all;
if(newSlug&&ids)throw Error('--new and --ids are exclusive');
 if(ids&&(posts.length!==ids.length||new Set(ids).size!==ids.length))throw Error('Active post IDs differ');
 const status={version:UNIFIED_ARTICLE.version,total:posts.length,ready:[],blocked:[],modelCalls:0};
 for(let start=0;start<posts.length;start+=4){const results=await Promise.allSettled(posts.slice(start,start+4).map(async post=>{const source=prepared(post),material=post.kind==='celeb'?await personMaterial(post,source,selections[post.logNo],{includeReadingWay:readingWay||Boolean(post.readingWay)}):await institutionMaterial(post,source);if(material.shelfCard)await renderShelfCard(material,out);fs.writeFileSync(path.join(out,post.logNo+'-material.json'),JSON.stringify(material,null,2));const article=compileUnifiedArticle(material);fs.writeFileSync(path.join(out,post.logNo+'-article.json'),JSON.stringify(article,null,2));fs.writeFileSync(path.join(out,post.logNo+'.html'),renderUnifiedArticle(article));return{logNo:post.logNo,articleHash:article.articleHash,books:material.books.length};}));
 for(const [index,result]of results.entries())if(result.status==='fulfilled')status.ready.push(result.value);else status.blocked.push({logNo:posts[start+index].logNo,error:String(result.reason)});
 fs.writeFileSync(path.join(out,'prepare-state.json'),JSON.stringify(status,null,2));console.log(JSON.stringify({processed:status.ready.length+status.blocked.length,total:status.total,ready:status.ready.length,blocked:status.blocked.length,modelCalls:0}));
 }if(cardBrowser){const browser=await cardBrowser;cardBrowser=null;await browser.close();}return status;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const args=process.argv.slice(2),out=args.find(a=>a.startsWith('--out='))?.slice(6),ids=args.find(a=>a.startsWith('--ids='))?.slice(6).split(','),selectionFile=args.find(a=>a.startsWith('--selections='))?.slice(13),newSlug=args.find(a=>a.startsWith('--new='))?.slice(6);if(!out||args.some(a=>!a.startsWith('--out=')&&!a.startsWith('--ids=')&&!a.startsWith('--selections=')&&!a.startsWith('--new=')&&a!=='--reading-way'))throw Error('--out=<absolute OS temp dir> [--ids=id,...|--new=slug] [--selections=file] [--reading-way]');await prepareUnifiedArticles({out:path.resolve(out),ids,newSlug,selections:selectionFile?read(selectionFile):{},readingWay:args.includes('--reading-way')});}
