import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicImageUrl, serializePublicStyles } from './_styles.js';

const IMG = 'https://example.com/look.jpg';

function look(overrides = {}) {
  return {
    id: 'look-1',
    name: 'Skin Fade',
    category: 'Signature',
    service_id: null,
    summary: 'Sharp fade',
    image1_url: IMG,
    image2_url: IMG,
    image3_url: IMG,
    position: 1,
    ...overrides,
  };
}

test('public style image URLs only accept http and https', () => {
  assert.equal(isPublicImageUrl('https://example.com/a.jpg'), true);
  assert.equal(isPublicImageUrl('http://example.com/a.jpg'), true);
  assert.equal(isPublicImageUrl('javascript:alert(1)'), false);
  assert.equal(isPublicImageUrl('/relative/path.jpg'), false);
  assert.equal(isPublicImageUrl(''), false);
});

test('serializePublicStyles keeps complete looks and numbers them sequentially', () => {
  const styles = serializePublicStyles(
    [
      look(),
      look({ id: 'bad', name: 'Broken', image2_url: '' }),
      look({ id: 'look-2', name: 'Beard Trim', category: 'Grooming', service_id: 'svc-1' }),
    ],
    [{ id: 'svc-1', name: 'Beard trim', price: 1200, duration: 30, active: true }]
  );

  assert.equal(styles.length, 2);
  assert.equal(styles[0].number, '01');
  assert.equal(styles[1].number, '02');
  assert.equal(styles[1].serviceId, 'svc-1');
  assert.equal(styles[1].servicePrice, 1200);
  assert.equal(styles[1].serviceDuration, 30);
});

test('serializePublicStyles drops links to inactive services but keeps the look', () => {
  const styles = serializePublicStyles(
    [look({ service_id: 'svc-off' })],
    [{ id: 'svc-off', name: 'Retired', price: 500, duration: 20, active: false }]
  );

  assert.equal(styles.length, 1);
  assert.equal(styles[0].serviceId, '');
  assert.equal(styles[0].serviceName, '');
  assert.equal(styles[0].servicePrice, null);
});

test('serializePublicStyles normalizes invalid categories', () => {
  const styles = serializePublicStyles([look({ category: 'Unknown' })], []);
  assert.equal(styles[0].category, 'Signature');
});
