// How many of each letter are in the bag. It starts from how often they come up in common words of 3 to 7 letters, which
// scripts/words.mjs works out. Then there are fewer S, as it goes on nearly anything, and more vowels but E.

export type Length = 'full' | 'short';

interface Mix { readonly letters: string, /** how many each player starts with */ readonly hand: number }

const bag = (counts: string): string => counts.split(' ').map((count) => count[0].repeat(Number(count.slice(1)))).join('');

export const mixes: Readonly<Record<Length, Mix>> = {
  full: { // 144
    hand: 21,
    letters: bag('E17 A12 I10 O10 U5 R10 S10 T9 L8 N8 D7 C4 G4 H4 M4 P4 B3 F2 W2 Y3 K2 V2 J1 Q1 X1 Z1')
  },
  short: { // 72. It has no Q, as there's little time to find a place for one.
    hand: 15,
    letters: bag('E8 A6 I5 O5 U3 R5 S5 T4 L4 N4 D3 C2 G2 H2 M2 P2 B2 F1 W1 Y1 K1 V1 J1 X1 Z1')
  }
};
