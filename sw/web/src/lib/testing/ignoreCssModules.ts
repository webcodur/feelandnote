import { createRequire } from 'node:module'

// 서버 렌더 테스트용 — Node가 읽지 못하는 CSS 모듈을 빈 객체로 바꾼다. 화면 컴포넌트보다 먼저 import한다.
createRequire(__filename).extensions['.css'] = module => { module.exports = {} }
