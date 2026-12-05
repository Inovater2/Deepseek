import { FaceTracker } from './face-tracker.js';
import { GlassesRenderer } from './glasses-renderer.js';

const video = document.getElementById('input-video');
const canvas = document.getElementById('output-canvas');
const statusEl = document.getElementById('status');
const btnSnapshot = document.getElementById('btn-snapshot');
const btnOcclusion = document.getElementById('btn-occlusion');

let tracker = null;
let renderer = null;
let lastFaceData = null;

async function init() {
  try {
    statusEl.textContent = 'جارٍ تهيئة MediaPipe…';
    tracker = new FaceTracker(video, onFaceResults);
    await tracker.init();

    statusEl.textContent = 'جارٍ تشغيل الكاميرا…';
    await tracker.startCamera();

    renderer = new GlassesRenderer(canvas, video);
    await renderer.loadOccluder();
    await renderer.loadGlasses('./models/frame.glb');

    tracker.start();
    statusEl.textContent = 'وجّه وجهك نحو الكاميرا';
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'خطأ: ' + (err.message || 'تعذر تشغيل الكاميرا');
  }
}

function onFaceResults(data) {
  lastFaceData = data;
  if (!data.landmarks) return;
  if (renderer && data.matrix) {
    renderer.updateFromMatrix(data.matrix);
    renderer.updatePDScale(data.landmarks);
  }
}

function renderLoop() {
  if (renderer) renderer.render();
  requestAnimationFrame(renderLoop);
}

btnSnapshot.addEventListener('click', () => {
  if (!renderer) return;
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return;

  const snap = document.createElement('canvas');
  snap.width = w;
  snap.height = h;
  const ctx = snap.getContext('2d');
  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(video, -w, 0, w, h);
  ctx.restore();

  const glCanvas = renderer.renderer.domElement;
  ctx.drawImage(glCanvas, 0, 0, glCanvas.width, glCanvas.height, 0, 0, w, h);

  const link = document.createElement('a');
  link.download = `tryon-${Date.now()}.png`;
  link.href = snap.toDataURL('image/png');
  link.click();
});

btnOcclusion.addEventListener('click', () => {
  if (!renderer) return;
  const next = !renderer.occlusionEnabled;
  renderer.setOcclusionEnabled(next);
  btnOcclusion.classList.toggle('active', next);
});

init();
renderLoop();
