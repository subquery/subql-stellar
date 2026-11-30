// Copyright 2020-2025 SubQuery Pte Ltd authors & contributors
// SPDX-License-Identifier: GPL-3.0

import { rpc, xdr } from '@stellar/stellar-sdk';
import { SorobanServer } from './soroban.server';
import { DEFAULT_PAGE_SIZE } from './utils.stellar';

describe('SorobanServer', () => {
  let server: SorobanServer;
  const url = 'https://example.com';
  let spy: jest.SpyInstance;

  beforeEach(() => {
    server = new SorobanServer(url);
    spy = jest.spyOn(rpc.Server.prototype, 'getEvents');
  });

  afterEach(() => {
    spy.mockRestore();
  });

  test('should handle no events', async () => {
    spy.mockResolvedValue({ events: [] });

    const response = await server.getEvents({
      startLedger: 1,
    } as rpc.Server.GetEventsRequest);

    expect(response).toEqual({ events: [] });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('should handle events from different ledgers', async () => {
    // Should be BaseEventResponse type
    spy.mockResolvedValue({
      events: [
        { id: '1', ledger: 1, pagingToken: '1' },
        { id: '2', ledger: 2, pagingToken: '2' },
      ],
      latestLedger: 5,
    });

    const response = await server.getEvents({
      startLedger: 1,
    } as rpc.Server.GetEventsRequest);

    expect(response).toEqual({
      events: [{ id: '1', ledger: 1, pagingToken: '1' }],
      latestLedger: 5,
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('should handle response length less than DEFAULT_PAGE_SIZE', async () => {
    spy.mockResolvedValue({
      events: Array.from({ length: DEFAULT_PAGE_SIZE }, (_, i) => ({
        id: `${i}`,
        ledger: i < DEFAULT_PAGE_SIZE - 1 ? 1 : 2,
      })),
    });

    const response = await server.getEvents({
      startLedger: 1,
      filters: [],
    });

    expect(response.events.length).toBe(DEFAULT_PAGE_SIZE - 1);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('should handle no matching ledger', async () => {
    spy.mockResolvedValue({
      events: [
        { id: '1', ledger: 2, pagingToken: '1' },
        { id: '1', ledger: 3, pagingToken: '2' },
      ],
    });

    const response = await server.getEvents({
      startLedger: 1,
    } as rpc.Server.GetEventsRequest);

    expect(response).toEqual({ events: [] });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('should return cached events for given startLedger', async () => {
    (server as any).eventsCache[1] = {
      events: [{ ledger: 1, pagingToken: '1' }],
    };

    const response = await server.getEvents({
      startLedger: 1,
    } as rpc.Server.GetEventsRequest);

    expect(response).toEqual({ events: [{ ledger: 1, pagingToken: '1' }] });
    expect(spy).toHaveBeenCalledTimes(0);
  });

  test('should handle startLedger events greater than DEFAULT_PAGE_SIZE', async () => {
    spy
      .mockResolvedValueOnce({
        events: Array.from({ length: DEFAULT_PAGE_SIZE }, (_, i) => ({
          id: `${i}`,
          ledger: 1,
        })),
      })
      .mockResolvedValueOnce({
        events: Array.from({ length: DEFAULT_PAGE_SIZE }, (_, i) => ({
          id: `${i + DEFAULT_PAGE_SIZE}`,
          ledger: i < 5 ? 1 : 2,
        })),
      });

    const response = await server.getEvents({
      startLedger: 1,
    } as rpc.Server.GetEventsRequest);

    expect(response.events.length).toBe(DEFAULT_PAGE_SIZE + 5);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  test('should handle last block of otherEvents on next page', async () => {
    spy
      .mockResolvedValueOnce({
        events: [
          ...Array.from({ length: DEFAULT_PAGE_SIZE - 1 }, (_, i) => ({
            id: `${i}`,
            ledger: 1,
            pagingToken: `${i}`,
          })),
          { id: '2-1', ledger: 2, pagingToken: '1' },
        ],
      })
      .mockResolvedValueOnce({
        events: [{ id: '2-2', ledger: 2, pagingToken: '2' }],
      });

    const response = await server.getEvents({
      startLedger: 1,
    } as rpc.Server.GetEventsRequest);

    expect(response).toEqual({
      events: [
        ...Array.from({ length: DEFAULT_PAGE_SIZE - 1 }, (_, i) => ({
          id: `${i}`,
          ledger: 1,
          pagingToken: `${i}`,
        })),
      ],
    });
    expect((server as any).eventsCache[2]).toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it.skip('does pagination correctly', async () => {
    const legerNum = 58627181;
    server = new SorobanServer('https://stellar.api.onfinality.io/public/rpc');
    const spy = jest.spyOn(server as any, 'fetchEventsForSequence');
    const events = await server.getEvents({
      startLedger: legerNum,
      filters: [],
    });

    expect(events).toBeDefined();
    expect(events.events.every((evt) => evt.ledger === legerNum)).toBeTruthy();
    expect(events.events.length).toEqual(160);

    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('SorobanServer protocol 30 events', () => {
  // Event from a third-party contract on testnet (ledger 5995649, `getEvents` raw response).
  // Its value holds a muxed contract address (ScAddressType 5, introduced by protocol 30)
  // that SDK versions before 16.4.0 cannot decode.
  const rawEvent = {
    type: 'contract',
    ledger: 5995649,
    ledgerClosedAt: '2026-11-30T01:24:50Z',
    contractId: 'CBB4AFINYDKR2PJPFRBYMDVB4BRJIUOYXROP7S5IOBSJ4WAGHLM4S2R4',
    id: '0025751116373323776-0000000000',
    operationIndex: 0,
    transactionIndex: 7,
    txHash: '4dd9eae204bf696154d5f7f03b9436618a313c32558db24b491a466c3c4d3275',
    topic: [
      'AAAADwAAAA9zaW1wbGVfZW5mb3JjZWQA',
      'AAAAEgAAAAEdm92z++6G92apu4/wxEJLiHPipJwOaUp09g4/9P4zmw==',
    ],
    value:
      'AAAAEQAAAAEAAAADAAAADwAAABVhdXRoZW50aWNhdGVkX3NpZ25lcnMAAAAAAAAQAAAAAQAAAAEAAAAQAAAAAQAAAAMAAAAPAAAACEV4dGVybmFsAAAAEgAAAAHjeMo9M/Qj85mvcN5DDbmlXxK4zpz37JgfmDqDiJdi3QAAAA0AAAAgkadhe94Qbu1xPQ+AWsdB7pqueOsVI3UTA+pPSMlMKFQAAAAPAAAAB2NvbnRleHQAAAAAEAAAAAEAAAACAAAADwAAAAhDb250cmFjdAAAABEAAAABAAAAAwAAAA8AAAAEYXJncwAAABAAAAABAAAAAwAAABIAAAABHZvds/vuhvdmqbuP8MRCS4hz4qScDmlKdPYOP/T+M5sAAAASAAAABQAAAAAAAAAH43jKPTP0I/OZr3DeQw25pV8SuM6c9+yYH5g6g4iXYt0AAAAKAAAAAAAAAAAAAAAAAJiWgAAAAA8AAAAIY29udHJhY3QAAAASAAAAAdeSi3LCcDzP6vfrn/TvTVBKVai5efybRQ6iyEK00c5hAAAADwAAAAdmbl9uYW1lAAAAAA8AAAAIdHJhbnNmZXIAAAAPAAAAD2NvbnRleHRfcnVsZV9pZAAAAAADAAAAAQ==',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('decodes an event whose value contains a muxed contract address', async () => {
    const latestLedger = 6003939;
    jest
      .spyOn(rpc.Server.prototype as any, '_getEvents')
      .mockResolvedValueOnce({ events: [rawEvent], latestLedger })
      .mockResolvedValueOnce({ events: [], latestLedger });

    const server = new SorobanServer('https://example.com');
    const response = await server.getEvents({
      startLedger: rawEvent.ledger,
    } as rpc.Server.GetEventsRequest);

    expect(response.events).toHaveLength(1);
    const value: xdr.ScVal = response.events[0].value;
    expect(value.toXDR('base64')).toEqual(rawEvent.value);
  });
});
