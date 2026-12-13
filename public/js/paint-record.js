/**
 * The stage paints its whole picture again at every step, 71 times a second, and most steps change nothing:
 * a scene stands still while its line is read, and so do a menu waiting for a choice and the start page
 * over the stage. Painting the same picture again makes the browser draw and show the canvas again, which
 * is most of what the port costs while it waits (measured in the desktop app on an M-series Mac: a still
 * scene took a quarter of a processor core, the start page a fifth).
 *
 * So a frame is first written down, not drawn: the painting code is given a context that keeps the list of
 * what it is asked to do. A list that is the last frame's own is dropped, and the canvas is left as it is;
 * any other is carried out on the canvas. What is drawn is therefore what would have been drawn anyway.
 *
 * The list tells two frames apart by what they are asked to draw: the calls, their numbers, the pictures by
 * which picture they are. A picture that is a canvas may have been drawn on since, which the list cannot
 * see, so a frame that draws from one counts as changed, unless the canvas is one that `stable` was told is
 * finished and will not be drawn on again.
 */

// calls that only ask something: answered at once, and not part of the picture
const QUERY = new Set([
  'measureText', 'createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern',
  'createImageData', 'getTransform', 'getLineDash', 'getContextAttributes', 'isContextLost',
]);
// calls that change what later questions are answered with (the font a text is measured in comes back
// with restore): done at once, and written down as well
const STATE = new Set([
  'save', 'restore', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'setLineDash',
]);

const finished = new WeakSet();

/** `canvas` is drawn in full and will not be drawn on again: a frame that draws from it need not count as changed. */
export function stable(canvas) {
  if (canvas) finished.add(canvas);
  return canvas;
}

const mayChange = (src) => !finished.has(src) && (
  (typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement)
  || (typeof OffscreenCanvas !== 'undefined' && src instanceof OffscreenCanvas)
  || (typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement));

export class PaintRecord {
  /** `ctx` is the canvas's own context, which is drawn on only when a frame differs from the last. */
  constructor(ctx) {
    this.real = ctx;
    // The settings a frame makes (font, alpha, the saved states) are made here at once, so that what the
    // painting code reads back or measures is as it would be on the canvas itself. Nothing is drawn on it.
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    this.state = c.getContext('2d');
    this.ops = [];          // this frame: name, number of arguments, arguments; a setting has -1 and its value
    this.last = null;       // the frame the canvas shows
    this.changing = false;  // this frame draws from something that may have changed unseen
    this.painted = 0;       // frames drawn, and frames left as they were
    this.kept = 0;
    const rec = this;
    const state = this.state;
    const calls = new Map();
    this.ctx = new Proxy(state, {
      get(t, k) {
        const v = t[k];
        if (typeof v !== 'function') return v;
        let f = calls.get(k);
        if (!f) {
          if (QUERY.has(k)) f = (...a) => state[k](...a);
          else if (STATE.has(k)) f = (...a) => { rec._note(k, a); return state[k](...a); };
          else f = (...a) => { rec._note(k, a); };
          calls.set(k, f);
        }
        return f;
      },
      set(t, k, v) {
        t[k] = v;
        rec.ops.push(k, -1, v);
        return true;
      },
    });
  }

  _note(k, a) {
    if ((k === 'drawImage' && mayChange(a[0])) || k === 'putImageData') this.changing = true;
    const ops = this.ops;
    ops.push(k, a.length);
    for (let i = 0; i < a.length; i++) ops.push(a[i]);
  }

  /** A new frame: the context to paint it on. */
  begin() {
    this.ops = [];
    this.changing = false;
    return this.ctx;
  }

  /** The frame is whole: drawn on the canvas if it differs from the one there, or if `force`. True when drawn. */
  end(force = false) {
    const ops = this.ops;
    const same = !force && !this.changing && this.last !== null && sameOps(ops, this.last);
    this.last = this.changing ? null : ops;
    if (same) {
      this.kept++;
      return false;
    }
    this.painted++;
    replay(this.real, ops);
    return true;
  }

  /** The canvas no longer shows the last frame (it was cleared, or lost): the next one is drawn whatever it is. */
  forget() { this.last = null; }
}

function sameOps(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function replay(r, o) {
  for (let i = 0; i < o.length;) {
    const k = o[i];
    const n = o[i + 1];
    if (n < 0) {
      r[k] = o[i + 2];
      i += 3;
      continue;
    }
    const at = i + 2;
    switch (n) {
      case 0: r[k](); break;
      case 1: r[k](o[at]); break;
      case 2: r[k](o[at], o[at + 1]); break;
      case 3: r[k](o[at], o[at + 1], o[at + 2]); break;
      case 4: r[k](o[at], o[at + 1], o[at + 2], o[at + 3]); break;
      case 5: r[k](o[at], o[at + 1], o[at + 2], o[at + 3], o[at + 4]); break;
      case 6: r[k](o[at], o[at + 1], o[at + 2], o[at + 3], o[at + 4], o[at + 5]); break;
      default: r[k](...o.slice(at, at + n));
    }
    i = at + n;
  }
}
