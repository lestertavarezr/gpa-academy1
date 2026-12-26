import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { random } from './noise';

const cache = new Map<string, CanvasTexture>();

function paint(key: string, size: number, draw: (c: CanvasRenderingContext2D, size: number) => void): CanvasTexture {
  const known = cache.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  // Painted by the CPU: without a GPU, the default took ten seconds in some browsers and froze the page.
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, size, size);
  draw(c, size);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

/** Fine branching vessels over white, to multiply with the tissue colour. */
export function vesselMap(seed: number, trunks: number, width = 5, ink = '150,38,36'): CanvasTexture {
  return paint(`v${seed}-${trunks}-${width}-${ink}`, 1024, (c, size) => {
    const rnd = random(seed);
    c.lineCap = 'round';
    const grow = (x: number, y: number, heading: number, w: number, life: number) => {
      let turn = 0;
      for (let i = 0; i < life && w > 0.45; i++) {
        turn = turn * 0.8 + (rnd() - 0.5) * 0.24;
        heading += turn;
        const [nx, ny] = [x + Math.cos(heading) * 9, y + Math.sin(heading) * 9];
        // Repeated on every side so the pattern tiles.
        for (const dx of [-size, 0, size]) {
          for (const dy of [-size, 0, size]) {
            const reach = 9 + w;
            if (x + dx < -reach || x + dx > size + reach || y + dy < -reach || y + dy > size + reach) continue;
            c.strokeStyle = `rgba(${ink},${Math.min(0.75, 0.22 + w * 0.12)})`;
            c.lineWidth = w;
            c.beginPath();
            c.moveTo(x + dx, y + dy);
            c.lineTo(nx + dx, ny + dy);
            c.stroke();
          }
        }
        [x, y] = [nx, ny];
        w *= 0.988;
        if (rnd() < 0.085) grow(x, y, heading + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), w * 0.62, life * 0.6);
      }
    };
    for (let i = 0; i < trunks; i++) {
      grow(rnd() * size, rnd() * size, rnd() * Math.PI * 2, width * (0.6 + rnd() * 0.6), 70);
    }
  });
}

/** Parallel muscle fibres. */
export function fibreMap(seed: number): CanvasTexture {
  return paint(`f${seed}`, 1024, (c, size) => {
    const rnd = random(seed);
    for (let i = 0; i < 700; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const length = 120 + rnd() * 500;
      const light = rnd() < 0.35;
      c.strokeStyle = light ? `rgba(255,225,205,${0.1 + rnd() * 0.25})` : `rgba(90,18,16,${0.06 + rnd() * 0.16})`;
      c.lineWidth = 1 + rnd() * 5;
      for (const dy of [-size, 0]) {
        c.beginPath();
        c.moveTo(x, y + dy);
        c.quadraticCurveTo(x + (rnd() - 0.5) * 22, y + dy + length / 2, x + (rnd() - 0.5) * 12, y + dy + length);
        c.stroke();
      }
    }
  });
}

/** Fine woven cloth. */
export function clothMap(): CanvasTexture {
  return paint('cloth', 256, (c, size) => {
    const rnd = random(17);
    for (let i = 0; i < size; i += 4) {
      c.fillStyle = `rgba(10,25,50,${0.05 + rnd() * 0.1})`;
      c.fillRect(i, 0, 2, size);
      c.fillStyle = `rgba(10,25,50,${0.05 + rnd() * 0.1})`;
      c.fillRect(0, i, size, 2);
    }
  });
}
