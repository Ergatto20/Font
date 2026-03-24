'use strict';

// ─── Constants ───────────────────────────────────────────────────────────────

const PHI  = 1.6180339887;
const FIBS = [1, 1, 2, 3, 5, 8, 13, 21, 34];

// Major scale harmonic ratios
const MUSICAL_RATIOS = [1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2];

// Russell emotion region names (valence × arousal quadrants)
const EMOTION_NAMES = {
  pp: ['Euforia', 'Eccitazione', 'Felicità'],   // + valence, + arousal
  np: ['Rabbia', 'Tensione', 'Ansia'],           // - valence, + arousal
  pn: ['Serenità', 'Calma', 'Appagamento'],      // + valence, - arousal
  nn: ['Tristezza', 'Malinconia', 'Apatia'],     // - valence, - arousal
  mid: ['Neutralità'],
};

// Gestalt principle labels per mode
const GESTALT_LABELS = {
  wave:    'Continuità',
  spiral:  'Prossimità · Continuità',
  scatter: 'Prossimità',
  field:   'Figura · Sfondo',
  orbit:   'Chiusura · Continuità',
};

// ─── Utility ─────────────────────────────────────────────────────────────────

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function hslToRgb(h, s, l) {
  h /= 360; s /= 100; l /= 100;
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1/3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1/3) * 255),
  ];
}

// ─── TypographyTool ───────────────────────────────────────────────────────────

class TypographyTool {
  constructor() {
    // Main display canvas
    this.canvas     = document.getElementById('mainCanvas');
    this.ctx        = this.canvas.getContext('2d');

    // Russell circumplex widget canvas
    this.eCanvas    = document.getElementById('emotionCanvas');
    this.eCtx       = this.eCanvas.getContext('2d');

    // Emotional state (Russell's model)
    this.valence    = 0.65;   // 0 = negative ←→ 1 = positive
    this.arousal    = 0.55;   // 0 = calm     ←→ 1 = excited

    // Rendering mode (Gestalt)
    this.mode       = 'wave';

    // Mathematical rhythm scheme
    this.scheme     = 'linear';

    // Background
    this.bg         = 'dark';

    // Animation
    this.animated   = true;
    this.speed      = 0.5;
    this.time       = 0;

    // Character objects (computed from text)
    this.chars      = [];
    this.words      = [];

    this._dragging  = false;

    this.init();
  }

  // ── Initialisation ──────────────────────────────────────────────────────────

  init() {
    this.resizeCanvas();
    this.parseText();
    this.computeLayout();
    this.drawEmotionMap();
    this.bindEvents();
    this.loop();
  }

  resizeCanvas() {
    const wrap = this.canvas.parentElement;
    const W = wrap.clientWidth;
    const H = Math.min(Math.round(W * 0.65), window.innerHeight - 100);
    this.canvas.width  = W;
    this.canvas.height = H;
  }

  // ── Text parsing ────────────────────────────────────────────────────────────

  parseText() {
    const raw = document.getElementById('textInput').value || 'Tipografia\nSperimentale';
    this.chars = [];
    this.words = [];

    let gi = 0; // global char index
    let wi = 0; // word index

    raw.split('\n').forEach((line, li) => {
      line.split(' ').forEach((word) => {
        if (!word.length) return;
        const wordChars = [];
        [...word].forEach((ch, ci) => {
          const obj = {
            char:        ch,
            wordIndex:   wi,
            charIndex:   ci,
            globalIndex: gi++,
            lineIndex:   li,
            // Rendered position (animated around target)
            x: 0, y: 0,
            targetX: 0, targetY: 0,
            // Visual properties (set by computeLayout)
            size:     32,
            rotation: 0,
            opacity:  1,
            color:    { h: 200, s: 70, l: 60 },
            weight:   400,
            // Per-character animation phase (randomised once)
            phase:       Math.random() * Math.PI * 2,
            orbitAngle:  0,
            orbitRadius: 0,
          };
          this.chars.push(obj);
          wordChars.push(obj);
        });
        this.words.push(wordChars);
        wi++;
      });
    });
  }

  // ── Emotion colour model (Russell's Circumplex) ─────────────────────────────

