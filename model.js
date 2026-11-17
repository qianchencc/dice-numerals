const uint32 = new Uint32Array(1);

// Rejection sampling avoids modulo bias for six outcomes.
export function randomBelow(limit) {
  const ceiling = 0x100000000 - (0x100000000 % limit);
  do { crypto.getRandomValues(uint32); } while (uint32[0] >= ceiling);
  return uint32[0] % limit;
}

export function sample(mode, random = randomBelow) {
  if (mode !== 'display' && mode !== 'dice') throw new RangeError('Unknown mode');
  const digits = Array.from({ length: 3 }, () => random(mode === 'dice' ? 6 : 10) + (mode === 'dice' ? 1 : 0));
  // Display-mode dice never encode a decimal digit: they are explicitly decorative.
  const faces = mode === 'dice' ? [...digits] : Array.from({ length: 3 }, () => random(6) + 1);
  return { digits, faces };
}

export function initial(mode) {
  return mode === 'dice' ? { digits: [1, 2, 3], faces: [1, 2, 3] } : { digits: [4, 0, 4], faces: [4, 1, 4] };
}

export function reelSequence(from, to, mode, column, random = randomBelow) {
  const sequence = [from];
  for (let i = 0; i < 16 + column * 3; i++) sequence.push(random(mode === 'dice' ? 6 : 10) + (mode === 'dice' ? 1 : 0));
  sequence.push(to);
  return sequence;
}
