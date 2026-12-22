// INTERNAL TECHNICAL TEST FIXTURE ONLY (Update 007): this chair proves that 3D can be filmed and touched; it is not
// marketing material. Commercial product pictures come from packages/creative/blender (offline rendering).
// An original demonstration product (a lounge chair that does not exist and is not for sale) and its
// configurator: fabric, legs, armrests, footstool and light. One module drives both the page a person can
// touch (configurator.html) and the filmed scene (stage.js): the film shows the real 3D object, never a mock.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const OPTIONS = {
  fabric: { sand: ["Sand", "#d9c9b0"], terracotta: ["Terracotta", "#b9562f"], forest: ["Forest", "#2f4d3d"], ink: ["Ink", "#232836"], mustard: ["Mustard", "#c99a2e"] },
  legs: { oak: ["Oak", "#b88a58", 0, 0.62], walnut: ["Walnut", "#5b3c27", 0, 0.58], steel: ["Steel", "#c3c6cc", 1, 0.3], black: ["Black steel", "#17191d", 0.9, 0.42] },
  arms: { on: ["With armrests"], off: ["No armrests"] },
  stool: { on: ["With footstool"], off: ["No footstool"] },
  light: { day: ["Daylight"], evening: ["Evening"] },
};
export const START = { fabric: "sand", legs: "oak", arms: "on", stool: "off", light: "day" };

