// 구글 AI 모드 책 소개 교체 준비를 처음부터 끝까지 돈다: 추출 → 수집(ego) → 판정(AGY). 블로그는 고치지 않는다. 반영은 restyle-body --blurbs.
// 실행(sw/web-bo): node scripts/naver-blog/ai-blurbs-run.mjs --work=<절대경로 작업 폴더> [--skip-extract] [--logs=<글번호,…>] [--workers=1] [--daily=150]
// 재실행하면 받은 책·판정한 원문은 건너뛴다. <work>/stop 파일을 두면 수집·판정이 현재 건을 마치고 멈춘다. 진행은 <work>/run.log와 *-state.json으로 본다.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';

const args=process.argv.slice(2),arg=n=>args.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3);
const work=arg('work');if(!work||!path.isAbsolute(work))throw Error('--work=<absolute directory> required');
const here=path.dirname(fileURLToPath(import.meta.url)),cwd=path.resolve(here,'../..'),log=path.join(work,'run.log');fs.mkdirSync(work,{recursive:true});
const say=m=>{const line=new Date().toISOString()+' '+m;fs.appendFileSync(log,line+'\n');console.log(line);};
const run=(cmd,argv)=>{say('$ '+cmd+' '+argv.join(' '));const r=spawnSync(cmd,argv,{cwd,encoding:'utf8',maxBuffer:1<<28,shell:process.platform==='win32'&&cmd==='ego-browser'});fs.appendFileSync(log,(r.stdout??'')+(r.stderr??''));if(r.status!==0)say('exit '+r.status);return r.status;};

if(!args.includes('--skip-extract')&&run(process.execPath,[path.join(here,'ai-blurbs-extract.mjs'),'--out='+work,...(arg('logs')?['--logs='+arg('logs')]:[])]))process.exit(1);
const job=path.join(work,'job.json').replace(/\\/g,'/');
fs.writeFileSync(job,JSON.stringify({work:work.replace(/\\/g,'/'),workers:Number(arg('workers')??1),perAccountDaily:Number(arg('daily')??150)}));
const fetchUrl='file:///'+path.join(here,'ai-blurbs-fetch.ego.mjs').replace(/\\/g,'/')+'?job='+job;
run('ego-browser',['nodejs','-e',`"await import('${fetchUrl}')"`]);
if(fs.existsSync(path.join(work,'stop'))){say('stop file present: judge skipped');process.exit(0);}
run(process.execPath,[path.join(here,'ai-blurbs-judge.mjs'),'--work='+work]);
const read=f=>{try{return JSON.parse(fs.readFileSync(path.join(work,f),'utf8'));}catch{return null;}};
say('summary '+JSON.stringify({fetch:read('fetch-state.json'),judge:read('judge-state.json')?.counts,applyLogs:read('judge-state.json')?.applyLogs}));
