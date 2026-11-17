import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { initial, sample, reelSequence } from './model.js';
import { FACE_NORMALS, VIEW_ANGLE, createThrow, faceQuaternion, sampleThrow } from './throw.js';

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

test('every result rests flat on the same plane with the selected face uppermost', () => {
  const up = new Vector3(0, 0, 1);
  for (let face = 1; face <= 6; face++) {
    for (let column = 0; column < 3; column++) {
      const q = faceQuaternion(face, column);
      assert.ok(new Vector3(...FACE_NORMALS[face]).applyQuaternion(q).distanceTo(up) < 1e-10);
      assert.ok(new Vector3(...FACE_NORMALS[7 - face]).applyQuaternion(q).distanceTo(up.clone().negate()) < 1e-10);
      const flight = createThrow(face, column, { width: 1224, height: 699 }, { x: 100, y: 30 }, 80);
      const pose = sampleThrow(flight, 1, { position: new Vector3(), quaternion: new Quaternion() });
      assert.ok(Math.abs(pose.position.z - 40) < 1e-10, 'bottom must touch z=0');
      assert.equal(pose.elevation, 0);
    }
  }
});

test('display reels preserve leading zero and exact final digit', () => {
  const sequence = reelSequence(4, 0, 'display', 2, () => 9);
  assert.equal(sequence[0], 4);
  assert.equal(sequence.at(-1), 0);
  assert.ok(sequence.slice(1, -1).every(value => value === 9));
});

test('entry starts beyond the viewport, including the whole rotating die', () => {
  const viewUp = new Vector3(0, Math.cos(VIEW_ANGLE), Math.sin(VIEW_ANGLE));
  for (const viewport of [{ width: 320, height: 740 }, { width: 390, height: 844 }, { width: 1224, height: 699 }]) {
    const size = Math.min(90, viewport.width * .075);
    const radius = Math.sqrt(3) * size / 2;
    for (let column = 0; column < 3; column++) {
      const flight = createThrow(4, column, viewport, { x: 0, y: 0 }, size);
      const pose = sampleThrow(flight, 0, { position: new Vector3(), quaternion: new Quaternion() });
      const x = pose.position.x;
      const y = pose.position.dot(viewUp);
      assert.ok(x + radius < -viewport.width / 2 || x - radius > viewport.width / 2 || y - radius > viewport.height / 2);
    }
  }
});

test('rounded cube never penetrates its support plane while tumbling or bouncing', () => {
  const geometry = new RoundedBoxGeometry(2, 2, 2, 6, .18);
  const vertices = geometry.getAttribute('position');
  const vertex = new Vector3();
  const pose = { position: new Vector3(), quaternion: new Quaternion() };
  for (let column = 0; column < 3; column++) {
    const flight = createThrow(column + 1, column, { width: 1224, height: 699 }, { x: 0, y: 0 }, 80);
    for (let step = 0; step <= 50; step++) {
      sampleThrow(flight, step / 50, pose);
      for (let i = 0; i < vertices.count; i++) {
        vertex.fromBufferAttribute(vertices, i).multiplyScalar(40).applyQuaternion(pose.quaternion).add(pose.position);
        assert.ok(vertex.z >= -1e-4, `penetration at column ${column}, progress ${step / 50}`);
      }
    }
  }
  geometry.dispose();
});
