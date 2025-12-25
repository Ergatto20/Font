/**
 * Generatore di Gradienti Generativi
 * Utilizza Canvas per creare gradienti procedurali con vari algoritmi
 */

class GradientGenerator {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.width = 800;
        this.height = 600;
        this.canvas.width = this.width;
        this.canvas.height = this.height;

        // Parametri
        this.gradientType = 'linear';
        this.colorCount = 4;
        this.complexity = 5;
        this.speed = 50;
        this.animate = true;

        // Stato animazione
        this.animationId = null;
        this.time = 0;
        this.colors = [];
        this.noiseOffset = 0;

        // Inizializza Simplex Noise
        this.permutation = this.generatePermutation();

        this.generateColors();
        this.render();
    }

    // Genera permutazione per noise
    generatePermutation() {
        const p = [];
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [p[i], p[j]] = [p[j], p[i]];
        }
        return [...p, ...p];
    }

    // Simplex-like noise 2D
    noise2D(x, y) {
        const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
        const lerp = (a, b, t) => a + t * (b - a);
        const grad = (hash, x, y) => {
            const h = hash & 3;
            const u = h < 2 ? x : y;
            const v = h < 2 ? y : x;
            return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
        };

        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        x -= Math.floor(x);
        y -= Math.floor(y);

        const u = fade(x);
        const v = fade(y);

        const p = this.permutation;
        const A = p[X] + Y;
        const B = p[X + 1] + Y;

        return lerp(
            lerp(grad(p[A], x, y), grad(p[B], x - 1, y), u),
            lerp(grad(p[A + 1], x, y - 1), grad(p[B + 1], x - 1, y - 1), u),
            v
        );
    }

    // Genera colori casuali armonici
    generateColors() {
        this.colors = [];
        const baseHue = Math.random() * 360;
        const harmony = ['analogous', 'complementary', 'triadic', 'tetradic'][Math.floor(Math.random() * 4)];

        for (let i = 0; i < this.colorCount; i++) {
            let hue;
            switch (harmony) {
                case 'analogous':
                    hue = (baseHue + i * 30) % 360;
                    break;
                case 'complementary':
                    hue = (baseHue + i * 180 / this.colorCount) % 360;
                    break;
                case 'triadic':
                    hue = (baseHue + i * 120) % 360;
                    break;
                case 'tetradic':
                    hue = (baseHue + i * 90) % 360;
                    break;
            }

            const saturation = 60 + Math.random() * 40;
            const lightness = 40 + Math.random() * 30;

            this.colors.push({
                h: hue,
                s: saturation,
                l: lightness,
                // Per animazione
                hSpeed: (Math.random() - 0.5) * 2,
                sSpeed: (Math.random() - 0.5) * 0.5,
                lSpeed: (Math.random() - 0.5) * 0.5
            });
        }
    }

    // Converte HSL in stringa CSS
    hslToString(h, s, l, a = 1) {
        return `hsla(${h}, ${s}%, ${l}%, ${a})`;
    }

    // Gradiente Lineare
    drawLinearGradient() {
        const angle = (this.time * 0.5) % 360;
        const rad = angle * Math.PI / 180;

        const cx = this.width / 2;
        const cy = this.height / 2;
        const length = Math.max(this.width, this.height);

        const x1 = cx - Math.cos(rad) * length;
        const y1 = cy - Math.sin(rad) * length;
        const x2 = cx + Math.cos(rad) * length;
        const y2 = cy + Math.sin(rad) * length;

        const gradient = this.ctx.createLinearGradient(x1, y1, x2, y2);

        this.colors.forEach((color, i) => {
            const stop = i / (this.colors.length - 1);
            gradient.addColorStop(stop, this.hslToString(color.h, color.s, color.l));
        });

        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }

    // Gradiente Radiale
    drawRadialGradient() {
        const cx = this.width / 2 + Math.sin(this.time * 0.02) * 100;
        const cy = this.height / 2 + Math.cos(this.time * 0.015) * 100;
        const radius = Math.max(this.width, this.height) * 0.8;

        const gradient = this.ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);

        this.colors.forEach((color, i) => {
            const stop = i / (this.colors.length - 1);
            gradient.addColorStop(stop, this.hslToString(color.h, color.s, color.l));
        });

        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }

    // Gradiente Conico
    drawConicGradient() {
        const cx = this.width / 2;
        const cy = this.height / 2;
        const startAngle = (this.time * 0.02) % (Math.PI * 2);

        const imageData = this.ctx.createImageData(this.width, this.height);
        const data = imageData.data;

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const dx = x - cx;
                const dy = y - cy;
                let angle = Math.atan2(dy, dx) + startAngle;
                if (angle < 0) angle += Math.PI * 2;

                const t = angle / (Math.PI * 2);
                const colorIndex = t * (this.colors.length - 1);
                const i1 = Math.floor(colorIndex);
                const i2 = Math.min(i1 + 1, this.colors.length - 1);
                const blend = colorIndex - i1;

                const c1 = this.colors[i1];
                const c2 = this.colors[i2];

                const h = c1.h + (c2.h - c1.h) * blend;
                const s = c1.s + (c2.s - c1.s) * blend;
                const l = c1.l + (c2.l - c1.l) * blend;

                const rgb = this.hslToRgb(h, s, l);
                const idx = (y * this.width + x) * 4;
                data[idx] = rgb.r;
                data[idx + 1] = rgb.g;
                data[idx + 2] = rgb.b;
                data[idx + 3] = 255;
            }
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    // Gradiente Mesh (multi-punto)
    drawMeshGradient() {
        const imageData = this.ctx.createImageData(this.width, this.height);
        const data = imageData.data;

        // Punti di controllo animati
        const points = this.colors.map((color, i) => {
            const angle = (i / this.colors.length) * Math.PI * 2 + this.time * 0.01;
            const radius = 150 + Math.sin(this.time * 0.02 + i) * 50;
            return {
                x: this.width / 2 + Math.cos(angle) * radius,
                y: this.height / 2 + Math.sin(angle) * radius,
                color
            };
        });

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                let totalWeight = 0;
                let h = 0, s = 0, l = 0;

                points.forEach(point => {
                    const dx = x - point.x;
                    const dy = y - point.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    const weight = 1 / Math.pow(dist + 1, 2 / this.complexity);

                    h += point.color.h * weight;
                    s += point.color.s * weight;
                    l += point.color.l * weight;
                    totalWeight += weight;
                });

                h /= totalWeight;
                s /= totalWeight;
                l /= totalWeight;

                const rgb = this.hslToRgb(h, s, l);
                const idx = (y * this.width + x) * 4;
                data[idx] = rgb.r;
                data[idx + 1] = rgb.g;
                data[idx + 2] = rgb.b;
                data[idx + 3] = 255;
            }
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    // Gradiente Noise (Perlin-like)
    drawNoiseGradient() {
        const imageData = this.ctx.createImageData(this.width, this.height);
        const data = imageData.data;

        const scale = 0.005 * this.complexity;
        const timeOffset = this.time * 0.01;

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const n1 = this.noise2D(x * scale + timeOffset, y * scale);
                const n2 = this.noise2D(x * scale * 2 + 100, y * scale * 2 + timeOffset);
                const n = (n1 + n2 * 0.5) / 1.5;

                const t = (n + 1) / 2; // Normalizza a 0-1
                const colorIndex = t * (this.colors.length - 1);
                const i1 = Math.floor(colorIndex);
                const i2 = Math.min(i1 + 1, this.colors.length - 1);
                const blend = colorIndex - i1;

                const c1 = this.colors[i1];
                const c2 = this.colors[i2];

                const h = c1.h + (c2.h - c1.h) * blend;
                const s = c1.s + (c2.s - c1.s) * blend;
                const l = c1.l + (c2.l - c1.l) * blend;

                const rgb = this.hslToRgb(h, s, l);
                const idx = (y * this.width + x) * 4;
                data[idx] = rgb.r;
                data[idx + 1] = rgb.g;
                data[idx + 2] = rgb.b;
                data[idx + 3] = 255;
            }
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    // Effetto Plasma
    drawPlasmaGradient() {
        const imageData = this.ctx.createImageData(this.width, this.height);
        const data = imageData.data;

        const t = this.time * 0.05;
        const scale = this.complexity * 0.01;

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                // Formula plasma classica
                let v = Math.sin(x * scale + t);
                v += Math.sin((y * scale + t) / 2);
                v += Math.sin((x * scale + y * scale + t) / 2);

                const cx = x + 0.5 * Math.sin(t / 5) * this.width;
                const cy = y + 0.5 * Math.cos(t / 3) * this.height;
                v += Math.sin(Math.sqrt((cx * scale) ** 2 + (cy * scale) ** 2 + 1) + t);

                v = (v / 4 + 1) / 2; // Normalizza a 0-1

                const colorIndex = v * (this.colors.length - 1);
                const i1 = Math.floor(colorIndex);
                const i2 = Math.min(i1 + 1, this.colors.length - 1);
                const blend = colorIndex - i1;

                const c1 = this.colors[i1];
                const c2 = this.colors[i2];

                const h = c1.h + (c2.h - c1.h) * blend;
                const s = c1.s + (c2.s - c1.s) * blend;
                const l = c1.l + (c2.l - c1.l) * blend;

                const rgb = this.hslToRgb(h, s, l);
                const idx = (y * this.width + x) * 4;
                data[idx] = rgb.r;
                data[idx + 1] = rgb.g;
                data[idx + 2] = rgb.b;
                data[idx + 3] = 255;
            }
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    // Converte HSL in RGB
    hslToRgb(h, s, l) {
        h /= 360;
        s /= 100;
        l /= 100;

        let r, g, b;

        if (s === 0) {
            r = g = b = l;
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1/6) return p + (q - p) * 6 * t;
                if (t < 1/2) return q;
                if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
                return p;
            };

            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;
            r = hue2rgb(p, q, h + 1/3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1/3);
        }

        return {
            r: Math.round(r * 255),
            g: Math.round(g * 255),
            b: Math.round(b * 255)
        };
    }

    // Aggiorna colori per animazione
    updateColors() {
        if (!this.animate) return;

        const speedFactor = this.speed / 100;

        this.colors.forEach(color => {
            color.h = (color.h + color.hSpeed * speedFactor + 360) % 360;
            color.s = Math.max(20, Math.min(100, color.s + color.sSpeed * speedFactor));
            color.l = Math.max(20, Math.min(80, color.l + color.lSpeed * speedFactor));
        });
    }

    // Render principale
    render() {
        this.updateColors();

        switch (this.gradientType) {
            case 'linear':
                this.drawLinearGradient();
                break;
            case 'radial':
                this.drawRadialGradient();
                break;
            case 'conic':
                this.drawConicGradient();
                break;
            case 'mesh':
                this.drawMeshGradient();
                break;
            case 'noise':
                this.drawNoiseGradient();
                break;
            case 'plasma':
                this.drawPlasmaGradient();
                break;
        }

        if (this.animate) {
            this.time += this.speed / 50;
            this.animationId = requestAnimationFrame(() => this.render());
        }
    }

    // Ferma animazione
    stop() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    // Riprendi animazione
    start() {
        if (!this.animationId && this.animate) {
            this.render();
        }
    }

    // Genera nuovo gradiente
    regenerate() {
        this.permutation = this.generatePermutation();
        this.generateColors();
        this.time = 0;
        if (!this.animate) {
            this.render();
        }
    }

    // Scarica come PNG
    download() {
        const link = document.createElement('a');
        link.download = `gradient-${Date.now()}.png`;
        link.href = this.canvas.toDataURL('image/png');
        link.click();
    }
}

