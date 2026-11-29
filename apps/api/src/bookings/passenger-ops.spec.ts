import { boardedCell, keepSameStop, parseTicketQr } from './passenger-ops.service';

describe('boardedCell', () => {
  it('reads the "Đã lên xe" column leniently', () => {
    for (const v of ['x', 'X', ' x ', 'Có', 'co', '1', 'đã', '✓', true, 1]) expect(boardedCell(v)).toBe(true);
    for (const v of ['', '  ', 'không', 'chưa', '0', '-', null, undefined, false, 0]) expect(boardedCell(v)).toBeNull();
    for (const v of ['maybe', '2', 2, 'xx']) expect(boardedCell(v)).toBeUndefined();
  });
});

describe('parseTicketQr', () => {
  const proof = 'A'.repeat(43);
  it('extracts code and proof from the verify URL on the ticket', () => {
    expect(parseTicketQr(`https://api.x.vn/api/v1/tickets/PNAB12CD/verify?proof=${proof}`)).toEqual({ code: 'PNAB12CD', proof });
    expect(parseTicketQr(` https://api.x.vn/api/v1/tickets/PNAB12CD/verify?a=1&proof=${proof}&b=2 `)).toEqual({ code: 'PNAB12CD', proof });
  });
  it('rejects anything else', () => {
    expect(parseTicketQr('PNAB12CD')).toBeNull();
    expect(parseTicketQr(`https://api.x.vn/api/v1/tickets/pnab12cd/verify?proof=${proof}`)).toBeNull();
    expect(parseTicketQr(`https://api.x.vn/api/v1/tickets/PNAB12CD/verify?proof=${proof}X`)).toBeNull();
  });
});

describe('keepSameStop (F84)', () => {
  const old = { name: 'Ngã tư Ga', time: '17:50', day: 0 };
  it('keeps the stored stop and its time when the same free-text name comes back', () => {
    expect(keepSameStop(old, { name: 'Ngã tư Ga', time: '', day: 0 })).toBe(old);
  });
  it('takes the new stop when the name changes, is cleared, or comes with its own time', () => {
    expect(keepSameStop(old, { name: 'Phù Mỹ', time: '', day: 0 })).toEqual({ name: 'Phù Mỹ', time: '', day: 0 });
    expect(keepSameStop(old, null)).toBeNull();
    expect(keepSameStop(old, { name: 'Ngã tư Ga', time: '18:00', day: 0 })).toEqual({ name: 'Ngã tư Ga', time: '18:00', day: 0 });
    expect(keepSameStop(null, { name: 'Ngã tư Ga', time: '', day: 0 })).toEqual({ name: 'Ngã tư Ga', time: '', day: 0 });
  });
});