/** A woven cloth: the bump is drawn once, so a close-up shows threads and not a flat colour. */
function weave(size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
  g.fillStyle = "#808080"; g.fillRect(0, 0, size, size);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < size; y += 4) for (let x = 0; x < size; x += 4) { const up = ((x + y) / 4) % 2 === 0, v = 118 + rnd() * 40 + (up ? 26 : -22); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, up ? 4 : 3, up ? 3 : 4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); return t;
}
/** The same threads as a light pattern on the colour, so the cloth reads as cloth from close up. */
function threads(size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < size; y += 4) for (let x = 0; x < size; x += 4) { const up = ((x + y) / 4) % 2 === 0, v = (up ? 255 : 214) - rnd() * 26; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 4, 4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function createConfigurator(canvas, { width = 1080, height = 1920, pixelRatio = 1, shadow = 2048 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(pixelRatio); renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);

  const cloth = new THREE.MeshStandardMaterial({ color: OPTIONS.fabric.sand[1], roughness: 0.96, metalness: 0, bumpMap: weave(), bumpScale: 5, map: threads() });
  const frame = new THREE.MeshStandardMaterial({ color: OPTIONS.legs.oak[1], roughness: 0.62, metalness: 0 });
  const box = (w, h, d, r, m) => { const x = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, r), m); x.castShadow = x.receiveShadow = true; return x; };
  const leg = (x, z, h, lean) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.014, h, 20), frame); m.position.set(x, h / 2, z); m.rotation.z = -Math.sign(x) * lean; m.rotation.x = Math.sign(z) * lean; m.castShadow = true; return m; };

  const chair = new THREE.Group(); scene.add(chair);
  const base = box(0.78, 0.07, 0.74, 0.03, frame); base.position.y = 0.245; chair.add(base);
  [[-0.33, -0.3], [0.33, -0.3], [-0.33, 0.3], [0.33, 0.3]].forEach(([x, z]) => chair.add(leg(x, z, 0.22, 0.14)));
  const seat = box(0.7, 0.17, 0.66, 0.07, cloth); seat.position.set(0, 0.365, 0.03); chair.add(seat);
  const back = box(0.7, 0.56, 0.17, 0.075, cloth); back.position.set(0, 0.69, -0.29); back.rotation.x = -0.2; chair.add(back);
  const pillow = box(0.42, 0.2, 0.1, 0.05, cloth); pillow.position.set(0, 0.56, -0.17); pillow.rotation.x = -0.28; chair.add(pillow);
  const arms = [-1, 1].map((k) => { const a = box(0.11, 0.3, 0.66, 0.05, cloth); a.position.set(k * 0.385, 0.47, 0.02); chair.add(a); return a; });
  const stool = new THREE.Group(); stool.position.set(0, 0, 0.92); scene.add(stool);
  const sb = box(0.56, 0.06, 0.44, 0.025, frame); sb.position.y = 0.2; stool.add(sb);
  const sc = box(0.52, 0.15, 0.4, 0.06, cloth); sc.position.y = 0.3; stool.add(sc);
  [[-0.22, -0.16], [0.22, -0.16], [-0.22, 0.16], [0.22, 0.16]].forEach(([x, z]) => stool.add(leg(x, z, 0.18, 0.12)));

  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.ShadowMaterial({ opacity: 0.3 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const sun = new THREE.DirectionalLight("#fff4e6", 1.7); sun.position.set(2.2, 3.6, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); sun.shadow.radius = 6; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 }); scene.add(sun);
  const sky = new THREE.HemisphereLight("#ffffff", "#b9b2a6", 0.22); scene.add(sky);
  const lamp = new THREE.PointLight("#ffb46b", 0, 6, 1.6); lamp.position.set(-1.1, 1.25, 0.5); scene.add(lamp);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), new THREE.MeshBasicMaterial({ color: "#ffd9a8" })); bulb.position.copy(lamp.position); bulb.visible = false; scene.add(bulb);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.25, 12), new THREE.MeshStandardMaterial({ color: "#17191d", metalness: 0.9, roughness: 0.4 })); pole.position.set(-1.1, 0.625, 0.5); pole.visible = false; scene.add(pole);

  const A = new THREE.Color(), B = new THREE.Color(), bgDay = new THREE.Color("#d9dcd8"), bgEve = new THREE.Color("#1b1820");
  const mix = (from, to, k) => A.set(from).lerp(B.set(to), k);
  const state = { ...START };
  /** pose: every option as [from, to, k]; k from 0 to 1 is how far the change has gone. */
  function pose(p) {
    const f = p.fabric, l = p.legs, lf = OPTIONS.legs[l[0]], lt = OPTIONS.legs[l[1]];
    cloth.color.copy(mix(OPTIONS.fabric[f[0]][1], OPTIONS.fabric[f[1]][1], f[2]));
    frame.color.copy(mix(lf[1], lt[1], l[2])); frame.metalness = lf[2] + (lt[2] - lf[2]) * l[2]; frame.roughness = lf[3] + (lt[3] - lf[3]) * l[2];
    const on = (v) => (v[0] === "on" ? 1 : 0) + ((v[1] === "on" ? 1 : 0) - (v[0] === "on" ? 1 : 0)) * v[2];
    const a = on(p.arms), s = on(p.stool), e = (p.light[0] === "evening" ? 1 : 0) + ((p.light[1] === "evening" ? 1 : 0) - (p.light[0] === "evening" ? 1 : 0)) * p.light[2];
    arms.forEach((m, i) => { m.visible = a > 0.01; m.scale.set(1, Math.max(0.001, a), 1); m.position.y = 0.32 + 0.15 * a; m.position.x = (i ? 1 : -1) * (0.385 + (1 - a) * 0.06); });
    stool.visible = s > 0.01; stool.scale.setScalar(Math.max(0.001, s)); stool.position.z = 0.92 + (1 - s) * 0.25;
    sun.intensity = 1.7 - 1.5 * e; sky.intensity = 0.22 - 0.18 * e; lamp.intensity = 5.5 * e; bulb.visible = pole.visible = e > 0.02; scene.environmentIntensity = 0.5 - 0.4 * e;
    scene.background = A.copy(bgDay).lerp(bgEve, e).clone(); floor.material.opacity = 0.3 + 0.25 * e;
  }
  /** Camera on a sphere around a point of the chair: turn, tilt (0 = level), distance, height looked at, lens. */
  function look({ turn = 0.6, tilt = 0.32, dist = 4.2, y = 0.48, x = 0, z = 0.1, fov = 32 }) {
    camera.fov = fov; camera.updateProjectionMatrix();
    camera.position.set(x + Math.sin(turn) * Math.cos(tilt) * dist, y + Math.sin(tilt) * dist, z + Math.cos(turn) * Math.cos(tilt) * dist); camera.lookAt(x, y, z);
  }
  const still = (s = state) => Object.fromEntries(Object.keys(START).map((k) => [k, [s[k], s[k], 1]]));
  pose(still()); look({});
  return { renderer, scene, camera, state, pose, look, still, render: () => renderer.render(scene, camera),
    resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } };
}