  emotionHue(v, a) {
    // Bilinear interpolation across Russell's four quadrants:
    //  (+V, +A) → yellow-orange ~55°   (joy, excitement)
    //  (-V, +A) → red           ~0°    (anger, fear)
    //  (+V, -A) → teal-blue     ~190°  (content, calm)
    //  (-V, -A) → blue-purple   ~260°  (sad, depressed)
    const topH    = lerp(0,   55,  v);   // high arousal row
    const bottomH = lerp(260, 190, v);   // low arousal row
    return lerp(bottomH, topH, a);
  }

  emotionSaturation(v, a) {
    // Stronger emotions (far from neutral) → more saturated
    const d = Math.sqrt((v - 0.5) ** 2 + (a - 0.5) ** 2);
    return clamp(30 + d * 110, 20, 100);
  }

  emotionLightness(v, a) {
    // High arousal = slightly brighter; positive valence = a tad lighter
    return clamp(42 + a * 18 + v * 8, 35, 75);
  }

  emotionName(v, a) {
    const dMid = Math.sqrt((v - 0.5) ** 2 + (a - 0.5) ** 2);
    if (dMid < 0.15) {
      return EMOTION_NAMES.mid[0];
    }
    const pool = v >= 0.5
      ? (a >= 0.5 ? EMOTION_NAMES.pp : EMOTION_NAMES.pn)
      : (a >= 0.5 ? EMOTION_NAMES.np : EMOTION_NAMES.nn);
    // Pick one based on distance from centre
    return pool[Math.min(Math.floor(dMid * 4), pool.length - 1)];
  }

  // ── Mathematical size schemes ───────────────────────────────────────────────

  schemeSize(i, baseSize) {
    switch (this.scheme) {
      case 'fibonacci': {
        const f = FIBS[i % FIBS.length] / 8;          // normalise ≈ 0→1
        return baseSize * clamp(0.45 + f * 1.6, 0.3, 2.5);
      }
      case 'golden': {
        const pos = i % 5;
        const factor = Math.pow(PHI, pos - 2);        // PHI^{-2} → PHI^{2}
        return baseSize * clamp(factor * 0.7, 0.3, 2.5);
      }
      case 'musical': {
        const ratio = MUSICAL_RATIOS[i % MUSICAL_RATIOS.length];
        return baseSize * ratio * 0.8;
      }
      default:                                         // linear
        return baseSize;
    }
  }

  // ── Layout computation (mode-dependent) ─────────────────────────────────────

  computeLayout() {
    const W  = this.canvas.width;
    const H  = this.canvas.height;
    const cx = W / 2, cy = H / 2;
    const n  = this.chars.length || 1;

    // Base size: shrink when lots of chars, grow when few
    const baseSize = clamp(W / n * 1.6, 16, 72);

    // Font weight driven by arousal (thin→black)
    const weight = Math.round(lerp(100, 900, this.arousal) / 100) * 100;

    // Emotion-derived base colour
    const bH = this.emotionHue(this.valence, this.arousal);
    const bS = this.emotionSaturation(this.valence, this.arousal);
    const bL = this.emotionLightness(this.valence, this.arousal);

    const dispatch = {
      wave:    () => this.layoutWave(W, H, cx, cy, n, baseSize, weight, bH, bS, bL),
      spiral:  () => this.layoutSpiral(W, H, cx, cy, n, baseSize, weight, bH, bS, bL),
      scatter: () => this.layoutScatter(W, H, cx, cy, n, baseSize, weight, bH, bS, bL),
      field:   () => this.layoutField(W, H, cx, cy, n, baseSize, weight, bH, bS, bL),
      orbit:   () => this.layoutOrbit(W, H, cx, cy, n, baseSize, weight, bH, bS, bL),
    };
    (dispatch[this.mode] || dispatch.wave)();

    // Update UI labels
    document.getElementById('emotionLabel').textContent =
      this.emotionName(this.valence, this.arousal);
    document.getElementById('gestaltInfo').textContent =
      GESTALT_LABELS[this.mode] || '';
  }

