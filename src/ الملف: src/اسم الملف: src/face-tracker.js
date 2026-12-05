import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { LandmarkSmoother } from './one-euro-filter.js';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export class FaceTracker {
  constructor(videoElement, onResults) {
    this.video = videoElement;
    this.onResults = onResults;
    this.landmarker = null;
    this.stream = null;
    this.running = false;
    this.smoother = null;
    this.lastTimestamp = -1;
  }

  async init() {
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    this.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
      refineLandmarks: true
    });
  }

  async startCamera() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  start() {
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      if (this.video.readyState >= 2) {
        const timestampMs = performance.now();
        const ts = timestampMs <= this.lastTimestamp ? this.lastTimestamp + 1 : timestampMs;
        this.lastTimestamp = ts;

        let result;
        try {
          result = this.landmarker.detectForVideo(this.video, ts);
        } catch (e) {
          console.warn('Face detection error', e);
          this.video.requestVideoFrameCallback(tick);
          return;
        }

        if (result.faceLandmarks?.length > 0) {
          const landmarks = result.faceLandmarks[0];
          const matrix = result.facialTransformationMatrixes?.[0]?.data;

          if (!this.smoother && landmarks.length) {
            this.smoother = new LandmarkSmoother(landmarks.length, 0.8, 0.02);
          }
          const smoothed = this.smoother ? this.smoother.smooth(landmarks, ts) : landmarks;

          this.onResults({ landmarks: smoothed, rawLandmarks: landmarks, matrix, timestampMs: ts });
        } else {
          this.onResults({ landmarks: null, matrix: null });
        }
      }
      this.video.requestVideoFrameCallback(tick);
    };
    this.video.requestVideoFrameCallback(tick);
  }

  stop() {
    this.running = false;
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
  }
}
