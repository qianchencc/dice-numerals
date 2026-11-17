import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { initial, sample, reelSequence } from './model.js';
import { FACE_NORMALS, faceQuaternion } from './dice.js';

test('decimal display includes zero and nine without creating invalid die faces', () => {
  assert.deepEqual(initial('display').digits, [4, 0, 4]);
  assert.deepEqual(sample('display', () => 0), { digits: [0, 0, 0], faces: [1, 1, 1] });
  assert.deepEqual(sample('display', limit => limit - 1), { digits: [9, 9, 9], faces: [6, 6, 6] });
});

test('every physical die outcome is reflected in its digit and survives column sequencing', () => {
  for (let face = 1; face <= 6; face++) {
    const next = sample('dice', () => face - 1);
    assert.deepEqual(next.digits, [face, face, face]);
    assert.deepEqual(next.faces, next.digits);
    for (let column = 0; column < 3; column++) {
      const sequence = reelSequence(1, face, 'dice', column, () => face - 1);
      assert.equal(sequence[0], 1);
      assert.equal(sequence.at(-1), face);
      assert.ok(sequence.every(value => value >= 1 && value <= 6));
    }
  }
});

test('all six target faces point towards the viewer, not a hidden side', () => {
  for (let face = 1; face <= 6; face++) {
    for (let column = 0; column < 3; column++) {
      const q = faceQuaternion(face, column);
      const front = new Vector3(...FACE_NORMALS[face]).applyQuaternion(q);
      assert.ok(front.z > .9, `face ${face}, column ${column} must face the viewer`);
      for (let other = 1; other <= 6; other++) {
        if (other === face) continue;
        assert.ok(new Vector3(...FACE_NORMALS[other]).applyQuaternion(q).z < front.z);
      }
    }
  }
});

test('display reels preserve leading zero and exact final digit', () => {
  const sequence = reelSequence(4, 0, 'display', 2, () => 9);
  assert.equal(sequence[0], 4);
  assert.equal(sequence.at(-1), 0);
  assert.ok(sequence.slice(1, -1).every(value => value === 9));
});
