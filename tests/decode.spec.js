/*!
 * Copyright (c) 2020-2026 Digital Bazaar, Inc.
 */
import {
  default as chai,
  expect
} from 'chai';
import {default as chaiBytes} from 'chai-bytes';
chai.use(chaiBytes);

import {decode, encode} from '../lib/index.js';
import {
  STRING_TABLE,
  TYPE_TABLE
} from '../lib/tables.js';

function _makeTypeTableLoader(entries) {
  const typeTables = new Map(entries);
  return async function({registryEntryId}) {
    return typeTables.get(registryEntryId);
  };
}

describe('cborld decode', () => {
  describe('context dictionary ID 0', () => {
    const url = 'urn:example:context';
    const typeTable = new Map([['context', new Map([[url, 0]])]]);
    const typeTableLoader = _makeTypeTableLoader([[2, typeTable]]);
    const documentLoader = () => ({
      documentUrl: url, document: {'@context': {foo: 'urn:example:foo'}}
    });

    for(const [context, hex] of [
      [url, 'd9cb1d8202a20000186401'],
      [[url], 'd9cb1d8202a2018100186401']
    ]) {
      const form = Array.isArray(context) ? 'a context array' : 'a context URL';
      it(`should round-trip ${form}`, async () => {
        const jsonldDocument = {'@context': context, foo: 1};
        const cborldBytes = await encode({
          jsonldDocument, registryEntryId: 2, typeTableLoader, documentLoader
        });
        expect(cborldBytes).equalBytes(hex);
        expect(await decode({cborldBytes, typeTableLoader, documentLoader}))
          .to.eql(jsonldDocument);
      });
    }

    for(const [description, payload] of [
      ['both context keys', [0xa2, 0x00, 0x00, 0x01, 0x80]],
      ['a scalar under the plural key', [0xa1, 0x01, 0x00]]
    ]) {
      it(`should reject ${description}`, async () => {
        const cborldBytes = Uint8Array.of(
          0xd9, 0xcb, 0x1d, 0x82, 2, ...payload);
        let error;
        try {
          await decode({cborldBytes, typeTableLoader, documentLoader});
        } catch(e) {
          error = e;
        }
        expect(error?.code).to.equal('ERR_INVALID_ENCODED_CONTEXT');
      });
    }
  });

  it('should decode CBOR-LD bytes (no type table loader)',
    async () => {
      const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x01, 0xa0]);
      const jsonldDocument = await decode({cborldBytes});
      expect(jsonldDocument).deep.equal({});
    });

  it('should decode CBOR-LD bytes (no compression)',
    async () => {
      const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x00, 0xa0]);
      const jsonldDocument = await decode({cborldBytes});
      expect(jsonldDocument).deep.equal({});
    });

  it('should decode CBOR-LD bytes (type table loader)',
    async () => {
      const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x01, 0xa0]);
      const jsonldDocument = await decode({
        cborldBytes,
        typeTableLoader: _makeTypeTableLoader([[0x01, new Map()]])
      });
      expect(jsonldDocument).deep.equal({});
    });

  it('should fail to decode with no typeTable or typeTableLoader',
    async () => {
      const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x02, 0xa0]);
      let result;
      let error;
      try {
        result = await decode({
          cborldBytes
        });
      } catch(e) {
        error = e;
      }
      expect(result).to.eql(undefined);
      expect(error?.code).to.eql('ERR_NO_TYPETABLE');
    });

  it('should fail to decode with no typeTableLoader id found',
    async () => {
      const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x02, 0xa0]);
      let result;
      let error;
      try {
        result = await decode({
          cborldBytes,
          typeTableLoader: _makeTypeTableLoader([])
        });
      } catch(e) {
        error = e;
      }
      expect(result).to.eql(undefined);
      expect(error?.code).to.eql('ERR_NO_TYPETABLE');
    });

  it('should fail with typeTable',
    async () => {
      const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x01, 0xa0]);
      let result;
      let error;
      try {
        result = await decode({
          cborldBytes,
          typeTable: new Map()
        });
      } catch(e) {
        error = e;
      }
      expect(result).to.eql(undefined);
      expect(error?.name).to.eql('TypeError');
    });

  it('should decode empty document CBOR-LD bytes', async () => {
    const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x01, 0xa0]);
    const jsonldDocument = await decode({
      cborldBytes,
      typeTableLoader: _makeTypeTableLoader([[0x01, new Map()]])
    });
    expect(jsonldDocument).deep.equal({});
  });

  it('should decode empty JSON-LD document bytes with varint', async () => {
    const cborldBytes = new Uint8Array([0xd9, 0xcb, 0x1d, 0x82, 0x10, 0xa0]);
    const jsonldDocument = await decode({
      cborldBytes,
      typeTableLoader: _makeTypeTableLoader([[0x10, new Map()]])
    });
    expect(jsonldDocument).deep.equal({});
  });

  it('should decode empty JSON-LD document bytes with registry entry >1 byte',
    async () => {
      const cborldBytes = new Uint8Array(
        [0xd9, 0xcb, 0x1d, 0x82, 0x18, 0x64, 0xa0]);
      const jsonldDocument = await decode({
        cborldBytes,
        typeTableLoader: _makeTypeTableLoader([[100, new Map()]])
      });
      expect(jsonldDocument).deep.equal({});
    });

  it('should decode empty JSON-LD document with multiple byte registry entry',
    async () => {
      const cborldBytes = new Uint8Array(
        [0xd9, 0xcb, 0x1d, 0x82, 0x1a, 0x3b, 0x9a, 0xca, 0x00, 0xa0]);
      const jsonldDocument = await decode({
        cborldBytes,
        typeTableLoader: _makeTypeTableLoader([[1000000000, new Map()]])
      });
      expect(jsonldDocument).deep.equal({});
    });

  it('should throw on undefined compressed context', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        foo: {
          '@id': 'ex:foo',
          '@type': 'https://w3id.org/security#multibase'
        }
      }
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array(
      'd9cb1d8202a200198000186583444d010203447a0102034475010203');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    typeTable.set('context', contextTable);

    let result;
    let error;
    try {
      result = await decode({
        cborldBytes,
        documentLoader,
        typeTableLoader: () => typeTable
      });
    } catch(e) {
      error = e;
    }
    expect(result).to.eql(undefined);
    expect(error?.code).to.eql('ERR_UNDEFINED_COMPRESSED_CONTEXT');
  });

  it('should decompress multibase-typed values', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        foo: {
          '@id': 'ex:foo',
          '@type': 'https://w3id.org/security#multibase'
        }
      }
    };
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      foo: ['MAQID', 'zLdp', 'uAQID']
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array(
      'd9cb1d8202a200198000186583444d010203447a0102034475010203');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decompress multibase-typed values using type table',
    async () => {
      const CONTEXT_URL = 'urn:foo';
      const CONTEXT = {
        '@context': {
          foo: {
            '@id': 'ex:foo',
            '@type': 'https://w3id.org/security#multibase'
          }
        }
      };
      const jsonldDocument = {
        '@context': CONTEXT_URL,
        foo: ['MAQID', 'zLdp', 'uAQID']
      };

      const documentLoader = url => {
        if(url === CONTEXT_URL) {
          return {
            contextUrl: null,
            document: CONTEXT,
            documentUrl: url
          };
        }
        throw new Error(`Refused to load URL "${url}".`);
      };

      const cborldBytes = _hexToUint8Array(
        'd9cb1d8202a200198000186583198001198002198003');

      const typeTable = new Map(TYPE_TABLE);

      const contextTable = new Map(STRING_TABLE);
      contextTable.set(CONTEXT_URL, 0x8000);
      typeTable.set('context', contextTable);

      const multibaseTable = new Map();
      multibaseTable.set('MAQID', 0x8001);
      multibaseTable.set('zLdp', 0x8002);
      multibaseTable.set('uAQID', 0x8003);
      typeTable.set(
        'https://w3id.org/security#multibase',
        multibaseTable);

      const decodedDocument = await decode({
        cborldBytes,
        documentLoader,
        typeTableLoader: () => typeTable
      });
      expect(decodedDocument).to.eql(jsonldDocument);
    });
  it(
    'should round trip multibase-typed values using type table if possible',
    async () => {
      const CONTEXT_URL = 'urn:foo';
      const CONTEXT = {
        '@context': {
          foo: {
            '@id': 'ex:foo',
            '@type': 'https://w3id.org/security#multibase'
          }
        }
      };
      const jsonldDocument = {
        '@context': CONTEXT_URL,
        foo: 'MAQID'
      };

      const documentLoader = url => {
        if(url === CONTEXT_URL) {
          return {
            contextUrl: null,
            document: CONTEXT,
            documentUrl: url
          };
        }
        throw new Error(`Refused to load URL "${url}".`);
      };

      const typeTable = new Map(TYPE_TABLE);

      const contextTable = new Map(STRING_TABLE);
      contextTable.set(CONTEXT_URL, 0x8000);
      typeTable.set('context', contextTable);

      const multibaseTable = new Map();
      multibaseTable.set('MAQID', 0x8001);
      typeTable.set(
        'https://w3id.org/security#multibase',
        multibaseTable);

      const cborldBytes = await encode({
        jsonldDocument,
        registryEntryId: 2,
        documentLoader,
        typeTableLoader: () => typeTable
      });

      const decodedDocument = await decode({
        cborldBytes,
        documentLoader,
        typeTableLoader: () => typeTable
      });
      expect(decodedDocument).to.eql(jsonldDocument);
    });

  it('should decompress cryptosuite strings', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        foo: {
          '@id': 'ex:foo',
          '@type': 'https://w3id.org/security#cryptosuiteString'
        }
      }
    };
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      foo: [
        'ecdsa-rdfc-2019',
        'ecdsa-sd-2023',
        'eddsa-rdfc-2022'
      ]
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array('d9cb1d8202a200198000186583010203');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decompress xsd date', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
        foo: {
          '@id': 'ex:foo',
          '@type': 'arbitraryPrefix:date'
        }
      }
    };
    const date = '2021-04-09';
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      foo: date
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array('d9cb1d8202a20019800018661a606f9900');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decompress xsd dateTime', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
        foo: {
          '@id': 'ex:foo',
          '@type': 'arbitraryPrefix:dateTime'
        }
      }
    };
    const date = '2021-04-09T20:38:55Z';
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      foo: date
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array('d9cb1d8202a20019800018661a6070bb5f');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decompress xsd dateTime with type table when possible',
    async () => {
      const CONTEXT_URL = 'urn:foo';
      const CONTEXT = {
        '@context': {
          arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
          foo: {
            '@id': 'ex:foo',
            '@type': 'arbitraryPrefix:dateTime'
          }
        }
      };
      const date = '2021-04-09T20:38:55Z';
      const jsonldDocument = {
        '@context': CONTEXT_URL,
        foo: date
      };

      const documentLoader = url => {
        if(url === CONTEXT_URL) {
          return {
            contextUrl: null,
            document: CONTEXT,
            documentUrl: url
          };
        }
        throw new Error(`Refused to load URL "${url}".`);
      };

      const cborldBytes = _hexToUint8Array('d9cb1d8202a2001980001866428001');

      const typeTable = new Map(TYPE_TABLE);

      const contextTable = new Map(STRING_TABLE);
      contextTable.set(CONTEXT_URL, 0x8000);
      typeTable.set('context', contextTable);

      typeTable.set(
        'http://www.w3.org/2001/XMLSchema#dateTime',
        new Map([['2021-04-09T20:38:55Z', 0x8001]]));

      const decodedDocument = await decode({
        cborldBytes,
        documentLoader,
        typeTableLoader: () => typeTable
      });
      expect(decodedDocument).to.eql(jsonldDocument);
    });

  it('should decode lowercase urn:uuid', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        id: '@id',
        arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
        foo: {
          '@id': 'ex:foo',
          '@type': 'arbitraryPrefix:dateTime'
        }
      }
    };
    const date = '2021-04-09T20:38:55Z';
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      id: 'urn:uuid:75ef3fcc-9ae3-11eb-8e3e-10bf48838a41',
      foo: date
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array(
      'd9cb1d8202a30019800018661a6070bb5f186882035075ef3fcc9ae311eb8e3e' +
      '10bf48838a41');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decode uppercase urn:uuid', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        id: '@id',
        arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
        foo: {
          '@id': 'ex:foo',
          '@type': 'arbitraryPrefix:dateTime'
        }
      }
    };
    const date = '2021-04-09T20:38:55Z';
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      id: 'urn:uuid:75EF3FCC-9AE3-11EB-8E3E-10BF48838A41',
      foo: date
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array(
      'd9cb1d8202a30019800018661a6070bb5f1868820378243735454633464343' +
      '2d394145332d313145422d384533452d313042463438383338413431');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decode https URL', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        id: '@id',
        arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
        foo: {
          '@id': 'ex:foo',
          '@type': 'arbitraryPrefix:dateTime'
        }
      }
    };
    const date = '2021-04-09T20:38:55Z';
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      id: 'https://test.example',
      foo: date
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array(
      'd9cb1d8202a30019800018661a6070bb5f186882026c746573742e6578616d706c65');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decode http URL', async () => {
    const CONTEXT_URL = 'urn:foo';
    const CONTEXT = {
      '@context': {
        id: '@id',
        arbitraryPrefix: 'http://www.w3.org/2001/XMLSchema#',
        foo: {
          '@id': 'ex:foo',
          '@type': 'arbitraryPrefix:dateTime'
        }
      }
    };
    const date = '2021-04-09T20:38:55Z';
    const jsonldDocument = {
      '@context': CONTEXT_URL,
      id: 'http://test.example',
      foo: date
    };

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const cborldBytes = _hexToUint8Array(
      'd9cb1d8202a30019800018661a6070bb5f186882016c746573742e6578616d706c65');

    const typeTable = new Map(TYPE_TABLE);

    const contextTable = new Map(STRING_TABLE);
    contextTable.set(CONTEXT_URL, 0x8000);
    typeTable.set('context', contextTable);

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader,
      typeTableLoader: () => typeTable
    });
    expect(decodedDocument).to.eql(jsonldDocument);
  });

  it('should decode a CIT type token', async () => {
    // note: CIT type tokens are presently only encoded using tag 0x0501
    const cborldBytes = _hexToUint8Array(
      'd90501a40015186c1864186e4c7ad90501a2011987430518411870583b7a' +
      '0000e190818fdd92908425370e0b5dad9ad92dc956b5ec2ab41ce76b8c70' +
      'cb859a7c88ca6ba68b1ff238a70ed674999b6ff5179b0ebb10140b23');

    const CONTEXT_URL = 'https://w3id.org/cit/v1';
    /* eslint-disable @stylistic/max-len */
    const CONTEXT = {
      '@context': {
        '@protected': true,
        type: '@type',
        ConcealedIdTokenCredential: 'https://w3id.org/cit#ConcealedIdTokenCredential',
        concealedIdToken: {
          '@id': 'https://w3id.org/cit#concealedIdToken',
          '@type': '@id'
        },
        ConcealedIdToken: {
          '@id': 'https://w3id.org/cit#ConcealedIdToken',
          '@context': {
            '@protected': true,
            meta: {'@id': 'https://w3id.org/cit#meta', '@type': 'https://w3id.org/security#multibase'},
            payload: {'@id': 'https://w3id.org/cit#payload', '@type': 'https://w3id.org/security#multibase'}
          }
        },
        Ed25519Signature2020: {
          '@id': 'https://w3id.org/security#Ed25519Signature2020',
          '@context': {
            '@protected': true,

            id: '@id',
            type: '@type',

            sec: 'https://w3id.org/security#',
            xsd: 'http://www.w3.org/2001/XMLSchema#',

            challenge: 'sec:challenge',
            created: {'@id': 'http://purl.org/dc/terms/created', '@type': 'xsd:dateTime'},
            domain: 'sec:domain',
            expires: {'@id': 'sec:expiration', '@type': 'xsd:dateTime'},
            nonce: 'sec:nonce',
            proofPurpose: {
              '@id': 'sec:proofPurpose',
              '@type': '@vocab',
              '@context': {
                '@protected': true,

                id: '@id',
                type: '@type',

                sec: 'https://w3id.org/security#',

                assertionMethod: {'@id': 'sec:assertionMethod', '@type': '@id', '@container': '@set'},
                authentication: {'@id': 'sec:authenticationMethod', '@type': '@id', '@container': '@set'}
              }
            },
            proofValue: {
              '@id': 'https://w3id.org/security#proofValue',
              '@type': 'https://w3id.org/security#multibase'
            },
            verificationMethod: {'@id': 'sec:verificationMethod', '@type': '@id'}
          }
        }
      }
    };
    /* eslint-enable @stylistic/max-len */

    const documentLoader = url => {
      if(url === CONTEXT_URL) {
        return {
          contextUrl: null,
          document: CONTEXT,
          documentUrl: url
        };
      }
      throw new Error(`Refused to load URL "${url}".`);
    };

    const jsonldDocument = {
      '@context': 'https://w3id.org/cit/v1',
      type: 'ConcealedIdToken',
      meta: 'zvpJ2L5sbowrJPdA',
      // eslint-disable-next-line @stylistic/max-len
      payload: 'z1177JK4h25dHEAXAVMUMpn2zWcxLCeMLP3oVFQFQ11xHFtE9BhyoU2g47D6Xod1Mu99JR9YJdY184HY'
    };

    const decodedDocument = await decode({
      cborldBytes,
      documentLoader
    });

    expect(decodedDocument).to.eql(jsonldDocument);
  });
});

function _hexToUint8Array(hex) {
  return new Uint8Array(hex.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
}
