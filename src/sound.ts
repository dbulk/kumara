import type { Volume } from '@dbulk/game-shell';

export type SoundName = 'place' | 'back' | 'dig' | 'rival' | 'wrong' | 'replant' | 'won' | 'lost';

interface Note { readonly pitch: number, /** seconds */ readonly at: number, readonly length: number, readonly loud: number, /** what it slides to */ readonly to?: number }
/** Noise through a filter, for a spade in soil and leaves */
interface Rustle { readonly pitch: number, readonly at: number, readonly length: number, readonly loud: number }

const note = (pitch: number, at: number, length: number, loud = 0.16, to?: number): Note => ({ pitch, at, length, loud, to });

const sounds: Readonly<Record<SoundName, { notes: readonly Note[], rustles?: readonly Rustle[] }>> = {
  place: { notes: [note(210, 0, 0.07, 0.2, 130)] },
  back: { notes: [note(150, 0, 0.08, 0.14, 105)] },
  dig: { notes: [note(392, 0.09, 0.16), note(523, 0.18, 0.24)], rustles: [{ pitch: 900, at: 0, length: 0.13, loud: 0.22 }] },
  rival: { notes: [note(294, 0.05, 0.16, 0.12), note(247, 0.15, 0.22, 0.12)], rustles: [{ pitch: 500, at: 0, length: 0.12, loud: 0.16 }] },
  wrong: { notes: [note(185, 0, 0.13, 0.16), note(156, 0.12, 0.2, 0.16)] },
  replant: { notes: [note(262, 0.16, 0.12, 0.1)], rustles: [{ pitch: 1600, at: 0, length: 0.1, loud: 0.13 }, { pitch: 1100, at: 0.09, length: 0.13, loud: 0.13 }] },
  won: { notes: [523, 659, 784, 1047].map((pitch, i) => note(pitch, i * 0.12, i === 3 ? 0.6 : 0.2, 0.17)) },
  lost: { notes: [392, 330, 262].map((pitch, i) => note(pitch, i * 0.17, i === 2 ? 0.5 : 0.22, 0.14)) }
};

/** Soft, short sounds, made as they're played */
export class Sound {
  private readonly volume: Volume;
  private context: AudioContext | undefined;
  private noise: AudioBuffer | undefined;

  constructor (volume: Volume) {
    this.volume = volume;
  }

  /** Browsers only allow sound after a click or key press, so call this from one */
  unlock (): void {
    this.context ??= new AudioContext();
    this.context.resume().catch(() => { }); // closed while the browser was still holding sound back
  }

  /** Lets go of the browser's audio when the game leaves the page. The next unlock() starts it again. */
  close (): void {
    void this.context?.close();
    this.context = undefined;
    this.noise = undefined;
  }

  play (name: SoundName): void {
    const volume = this.volume.of('effects');
    const { context } = this;
    if (volume === 0 || context === undefined) {
      return;
    }
    const { notes, rustles = [] } = sounds[name];
    const now = context.currentTime;
    /** Rises at once and dies away, so there's no click */
    const fade = ({ at, length, loud }: Note | Rustle): GainNode => {
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0, now + at);
      gain.gain.linearRampToValueAtTime(loud * volume, now + at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
      gain.connect(context.destination);
      return gain;
    };
    for (const played of notes) {
      const { pitch, at, length, to = pitch } = played;
      const oscillator = new OscillatorNode(context, { type: 'triangle', frequency: pitch });
      oscillator.frequency.setValueAtTime(pitch, now + at);
      oscillator.frequency.exponentialRampToValueAtTime(to, now + at + length);
      oscillator.connect(fade(played));
      oscillator.start(now + at);
      oscillator.stop(now + at + length);
    }
    for (const rustle of rustles) {
      const source = new AudioBufferSourceNode(context, { buffer: this.noise ??= makeNoise(context) });
      source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: rustle.pitch, Q: 0.8 })).connect(fade(rustle));
      source.start(now + rustle.at);
      source.stop(now + rustle.at + rustle.length);
    }
  }
}

function makeNoise (context: AudioContext): AudioBuffer {
  const length = Math.ceil(context.sampleRate * 0.3);
  const buffer = new AudioBuffer({ length, sampleRate: context.sampleRate });
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
}