  // ── Onda (Wave) — Gestalt: Continuità ───────────────────────────────────────
  layoutWave(W, H, cx, cy, n, baseSize, weight, bH, bS, bL) {
    const spacing = W / (n + 1);

    this.chars.forEach((c, i) => {
      const size = this.schemeSize(i, baseSize);
      c.size    = size;
      c.weight  = weight;
      c.targetX = spacing * (i + 1);
      c.targetY = cy;
      c.x       = c.targetX;
      c.y       = c.targetY;
      // Smooth hue shift across the text
      c.color   = { h: bH + (i / n) * 80 - 40, s: bS, l: bL };
      c.rotation = 0;
    });
  }

  // ── Spirale (Spiral) — Gestalt: Prossimità + Continuità ─────────────────────
  layoutSpiral(W, H, cx, cy, n, baseSize, weight, bH, bS, bL) {
    const maxR = Math.min(cx, cy) * 0.82;
    // Number of full turns grows with arousal (excitement = tighter/more turns)
    const turns = 1.5 + this.arousal * 3.5;

    this.chars.forEach((c, i) => {
      const t     = i / Math.max(n - 1, 1);
      const theta = t * Math.PI * 2 * turns;
      const r     = t * maxR;

      c.targetX   = cx + r * Math.cos(theta);
      c.targetY   = cy + r * Math.sin(theta);
      c.x         = c.targetX;
      c.y         = c.targetY;
      c.size      = this.schemeSize(i, baseSize);
      c.weight    = weight;
      c.rotation  = theta + Math.PI / 2;         // tangent to spiral path
      c.color     = { h: bH + t * 140, s: bS, l: bL };
    });
  }

  // ── Dispersione (Scatter) — Gestalt: Prossimità ──────────────────────────────
  layoutScatter(W, H, cx, cy, n, baseSize, weight, bH, bS, bL) {
    const nW = this.words.length || 1;

    // Place each word group at a strategic centre
    const centres = this.words.map((_, wi) => {
      const t = nW > 1 ? wi / (nW - 1) : 0.5;
      return {
        x: W * 0.15 + t * W * 0.7,
        y: cy + Math.sin(wi * 1.8 + 0.5) * H * 0.28,
      };
    });

    // Scatter radius driven by arousal (calm = tight cluster, excited = spread)
    const scatterR = 18 + this.arousal * 90;

    this.chars.forEach((c, i) => {
      const cen = centres[c.wordIndex] || { x: cx, y: cy };
      const angle = (c.charIndex / Math.max(this.words[c.wordIndex]?.length || 1, 1))
                  * Math.PI * 2;
      const r = scatterR * (0.4 + c.charIndex * 0.25);

      c.targetX   = cen.x + Math.cos(angle) * r;
      c.targetY   = cen.y + Math.sin(angle) * r;
      c.x         = c.targetX;
      c.y         = c.targetY;
      c.size      = this.schemeSize(i, baseSize);
      c.weight    = weight;
      c.color     = { h: bH + c.wordIndex * 40, s: bS, l: bL };
      c.rotation  = 0;
    });
  }

  // ── Campo (Field) — Gestalt: Figura/Sfondo ───────────────────────────────────
  layoutField(W, H, cx, cy, n, baseSize, weight, bH, bS, bL) {
    const cols = Math.max(2, Math.ceil(Math.sqrt(n * (W / H))));
    const rows = Math.ceil(n / cols);
    const cW   = W / cols;
    const cH   = H / rows;

    this.chars.forEach((c, i) => {
      const col   = i % cols;
      const row   = Math.floor(i / cols);

      c.targetX   = cW * (col + 0.5);
      c.targetY   = cH * (row + 0.5);
      c.x         = c.targetX;
      c.y         = c.targetY;
      c.size      = this.schemeSize(i, baseSize);
      c.weight    = weight;

      // Rotation follows a sine-cosine vector field
      const nx    = (col / cols) * Math.PI * 4 + this.valence * Math.PI;
      const ny    = (row  / rows) * Math.PI * 4 + this.arousal * Math.PI;
      c.rotation  = Math.atan2(Math.sin(ny), Math.cos(nx));

      c.color     = {
        h: bH + (col / cols) * 30 + (row / rows) * 30,
        s: bS,
        l: bL,
      };
    });
  }

