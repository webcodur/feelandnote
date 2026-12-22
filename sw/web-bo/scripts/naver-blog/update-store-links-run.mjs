// 활성 글을 한 편씩 서점 링크 도구 --apply로 처리한다.
// node scripts/naver-blog/update-store-links-run.mjs --work=<임시 작업 절대경로> --limit=<편 수> [--mode=store|remove-notice] [--only=글번호,…]
// store: YES24 상태를 아직 확인하지 않은 글(원장 yes24 없음)에 update-store-links.mjs. remove-notice: 고지를 넣은 글에서 remove-coupang-notice.mjs로 고지를 뺀다.
// 결과는 <work>/<모드 기록>. 끝난 글은 건너뛴다. 연속 3편 실패하면 멈춘다.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {ASSETS} from '../blog-assets.mjs';

const MODES={
  store:{tool:'update-store-links.mjs',record:'store-run.jsonl',done:['saved-and-reopened','nothing-to-change'],pick:p=>!p.yes24},
  'remove-notice':{tool:'remove-coupang-notice.mjs',record:'remove-run.jsonl',done:['saved-and-reopened','no-notice'],pick:p=>p.coupang?.notice===true},
};
const arg=name=>process.argv.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);
const WORK=arg('work'),LIMIT=Number(arg('limit')),only=arg('only')?.split(','),mode=MODES[arg('mode')??'store'];
if(!WORK||!path.isAbsolute(WORK)||!(LIMIT>0)||!mode)throw Error('--work=<임시 작업 절대경로> --limit=<편 수> [--mode=store|remove-notice] [--only=글번호,…]');
fs.mkdirSync(WORK,{recursive:true});
const R=path.join(WORK,mode.record),MAX_FAILS=3;
const finished=new Set(fs.existsSync(R)?fs.readFileSync(R,'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(j=>mode.done.includes(j.stage)).map(j=>j.logNo):[]);
const posts=JSON.parse(fs.readFileSync(path.join(ASSETS,'naver-blog','posts.json'),'utf8'));
const queue=posts.filter(p=>['ok','check'].includes(p.link)&&mode.pick(p)&&!finished.has(String(p.logNo))&&(!only||only.includes(String(p.logNo)))).slice(0,LIMIT);
console.log(`대상 ${queue.length}편`);
let fails=0;
for(const p of queue){
  const t0=Date.now(),res={logNo:String(p.logNo),title:p.title,at:new Date().toISOString()};
  try{
    const out=execFileSync('node',[`scripts/naver-blog/${mode.tool}`,`--log=${p.logNo}`,`--work=${WORK}`,'--apply'],{cwd:path.resolve(import.meta.dirname,'../..'),encoding:'utf8',timeout:20*60e3,stdio:['ignore','pipe','pipe']});
    Object.assign(res,JSON.parse(out.trim().split('\n').pop()));fails=0;
  }catch(e){res.stage='failed';res.error=String(e.stderr||e.message).trim().split('\n').filter(Boolean).slice(-3).join(' | ').slice(0,500);fails++;}
  res.seconds=Math.round((Date.now()-t0)/1000);
  fs.appendFileSync(R,JSON.stringify(res)+'\n');
  console.log(res.logNo,res.stage,res.changes??'',res.moves??'',res.skipped??'',res.yes24?JSON.stringify(res.yes24):'',res.seconds+'s',res.error??'');
  if(fails>=MAX_FAILS){console.log(`연속 ${MAX_FAILS}편 실패로 멈춘다`);process.exit(1);}
}
console.log('RUN-DONE');
