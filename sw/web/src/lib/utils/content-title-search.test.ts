import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { titleSearchFilter } from './content-title-search'

test('검색어는 두 글자부터 제목과 저자에 함께 걸고 필터 구분자는 지운다', () => {
  assert.equal(titleSearchFilter(undefined), null)
  assert.equal(titleSearchFilter(' 이 '), null)
  assert.equal(titleSearchFilter('%,('), null)
  assert.equal(titleSearchFilter('이방인'), 'title.ilike.%이방인%,creator.ilike.%이방인%')
  assert.equal(titleSearchFilter('a,b)'), 'title.ilike.%a b%,creator.ilike.%a b%')
})

test('기록 검색은 작품 전체에서 뽑은 id 목록을 거치지 않는다', () => {
  for (const path of ['../../actions/contents/getUserContents.ts', '../../actions/contents/getMyContents.ts',
    '../../actions/contents/getCelebContentExpand.ts', '../../actions/search/searchRecords.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    assert.match(source, /\.or\(searchFilter, TITLE_SEARCH_TABLE\)/, path)
    assert.doesNotMatch(source, /\.from\('content_locales'\)/, path)
  }
})
