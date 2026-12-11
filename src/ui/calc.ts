/**
 * Revenue calculator ("FREE TOOL"): a fixed layer over the light mission scene.
 * - `CalcController` writes the slider outputs, results and track fills on every `input`
 *   event. It runs in every layout (deliberate fix: the original only starts it with the
 *   WebGL stage, so its static fallback never updates the outputs).
 * - `CalcLayer` fades the layer in with `calcIn` and out with `vision`, per frame, and makes
 *   it inert while hidden. Only with the 3D stage; the static layout keeps it in the flow.
 * Spec m9 §4, §5.
 */
import type { ScrollEngine } from '../scroll/engine';
import type { Teardown } from '../util/teardown';
import { FIELD_FORMATS, calculate, rangeFill, type CalcField } from './calc-math';
import { calcInProgress, visionProgress } from './mission';

const FIELD_IDS: Record<CalcField, string> = {
  worth: 'calc-worth',
  leads: 'calc-leads',
  close: 'calc-close',
};

interface Field {
  input: HTMLInputElement;
  output: HTMLElement | null;
  format: (v: number) => string;
}

export class CalcController {
  private fields: Record<CalcField, Field>;
  private annual: HTMLElement | null;
  private monthly: HTMLElement | null;
  private customers: HTMLElement | null;

  /** Returns null when any of the three sliders is missing (the calculator stays inert). */
  static create(root: HTMLElement): CalcController | null {
    const get = (id: string) => {
      const el = root.querySelector<HTMLInputElement>(`#${id}`);
      return el instanceof HTMLInputElement ? el : null;
    };
    const worth = get(FIELD_IDS.worth);
    const leads = get(FIELD_IDS.leads);
    const close = get(FIELD_IDS.close);
    if (!worth || !leads || !close) return null;
    return new CalcController(root, { worth, leads, close });
  }

  private constructor(root: HTMLElement, inputs: Record<CalcField, HTMLInputElement>) {
    const field = (key: CalcField): Field => ({
      input: inputs[key],
      output: root.querySelector<HTMLElement>(`#${FIELD_IDS[key]}-out`),
      format: FIELD_FORMATS[key],
    });
    this.fields = { worth: field('worth'), leads: field('leads'), close: field('close') };
    this.annual = root.querySelector('#calc-annual');
    this.monthly = root.querySelector('#calc-monthly');
    this.customers = root.querySelector('#calc-customers');
    // `input` fires while dragging and once per key press; no debounce, no animation.
    for (const f of Object.values(this.fields)) {
      f.input.addEventListener('input', () => this.render());
    }
    this.render();
  }

  render(): void {
    for (const f of Object.values(this.fields)) {
      const value = Number(f.input.value);
      if (f.output) f.output.textContent = f.format(value);
      f.input.style.setProperty(
        '--fill',
        rangeFill(value, Number(f.input.min), Number(f.input.max)),
      );
    }
    const texts = calculate(
      Number(this.fields.worth.input.value),
      Number(this.fields.leads.input.value),
      Number(this.fields.close.input.value),
    );
    if (this.annual) this.annual.textContent = texts.annual;
    if (this.monthly) this.monthly.textContent = texts.monthly;
    if (this.customers) this.customers.textContent = texts.customers;
  }
}

export interface CalcLayerFrame {
  /** Smoothed entry value (carried to the next frame). */
  g: number;
  opacity: number;
  blur: number;
  visible: boolean;
}

/**
 * One frame of the layer fade: entry ramps ×1.6 (full at calcIn 0.625) with 8·dt smoothing;
 * exit is linear on `vision`, gone at 0.5. Blur reaches 8 px when fully faded.
 */
export function calcLayerFrame(
  g: number,
  calcIn: number,
  vision: number,
  dt: number,
): CalcLayerFrame {
  const target = Math.min(1, Math.max(0, calcIn * 1.6));
  const next = g + (target - g) * Math.min(1, 8 * dt);
  const o = Math.min(next, Math.max(0, 1 - 2 * vision));
  const visible = calcIn > 0.02 && vision < 0.98;
  return { g: next, opacity: visible ? o : 0, blur: (1 - o) * 8, visible };
}

export class CalcLayer {
  private g = 0;

  constructor(private root: HTMLElement) {}

  update(calcIn: number, vision: number, dt: number): void {
    const f = calcLayerFrame(this.g, calcIn, vision, dt);
    this.g = f.g;
    this.root.style.opacity = String(f.opacity);
    // Written even while hidden, as in the original.
    this.root.style.filter = `blur(${f.blur}px)`;
    this.root.dataset.visible = String(f.visible);
    // The open phone menu also makes the page inert; don't undo that while it is open. Faded
    // all the way out (still "visible" until vision 0.98) it is inert too, so focus can't land
    // on controls nobody can see.
    const menuOpen = document.documentElement.classList.contains('menu-open');
    this.root.toggleAttribute('inert', !f.visible || f.opacity < 0.01 || menuOpen);
  }
}

/** Start the calculator maths; works with or without the 3D stage. */
export function initCalcController(): CalcController | null {
  const root = document.querySelector<HTMLElement>('.calc');
  return root ? CalcController.create(root) : null;
}

/**
 * Run the layer fade every animation frame. Added after the mission layer's ticker, so the
 * order mission → calc matches the original's frame. Only called when the stage is up.
 */
export function initCalc(engine: ScrollEngine, scope: Teardown): CalcLayer | null {
  const root = document.querySelector<HTMLElement>('.calc');
  if (!root) return null;
  const layer = new CalcLayer(root);
  let y = window.scrollY;
  scope.subscribe(engine, (frame) => {
    y = frame.y;
  });
  let last = -1;
  scope.tick(() => {
    const now = performance.now();
    const dt = last < 0 ? 0.016 : Math.min(0.05, (now - last) / 1000);
    last = now;
    const vh = window.innerHeight;
    const runways = engine.runways;
    layer.update(calcInProgress(runways, y, vh), visionProgress(runways, y, vh), dt);
  });
  return layer;
}
