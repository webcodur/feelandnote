// 구글 AI 모드 후보(ai-blurbs-fetch.ego.mjs)와 올라간 책 소개를 비교해, 후보가 더 매끄럽고 사실이 어긋나지 않을 때만 교체본을 만든다. 블로그·DB는 건드리지 않는다.
// 기계 검사(간결체·첫 문장·문장 수·분량·잡음) → AGY 비교 판정(같은 책인지·어긋난 사실·어느 쪽이 나은지) 순서다.
// 실행(sw/web-bo): node scripts/naver-blog/ai-blurbs-judge.mjs --work=<절대경로 작업 폴더> [--limit=N]
// 결과: conversions.json(restyle-body --blurbs 입력) · judged.json(원문 키별 판정 기록, 재실행 시 건너뜀) · apply-logs.txt(교체가 있는 글번호) · judge-state.json
import fs from 'node:fs';import path from 'node:path';
import {agyText,agyJson,AGY_TEXT_MODEL} from './lib/agy-text.mjs';
import {POLITE_ENDING,firstSentence,contractedCopula,expandCopula} from './lib/plain-style.mjs';

const sentences=t=>t.split(/(?<=[.!?])\s+/).filter(Boolean);
// 후보를 본문 관례에 맞춘다: 본문 속 제목은 《》(기존 소개의 『』 사용 0건), 첫 문장의 「…서다.」는 「…서이다.」.
// 26.12월 구글이 답 끝에 붙이기 시작한 면책 문구는 수집 때 걸러지지 않은 기존 결과에서도 떼어 낸다.
export function normalizeCandidate(text){
 let t=String(text).replace(/\s*AI는 실수를 할 수 있으니 대답을 다시 한번 확인하세요\.?\s*$/,'').replace(/『([^』]+)』/g,'《$1》').replace(/\s+/g,' ').trim();
 const s=sentences(t);if(s.length&&contractedCopula(s[0]))s[0]=expandCopula(s[0]);
 return s.join(' ');
}
export function candidateProblems(text){
 const p=[],s=sentences(text);
 if(s.length<3||s.length>5)p.push('sentence count '+s.length);
 if(text.length<150||text.length>330)p.push('length '+text.length);
 for(const x of s)if(POLITE_ENDING.test(x.trim()))p.push('polite ending: '+x.slice(-15));
 if(contractedCopula(firstSentence(text)))p.push('first sentence contracted copula');
 if(/https?:|\*\*|#|AI |인공지능 답변|드릴까요|\?$|^\s*[-•]/.test(text))p.push('noise');
 if(/^(결국|나아가)/.test(s.at(-1)??''))p.push('stock closing');
 return p;
}

// 판정은 출처를 숨기고(X·Y) 한 쌍을 두 순서로 함께 묻는다. 26.11.27 시험에서 「블로그 A·후보 B」로 물으면 앞자리를 편드는 편향이 커서
// 같은 31쌍의 후보 승이 순서에 따라 5건↔22건으로 갈렸다(일치 45%). 두 순서 모두 후보가 이길 때만 교체한다.
export const JUDGE_VERSION=2;
const RULES=`한국인이 한국어로 쓴 글 답게 주의해서 판단한다. 같은 책을 두고 쓴 소개문 X와 Y를 비교한다. 항목마다 다음을 판정한다.
- sameBook: X와 Y가 같은 책(같은 저자·장르·주제)을 설명하면 true. 한쪽이 동명의 다른 책이거나 장르가 다르면 false.
- conflicts: 두 글이 서로 어긋나는 사실, 또는 한쪽에만 있고 틀렸을 가능성이 있는 구체적 사실(연도·횟수·수치·수상·인명·작품명)을 단정한 대목을 [{"side":"X 또는 Y","text":"..."}]로 적는다. 없으면 빈 배열.
- winner: 한국어 문장이 더 자연스럽고 매끄러우며 무슨 책인지 더 잘 전달하는 쪽을 "X" 또는 "Y"로 고른다.
- issues: 고른 쪽에 남은 문장 문제(번역투, 과장·홍보 문구, 판에 박힌 마무리, 어색한 호응). 없으면 빈 배열.
- reason: 판정 이유 한 줄.
새 조사는 하지 않는다. JSON만 반환: {"items":[{"id":"...","sameBook":true,"conflicts":[],"winner":"X","issues":[],"reason":"..."}]}`;
// 후보(cand)가 X 자리면 order 'cx', Y 자리면 'cy'. 두 순서 판정을 합쳐 교체 여부를 정한다.
export function combine(byOrder){
 const v=['cx','cy'].map(o=>byOrder[o]);if(v.some(x=>!x))return{replace:false,why:'no-answer'};
 const candSide={cx:'X',cy:'Y'},wins=['cx','cy'].filter(o=>byOrder[o].winner===candSide[o]).length;
 const sameBook=v.every(x=>x.sameBook===true),candConflicts=['cx','cy'].flatMap(o=>(byOrder[o].conflicts??[]).filter(c=>c?.side===candSide[o]).map(c=>c.text));
 const why=!sameBook?'other-book':candConflicts.length?'conflict':wins===2?'candidate-better':wins===1?'tie':'blog-better';
 return{replace:why==='candidate-better',why,candConflicts};
}

if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1'))){
 const args=process.argv.slice(2),arg=n=>args.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3),work=arg('work'),limit=arg('limit')?Number(arg('limit')):Infinity;
 if(!work||!path.isAbsolute(work)||!(limit>0)||args.some(a=>!/^--(work|limit)=/.test(a)))throw Error('--work=<absolute directory> [--limit=N]');
 const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(path.join(work,f),'utf8'));}catch{return d;}},write=(f,v)=>{const p=path.join(work,f);fs.writeFileSync(p+'.tmp',JSON.stringify(v,null,1));fs.renameSync(p+'.tmp',p);};
 const intros=read('intros.json'),ai=new Map();
 for(const l of (fs.existsSync(path.join(work,'ai.jsonl'))?fs.readFileSync(path.join(work,'ai.jsonl'),'utf8'):'').split('\n').filter(Boolean)){const r=JSON.parse(l);if(r.text||!ai.has(r.bookId))ai.set(r.bookId,r);}
 const judged=read('judged.json',{}),conversions=read('conversions.json',{});
 const state={stage:'running',model:AGY_TEXT_MODEL,startedAt:new Date().toISOString()};
 // 원문 키 단위로 한 번만 판정한다(같은 원문이 여러 글에 실려도 한 번).
 const pending=new Map();
 for(const p of Object.values(intros.posts))for(const x of p.intros){
  if(pending.has(x.key)||!x.bookId)continue;const r=ai.get(x.bookId);if(!r?.text)continue;
  // 같은 후보로 이미 판정한 원문은 건너뛴다. 후보가 바뀌면(지시어 변경 뒤 재수집) 다시 판정하고 예전 교체본은 지운다.
  const candidate=normalizeCandidate(r.text),problems=candidateProblems(candidate);
  if(judged[x.key]?.candidate===candidate&&(judged[x.key].judgeVersion===JUDGE_VERSION||judged[x.key].verdict==='machine-reject'))continue;delete conversions[x.key];
  if(problems.length){judged[x.key]={verdict:'machine-reject',book:x.book,problems,candidate,original:x.paragraphs};continue;}
  pending.set(x.key,{id:x.key.slice(0,16),key:x.key,book:x.book,author:x.author,A:x.paragraphs[0],B:candidate,acc:r.acc,original:x.paragraphs});
 }
 write('judged.json',judged);
 const jobs=[...pending.values()].slice(0,limit),batches=[];for(let i=0;i<jobs.length;i+=6)batches.push(jobs.slice(i,i+6));
 console.log(JSON.stringify({pending:jobs.length,batches:batches.length,already:Object.keys(judged).length}));
 let n=0;
 for(const batch of batches){
  if(fs.existsSync(path.join(work,'stop'))){state.stage='stopped';break;}
  try{
   // 한 쌍을 두 순서로 넣고 섞는다. id는 순서를 드러내지 않게 번호만 쓴다.
   const items=batch.flatMap(j=>[{j,o:'cx',X:j.B,Y:j.A},{j,o:'cy',X:j.A,Y:j.B}]).sort(()=>Math.random()-0.5).map((x,n)=>({...x,id:'p'+n}));
   let model;
   const answer=agyJson(await agyText(`${RULES}\n입력:${JSON.stringify(items.map(({id,j,X,Y})=>({id,book:j.book,author:j.author,X,Y})))}`,{onModel:value=>{model=value;}}));
   for(const j of batch){
    const byOrder={};for(const it of items.filter(i=>i.j===j))byOrder[it.o]=answer.items?.find(a=>a.id===it.id)??null;
    const c=combine(byOrder);if(c.why==='no-answer'){delete judged[j.key];continue;}
    judged[j.key]={verdict:c.replace?'replace':'keep',why:c.why,judgeVersion:JUDGE_VERSION,book:j.book,author:j.author,acc:j.acc,review:byOrder,candConflicts:c.candConflicts,candidate:j.B,original:j.original};
    if(c.replace)conversions[j.key]={original:j.original,paragraphs:[j.B],review:{pass:true,byOrder},source:'google-ai-mode',model,convertedAt:new Date().toISOString()};
   }
  }catch(e){
   for(const j of batch)delete judged[j.key];
   state.error=String(e).slice(0,300);if(e.globalStop){state.stage='stopped';write('judge-state.json',state);throw e;}
  }
  n+=batch.length;write('judged.json',judged);write('conversions.json',conversions);
  const counts={};for(const v of Object.values(judged))counts[v.why??v.verdict]=(counts[v.why??v.verdict]??0)+1;
  write('judge-state.json',{...state,counts,updatedAt:new Date().toISOString()});console.log(JSON.stringify({done:n,of:jobs.length,...counts}));
 }
 // 교체가 걸린 글번호: restyle-body --logs= 에 그대로 넘긴다(--logs=all은 서식 판이 다른 글만 고르므로 쓰지 않는다).
 const logs=Object.entries(intros.posts).filter(([,p])=>p.intros.some(x=>conversions[x.key])).map(([l])=>l);
 fs.writeFileSync(path.join(work,'apply-logs.txt'),logs.join(',')+'\n');
 if(state.stage==='running')state.stage='done';
 const counts={};for(const v of Object.values(judged))counts[v.why??v.verdict]=(counts[v.why??v.verdict]??0)+1;
 write('judge-state.json',{...state,counts,applyLogs:logs.length,updatedAt:new Date().toISOString()});
 console.log(JSON.stringify({stage:state.stage,...counts,applyLogs:logs.length}));
}
