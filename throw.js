import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

export const FACE_NORMALS = [null, [0, 0, 1], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
export const VIEW_ANGLE = Math.PI / 7;
const UP = new Vector3(0, 0, 1);
const YAWS = [-.18, .62, -.4];
const rotation = new Matrix4();
const spin = new Quaternion();
const euler = new Euler();

export function faceQuaternion(face, column) {
  const align = new Quaternion().setFromUnitVectors(new Vector3(...FACE_NORMALS[face]), UP);
  return new Quaternion().setFromAxisAngle(UP, YAWS[column]).multiply(align);
}

// Exact support function of a rounded cube: inset box plus the corner sphere.
export function supportHeight(quaternion, size) {
  const m = rotation.makeRotationFromQuaternion(quaternion).elements;
  return size * .5 * (.82 * (Math.abs(m[2]) + Math.abs(m[6]) + Math.abs(m[10])) + .18);
}

export function createThrow(face, column, viewport, landing, size) {
  const margin = size * 2;
  const starts = [
    { x: -viewport.width / 2 - margin, y: viewport.height * .18 },
    { x: -viewport.width * .08, y: viewport.height / 2 + margin },
    { x: viewport.width / 2 + margin, y: -viewport.height * .05 },
  ];
  return { start: starts[column], landing, target: faceQuaternion(face, column), column, size };
}

function elevation(t, size) {
  if (t < .55) {
    const u = t / .55;
    return size * (1.5 * (1 - u) + 5.6 * u * (1 - u));
  }
  const contacts = [.55, .78, .91, 1];
  const heights = [.5, .16, .035];
  for (let i = 0; i < 3; i++) {
    if (t <= contacts[i + 1]) {
      const u = (t - contacts[i]) / (contacts[i + 1] - contacts[i]);
      return size * heights[i] * 4 * u * (1 - u);
    }
  }
  return 0;
}

export function sampleThrow(throwState, progress, out) {
  const t = Math.min(1, Math.max(0, (progress - .08) / .92));
  const { start, landing, target, column, size } = throwState;
  const travel = 1 - Math.pow(1 - t, 3);
  const turns = Math.pow(1 - t, 2);
  const sign = column === 1 ? -1 : 1;
  euler.set(turns * Math.PI * 4, turns * Math.PI * 6 * sign, turns * Math.PI * 2);
  out.quaternion.copy(target).premultiply(spin.setFromEuler(euler));
  out.elevation = elevation(t, size);
  out.position.set(
    start.x + (landing.x - start.x) * travel,
    (start.y + (landing.y - start.y) * travel) / Math.cos(VIEW_ANGLE),
    supportHeight(out.quaternion, size) + out.elevation,
  );
  return out;
}