  // ── Orbita — Gestalt: Chiusura + Continuità ──────────────────────────────────
  layoutOrbit(W, H, cx, cy, n, baseSize, weight, bH, bS, bL) {
    const nW   = this.words.length || 1;
    const maxR = Math.min(cx, cy) * 0.80;

    this.chars.forEach((c, i) => {
      const wLen  = this.words[c.wordIndex]?.length || 1;
      // Each word gets its own orbit ring
      const rFrac = (c.wordIndex + 1) / (nW + 1);
      const r     = rFrac * maxR;
      // Letters distributed evenly around their orbit
      const baseAngle  = (c.wordIndex / nW) * Math.PI * 2;
      const charOffset = (c.charIndex  / wLen) * Math.PI * 2;
      const angle      = baseAngle + charOffset;

      c.targetX     = cx + r * Math.cos(angle);
      c.targetY     = cy + r * Math.sin(angle);
      c.x           = c.targetX;
      c.y           = c.targetY;
      c.size        = this.schemeSize(i, baseSize);
      c.weight      = weight;
      c.orbitAngle  = angle;
      c.orbitRadius = r;
      c.rotation    = angle + Math.PI / 2;   // tangent
      c.color       = { h: bH + (c.wordIndex / nW) * 90, s: bS, l: bL };
    });
  }

  // ── Emotion map (Russell Circumplex widget) ──────────────────────────────────

