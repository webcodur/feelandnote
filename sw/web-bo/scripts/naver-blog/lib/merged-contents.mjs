// 작품 통합(scripts/figure-books/merge-works.mjs)으로 지워진 작품 번호를 남은 작품 번호로 찾는다.
// 통합 도구가 남은 행 metadata의 MERGED_WORK_IDS_KEY에 지운 번호를 적는다.
import path from 'node:path';
import {createClient} from '../../../../../packages/db/src/index.mjs';
import {MERGED_WORK_IDS_KEY} from '@feelandnote/shared/lib/book-metadata';

function client(){
  if(!process.env.NEXT_PUBLIC_DB_API_URL||!process.env.DB_SECRET_KEY)process.loadEnvFile(path.resolve(import.meta.dirname,'../../../.env'));
  return createClient(process.env.NEXT_PUBLIC_DB_API_URL,process.env.DB_SECRET_KEY);
}

/** 작품 번호 목록 → Map(지워진 번호 → 남은 번호). 지금 있는 번호와 통합 기록이 없는 번호는 넣지 않는다 */
export async function mergedContentIds(ids,db=client()){
  const unique=[...new Set(ids)],merged=new Map();
  if(!unique.length)return merged;
  const {data,error}=await db.from('contents').select('id').in('id',unique);
  if(error)throw Error('작품 조회 실패: '+error.message);
  const live=new Set(data.map(r=>r.id));
  for(const id of unique.filter(id=>!live.has(id))){
    const {data:rows,error:e}=await db.from('contents').select('id').contains('metadata',{[MERGED_WORK_IDS_KEY]:[id]});
    if(e)throw Error('통합 기록 조회 실패: '+e.message);
    if(rows.length>1)throw Error('한 번호의 통합 기록이 둘 이상이다: '+id);
    if(rows.length===1)merged.set(id,rows[0].id);
  }
  return merged;
}
