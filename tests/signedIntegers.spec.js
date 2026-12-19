/*!
 * Copyright (c) 2026 Digital Bazaar, Inc.
 */
import {bytesFromInt, intFromBytes} from '../lib/helpers.js';
import {default as chai, expect} from 'chai';
import {decode, encode} from '../lib/index.js';
import {default as chaiBytes} from 'chai-bytes';
chai.use(chaiBytes);

describe('signed integer byte strings', () => {
  const vectors = [
    [Number.MIN_SAFE_INTEGER, 'ffe0000000000001'],
    [-2147483649, 'ffffffff7fffffff'],
    [-2147483648, '80000000'],
    [-32769, 'ffff7fff'],
    [-32768, '8000'],
    [-129, 'ff7f'],
    [-128, '80'],
    [-1, 'ff'],
    [0, '00'],
    [126, '7e'],
    [127, '7f'],
    [128, '0080'],
    [32766, '7ffe'],
    [32767, '7fff'],
    [32768, '00008000'],
    [2147483646, '7ffffffe'],
    [2147483647, '7fffffff'],
    [2147483648, '0000000080000000'],
    [Number.MAX_SAFE_INTEGER, '001fffffffffffff']
  ];

  for(const [intValue, hex] of vectors) {
    it(`should preserve ${intValue}`, () => {
      const bytes = bytesFromInt({intValue});
      expect(bytes).equalBytes(hex);
      expect(intFromBytes({bytes})).to.equal(intValue);
    });
  }

  it('should still decode wider signed encodings', () => {
    for(const [value, data] of [
      [127, [0, 127]],
      [32767, [0, 0, 127, 255]],
      [2147483647, [0, 0, 0, 0, 127, 255, 255, 255]]
    ]) {
      expect(intFromBytes({bytes: Uint8Array.from(data)})).to.equal(value);
    }
  });

  for(const intValue of [
    Number.MIN_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER + 1
  ]) {
    it(`should reject encoding ${intValue}`, () => {
      expect(() => bytesFromInt({intValue})).to.throw()
        .with.property('code', 'ERR_COMPRESSION_VALUE_TOO_LARGE');
    });
    it(`should reject decoding ${intValue}`, () => {
      const bytes = new Uint8Array(8);
      new DataView(bytes.buffer).setBigInt64(0, BigInt(intValue));
      expect(() => intFromBytes({bytes})).to.throw()
        .with.property('code', 'ERR_COMPRESSION_VALUE_TOO_LARGE');
    });
  }

  it('should round-trip typed integers with dictionary values', async () => {
    const typeTable = new Map([['ex:SomeType', new Map([['text', 1]])]]);
    const typeTableLoader = () => typeTable;
    const jsonldDocument = {
      '@context': {foo: {'@id': 'ex:foo', '@type': 'ex:SomeType'}},
      foo: ['text', ...vectors.map(([value]) => value)]
    };
    const cborldBytes = await encode({
      jsonldDocument, registryEntryId: 2, typeTableLoader
    });
    expect(await decode({cborldBytes, typeTableLoader})).to.eql(jsonldDocument);
  });
});
