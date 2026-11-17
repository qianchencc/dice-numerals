import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACE_NORMALS, VIEW_ANGLE, createThrow, sampleThrow } from './throw.js';
import { createTabletop } from './tabletop.js';

const PIPS = [[], [[0, 0]], [[-1, 1], [1, -1]], [[-1, 1], [0, 0], [1, -1]],
  [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]]];
const UP = new THREE.Vector3(0, 0, 1);

function studioEnvironment(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x371019);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4) });
  // Narrow softboxes leave dark intervals in the reflection instead of milky room walls.
  for (const [x, y, z, w, h, d] of [[-3, 5, 5, 1, 8, 1], [4, 1, 3, .7, 6, 1], [0, -4, 6, 7, .5, 1]]) {
    const box = new THREE.Mesh(geometry, light);
    box.position.set(x, y, z);
    box.scale.set(w, h, d);
    studio.add(box);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(studio, .025);
  pmrem.dispose();
  geometry.dispose();
  light.dispose();
  return map;
}

function contactTexture() {
  const image = document.createElement('canvas');
  image.width = image.height = 128;
  const ctx = image.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(24,0,3,.55)');
  gradient.addColorStop(.45, 'rgba(16,0,2,.3)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(image);
}

export function createDiceScene(canvas, stage) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0a08);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 3000);
  camera.position.set(0, -Math.sin(VIEW_ANGLE) * 1000, Math.cos(VIEW_ANGLE) * 1000);
  camera.up.set(0, Math.cos(VIEW_ANGLE), Math.sin(VIEW_ANGLE));
  camera.lookAt(0, 0, 0);
  const environment = studioEnvironment(renderer);
  scene.environment = environment.texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a0811, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 3);
  key.position.set(-250, 150, 600);
  scene.add(key);
  const tabletop = createTabletop(stage);
  scene.add(tabletop.mesh);

  const bodyGeometry = new RoundedBoxGeometry(2, 2, 2, 6, .18);
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xdb1233, metalness: 0, roughness: .075, transmission: .9,
    thickness: 1.4, ior: 1.49, clearcoat: 1, clearcoatRoughness: .06,
    attenuationColor: new THREE.Color(0xc20a2e), attenuationDistance: 100,
    envMapIntensity: 1.4,
  });
  const pipGeometry = new THREE.SphereGeometry(.13, 20, 12);
  const pipMaterial = new THREE.MeshStandardMaterial({ color: 0xfff8ed, roughness: .3 });
  const shadowMap = contactTexture();
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const dice = Array.from({ length: 3 }, (_, column) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(bodyGeometry, bodyMaterial));
    for (let face = 1; face <= 6; face++) {
      const side = new THREE.Group();
      const normal = new THREE.Vector3(...FACE_NORMALS[face]);
      side.position.copy(normal).multiplyScalar(.999);
      side.quaternion.setFromUnitVectors(UP, normal);
      for (const [x, y] of PIPS[face]) {
        const pip = new THREE.Mesh(pipGeometry, pipMaterial);
        pip.position.set(x * .48, y * .48, 0);
        pip.scale.z = .2;
        side.add(pip);
      }
      group.add(side);
    }
    const shadow = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({
      map: shadowMap, transparent: true, depthWrite: false, toneMapped: false,
    }));
    shadow.position.z = .02;
    scene.add(shadow, group);
    return { group, shadow, column, face: 1, flight: null,
      pose: { position: group.position, quaternion: group.quaternion, elevation: 0 } };
  });
  let width = 1;
  let height = 1;
  let size = 1;

  function updatePaths() {
    const bounds = stage.getBoundingClientRect();
    dice.forEach(die => {
      const i = die.column;
      const landing = {
        x: bounds.left + bounds.width * ((i + .5) / 3 + [.065, -.005, -.065][i]) - width / 2,
        y: height / 2 - (bounds.top + bounds.height / 2) + size * [.75, -.05, .95][i] - Math.sin(VIEW_ANGLE) * size / 2,
      };
      die.flight = createThrow(die.face, i, { width, height }, landing, size);
    });
  }

  return {
    resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      size = Math.min(90, Math.max(32, stage.clientWidth * .075));
      renderer.setSize(width, height, false);
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
      // Transmission ray length is in world units, including each mesh's scale.
      bodyMaterial.attenuationDistance = size * 1.6;
      dice.forEach(die => die.group.scale.setScalar(size / 2));
      tabletop.resize(width, height);
      updatePaths();
    },
    setFaces(faces) {
      dice.forEach((die, i) => { die.face = faces[i]; });
      updatePaths();
    },
    draw(sequences, progress, numeralProgress) {
      tabletop.draw(sequences, numeralProgress);
      dice.forEach((die, i) => {
        sampleThrow(die.flight, progress[i], die.pose);
        const spread = size * 1.55 + die.pose.elevation * .3;
        die.shadow.position.x = die.group.position.x;
        die.shadow.position.y = die.group.position.y;
        die.shadow.scale.set(spread, spread, 1);
        die.shadow.material.opacity = 1 / (1 + die.pose.elevation / size * 3);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      tabletop.dispose();
      bodyGeometry.dispose();
      bodyMaterial.dispose();
      pipGeometry.dispose();
      pipMaterial.dispose();
      shadowMap.dispose();
      shadowGeometry.dispose();
      dice.forEach(die => die.shadow.material.dispose());
      environment.dispose();
      renderer.dispose();
    },
  };
}
