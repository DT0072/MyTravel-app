/**
 * Generates an optical capsule-pill displacement map (PNG data URL) for SVG
 * `<feDisplacementMap>` Liquid Glass refraction, adapted from MIT-licensed
 * `0kzh/glisse` bezel-lens geometry.
 *
 * - Red channel encodes horizontal refraction (128 = neutral)
 * - Green channel encodes vertical refraction (128 = neutral)
 */
export function createPillDisplacementDataUrl(width = 144, height = 84): string {
  if (typeof document === 'undefined') {
    return '';
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return '';
  }

  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(cx, cy);
  const halfStraight = Math.max(0, cx - radius);
  const bezelWidth = radius * 0.36;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - cx;
      const py = y + 0.5 - cy;

      // Signed distance to capsule pill boundary
      const clampedX = Math.max(-halfStraight, Math.min(halfStraight, px));
      const dx = px - clampedX;
      const dy = py;
      const distFromCore = Math.hypot(dx, dy);
      const distInside = radius - distFromCore;

      let offsetX = 0;
      let offsetY = 0;

      if (distInside > 0) {
        // Gentle central magnification dome so icons/labels stay razor-sharp
        const domeX = -(px / cx) * 0.12;
        const domeY = -(py / cy) * 0.12;

        // Strong curved bezel refraction near the capsule rim (Apple Liquid Glass)
        let bezelX = 0;
        let bezelY = 0;
        if (distInside < bezelWidth && distFromCore > 0.001) {
          const t = 1 - distInside / bezelWidth; // 0 at inner bezel -> 1 at outer rim
          const curve = t * t * (3 - 2 * t); // smoothstep
          const nx = dx / distFromCore;
          const ny = dy / distFromCore;
          // Bend light strongly inward along the curved capsule lip
          bezelX = -nx * curve * 0.96;
          bezelY = -ny * curve * 0.96;
        }

        offsetX = Math.max(-1, Math.min(1, domeX + bezelX));
        offsetY = Math.max(-1, Math.min(1, domeY + bezelY));
      }

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(128 + offsetX * 127);
      data[idx + 1] = Math.round(128 + offsetY * 127);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}
