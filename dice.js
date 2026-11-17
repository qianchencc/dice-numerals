import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Opposing faces sum to seven. +Z is the face nearest the viewer.
export const FACE_NORMALS = [null, [0, 0, 1], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
const PIPS = [[], [[0, 0]], [[-1, 1], [1, -1]], [[-1, 1], [0, 0], [1, -1]],
  [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]]];
const FRONT = new THREE.Vector3(0, 0, 1);
const TILTS = [new THREE.Euler(-.22, .26, -.22), new THREE.Euler(-.26, -.3, .23), new THREE.Euler(.22, -.28, -.18)];

export function faceQuaternion(face, column) {
  const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACE_NORMALS[face]), FRONT);
  return new THREE.Quaternion().setFromEuler(TILTS[column]).multiply(align);
}

export function createDiceScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 2000);
  camera.position.z = 1000;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, .04);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x570b0a, .7));
  const key = new THREE.DirectionalLight(0xfff5e4, 2.5);
  key.position.set(-200, 250, 400);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd5cd, 1.5);
  rim.position.set(250, -120, 100);
  scene.add(rim);

  const bodyGeometry = new RoundedBoxGeometry(2, 2, 2, 5, .18);
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd0001c, metalness: .08, roughness: .1, transmission: .55,
    thickness: 2.4, ior: 1.47, clearcoat: .65, clearcoatRoughness: .08,
    specularColor: new THREE.Color(0xbd263d), specularIntensity: .7,
    attenuationColor: new THREE.Color(0x98000e), attenuationDistance: 1.2,
    envMapIntensity: .6,
  });
  const pipGeometry = new THREE.SphereGeometry(.135, 20, 12);
  const pipMaterial = new THREE.MeshStandardMaterial({ color: 0xfff8e9, roughness: .24, metalness: .06 });
  const dice = Array.from({ length: 3 }, (_, column) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(bodyGeometry, bodyMaterial));
    for (let face = 1; face <= 6; face++) {
      const side = new THREE.Group();
      const normal = new THREE.Vector3(...FACE_NORMALS[face]);
      side.position.copy(normal).multiplyScalar(.997);
      side.quaternion.setFromUnitVectors(FRONT, normal);
      for (const [x, y] of PIPS[face]) {
        const pip = new THREE.Mesh(pipGeometry, pipMaterial);
        pip.position.set(x * .48, y * .48, 0);
        pip.scale.z = .26;
        side.add(pip);
      }
      group.add(side);
    }
    scene.add(group);
    return { group, column, start: new THREE.Quaternion(), target: new THREE.Quaternion(), face: 1 };
  });
  const spinEuler = new THREE.Euler();
  const spinQuaternion = new THREE.Quaternion();
  let width = 1;
  let height = 1;
  let stageWidth = 1;
  let size = 1;

  function place(die, progress = 1) {
    const { column, group } = die;
    const motion = Math.sin(Math.PI * progress);
    const bounce = Math.abs(Math.sin(progress * Math.PI * 3)) * (1 - progress);
    const side = column === 1 ? -1 : 1;
    group.position.set(
      (column - 1) * stageWidth / 3 + stageWidth * [.065, -.005, -.065][column] + Math.sin(progress * Math.PI * 2) * size * side * motion,
      [size * .75, -size * .05, size * .95][column] + bounce * size * 1.7 - motion * size * .4,
      0,
    );
    group.quaternion.slerpQuaternions(die.start, die.target, progress);
    // Whole turns vanish at rest; the target orientation retains the intended front face.
    spinEuler.set((1 - progress) * Math.PI * 4, (1 - progress) * Math.PI * 6 * side, Math.sin(progress * Math.PI) * .7);
    spinQuaternion.setFromEuler(spinEuler);
    group.quaternion.premultiply(spinQuaternion);
  }

  return {
    resize() {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      stageWidth = canvas.parentElement.clientWidth;
      size = Math.min(94, Math.max(34, stageWidth * .08));
      renderer.setSize(width, height, false);
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
      dice.forEach(die => die.group.scale.setScalar(size / 2));
    },
    setFaces(faces) {
      dice.forEach((die, i) => {
        die.face = faces[i];
        die.start.copy(die.group.quaternion);
        die.target.copy(faceQuaternion(faces[i], i));
      });
    },
    draw(progress = [1, 1, 1]) {
      dice.forEach((die, i) => place(die, progress[i]));
      renderer.render(scene, camera);
    },
    dispose() {
      bodyGeometry.dispose();
      bodyMaterial.dispose();
      pipGeometry.dispose();
      pipMaterial.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
