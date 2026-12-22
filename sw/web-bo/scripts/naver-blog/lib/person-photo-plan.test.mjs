import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planPersonPhotos,
  assertPersonPhotoFlow,
  publishedImageSources,
  assetsForPost,
  assertPublicRepresentative,
  publishedImageNodes,
  isShelfCardFilename,
  findShelfCardSlots,
  needsShelfCardSync,
} from './person-photo-plan.mjs';
const assets = ['john', 'john-green', 'kim'].map(slug => ({ slug, nickname: slug, uploadFile: `/uploads/portrait-${slug}-new.jpg` }));
const img = name => ({ src: `https://postfiles.pstatic.net/x/${encodeURIComponent(name)}`, width: '200' });
test('public component IDs identify slots despite empty editor components and multiple strip images', () => {
  const html = '<div class="se-component se-image" id="first"><div class="se-component-content"><img class="se-image-resource" src="https://cdn/first.jpg"></div></div><div class="se-component se-image" id="empty"></div><div class="se-component se-text" id="text">text</div><div class="se-component se-imageStrip" id="strip"><img class="se-image-resource" src="https://cdn/a.jpg"><img class="se-image-resource" src="https://cdn/b.jpg"></div>';
  assert.deepEqual(publishedImageNodes(html).map(n => n.id), ['first', 'strip::0', 'strip::1']);
});
test('representative check accepts the actual blogthumb/postfiles CDN difference after replacement', () => {
  const before = { images: ['https://postfiles.pstatic.net/old/portrait.jpg', 'https://postfiles.pstatic.net/c/cover.jpg'], og: 'https://blogthumb.pstatic.net/old/portrait.jpg?type=w2' };
  const after = { images: ['https://postfiles.pstatic.net/new/portrait.jpg', before.images[1]], og: 'https://blogthumb.pstatic.net/new/portrait.jpg?type=w2' };
  assertPublicRepresentative(before, after);
  assert.throws(() => assertPublicRepresentative(before, { ...after, og: 'https://blogthumb.pstatic.net/c/cover.jpg?type=w2' }));
});
test('institution reviewers use small current avatars and protagonists use portraits', () => {
  const both = [{ ...assets[0], role: 'portrait', uploadFile: '/portrait.jpg' }, { ...assets[0], role: 'avatar', uploadFile: '/avatar.jpg' }];
  const institution = { kind: 'curated' }, person = { kind: 'celeb' };
  assert.equal(assetsForPost(both, institution)[0].uploadFile, '/avatar.jpg');
  assert.equal(assetsForPost(both, person)[0].uploadFile, '/portrait.jpg');
  assert.equal(planPersonPhotos([img('portrait-john-old.jpg')], assetsForPost(both, institution), {}, [], institution).changes[0].width, 100);
});
test('published images include external extensionless covers and repeated images, excluding page chrome', () => {
  const html = '<img src="https://cdn/profile.jpg"><img src="https://cdn/a.jpg?type=blur" class="se-image-resource"><img class="se-image-resource" src="https://cdn/a.jpg?type=blur"><img src="http://image.yes24.com/goods/111123903/XL" class="se-image-resource">';
  assert.deepEqual(publishedImageSources(html), ['https://cdn/a.jpg', 'https://cdn/a.jpg', 'http://image.yes24.com/goods/111123903/XL']);
});
test('all repeated portraits, local files and strips are selected, covers excluded', () => {
  const result = planPersonPhotos(['portrait-john-green-old.jpg', 'cover.jpg', 'local-kim-old.png', 'portrait-john-green-old.jpg'].map(img), assets);
  assert.deepEqual(result.changes.map(c => [c.index, c.slug]), [[0, 'john-green'], [2, 'kim'], [3, 'john-green']]);
});
test('ambiguous names and generic square images are never guessed', () => {
  const result = planPersonPhotos([img('김-1.jpg'), { ...img('kim-0.jpg'), naturalWidth: 100, naturalHeight: 100 }], assets, { ambiguousNicknames: ['김'] });
  assert.equal(result.changes.length, 0);
  assert.equal(result.unmatched.length, 1);
});
test('reviewed old filename is matched after index shifts', () => {
  assert.equal(planPersonPhotos([img('cover.jpg'), img('reviewed-file-1.jpg')], assets, {}, [{ index: 8, slug: 'kim', oldBasename: 'reviewed-file-' }]).changes[0].index, 1);
});
test('mixed image/text/strip flow is preserved', () => {
  const before = { images: [img('portrait-kim-old.jpg')], flow: [{ kind: 'text', text: 'A' }, { kind: 'imageStrip', sources: [img('portrait-kim-old.jpg').src] }] };
  const after = { images: [img('portrait-kim-new.jpg')], flow: [{ kind: 'text', text: 'A' }, { kind: 'imageStrip', sources: [img('portrait-kim-new.jpg').src] }] };
  assertPersonPhotoFlow(before, after, [{ index: 0 }]);
  assert.throws(() => assertPersonPhotoFlow(before, { ...after, flow: [...after.flow].reverse() }, [{ index: 0 }]));
});
test('identical originals replaced at separate slots keep their individual new URLs', () => {
  const old = img('portrait-kim-old.jpg').src;
  const before = { images: [{ src: old }, { src: old }], flow: [{ kind: 'image', src: old }, { kind: 'image', src: old }] };
  const after = { images: [{ src: 'new1' }, { src: 'new2' }], flow: [{ kind: 'image', src: 'new1' }, { kind: 'image', src: 'new2' }] };
  assertPersonPhotoFlow(before, after, [{ index: 0 }, { index: 1 }]);
});
test('unified revision upload names match only the protagonist of the same person post (including new revision-0 uploads)', () => {
  const people = [{ slug: 'leonardo-dicaprio', nickname: '레오나르도 디카프리오', uploadFile: '/p.jpg' }];
  const post = { kind: 'celeb', logNo: '221838906877', slug: 'leonardo-dicaprio' };
  const names = [
    'revision-221838906877-1-b221eafb9da9-레오나르도_디카프리오.jpg',
    'revision-221838906877-2-a0137576babb-위대한_개츠비_표지.jpg',
    'revision-221838906877-2-c0137576babb-레오나르도_디카프리오_책장.png',
    'revision-999-1-b221eafb9da9-레오나르도_디카프리오.jpg',
  ];
  assert.deepEqual(planPersonPhotos(names.map(img), people, {}, [], post).changes.map(c => c.index), [0]);
  assert.equal(planPersonPhotos(names.map(img), people, {}, [], { ...post, kind: 'curated' }).changes.length, 0);
  assert.equal(planPersonPhotos(names.map(img), people, {}, [], { ...post, slug: 'other' }).changes.length, 0);

  // Newly published unified posts use logNo=0 in revision filenames
  const newNames = [
    'revision-0-1-665a46aed813-김성모.jpg',
    'revision-0-2-ba600c8325bc-김성모_책장.png',
    'revision-0-3-a0137576babb-공포의_외인구단_표지.jpg',
  ];
  const ksm = [{ slug: 'kim-sung-mo', nickname: '김성모', uploadFile: '/portrait-kim-sung-mo-new.jpg' }];
  const ksmPost = { kind: 'celeb', logNo: '224494716845', slug: 'kim-sung-mo' };
  assert.deepEqual(planPersonPhotos(newNames.map(img), ksm, {}, [], ksmPost).changes.map(c => c.index), [0]);
});

