// С тем же двором и теми же семенами можно сравнить обе ступени через ?advanced=0.
export const DISTANT = typeof location === 'undefined' || new URLSearchParams(location.search).get('advanced') !== '0';
