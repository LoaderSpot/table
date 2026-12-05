const SNOW_MONTHS = new Set([11, 0, 1]);
const PARTICLE_COUNT = 60;
const MAX_DEVICE_PIXEL_RATIO = 2;
const BUFFER_HEIGHT_STEP = 64;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

let stopSnow = null;

function onReady(callback) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', callback, { once: true });
        return;
    }

    callback();
}

function isSnowSeason(date = new Date()) {
    return SNOW_MONTHS.has(date.getMonth());
}

function getReducedMotionQuery() {
    return typeof window.matchMedia === 'function'
        ? window.matchMedia(REDUCED_MOTION_QUERY)
        : null;
}

class SnowParticle {
    constructor(width, height) {
        this.reset(width, Math.random() * height);
    }

    reset(width, y = -10) {
        const depth = Math.random();
        this.x = Math.random() * width;
        this.y = y;
        this.size = 1 + depth * 2;
        this.opacity = 0.2 + depth * 0.5;
        this.vy = 30 + depth * 60;
        this.vx = (Math.random() - 0.5) * this.vy * 0.65;
    }

    update(width, height, seconds) {
        this.x += this.vx * seconds;
        this.y += this.vy * seconds;

        if (this.y - this.size >= height) {
            this.reset(width);
        }

        if (this.x > width) {
            this.x = 0;
        } else if (this.x < 0) {
            this.x = width;
        }
    }

    draw(ctx) {
        ctx.globalAlpha = this.opacity;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function startSnow(backdrop) {
    if (!backdrop) return null;

    const canvas = document.createElement('canvas');
    canvas.className = 'snow-canvas';
    canvas.height = 0;
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    backdrop.appendChild(canvas);

    let bounds = backdrop.getBoundingClientRect();
    let width = bounds.width;
    let height = bounds.height;
    let animationFrameId = 0;
    let previousTime = null;
    const particles = Array.from({ length: PARTICLE_COUNT }, () => new SnowParticle(width, height));

    function resize(rect) {
        const scaleX = rect.width / (width || 1);
        const scaleY = rect.height / (height || 1);
        for (const particle of particles) {
            particle.x *= scaleX;
            if (scaleY > 1) {
                particle.y *= scaleY;
            } else if (scaleY < 1 && particle.y - particle.size >= rect.height) {
                particle.reset(rect.width, Math.random() * rect.height);
            }
        }
        width = rect.width;
        height = rect.height;
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
        const pixelWidth = Math.max(1, Math.round(width * dpr));
        const pixelHeight = Math.ceil(height * dpr);
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        // Grow the buffer in steps as the header expands during scrolling
        if (canvas.height < pixelHeight) {
            canvas.height = Math.ceil(pixelHeight / BUFFER_HEIGHT_STEP) * BUFFER_HEIGHT_STEP;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'white';
    }

    function animate(time) {
        if (bounds) {
            resize(bounds);
            bounds = null;
        }
        const seconds = previousTime === null ? 0 : Math.min(time - previousTime, 50) / 1000;
        previousTime = time;
        ctx.clearRect(0, 0, width, height);

        for (const particle of particles) {
            particle.update(width, height, seconds);
            particle.draw(ctx);
        }

        animationFrameId = window.requestAnimationFrame(animate);
    }

    function measure() {
        bounds = backdrop.getBoundingClientRect();
    }

    const resizeObserver = typeof ResizeObserver === 'function'
        ? new ResizeObserver(([entry]) => { bounds = entry.contentRect; })
        : null;
    if (resizeObserver) resizeObserver.observe(backdrop);
    else window.addEventListener('resize', measure);

    function setVisible(visible) {
        if (visible && !animationFrameId) {
            animationFrameId = window.requestAnimationFrame(animate);
        } else if (!visible && animationFrameId) {
            window.cancelAnimationFrame(animationFrameId);
            animationFrameId = 0;
            previousTime = null;
        }
    }

    const visibilityObserver = typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
        : null;
    if (visibilityObserver) visibilityObserver.observe(backdrop);
    else setVisible(true);

    return () => {
        setVisible(false);
        visibilityObserver?.disconnect();
        resizeObserver?.disconnect();
        window.removeEventListener('resize', measure);
        canvas.remove();
    };
}

export function initSeasonalSnow() {
    const reducedMotionQuery = getReducedMotionQuery();

    function syncSnowState() {
        const shouldRun = isSnowSeason() && !reducedMotionQuery?.matches;

        if (!shouldRun) {
            stopSnow?.();
            stopSnow = null;
            return;
        }

        if (!stopSnow) {
            stopSnow = startSnow(document.getElementById('headerMorphBackdrop'));
        }
    }

    if (typeof reducedMotionQuery?.addEventListener === 'function') {
        reducedMotionQuery.addEventListener('change', syncSnowState);
    }

    syncSnowState();
}

onReady(initSeasonalSnow);
