import { Scene } from '@dbulk/game-shell';
import { seeded } from './random.ts';

const STILL = 2; // seconds in, for reduced motion
const GROUND = 0.49; // of the height, just above Play
const KINDS = ['purple', 'red', 'gold', 'orange'];

/** A garden bed behind the start screen: vines along the top that sway, and what's growing under them */
export function makeGarden (): Scene {
  return new Scene(STILL, (context, width, height, time) => {
    const style = window.getComputedStyle(context.canvas);
    const color = (name: string): string => style.getPropertyValue(`--${name}`);
    const random = seeded(11); // the same garden every frame
    const unit = Math.max(Math.min(width / 1000, height / 800), 0.62); // smaller on phones, but not tiny
    const top = height * GROUND;
    const mound = 150 * unit;
    const ground = (x: number): number => top + Math.cos((x - width / 2) / mound * Math.PI * 2) * 9 * unit;

    // The soil, in layers
    for (const [name, depth] of [['soil-1', 0], ['soil-2', 70 * unit], ['soil-3', 190 * unit]] as const) {
      context.fillStyle = color(name);
      context.beginPath();
      context.moveTo(0, height);
      for (let x = 0; x <= width + 8; x += 8) {
        context.lineTo(x, ground(x + depth) + depth);
      }
      context.lineTo(width, height);
      context.fill();
    }

    // Kūmara at the sides, so there's nothing busy behind the choices
    const middle = 210 * unit;
    const rows = Math.ceil((height - top) / (92 * unit));
    for (let row = 0; row < rows; row++) {
      for (let x = middle + 60 * unit; x < width / 2 + 60 * unit; x += (120 + random() * 50) * unit) {
        for (const side of [-1, 1]) {
          const kind = KINDS[Math.floor(random() * KINDS.length)];
          const y = top + (62 + row * 92 + random() * 34) * unit;
          tuber(context, width / 2 + side * (x + random() * 26 * unit), y, (30 + random() * 16) * unit, side * (0.3 + random() * 0.9), color(`${kind}-skin`), color(kind));
        }
      }
    }

    // Leaves along the top, the ones behind first
    for (const [name, size, step, lift] of [['leaf-2', 25, 27, 13], ['leaf', 29, 33, 3]] as const) {
      context.fillStyle = color(name);
      for (let x = -20 * unit; x < width + 30 * unit; x += step * unit) {
        const sway = Math.sin(time * 1.1 + x / (90 * unit)) * 0.09 + Math.sin(time * 0.43 + x / (37 * unit)) * 0.05;
        const lean = (random() - 0.5) * 1.5;
        leaf(context, x + (random() - 0.5) * 12 * unit, ground(x) + 5 * unit - random() * lift * unit, (size + random() * 9) * unit, lean + sway);
      }
    }
  });
}

/** Heart-shaped, as a kūmara's are, growing up from its stalk */
function leaf (context: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number): void {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.scale(size / 23, size / 23);
  context.beginPath();
  context.moveTo(0, 0);
  context.bezierCurveTo(-7, -3, -13, -9, -12, -16);
  context.bezierCurveTo(-11, -22, -4, -23, 0, -18);
  context.bezierCurveTo(4, -23, 11, -22, 12, -16);
  context.bezierCurveTo(13, -9, 7, -3, 0, 0);
  context.fill();
  context.restore();
}

function tuber (context: CanvasRenderingContext2D, x: number, y: number, length: number, angle: number, skin: string, flesh: string): void {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.scale(length / 30, length / 30);
  // A thin root at one end, and the stub of a stalk at the other
  context.strokeStyle = skin;
  context.lineCap = 'round';
  context.lineWidth = 2.4;
  context.beginPath();
  context.moveTo(24, 3);
  context.quadraticCurveTo(38, 5, 46, -3);
  context.moveTo(-24, -2);
  context.lineTo(-33, -5);
  context.stroke();
  context.fillStyle = skin;
  context.beginPath();
  context.moveTo(-28, -2);
  context.bezierCurveTo(-27, -15, -12, -18, 2, -16);
  context.bezierCurveTo(17, -14, 30, -8, 30, 2);
  context.bezierCurveTo(30, 10, 16, 14, 2, 16);
  context.bezierCurveTo(-14, 18, -29, 12, -28, -2);
  context.fill();
  // Its shine, and the little creases in its skin
  context.strokeStyle = flesh;
  context.globalAlpha = 0.4;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(-15, -9);
  context.quadraticCurveTo(-4, -12, 8, -9);
  context.stroke();
  context.strokeStyle = '#000';
  context.globalAlpha = 0.22;
  context.lineWidth = 1.5;
  context.beginPath();
  for (const [from, at, length] of [[-16, 3, 7], [2, 7, 8], [13, -1, 6], [-3, -2, 5]]) {
    context.moveTo(from, at);
    context.quadraticCurveTo(from + length / 2, at + 1.8, from + length, at);
  }
  context.stroke();
  context.restore();
}