// Inizializzazione
document.addEventListener('DOMContentLoaded', () => {
    const generator = new GradientGenerator('gradientCanvas');

    // Controlli
    const gradientType = document.getElementById('gradientType');
    const colorCount = document.getElementById('colorCount');
    const colorCountValue = document.getElementById('colorCountValue');
    const complexity = document.getElementById('complexity');
    const complexityValue = document.getElementById('complexityValue');
    const speed = document.getElementById('speed');
    const speedValue = document.getElementById('speedValue');
    const animateCheckbox = document.getElementById('animate');
    const generateBtn = document.getElementById('generateBtn');
    const downloadBtn = document.getElementById('downloadBtn');

    gradientType.addEventListener('change', (e) => {
        generator.gradientType = e.target.value;
        if (!generator.animate) generator.render();
    });

    colorCount.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        colorCountValue.textContent = value;
        generator.colorCount = value;
        generator.generateColors();
        if (!generator.animate) generator.render();
    });

    complexity.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        complexityValue.textContent = value;
        generator.complexity = value;
        if (!generator.animate) generator.render();
    });

    speed.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        speedValue.textContent = value;
        generator.speed = value;
    });

    animateCheckbox.addEventListener('change', (e) => {
        generator.animate = e.target.checked;
        if (generator.animate) {
            generator.start();
        } else {
            generator.stop();
        }
    });

    generateBtn.addEventListener('click', () => {
        generator.regenerate();
    });

    downloadBtn.addEventListener('click', () => {
        generator.download();
    });
});