test('shelf-card live matching recognizes legacy revision (logNo and 0) and updated shelf-card filenames', () => {
  assert.equal(isShelfCardFilename('revision-224483200718-2-dad8b8379ba7-고우영_책장.png', '224483200718'), true);
  assert.equal(isShelfCardFilename('revision-0-2-ba600c8325bc-김성모_책장.png', '224494716845'), true);
  assert.equal(isShelfCardFilename('shelf-card-224483200718-ae32a6c14c00.png', '224483200718'), true);
  assert.equal(isShelfCardFilename('revision-999999999999-2-dad8b8379ba7-고우영_책장.png', '224483200718'), false);
  assert.equal(isShelfCardFilename('portrait-go-u-yeong-62d34bdf7d35fd8c.jpg', '224483200718'), false);

  const cardAssets = [{ slug: 'go-u-yeong', role: 'shelf-card', nickname: '고우영 책장', uploadFile: '/shelf-card-224483200718-new.png' }];
  const cardTarget = { kind: 'celeb', logNo: '224483200718', slug: 'go-u-yeong', photoRole: 'shelf-card' };
  const imgs = [
    img('portrait-go-u-yeong-62d34bdf7d35fd8c.jpg'),
    { ...img('revision-224483200718-2-dad8b8379ba7-고우영_책장.png'), width: '480' },
    img('cover.jpg'),
  ];
  const planned = planPersonPhotos(imgs, assetsForPost(cardAssets, cardTarget), {}, [], cardTarget);
  assert.deepEqual(planned.changes.map(c => [c.index, c.slug, c.width]), [[1, 'go-u-yeong', 480]]);
  assert.equal(planned.unmatched.length, 0);

  // Repeated shelf-card replacement after previous shelf-card-* upload
  const imgs2 = [img('portrait-go-u-yeong-62d34bdf7d35fd8c.jpg'), { ...img('shelf-card-224483200718-old123456789.png'), width: '480' }];
  const planned2 = planPersonPhotos(imgs2, assetsForPost(cardAssets, cardTarget), {}, [], cardTarget);
  assert.deepEqual(planned2.changes.map(c => c.index), [1]);
});

test('needsShelfCardSync triggers on portrait replacement and on legacy revision shelf-card mismatch (Go U-yeong case)', () => {
  const target = { kind: 'celeb', logNo: '224483200718', slug: 'go-u-yeong' };
  const mismatchedImages = [
    img('portrait-go-u-yeong-62d34bdf7d35fd8c.jpg'),
    img('revision-224483200718-2-dad8b8379ba7-고우영_책장.png'),
  ];
  const syncedImages = [
    img('portrait-go-u-yeong-62d34bdf7d35fd8c.jpg'),
    img('shelf-card-224483200718-new123456789.png'),
  ];
  // 1. Portrait just replaced -> always sync shelf card
  assert.equal(needsShelfCardSync({ target, result: 'saved-and-reopened', images: syncedImages, portraitSha: 'aaa' }).needed, true);
  // 2. Portrait already replaced, but shelf card is still old revision-*_책장.png -> sync shelf card!
  const legacyCheck = needsShelfCardSync({ target, result: 'already-replaced', images: mismatchedImages, portraitSha: 'aaa' });
  assert.equal(legacyCheck.needed, true);
  assert.equal(legacyCheck.reason, 'legacy-revision-card');
  // 3. Both already updated and hash unchanged -> skip
  assert.equal(needsShelfCardSync({ target, result: 'already-replaced', images: syncedImages, portraitSha: 'aaa', savedState: { shelfCardPortraitSha: 'aaa' } }).needed, false);
  // 4. Post without a shelf card -> skip
  assert.equal(needsShelfCardSync({ target, result: 'saved-and-reopened', images: [img('portrait-go-u-yeong-62d34bdf7d35fd8c.jpg')], portraitSha: 'aaa' }).needed, false);
  assert.equal(findShelfCardSlots(mismatchedImages, '224483200718').length, 1);
});
