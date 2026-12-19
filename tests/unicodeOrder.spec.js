/*!
 * Copyright (c) 2026 Digital Bazaar, Inc.
 */
import {default as chai, expect} from 'chai';
import {decode, encode} from '../lib/index.js';
import {default as chaiBytes} from 'chai-bytes';
import {parse} from '../lib/parser.js';
chai.use(chaiBytes);

describe('Unicode term ordering', () => {
  // U+FF21 precedes U+10400 by code point, but follows it in UTF-16.
  const first = '\uFF21';
  const second = '\u{10400}';
  const url = 'urn:ctx';
  const context = {[second]: 'urn:b', [first]: 'urn:a'};
  const documentLoader = () => ({
    document: {'@context': context}, documentUrl: url
  });
  const doc = {'@context': url, [second]: 2, [first]: 1};
  const options = {registryEntryId: 1, documentLoader};

  it('should assign term IDs 100 and 102 in code point order', async () => {
    const cborldBytes = await encode({...options, jsonldDocument: doc});
    expect(cborldBytes).equalBytes(
      'd9cb1d8201a3006775726e3a637478186401186602');
    expect(await decode({cborldBytes, documentLoader})).to.eql(doc);
  });

  it('should decode earlier 1.0 data with legacyTermOrder', async () => {
    // Fixed bytes from the previous UTF-16 encoder for the same document.
    const cborldBytes = Uint8Array.of(
      0xd9, 0xcb, 0x1d, 0x82, 0x01, 0xa3, 0x00, 0x67, 0x75, 0x72, 0x6e,
      0x3a, 0x63, 0x74, 0x78, 0x18, 0x64, 0x02, 0x18, 0x66, 0x01);
    expect(await decode({
      cborldBytes, documentLoader, legacyTermOrder: true
    })).to.eql(doc);
  });

  it('should compare full code points after a shared prefix', async () => {
    const terms = ['x', 'x😀', 'x😀a', 'x😀' + first, 'x😀' + second, 'x😁'];
    const jsonldDocument = {'@context': {}};
    for(const [i, term] of [...terms.entries()].reverse()) {
      jsonldDocument['@context'][term] = 'urn:term:' + i;
      jsonldDocument[term] = i;
    }
    const cborldBytes = await encode({...options, jsonldDocument});
    const {payload} = parse({cborldBytes});
    terms.forEach((term, i) => expect(payload.get(100 + 2 * i)).to.equal(i));
    expect(await decode({cborldBytes})).to.eql(jsonldDocument);
  });

  // Assign outer IDs in reverse order via separate contexts. Inner term
  // assignment must follow the names of the outer terms, not their IDs.
  const scoped = [
    {[second]: {'@id': 'urn:b', '@context': {b: 'urn:inner:b'}}},
    {[first]: {'@id': 'urn:a', '@context': {a: 'urn:inner:a'}}}
  ];

  it('should visit property-scoped contexts in code point order', async () => {
    const jsonldDocument = {
      '@context': scoped, [second]: {b: 2}, [first]: {a: 1}
    };
    const cborldBytes = await encode({...options, jsonldDocument});
    const {payload} = parse({cborldBytes});
    expect(payload.get(102).get(104)).to.equal(1);
    expect(payload.get(100).get(106)).to.equal(2);
    expect(await decode({cborldBytes})).to.eql(jsonldDocument);
  });

  it('should apply type-scoped contexts in code point order', async () => {
    const jsonldDocument = {
      '@context': scoped, '@type': [second, first], b: 2, a: 1
    };
    const cborldBytes = await encode({...options, jsonldDocument});
    const {payload} = parse({cborldBytes});
    expect(payload.get(104)).to.equal(1);
    expect(payload.get(106)).to.equal(2);
    expect(await decode({cborldBytes})).to.eql(jsonldDocument);
  });

  for(const [format, prefix] of [
    ['legacy-range', 'd90601'], ['legacy-singleton', 'd90501']
  ]) {
    it(`should preserve UTF-16 ordering for ${format}`, async () => {
      const cborldBytes = await encode({
        format, documentLoader, jsonldDocument: doc,
        registryEntryId: format === 'legacy-range' ? 1 : undefined
      });
      expect(cborldBytes).equalBytes(
        prefix + 'a3006775726e3a637478186402186601');
      expect(await decode({cborldBytes, documentLoader})).to.eql(doc);
    });
  }
});
