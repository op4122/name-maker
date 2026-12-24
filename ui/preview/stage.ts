import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PRINT } from '../../config/print.ts';
import type { MeshData } from '../../core/build.ts';
import type { Preview } from '../../worker/protocol.ts';

const SAFFRON = 0xf2a900;
const ERROR = 0xd12f3f;
const BED = 0x55607a;

export type View = 'angle' | 'top' | 'standing';
/** From the model towards the camera. */
const TOWARDS: Record<View, [number, number, number]> = { angle: [0, -0.62, 0.86], top: [0, -0.0001, 1], standing: [0.16, -1, 0.24] };

export interface DimensionLabel {
  /** Millimetres. */
  length: number;
  x: number;
  y: number;
  /** Which side of the point the label sits on, so it never covers the model. */
  side: 'below' | 'above';
}

function geometry(mesh: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  // Curved sides look smooth while the edges of the letters stay crisp.
  const creased = toCreasedNormals(g, 0.5);
  g.dispose();
  return creased;
}

/** The print bed with the model on it. Draws only when something changed. */
export class Stage {
  private readonly host: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 1, 6000);
  private readonly controls: OrbitControls;
  private readonly sky = new THREE.HemisphereLight(0xffffff, 0x9aa3bd, 1.7);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.2);
  /** Holds everything measured in the model's own directions. Turned up when it stands. */
  private readonly world = new THREE.Group();
  private readonly model = new THREE.Group();
  private readonly spots = new THREE.Group();
  private readonly dimensions = new THREE.Group();
  private readonly bed = new THREE.Group();
  private readonly resizer: ResizeObserver;
  private box = new THREE.Box3();
  private anchors: { length: number; at: THREE.Vector3; side: DimensionLabel['side'] }[] = [];
  private frame = 0;
  private moved = false;
  private from: View = 'angle';
  private preview: Preview | null = null;
  private readonly shelf = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 3), new THREE.MeshStandardMaterial({ color: BED, roughness: 0.95 }));

  /** Called after each frame, when the camera or the model may have changed. */
  onLabels: (labels: DimensionLabel[]) => void = () => {};

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    // Phones drop the picture of a page that was in the background. It is drawn again on return.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.draw());
    host.append(this.renderer.domElement);

    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.maxPolarAngle = Math.PI * 0.95;
    this.controls.addEventListener('change', () => this.draw());
    this.controls.addEventListener('start', () => (this.moved = true));

    this.scene.add(this.sky);
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -220, right: 220, top: 220, bottom: -220, near: 10, far: 900 });
    sun.shadow.bias = -0.0008;
    this.shelf.receiveShadow = true;
    this.shelf.visible = false;
    this.world.add(this.model, this.spots);
    this.scene.add(sun, this.bed, this.shelf, this.world, this.dimensions);
    this.buildBed();
    this.settle();

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.resize();
    this.fit();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  show(preview: Preview): void {
    // A product that stands is shown standing, until another view is chosen.
    const stands = preview.floor !== null;
    if (stands !== (this.preview?.floor != null)) {
      this.from = stands ? 'standing' : 'angle';
      this.moved = false;
    }
    this.preview = preview;
    this.clear(this.model);
    for (const part of preview.parts) {
      const mesh = new THREE.Mesh(geometry(part.mesh), new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.62 }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.model.add(mesh);
    }
    this.clear(this.spots);
    preview.spots.forEach((spot, i) => {
      if (!spot) return;
      const color = preview.warnings[i]!.level === 'error' ? ERROR : SAFFRON;
      const mesh = new THREE.Mesh(geometry(spot), new THREE.MeshBasicMaterial({ color }));
      mesh.userData.warning = i;
      this.spots.add(mesh);
    });
    this.settle();
    if (!this.moved) this.fit();
    this.draw();
  }

  /** Shows only one warning's spots, or all of them. */
  highlight(index: number | null): void {
    for (const s of this.spots.children) s.visible = index === null || s.userData.warning === index;
    this.draw();
  }

  /** Lays the model on the bed, or stands it up on its lower edge. */
  private settle(): void {
    const floor = this.from === 'standing' ? this.preview?.floor : null;
    const stands = floor !== null && floor !== undefined;
    this.world.rotation.x = stands ? Math.PI / 2 : 0;
    this.world.position.z = stands ? -floor : 0;
    this.world.updateMatrixWorld(true);
    this.box = new THREE.Box3().setFromObject(this.model);
    this.bed.visible = !stands;
    this.shelf.visible = stands;
    // The light falls on the face of the letters, wherever that points.
    this.sun.position.set(-160, stands ? -320 : -120, stands ? 190 : 320);
    this.sky.position.set(0, stands ? -1 : 1, stands ? 0.5 : 0);
    if (stands) {
      const size = this.box.getSize(new THREE.Vector3());
      this.shelf.scale.set(size.x + 90, size.y + 60, 1);
      this.box.getCenter(this.shelf.position);
      this.shelf.position.z = -1.55;
    }
    this.buildDimensions(stands);
  }

  /** Frames the model lying on the bed, from an angle or from above, or standing up. */
  fit(from: View = this.from): void {
    if (from !== this.from) {
      this.from = from;
      this.settle();
    }
    const box = this.box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-60, -40, 0), new THREE.Vector3(60, 40, 5)) : this.box;
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // Room for the measurements beside the model.
    const [tall, deep] = from === 'standing' ? [size.z, size.y] : [size.y, size.z];
    const reach = Math.max((tall + 34) / 2 / half, (size.x + 44) / 2 / half / this.camera.aspect) * 1.08 + deep;
    // The measurement in front of a standing model needs room below it.
    if (from === 'standing') centre.z -= 0.12 * size.z;
    const direction = new THREE.Vector3(...TOWARDS[from]).normalize();
    this.controls.target.copy(centre);
    this.camera.position.copy(centre).addScaledVector(direction, reach);
    this.controls.update();
    this.moved = false;
    this.draw();
  }

  /** Stops framing the model after each build, so it stays put under the pointer. */
  hold(): void {
    this.moved = true;
  }
  /** Frames the model again at its next build. */
  follow(): void {
    this.moved = false;
  }

  /** Where a point of the model is on screen, in pixels from the corner of the pane. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.world.matrixWorld).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.host.clientWidth, y: ((1 - p.y) / 2) * this.host.clientHeight };
  }
  /** Where a point on screen meets the level `z` above the bed. Null when it looks past the level. */
  toLevel(x: number, y: number, z: number): { x: number; y: number } | null {
    this.camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.host.clientWidth) * 2 - 1, 1 - (y / this.host.clientHeight) * 2), this.camera);
    // Looked at from the model's own side, where the level is flat.
    ray.ray.applyMatrix4(this.world.matrixWorld.clone().invert());
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), new THREE.Vector3());
    return hit && { x: hit.x, y: hit.y };
  }

  /** A clean picture of the whole model alone, on white, from the current angle. */
  async picture(width = 2000, height = 1500): Promise<Blob> {
    const hidden = [this.bed, this.shelf, this.spots, this.dimensions].filter((g) => g.visible);
    const { x, y } = this.renderer.getSize(new THREE.Vector2());
    const ratio = this.renderer.getPixelRatio();
    const camera = this.camera.clone();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    this.frameTightly(camera, width, height);
    hidden.forEach((g) => (g.visible = false));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0xffffff, 1);
    this.renderer.render(this.scene, camera);
    // The canvas is copied at once, so the view can be restored without waiting for the file.
    const made = new Promise<Blob | null>((done) => this.renderer.domElement.toBlob(done, 'image/png'));
    hidden.forEach((g) => (g.visible = true));
    this.renderer.setClearColor(0xffffff, 0);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(x, y);
    this.draw();
    const blob = await made;
    if (!blob) throw new Error('The picture could not be made');
    return blob;
  }

  /** Narrows the camera's view to the model with an even margin, keeping the angle. */
  private frameTightly(camera: THREE.PerspectiveCamera, width: number, height: number): void {
    const { min, max } = this.box;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      const p = new THREE.Vector3(x, y, z).project(camera);
      xs.push(((p.x + 1) / 2) * width);
      ys.push(((1 - p.y) / 2) * height);
    }
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = Math.max((right - left) / width, (bottom - top) / height) * 1.14;
    const [w, h] = [width * scale, height * scale];
    camera.setViewOffset(width, height, (left + right - w) / 2, (top + bottom - h) / 2, w, h);
  }

  private draw(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.renderer.render(this.scene, this.camera);
      const { clientWidth: w, clientHeight: h } = this.host;
      this.onLabels(
        this.anchors.map(({ length, at, side }) => {
          const p = at.clone().project(this.camera);
          // Half a label's width is kept free at both edges.
          const x = Math.min(w - 42, Math.max(42, ((p.x + 1) / 2) * w));
          return { length, side, x, y: ((1 - p.y) / 2) * h };
        }),
      );
    });
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (w === 0 || h === 0) return;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.moved) this.fit();
    this.draw();
  }

  private clear(group: THREE.Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }

  private buildBed(): void {
    const { x, y } = PRINT.printer.bed;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(x, y, 3), new THREE.MeshStandardMaterial({ color: BED, roughness: 0.95 }));
    plate.position.z = -1.55;
    plate.receiveShadow = true;
    const lines = (step: number, opacity: number): THREE.LineSegments => {
      const p: number[] = [];
      for (let v = 0; v <= x / 2; v += step) for (const s of v === 0 ? [0] : [v, -v]) p.push(s, -y / 2, 0, s, y / 2, 0);
      for (let v = 0; v <= y / 2; v += step) for (const s of v === 0 ? [0] : [v, -v]) p.push(-x / 2, s, 0, x / 2, s, 0);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity }));
    };
    this.bed.add(plate, lines(10, 0.1), lines(50, 0.22));
  }

  /** Measurement lines in front of the model, and to its right: along the bed, or up if it stands. */
  private buildDimensions(stands: boolean): void {
    this.clear(this.dimensions);
    this.anchors = [];
    if (this.box.isEmpty()) return;
    const { min, max } = this.box;
    const size = this.box.getSize(new THREE.Vector3());
    const gap = 9;
    const tick = 3;
    const z = 0.1;
    const [y, x] = [min.y - gap, max.x + gap];
    const p = [
      [min.x, y, max.x, y], [min.x, y - tick, min.x, y + tick], [max.x, y - tick, max.x, y + tick],
      ...(stands ? [] : [[x, min.y, x, max.y], [x - tick, min.y, x + tick, min.y], [x - tick, max.y, x + tick, max.y]]),
    ].flatMap(([a, b, c, d]) => [a!, b!, z, c!, d!, z]);
    if (stands) {
      const lines = [[x, z, x, max.z], [x - tick, z, x + tick, z], [x - tick, max.z, x + tick, max.z]];
      p.push(...lines.flatMap(([a, b, c, d]) => [a!, max.y, b!, c!, max.y, d!]));
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.dimensions.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff })));
    this.anchors = [
      { length: size.x, at: new THREE.Vector3((min.x + max.x) / 2, y - tick, z), side: 'below' },
      stands
        ? { length: size.z, at: new THREE.Vector3(x, max.y, max.z + tick), side: 'above' }
        : { length: size.y, at: new THREE.Vector3(x, max.y + tick, z), side: 'above' },
    ];
  }
}
