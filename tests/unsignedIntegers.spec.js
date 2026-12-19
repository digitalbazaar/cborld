/*!
 * Copyright (c) 2026 Digital Bazaar, Inc.
 */
import {bytesFromUint, uintFromBytes} from '../lib/helpers.js';
import {default as chai, expect} from 'chai';
import {decode, encode} from '../lib/index.js';
import {default as chaiBytes} from 'chai-bytes';
chai.use(chaiBytes);

describe('unsigned integer byte strings', () => {
  const vectors = [
    [0, '00'],
    [254, 'fe'],
    [255, 'ff'],
    [256, '0100'],
    [65534, 'fffe'],
    [65535, 'ffff'],
    [65536, '00010000'],
    [4294967294, 'fffffffe'],
    [4294967295, 'ffffffff'],
    [4294967296, '0000000100000000'],
    [Number.MAX_SAFE_INTEGER, '001fffffffffffff']
  ];

  for(const [intValue, hex] of vectors) {
    it(`should preserve ${intValue}`, () => {
      const bytes = bytesFromUint({intValue});
      expect(bytes).equalBytes(hex);
      expect(uintFromBytes({bytes})).to.equal(intValue);
    });
  }

  it('should decode wider unsigned encodings', () => {
    for(const [value, data] of [
      [255, [0, 255]],
      [65535, [0, 0, 255, 255]],
      [4294967295, [0, 0, 0, 0, 255, 255, 255, 255]]
    ]) {
      expect(uintFromBytes({bytes: Uint8Array.from(data)})).to.equal(value);
    }
  });

  it('should reject unsafe unsigned integers', () => {
    const intValue = Number.MAX_SAFE_INTEGER + 1;
    expect(() => bytesFromUint({intValue})).to.throw()
      .with.property('code', 'ERR_COMPRESSION_VALUE_TOO_LARGE');
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigUint64(0, BigInt(intValue));
    expect(() => uintFromBytes({bytes})).to.throw()
      .with.property('code', 'ERR_COMPRESSION_VALUE_TOO_LARGE');
  });

  it('should round-trip dictionary IDs across byte widths', async () => {
    const dictionary = new Map(vectors.map(([id]) => [`entry-${id}`, id]));
    const typeTableLoader = () => new Map([['none', dictionary]]);
    const jsonldDocument = {
      '@context': {foo: 'ex:foo'},
      foo: [...dictionary.keys()]
    };
    const cborldBytes = await encode({
      jsonldDocument, registryEntryId: 2, typeTableLoader
    });
    expect(await decode({cborldBytes, typeTableLoader})).to.eql(jsonldDocument);
  });
});
