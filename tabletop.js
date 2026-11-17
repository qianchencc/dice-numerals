import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { VIEW_ANGLE } from './throw.js';

export function createTabletop(stage) {
  const image = document.createElement('canvas');
  const context = image.getContext('2d');
  let texture = new CanvasTexture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = false;
  const geometry = new PlaneGeometry(1, 1);
  const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const mesh = new Mesh(geometry, material);
  let width, height, bounds, font, stretch, ratio;
  const baselines = [];

  return {
    mesh,
    resize(viewportWidth, viewportHeight) {
      width = viewportWidth;
      height = viewportHeight;
      ratio = Math.min(devicePixelRatio, 1.5);
      const nextWidth = Math.round(width * ratio);
      const nextHeight = Math.round(height * ratio);
      if (image.width !== nextWidth || image.height !== nextHeight) {
        // GPU texture storage cannot be resized in place after its first upload.
        texture.dispose();
        image.width = nextWidth;
        image.height = nextHeight;
        texture = new CanvasTexture(image);
        texture.colorSpace = SRGBColorSpace;
        texture.generateMipmaps = false;
        material.map = texture;
      }
      bounds = stage.getBoundingClientRect();
      const style = getComputedStyle(stage.querySelector('.reel-track span'));
      font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      stretch = new DOMMatrix(style.transform).a;
      context.font = font;
      for (let n = 0; n < 10; n++) {
        const m = context.measureText(String(n));
        baselines[n] = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      }
      mesh.scale.set(width, height / Math.cos(VIEW_ANGLE), 1);
    },
    draw(sequences, progress) {
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.fillStyle = '#0b0a08';
      context.fillRect(0, 0, width, height);
      context.font = font;
      context.textAlign = 'center';
      context.textBaseline = 'alphabetic';
      context.fillStyle = '#f0ede7';
      const cellWidth = bounds.width / 3;
      for (let i = 0; i < 3; i++) {
        context.save();
        context.beginPath();
        context.rect(bounds.left + i * cellWidth, bounds.top, cellWidth, bounds.height);
        context.clip();
        const sequence = sequences[i];
        const offset = progress[i] * (sequence.length - 1);
        const first = Math.floor(offset);
        for (let j = first; j <= Math.min(first + 1, sequence.length - 1); j++) {
          const value = sequence[j];
          context.save();
          context.translate(bounds.left + (i + .5) * cellWidth, bounds.top + (j - offset + .5) * bounds.height);
          context.scale(stretch, 1);
          context.fillText(String(value), 0, baselines[value]);
          context.restore();
        }
        context.restore();
      }
      context.strokeStyle = '#827c71';
      context.lineWidth = 1;
      context.setLineDash([12, 13]);
      for (let i = 1; i < 3; i++) {
        const x = bounds.left + cellWidth * i;
        context.beginPath();
        context.moveTo(x, bounds.top);
        context.lineTo(x, bounds.bottom);
        context.stroke();
      }
      texture.needsUpdate = true;
    },
    dispose() { texture.dispose(); material.dispose(); geometry.dispose(); },
  };
}
