import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

const CANONICAL_FACE_URL = 'https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj';

export class GlassesRenderer {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(63, 1, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({
      canvas, alpha: true, antialias: true, preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;

    this.occluder = null;
    this.glasses = null;
    this.occlusionEnabled = true;
    this.baseScale = 1.0;
    this.pdScaleFactor = 1.0;

    const light = new THREE.DirectionalLight(0xffffff, 2.5);
    light.position.set(0, 1, 2);
    this.scene.add(light);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.8));

    this._onResize();
    window.addEventListener('resize', () => this._onResize());
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async loadOccluder() {
    return new Promise((resolve) => {
      const loader = new OBJLoader();
      loader.load(
        CANONICAL_FACE_URL,
        (obj) => {
          obj.traverse((child) => {
            if (child.isMesh) {
              child.material = new THREE.MeshBasicMaterial({
                colorWrite: false, depthWrite: true, depthTest: true, side: THREE.DoubleSide
              });
            }
          });
          this.occluder = obj;
          this.scene.add(obj);
          resolve(obj);
        },
        undefined,
        (err) => { console.warn('Occluder failed to load', err); resolve(null); }
      );
    });
  }

  async loadGlasses(url) {
    if (this.glasses) { this.scene.remove(this.glasses); this.glasses = null; }
    if (!url) {
      const geo = new THREE.BoxGeometry(0.15, 0.05, 0.02);
      const mat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.2 });
      this.glasses = new THREE.Mesh(geo, mat);
      this.scene.add(this.glasses);
      return this.glasses;
    }
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      this.glasses = gltf.scene;
      this.glasses.scale.setScalar(0.12);
      this.scene.add(this.glasses);
      return this.glasses;
    } catch (e) {
      console.warn('GLB failed, using placeholder', e);
      return this.loadGlasses(null);
    }
  }

  updateFromMatrix(matrixArray) {
    if (!this.glasses || !matrixArray) return;
    const m = new THREE.Matrix4().fromArray(matrixArray);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    m.decompose(pos, quat, scale);

    const offset = new THREE.Vector3(0, -0.02, 0.03);
    offset.applyQuaternion(quat);

    this.glasses.position.copy(pos).add(offset);
    this.glasses.quaternion.copy(quat);
    this.glasses.scale.setScalar(0.12 * this.pdScaleFactor);
  }

  updatePDScale(landmarks) {
    if (!landmarks || landmarks.length < 478) return;
    const leftIris = landmarks[468];
    const rightIris = landmarks[473];
    if (!leftIris || !rightIris) return;
    const dx = leftIris.x - rightIris.x;
    const dy = leftIris.y - rightIris.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const referenceDist = 0.06;
    const rawFactor = referenceDist / Math.max(dist, 0.001);
    this.pdScaleFactor = THREE.MathUtils.clamp(rawFactor, 0.7, 1.5);
  }

  setOcclusionEnabled(enabled) {
    this.occlusionEnabled = enabled;
    if (this.occluder) this.occluder.visible = enabled;
  }

  render() {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }
}
