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
    const random = seeded(5); // the same garden every frame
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
    const middle = 190 * unit;
    for (const side of [-1, 1]) {
      for (let x = middle + 80 * unit; x < width / 2 + 70 * unit; x += 165 * unit) {
        for (let y = top + 85 * unit; y < height + 50 * unit; y += 118 * unit) {
          const across = width / 2 + side * (x + (random() - 0.5) * 50 * unit);
          const angle = side * (0.15 + random() * 0.75) + (random() < 0.3 ? 1.5 : 0);
          tuber(context, across, y + (random() - 0.5) * 34 * unit, (46 + random() * 20) * unit, angle, color(KINDS[Math.floor(random() * KINDS.length)]));
        }
      }
    }

    // Leaves along the top, the ones behind first
    for (const [name, size, step, lift] of [['leaf-2', 30, 24, 14], ['leaf', 32, 34, 2]] as const) {
      context.fillStyle = color(name);
      for (let x = -20 * unit; x < width + 30 * unit; x += step * unit) {
        const sway = Math.sin(time * 1.1 + x / (90 * unit)) * 0.09 + Math.sin(time * 0.43 + x / (37 * unit)) * 0.05;
        const lean = (random() - 0.5) * 1.5;
        leaf(context, x + (random() - 0.5) * 12 * unit, ground(x) + 5 * unit - random() * lift * unit, (size + random() * 9) * unit, lean + sway);
      }
    }
  });
}

/** Pointed, with a lobe either side, growing up from its stalk */
function leaf (context: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number): void {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.scale(size / 26, size / 26);
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(-5, -2, -12, -3);
  context.quadraticCurveTo(-9, -9, -6, -11);
  context.quadraticCurveTo(-3, -19, 0, -26);
  context.quadraticCurveTo(3, -19, 6, -11);
  context.quadraticCurveTo(9, -9, 12, -3);
  context.quadraticCurveTo(5, -2, 0, 0);
  context.fill();
  context.restore();
}

function tuber (context: CanvasRenderingContext2D, x: number, y: number, length: number, angle: number, skin: string): void {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.scale(length / 34, length / 34);
  context.strokeStyle = skin;
  context.fillStyle = skin;
  context.lineCap = 'round';
  // Thin roots at both ends
  context.lineWidth = 1.8;
  context.beginPath();
  context.moveTo(30, -1);
  context.bezierCurveTo(37, -1, 38, -6, 46, -5);
  context.moveTo(-31, 2);
  context.bezierCurveTo(-38, 1, -39, 6, -46, 4);
  context.stroke();
  const body = new Path2D('M-33 2C-34-7-25-13-14-13C-5-18 6-18 15-14C25-14 34-8 33 1C33 9 23 11 14 13C5 18-7 17-15 14C-25 14-32 10-33 2');
  context.fill(body);
  context.clip(body);
  // In shade underneath, with a shine on top and creases in its skin
  context.globalAlpha = 0.25;
  context.fillStyle = '#000';
  context.fill(new Path2D('M-40 3C-20 13 14 13 38-3L38 24L-40 24'));
  context.lineWidth = 2.4;
  context.strokeStyle = '#fff';
  context.stroke(new Path2D('M-15-8C-7-12 2-11 9-10'));
  context.globalAlpha = 0.35;
  context.lineWidth = 1.1;
  context.strokeStyle = '#000';
  context.stroke(new Path2D('M-24-5q-2 4 0 8M-9 3q5 2 10 1M12-6q3 3 3 7M24 2q-1 3-4 5M-15 9q3 2 6 2'));
  context.restore();
}
