import test from 'node:test';
import assert from 'node:assert/strict';
import {storeTargets,expectedSnapshot,detailRelinks} from './update-store-links.mjs';
import {mergedContentIds} from './lib/merged-contents.mjs';
import {withoutNotice} from './remove-coupang-notice.mjs';
import {COUPANG_NOTICE,STORE_CAPTION} from './lib/store-links.mjs';

const ID='628d959b-01ec-4942-a485-52cb6a2e7967';
const anchors=[
  {componentId:'A',caption:true,text:'YES24에서 찾기',href:'https://www.yes24.com/Product/Search?query=1'},
  {componentId:'T',caption:false,text:'감상 근거',href:'https://example.com'},
  {componentId:'T',caption:false,text:'작품 상세',href:`https://feelandnote.com/content/${ID}?category=book`},
  {componentId:'B',caption:true,text:'YES24 ',href:'x'},
];

test('YES24 하나만 든 설명란을 그 책의 작품 상세와 짝짓는다', () => {
  assert.deepEqual(storeTargets(anchors),[{componentId:'A',index:0,yes24Href:'https://www.yes24.com/Product/Search?query=1',contentId:ID,coupang:false}]);
});

test('ISBN·book-ISBN을 작품 번호로 쓴 책도 짝짓는다', () => {
  for(const id of ['9791142318368','book-9781610392501']){
    const list=[anchors[0],{componentId:'T',caption:false,text:'작품 상세',href:`https://feelandnote.com/content/${id}?category=book`}];
    assert.equal(storeTargets(list)[0].contentId,id);
  }
});

test('작품 상세가 없으면 멈춘다', () => {
  assert.throws(()=>storeTargets([anchors[0]]),/작품 상세/);
});

test('두 링크 설명란만 바뀐 상태가 예상 상태다', () => {
  const before={title:'t',text:['a'],links:anchors.slice(0,3).map(({text,href})=>({text,href})),dividers:0,flow:[],images:[{id:'A',caption:['YES24에서 찾기']}]};
  const change={componentId:'A',index:0,yes24Href:anchors[0].href,coupangHref:'https://link.coupang.com/re/AFFSRP?lptag=X'};
  const e=expectedSnapshot(before,[change]);
  assert.deepEqual(e.text,['a']);
  assert.deepEqual(e.links.slice(0,2),[{text:'YES24',href:anchors[0].href},{text:'쿠팡',href:change.coupangHref}]);
  assert.deepEqual(e.images[0].caption,[STORE_CAPTION]);
});

test('통합으로 지워진 번호의 작품 상세만 남은 번호로 옮긴다', () => {
  const NEXT='00d75504-4950-486d-8a2f-cb9a087dd0b0';
  const list=[anchors[0],{componentId:'T',caption:false,text:'작품 상세',href:'https://feelandnote.com/content/book-9781610392501?category=book'},{componentId:'U',caption:false,text:'작품 상세',href:anchors[2].href}];
  const relinks=detailRelinks(list,new Map([['book-9781610392501',NEXT]]));
  assert.deepEqual(relinks,[{kind:'detail',index:1,componentId:'T',caption:false,href:list[1].href,nextHref:`https://feelandnote.com/content/${NEXT}?category=book`,contentId:'book-9781610392501',nextId:NEXT}]);
  const flow=[{kind:'se-text',paragraphs:['작품 상세'],links:[{text:'작품 상세',href:list[1].href}]},{kind:'se-text',paragraphs:['작품 상세'],links:[{text:'작품 상세',href:list[2].href}]}];
  const before={title:'t',text:['a'],links:list.map(({text,href})=>({text,href})),dividers:0,flow,images:[{id:'A',caption:['YES24에서 찾기']}]};
  const e=expectedSnapshot(before,[],relinks);
  assert.deepEqual(e.links.map(l=>l.href),[list[0].href,relinks[0].nextHref,list[2].href]);
  assert.deepEqual(e.flow.map(f=>f.links[0].href),[relinks[0].nextHref,list[2].href]);
  assert.deepEqual(e.images,before.images);
});

test('지금 있는 번호는 그대로, 통합 기록이 있는 번호만 남은 번호로 찾는다', async () => {
  const rows={contents:[{id:'live'}],merged:{gone:[{id:'kept'}],lost:[]}};
  const db={from:()=>{const q={select:()=>q,in:async()=>({data:rows.contents,error:null}),contains:async(_c,v)=>({data:rows.merged[Object.values(v)[0][0]],error:null})};return q;}};
  const m=await mergedContentIds(['live','gone','lost','gone'],db);
  assert.deepEqual([...m],[['gone','kept']]);
});

test('두 링크 설명란도 YES24 대상으로 잡고, 쿠팡이 없는 두 링크는 멈춘다', () => {
  const two=[{componentId:'A',caption:true,text:'YES24',href:'https://www.yes24.com/product/goods/1'},{componentId:'A',caption:true,text:'쿠팡',href:'https://link.coupang.com/re/AFFSDP?lptag=X'},anchors[2]];
  assert.deepEqual(storeTargets(two),[{componentId:'A',index:0,yes24Href:two[0].href,contentId:ID,coupang:true}]);
  assert.throws(()=>storeTargets([two[0],{...two[1],text:'다른'},anchors[2]]),/구성/);
});

test('YES24 주소만 옮기면 링크 주소만 바뀌고 설명란 글자·흐름은 그대로다', () => {
  const before={title:'t',text:['a'],links:[{text:'YES24',href:'https://www.yes24.com/product/goods/1'},{text:'쿠팡',href:'c'}],dividers:0,flow:[{kind:'se-text',paragraphs:['x'],links:[{text:'x',href:'https://www.yes24.com/product/goods/1'}]}],images:[{id:'A',caption:[STORE_CAPTION]}]};
  const e=expectedSnapshot(before,[],[{kind:'yes24',index:0,href:before.links[0].href,nextHref:'https://apis.yes24.com/a/K/goods/1'}]);
  assert.deepEqual(e.links,[{text:'YES24',href:'https://apis.yes24.com/a/K/goods/1'},{text:'쿠팡',href:'c'}]);
  assert.deepEqual(e.flow,before.flow);assert.deepEqual(e.images,before.images);
});

test('고지 제거: 흐름에서 고지 칸만 뗀다', () => {
  const flow=[{kind:'se-text',paragraphs:['b'],links:[]}];
  assert.deepEqual(withoutNotice([{kind:'se-text',paragraphs:[COUPANG_NOTICE],links:[]},...flow]),flow);
  assert.deepEqual(withoutNotice([{kind:'se-text',paragraphs:[COUPANG_NOTICE,'b'],links:[]}]),flow);
});