  drawEmotionMap() {
    const ec  = this.eCanvas;
    const ctx = this.eCtx;
    const W   = ec.width, H = ec.height;

    // Pixel-level gradient representing the emotion colour space
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = x / W;
        const a = 1 - y / H;
        const h = this.emotionHue(v, a);
        const s = this.emotionSaturation(v, a);
        const l = this.emotionLightness(v, a);
        const [r, g, b] = hslToRgb(h, s, l);
        const idx = (y * W + x) * 4;
        img.data[idx]     = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 210;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Axis lines
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H);
    ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2);
    ctx.stroke();

    // Draggable point
    const px = this.valence * W;
    const py = (1 - this.arousal) * H;

    // Crosshair
    ctx.strokeStyle  = 'rgba(255,255,255,0.45)';
    ctx.lineWidth    = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(px, 0); ctx.lineTo(px, H);
    ctx.moveTo(0, py); ctx.lineTo(W, py);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dot
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fillStyle   = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth   = 1.5;
    ctx.stroke();
  }

  // ── Render frame ─────────────────────────────────────────────────────────────

  render() {
    const ctx = this.ctx;
    const W   = this.canvas.width;
    const H   = this.canvas.height;
    const cx  = W / 2, cy = H / 2;
    const t   = this.time * this.speed;

    // Background
    const bgColour = {
      dark:  '#080810',
      light: '#f4f4f0',
      void:  '#111122',
    }[this.bg] || '#080810';
    ctx.fillStyle = bgColour;
    ctx.fillRect(0, 0, W, H);

    // Subtle radial vignette
    const vignette = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, this.bg === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    // ── Draw each character ───────────────────────────────────────────────────
    this.chars.forEach((c) => {
      let dx = c.x, dy = c.y, drot = c.rotation;

      // Mode-specific live animation
      switch (this.mode) {
        case 'wave': {
          const amp  = 20 + this.arousal * 90;
          const freq = 0.4 + this.arousal * 2;
          dy   += Math.sin(t * freq + c.phase) * amp;
          drot  = Math.sin(t * 0.8 + c.phase * 0.6) * (this.arousal * 0.35);
          break;
        }
        case 'spiral': {
          const pulse = Math.sin(t * 0.6 + c.phase) * 8 * this.arousal;
          const ang   = Math.atan2(c.y - cy, c.x - cx);
          dx += Math.cos(ang) * pulse;
          dy += Math.sin(ang) * pulse;
          break;
        }
        case 'scatter': {
          dx   += Math.sin(t * 0.7 + c.phase) * 14 * this.arousal;
          dy   += Math.cos(t * 0.5 + c.phase * 1.4) * 10 * this.arousal;
          drot  = Math.sin(t + c.phase) * this.arousal * 0.45;
          break;
        }
        case 'field': {
          // The rotation from layout animates; letters drift slightly
          drot  = c.rotation + t * 0.25 * this.arousal;
          dx   += Math.sin(t * 0.9 + c.phase) * 6 * this.arousal;
          dy   += Math.cos(t * 0.6 + c.phase) * 6 * this.arousal;
          break;
        }
        case 'orbit': {
          // Full orbital motion around the centre
          const speed = (0.15 + this.arousal * 0.85)
                      * (c.wordIndex % 2 === 0 ? 1 : -1.2); // alternate CW/CCW
          const ang   = c.orbitAngle + t * speed * 0.5;
          dx   = cx + c.orbitRadius * Math.cos(ang);
          dy   = cy + c.orbitRadius * Math.sin(ang);
          drot = ang + Math.PI / 2;
          break;
        }
      }

      // Animated hue shimmer (emotion-intensity-driven)
      const hueShift   = Math.sin(t * 0.4 + c.phase) * 20 * this.arousal;
      const h = c.color.h + hueShift;
      const s = c.color.s;
      const l = c.color.l + Math.sin(t * 0.3 + c.phase) * 5;

      // Size pulse
      const sizePulse  = 1 + Math.sin(t * 1.2 + c.phase * 2) * 0.08 * this.arousal;
      const drawSize   = c.size * sizePulse;

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(drot);
      ctx.globalAlpha = c.opacity;

      // Glow effect scales with arousal
      if (this.arousal > 0.45) {
        ctx.shadowColor = `hsl(${h}, ${s}%, ${l}%)`;
        ctx.shadowBlur  = 4 + this.arousal * 22;
      } else {
        ctx.shadowBlur = 0;
      }

      ctx.font         = `${c.weight} ${drawSize}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle    = `hsl(${h}, ${s}%, ${l}%)`;
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.char, 0, 0);

      ctx.restore();
    });
  }

  // ── Animation loop ────────────────────────────────────────────────────────

  loop() {
    if (this.animated) this.time += 0.016;
    this.render();
    requestAnimationFrame(() => this.loop());
  }

  // ── Event binding ─────────────────────────────────────────────────────────

  bindEvents() {
    // ── Text input
    document.getElementById('textInput').addEventListener('input', () => {
      this.parseText();
      this.computeLayout();
    });

    // ── Russell circumplex drag
    const ec = this.eCanvas;

    const applyEmotion = (clientX, clientY) => {
      const r = ec.getBoundingClientRect();
      this.valence = clamp((clientX - r.left) / r.width, 0, 1);
      this.arousal = clamp(1 - (clientY - r.top) / r.height, 0, 1);
      document.getElementById('valenceValue').textContent = this.valence.toFixed(2);
      document.getElementById('arousalValue').textContent = this.arousal.toFixed(2);
      this.drawEmotionMap();
      this.computeLayout();
    };

    ec.addEventListener('mousedown', (e) => {
      this._dragging = true;
      applyEmotion(e.clientX, e.clientY);
    });
    window.addEventListener('mousemove', (e) => {
      if (this._dragging) applyEmotion(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => { this._dragging = false; });

    ec.addEventListener('touchstart', (e) => {
      e.preventDefault();
      applyEmotion(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    ec.addEventListener('touchmove', (e) => {
      e.preventDefault();
      applyEmotion(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });

    // ── Mode buttons
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.mode = btn.dataset.mode;
        this.computeLayout();
      });
    });

    // ── Scheme buttons
    document.querySelectorAll('.scheme-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.scheme-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.scheme = btn.dataset.scheme;
        this.computeLayout();
      });
    });

    // ── Background buttons
    document.querySelectorAll('.bg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.bg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.bg = btn.dataset.bg;
      });
    });

    // ── Speed slider
    document.getElementById('speedSlider').addEventListener('input', (e) => {
      this.speed = Number(e.target.value) / 100;
      document.getElementById('speedValue').textContent = e.target.value;
    });

    // ── Animation toggle
    document.getElementById('animToggle').addEventListener('change', (e) => {
      this.animated = e.target.checked;
    });

    // ── Download
    document.getElementById('downloadBtn').addEventListener('click', () => {
      const link      = document.createElement('a');
      link.download   = `tipografia-${Date.now()}.png`;
      link.href       = this.canvas.toDataURL('image/png');
      link.click();
    });

    // ── Window resize
    window.addEventListener('resize', () => {
      this.resizeCanvas();
      this.computeLayout();
    });
  }
}

// ── Boot ───────────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  new TypographyTool();
});
