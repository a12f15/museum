import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

const viewport = document.getElementById("viewport");
const ui = {
  title: document.getElementById("title-screen"),
  wait: document.getElementById("wait-screen"),
  hud: document.getElementById("hud"),
  actions: document.getElementById("action-bar"),
  status: document.getElementById("status"),
  help: document.getElementById("help-panel"),
  curator: document.getElementById("curator-panel"),
  frameList: document.getElementById("frame-list"),
  photoInput: document.getElementById("photo-input"),
  captionInput: document.getElementById("caption-input"),
  playerName: document.getElementById("player-name"),
  roomCode: document.getElementById("room-code"),
  lobbyError: document.getElementById("lobby-error"),
  codeDisplay: document.getElementById("code-display"),
  labelYou: document.getElementById("label-you"),
  labelPartner: document.getElementById("label-partner"),
  roomLabel: document.getElementById("room-label"),
};

const paintings = [
  { title: "First Light", caption: "The hour the gallery opens" },
  { title: "Rose Window", caption: "Color on quiet stone" },
  { title: "Harbor Night", caption: "Lanterns on dark water" },
  { title: "Garden Path", caption: "Where the evening walk begins" },
  { title: "Gold Hour", caption: "Warm light on the old city" },
  { title: "Two Trees", caption: "Standing close through winter" },
  { title: "Moon Hall", caption: "Silver across the marble" },
  { title: "The Waltz", caption: "Music no one else can hear" },
  { title: "Quiet Chapel", caption: "Candles along the aisle" },
  { title: "River Bend", caption: "Blue water under willows" },
  { title: "Amber Field", caption: "Late sun on tall grass" },
  { title: "Night Market", caption: "Lanterns over the square" },
  { title: "Snow Bridge", caption: "Footprints fading behind us" },
  { title: "Olive Grove", caption: "Shade for a slow afternoon" },
  { title: "Velvet Sky", caption: "The last color before dark" },
  { title: "Open Door", caption: "Where the evening continues" },
  { title: "Glasshouse", caption: "Warm air and green leaves" },
  { title: "Far Shore", caption: "A light across the bay" },
  { title: "Marble Stair", caption: "Steps into the west wing" },
  { title: "Shared Umbrella", caption: "Rain on the museum steps" },
];

const keys = new Set();
const frames = paintings.map((p) => ({ caption: p.caption, photo: null }));
const frameMeshes = [];
const clock = new THREE.Clock();
const BENCH = { x: 0, z: 1.15 };

let selectedRole = "girl";
let selectedFrame = 0;
let socket = null;
let you = null;
let partner = null;
let playing = false;
let roomCode = "";
let sendTimer = 0;
let poseTimer = 0;
let cameraYaw = 0.22;
let cameraPitch = 0.18;
let dragging = false;
let lastPointer = { x: 0, y: 0 };
const cameraTarget = new THREE.Vector3();
const cameraLook = new THREE.Vector3();

const scene = new THREE.Scene();
scene.background = new THREE.Color("#100c0a");
scene.fog = new THREE.Fog("#16110e", 28, 54);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 80);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
viewport.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.style.position = "absolute";
labelRenderer.domElement.style.inset = "0";
labelRenderer.domElement.style.pointerEvents = "none";
viewport.appendChild(labelRenderer.domElement);

scene.add(new THREE.HemisphereLight("#ffe9cf", "#3b2a22", 1.1));
const sun = new THREE.DirectionalLight("#ffe4bc", 1.35);
sun.position.set(5, 14, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16;
sun.shadow.camera.right = 16;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -12;
scene.add(sun);

buildMuseum();

const localAvatar = createAvatar("girl");
const remoteAvatar = createAvatar("boy");
localAvatar.root.visible = false;
remoteAvatar.root.visible = false;
scene.add(localAvatar.root, remoteAvatar.root);

const hearts = [];
const heartMat = new THREE.MeshStandardMaterial({ color: "#e07a8a", roughness: 0.4, emissive: "#7a2434", emissiveIntensity: 0.25 });
function heartMesh() {
  const g = new THREE.SphereGeometry(0.045, 10, 10);
  const a = new THREE.Mesh(g, heartMat);
  const b = a.clone();
  a.position.x = -0.03;
  b.position.x = 0.03;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.08, 8), heartMat);
  tip.rotation.x = Math.PI;
  tip.position.y = -0.04;
  const group = new THREE.Group();
  group.add(a, b, tip);
  return group;
}
function spawnHearts() {
  const mid = localAvatar.root.position.clone().add(remoteAvatar.root.position).multiplyScalar(0.5);
  for (let i = 0; i < 8; i++) {
    const h = heartMesh();
    h.position.set(mid.x + (Math.random() - 0.5) * 0.4, 1.5 + Math.random() * 0.2, mid.z + (Math.random() - 0.5) * 0.3);
    h.userData.vy = 0.55 + Math.random() * 0.4;
    h.userData.life = 1.6;
    scene.add(h);
    hearts.push(h);
  }
}
function updateHearts(dt) {
  for (let i = hearts.length - 1; i >= 0; i--) {
    const h = hearts[i];
    h.userData.life -= dt;
    h.position.y += h.userData.vy * dt;
    h.rotation.y += dt * 2;
    h.scale.setScalar(Math.max(0, h.userData.life));
    if (h.userData.life <= 0) {
      scene.remove(h);
      hearts.splice(i, 1);
    }
  }
}

function marbleTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#d9ccba";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(132, 110, 88, ${0.07 + Math.random() * 0.1})`;
    g.lineWidth = 1 + Math.random() * 1.4;
    g.beginPath();
    g.moveTo(Math.random() * 512, Math.random() * 512);
    g.bezierCurveTo(Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintingTexture(index) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 360;
  const g = c.getContext("2d");
  const palettes = [
    ["#f2c98a", "#d9784a", "#6b2d3c"],
    ["#f0d7e4", "#c45b7a", "#4a2038"],
    ["#1c3148", "#2f6d8a", "#d9c27a"],
    ["#d7ead0", "#6aa36a", "#2f4d38"],
    ["#f6d7a8", "#e09a4a", "#7a3b2e"],
    ["#dfe7ef", "#8aa0b8", "#314155"],
    ["#1a2238", "#3d4f7a", "#d9d3c1"],
    ["#3a2030", "#8a3d58", "#f0c9a0"],
  ];
  const p = palettes[index % palettes.length];
  const grad = g.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, p[0]);
  grad.addColorStop(0.55, p[1]);
  grad.addColorStop(1, p[2]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 360);
  g.fillStyle = "rgba(255,255,255,0.3)";
  g.beginPath();
  g.arc(370, 90, 34, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(20,12,10,0.3)";
  g.beginPath();
  g.moveTo(0, 250);
  g.lineTo(170, 160);
  g.lineTo(340, 250);
  g.lineTo(512, 190);
  g.lineTo(512, 360);
  g.lineTo(0, 360);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMuseum() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 18),
    new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.28, metalness: 0.12 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 4.4),
    new THREE.MeshStandardMaterial({ color: "#6d2c38", roughness: 0.9 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.01, 0.4);
  scene.add(rug);

  const upperWall = new THREE.MeshStandardMaterial({ color: "#7d4652", roughness: 0.8 });
  const lowerWall = new THREE.MeshStandardMaterial({ color: "#cbb79a", roughness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#d4b06a", metalness: 0.62, roughness: 0.3 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: "#2c1e1a", roughness: 0.92 });

  const walls = [
    [28, 4.6, 0.3, 0, 4.7, -9],
    [28, 4.6, 0.3, 0, 4.7, 9],
    [0.3, 4.6, 18, -14, 4.7, 0],
    [0.3, 4.6, 18, 14, 4.7, 0],
  ];
  walls.forEach(([w, h, d, x, y, z]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), upperWall);
    wall.position.set(x, y, z);
    wall.receiveShadow = true;
    scene.add(wall);
  });

  const dados = [
    [28, 2.3, 0.32, 0, 1.15, -8.98],
    [28, 2.3, 0.32, 0, 1.15, 8.98],
    [0.32, 2.3, 18, -13.98, 1.15, 0],
    [0.32, 2.3, 18, 13.98, 1.15, 0],
  ];
  dados.forEach(([w, h, d, x, y, z]) => {
    const dado = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lowerWall);
    dado.position.set(x, y, z);
    dado.receiveShadow = true;
    scene.add(dado);
  });

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(28, 18), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 7;
  scene.add(ceiling);

  [[0, 2.32, -8.8, 28], [0, 2.32, 8.8, 28], [0, 6.82, -8.8, 28], [0, 6.82, 8.8, 28]].forEach(([x, y, z, w]) => {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.1), trimMat);
    trim.position.set(x, y, z);
    scene.add(trim);
  });

  const placements = [
    [-11.4, 3.55, -8.76, 0],
    [-6.85, 3.55, -8.76, 0],
    [-2.3, 3.55, -8.76, 0],
    [2.3, 3.55, -8.76, 0],
    [6.85, 3.55, -8.76, 0],
    [11.4, 3.55, -8.76, 0],
    [-11.4, 3.55, 8.76, Math.PI],
    [-6.85, 3.55, 8.76, Math.PI],
    [-2.3, 3.55, 8.76, Math.PI],
    [2.3, 3.55, 8.76, Math.PI],
    [6.85, 3.55, 8.76, Math.PI],
    [11.4, 3.55, 8.76, Math.PI],
    [-13.76, 3.5, -6.1, Math.PI / 2],
    [-13.76, 3.5, -2.05, Math.PI / 2],
    [-13.76, 3.5, 2.05, Math.PI / 2],
    [-13.76, 3.5, 6.1, Math.PI / 2],
    [13.76, 3.5, -6.1, -Math.PI / 2],
    [13.76, 3.5, -2.05, -Math.PI / 2],
    [13.76, 3.5, 2.05, -Math.PI / 2],
    [13.76, 3.5, 6.1, -Math.PI / 2],
  ];
  placements.forEach((place, i) => frameMeshes.push(createFrame(i, ...place)));

  addBench(BENCH.x, 0.38, BENCH.z);
  addPlant(-11.6, -6.9);
  addPlant(11.6, -6.9);
  addPlant(-11.6, 6.9);
  addPlant(11.6, 6.9);
  addChandelier(0, 6.25, 0);
  addChandelier(-7.2, 6.25, 0);
  addChandelier(7.2, 6.25, 0);
  addColumn(-8.2, -0.2);
  addColumn(8.2, -0.2);
}

function addColumn(x, z) {
  const stone = new THREE.MeshStandardMaterial({ color: "#e0d0ba", roughness: 0.42 });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 6.5, 18), stone);
  col.position.set(x, 3.25, z);
  col.castShadow = true;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.2, 0.78), stone);
  base.position.set(x, 0.1, z);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.7), stone);
  cap.position.set(x, 6.45, z);
  scene.add(col, base, cap);
}

function createFrame(id, x, y, z, rotY) {
  const group = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: "#d8b56e", metalness: 0.72, roughness: 0.26 });
  const mat = new THREE.MeshStandardMaterial({ color: "#f3eadc", roughness: 0.7 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.62, 1.92, 0.12), gold);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(2.28, 1.58, 0.04), mat);
  mount.position.z = 0.05;
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(2.08, 1.4),
    new THREE.MeshStandardMaterial({ map: paintingTexture(id), roughness: 0.55 })
  );
  picture.position.z = 0.08;
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.06, 0.12),
    new THREE.MeshStandardMaterial({ color: "#e8d3a2", metalness: 0.5, roughness: 0.3 })
  );
  lamp.position.set(0, 1.12, 0.12);
  const glow = new THREE.SpotLight("#ffe2b0", 8, 5, 0.7, 0.4);
  glow.position.set(0, 1.2, 0.4);
  glow.target.position.set(0, 0, 0.1);
  group.add(frame, mount, picture, lamp, glow, glow.target);
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  scene.add(group);
  return { group, picture, id };
}

function addBench(x, y, z) {
  const wood = new THREE.MeshStandardMaterial({ color: "#6d452e", roughness: 0.62 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 0.72), wood);
  seat.position.set(x, y, z);
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.55, 0.1), wood);
  back.position.set(x, y + 0.32, z - 0.32);
  const legMat = new THREE.MeshStandardMaterial({ color: "#3d261b" });
  [[-1.1, -0.24], [1.1, -0.24], [-1.1, 0.24], [1.1, 0.24]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), legMat);
    leg.position.set(x + lx, 0.21, z + lz);
    scene.add(leg);
  });
  scene.add(seat, back);
}

function addPlant(x, z) {
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.22, 0.42, 14),
    new THREE.MeshStandardMaterial({ color: "#6b4a32", roughness: 0.7 })
  );
  pot.position.set(x, 0.21, z);
  const leaves = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 14, 14),
    new THREE.MeshStandardMaterial({ color: "#2f5d3c", roughness: 0.75 })
  );
  leaves.position.set(x, 0.9, z);
  leaves.castShadow = true;
  scene.add(pot, leaves);
}

function addChandelier(x, y, z) {
  const gold = new THREE.MeshStandardMaterial({ color: "#e4c57c", metalness: 0.82, roughness: 0.22 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 8, 28), gold);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, y, z);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), gold);
  stem.position.set(x, y + 0.4, z);
  const light = new THREE.PointLight("#ffd7a1", 26, 16, 2);
  light.position.set(x, y - 0.25, z);
  scene.add(ring, stem, light);
}

function bone() {
  return new THREE.Group();
}

function mesh(geo, mat, y = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.position.y = y;
  return m;
}

function createAvatar(role) {
  const girl = role === "girl";
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: girl ? "#f6d7c8" : "#e8c4ae", roughness: 0.42 });
  const cloth = new THREE.MeshStandardMaterial({ color: girl ? "#c45b72" : "#2d4a6e", roughness: 0.48 });
  const silk = new THREE.MeshStandardMaterial({ color: girl ? "#e28aa0" : "#3b5f88", roughness: 0.38 });
  const shirt = new THREE.MeshStandardMaterial({ color: "#f7f2ea", roughness: 0.55 });
  const pants = new THREE.MeshStandardMaterial({ color: "#1e2a3c", roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: girl ? "#2b1a16" : "#1a1f28", roughness: 0.45 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: girl ? "#5a2432" : "#1a1614", roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: "#f8f4ef", roughness: 0.3 });
  const iris = new THREE.MeshStandardMaterial({ color: girl ? "#6b3d2a" : "#3d4d62", roughness: 0.25 });
  const pupil = new THREE.MeshStandardMaterial({ color: "#1a1210" });
  const lipMat = new THREE.MeshStandardMaterial({ color: girl ? "#d36b7a" : "#b56a68", roughness: 0.35 });
  const blushMat = new THREE.MeshStandardMaterial({ color: "#e8a0a8", transparent: true, opacity: 0.38, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: "#e8c978", metalness: 0.8, roughness: 0.25 });
  const browMat = new THREE.MeshStandardMaterial({ color: girl ? "#2b1a16" : "#1a1f28" });

  const hips = bone();
  hips.position.y = 0.98;
  root.add(hips);

  const pelvis = mesh(new THREE.SphereGeometry(0.15, 14, 14), girl ? cloth : pants);
  pelvis.scale.set(girl ? 1.2 : 1.12, 0.68, 0.88);
  hips.add(pelvis);

  const spine = bone();
  spine.position.y = 0.12;
  hips.add(spine);

  if (girl) {
    const bodice = mesh(new THREE.CylinderGeometry(0.145, 0.175, 0.42, 16), cloth, 0.3);
    spine.add(bodice);
    const waist = mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 18), gold, 0.1);
    waist.rotation.x = Math.PI / 2;
    spine.add(waist);
    const skirt = mesh(new THREE.CylinderGeometry(0.18, 0.52, 0.78, 20), silk, -0.26);
    hips.add(skirt);
    hips.userData.skirt = skirt;
    const hem = mesh(new THREE.TorusGeometry(0.5, 0.02, 8, 22), cloth, -0.64);
    hem.rotation.x = Math.PI / 2;
    hips.add(hem);
  } else {
    const jacket = mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), cloth, 0.3);
    spine.add(jacket);
    const lapelL = mesh(new THREE.BoxGeometry(0.08, 0.28, 0.04), silk, 0.34);
    lapelL.position.set(-0.12, 0.34, 0.12);
    lapelL.rotation.z = 0.18;
    const lapelR = lapelL.clone();
    lapelR.position.x = 0.12;
    lapelR.rotation.z = -0.18;
    spine.add(lapelL, lapelR);
    const shirtFront = mesh(new THREE.BoxGeometry(0.12, 0.3, 0.04), shirt, 0.28);
    shirtFront.position.z = 0.12;
    spine.add(shirtFront);
  }

  const neck = bone();
  neck.position.y = 0.54;
  spine.add(neck);
  neck.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 12), skin, 0.04));
  if (girl) {
    const pendant = mesh(new THREE.SphereGeometry(0.018, 8, 8), gold, -0.02);
    pendant.position.z = 0.07;
    neck.add(pendant);
  }

  const head = bone();
  head.position.y = 0.17;
  neck.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.168, 24, 24), skin);
  skull.scale.set(0.96, 1.06, 0.94);
  head.add(skull);

  function makeEye(side) {
    const eye = bone();
    eye.position.set(side * 0.052, 0.018, 0.148);
    const ball = mesh(new THREE.SphereGeometry(0.028, 12, 12), white);
    ball.scale.set(1, 0.85, 0.55);
    const irisMesh = mesh(new THREE.SphereGeometry(0.016, 10, 10), iris);
    irisMesh.position.z = 0.014;
    const pupilMesh = mesh(new THREE.SphereGeometry(0.008, 8, 8), pupil);
    pupilMesh.position.z = 0.022;
    const shine = mesh(new THREE.SphereGeometry(0.005, 6, 6), white);
    shine.position.set(0.006, 0.006, 0.026);
    eye.add(ball, irisMesh, pupilMesh, shine);
    const lash = mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 10, Math.PI), browMat);
    lash.rotation.set(1.2, 0, 0);
    lash.position.set(0, 0.016, 0.01);
    lash.scale.set(1, 0.55, 1);
    eye.add(lash);
    return eye;
  }
  head.add(makeEye(-1), makeEye(1));

  const browL = mesh(new THREE.CapsuleGeometry(0.006, 0.05, 4, 6), browMat);
  browL.rotation.z = girl ? 0.18 : 0.08;
  browL.position.set(-0.05, 0.055, 0.15);
  const browR = browL.clone();
  browR.rotation.z = girl ? -0.18 : -0.08;
  browR.position.x = 0.05;
  head.add(browL, browR);

  const cheekL = mesh(new THREE.SphereGeometry(0.028, 10, 10), blushMat);
  cheekL.scale.set(1.1, 0.55, 0.4);
  cheekL.position.set(-0.07, -0.02, 0.13);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.07;
  head.add(cheekL, cheekR);

  const mouth = mesh(new THREE.SphereGeometry(0.03, 10, 10), lipMat);
  mouth.scale.set(girl ? 1.15 : 1.05, 0.38, 0.42);
  mouth.position.set(0, -0.055, 0.15);
  head.add(mouth);

  const nose = mesh(new THREE.SphereGeometry(0.018, 8, 8), skin);
  nose.scale.set(0.7, 1.1, 0.9);
  nose.position.set(0, -0.01, 0.16);
  head.add(nose);

  const hairCap = mesh(new THREE.SphereGeometry(0.182, 18, 18, 0, Math.PI * 2, 0, Math.PI / 1.5), hairMat, 0.03);
  hairCap.scale.set(1.02, 1.05, 1.05);
  head.add(hairCap);

  let hairFall = null;
  if (girl) {
    hairFall = bone();
    hairFall.position.set(0, 0.02, -0.08);
    head.add(hairFall);
    hairFall.add(mesh(new THREE.CapsuleGeometry(0.11, 0.58, 6, 12), hairMat, -0.36));
    const sideL = mesh(new THREE.CapsuleGeometry(0.04, 0.22, 4, 8), hairMat, -0.18);
    sideL.position.set(-0.14, -0.02, 0.0);
    sideL.rotation.z = 0.42;
    const sideR = sideL.clone();
    sideR.position.x = 0.14;
    sideR.rotation.z = -0.42;
    head.add(sideL, sideR);
    const bangs = mesh(new THREE.SphereGeometry(0.155, 14, 14), hairMat, 0.08);
    bangs.scale.set(1.12, 0.38, 0.78);
    bangs.position.z = 0.05;
    head.add(bangs);
    const earringL = mesh(new THREE.SphereGeometry(0.012, 8, 8), gold);
    earringL.position.set(-0.155, -0.08, 0.03);
    const earringR = earringL.clone();
    earringR.position.x = 0.16;
    head.add(earringL, earringR);
  } else {
    const fringe = mesh(new THREE.SphereGeometry(0.16, 12, 12), hairMat, 0.06);
    fringe.scale.set(1.05, 0.32, 0.7);
    fringe.position.z = 0.04;
    head.add(fringe);
  }

  function makeArm(side) {
    const shoulder = bone();
    shoulder.position.set(side * 0.22, 0.48, 0);
    spine.add(shoulder);
    shoulder.add(mesh(new THREE.CapsuleGeometry(0.048, 0.22, 4, 10), girl ? skin : cloth, -0.16));
    const elbow = bone();
    elbow.position.y = -0.32;
    shoulder.add(elbow);
    elbow.add(mesh(new THREE.CapsuleGeometry(0.042, 0.2, 4, 10), skin, -0.14));
    const hand = mesh(new THREE.SphereGeometry(0.048, 12, 12), skin, -0.28);
    hand.scale.set(0.9, 1, 1.15);
    elbow.add(hand);
    return { shoulder, elbow, hand };
  }

  function makeLeg(side) {
    const hip = bone();
    hip.position.set(side * 0.085, -0.02, 0);
    hips.add(hip);
    hip.add(mesh(new THREE.CapsuleGeometry(0.058, 0.28, 4, 10), girl ? skin : pants, -0.2));
    const knee = bone();
    knee.position.y = -0.4;
    hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(0.05, 0.28, 4, 10), girl ? skin : pants, -0.2));
    const shoe = mesh(new THREE.BoxGeometry(girl ? 0.1 : 0.12, 0.065, girl ? 0.2 : 0.24), shoeMat, -0.4);
    shoe.position.z = 0.04;
    if (girl) shoe.scale.set(0.9, 0.85, 1.05);
    knee.add(shoe);
    return { hip, knee };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const tag = document.createElement("div");
  tag.className = "name-tag";
  tag.textContent = "";
  const label = new CSS2DObject(tag);
  label.position.set(0, 2.22, 0);
  root.add(label);

  return {
    root,
    hips,
    spine,
    head,
    hairFall,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tag,
    role,
    pose: "idle",
    poseTime: 0,
    moving: false,
    walk: 0,
    blend: 0,
  };
}

function restyleAvatar(avatar, role, name) {
  const parent = avatar.root.parent;
  parent.remove(avatar.root);
  const next = createAvatar(role);
  next.root.position.copy(avatar.root.position);
  next.root.rotation.copy(avatar.root.rotation);
  next.root.visible = avatar.root.visible;
  next.tag.textContent = name;
  parent.add(next.root);
  return next;
}

function setStatus(text) {
  ui.status.textContent = text;
}

function showError(text) {
  ui.lobbyError.textContent = text;
  ui.lobbyError.classList.toggle("hidden", !text);
}

function readName() {
  const name = ui.playerName.value.trim();
  if (!name) {
    showError("Enter your name first.");
    ui.playerName.focus();
    return "";
  }
  return name;
}

function connect() {
  if (socket && socket.readyState === 1) return Promise.resolve();
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${protocol}://${location.host}`);
  socket.addEventListener("message", onMessage);
  return new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve);
    socket.addEventListener("error", () => reject(new Error("Could not reach the museum server.")));
  });
}

function onMessage(event) {
  const msg = JSON.parse(event.data);
  if (msg.type === "error") {
    showError(msg.message);
    return;
  }
  if (msg.type === "welcome") {
    you = msg.you;
    roomCode = msg.room.code;
    ui.codeDisplay.textContent = roomCode;
    ui.roomLabel.textContent = `Room ${roomCode}`;
    applyFrames(msg.room.frames);
    const other = msg.room.players.find((p) => p.id !== you.id);
    localAvatar.root.position.set(you.x, 0, you.z);
    localAvatar.root.rotation.y = you.rot;
    restyleLocal();
    if (other) attachPartner(other);
    if (msg.room.players.length < 2 && !ui.title.classList.contains("hidden")) {
      ui.title.classList.add("hidden");
      ui.wait.classList.remove("hidden");
    } else {
      enterMuseum();
    }
    return;
  }
  if (msg.type === "partner-joined") {
    attachPartner(msg.player);
    setStatus(`${msg.player.name} joined the museum.`);
    if (!playing) enterMuseum();
    return;
  }
  if (msg.type === "partner-left") {
    partner = null;
    remoteAvatar.root.visible = false;
    ui.labelPartner.textContent = "Waiting...";
    setStatus("Your partner left the room. You can keep walking.");
    return;
  }
  if (msg.type === "state" && partner && msg.player.id === partner.id) {
    partner = { ...partner, ...msg.player };
    remoteAvatar.pose = msg.player.pose;
    remoteAvatar.moving = msg.player.moving;
    return;
  }
  if (msg.type === "pose") {
    if (you && msg.id === you.id) {
      localAvatar.pose = msg.pose;
      localAvatar.poseTime = 0;
    }
    if (partner && msg.id === partner.id) {
      partner.pose = msg.pose;
      remoteAvatar.pose = msg.pose;
      remoteAvatar.poseTime = 0;
    }
    return;
  }
  if (msg.type === "frame") {
    frames[msg.id] = msg.frame;
    applyFrameTexture(msg.id);
    renderFrameList();
  }
}

function restyleLocal() {
  const next = restyleAvatar(localAvatar, you.role, you.name);
  Object.assign(localAvatar, next);
  ui.labelYou.textContent = you.name;
}

function attachPartner(player) {
  partner = player;
  const next = restyleAvatar(remoteAvatar, player.role, player.name);
  Object.assign(remoteAvatar, next);
  remoteAvatar.root.visible = true;
  remoteAvatar.root.position.set(player.x, 0, player.z);
  remoteAvatar.root.rotation.y = player.rot;
  ui.labelPartner.textContent = player.name;
}

function applyFrames(list) {
  if (!Array.isArray(list) || !list.length) return;
  list.forEach((frame, i) => {
    if (!frame) return;
    if (!frames[i] || !paintings[i]) return;
    frames[i] = { caption: frame.caption || paintings[i].caption, photo: frame.photo || null };
    applyFrameTexture(i);
  });
}

function applyFrameTexture(id) {
  const meshFrame = frameMeshes[id];
  if (!meshFrame) return;
  if (frames[id].photo) {
    new THREE.TextureLoader().load(frames[id].photo, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      meshFrame.picture.material.map = tex;
      meshFrame.picture.material.needsUpdate = true;
    });
  } else {
    meshFrame.picture.material.map = paintingTexture(id);
    meshFrame.picture.material.needsUpdate = true;
  }
}

function enterMuseum() {
  playing = true;
  localAvatar.root.visible = true;
  ui.title.classList.add("hidden");
  ui.wait.classList.add("hidden");
  ui.hud.classList.remove("hidden");
  ui.actions.classList.remove("hidden");
  ui.status.classList.remove("hidden");
  setStatus("Walk with WASD. Drag the mouse to look around.");
}

async function createRoom() {
  showError("");
  const name = readName();
  if (!name) return;
  try {
    await connect();
    socket.send(JSON.stringify({ type: "create", name, role: selectedRole, frames }));
  } catch (err) {
    showError(err.message);
  }
}

async function joinRoom() {
  showError("");
  const name = readName();
  if (!name) return;
  try {
    await connect();
    socket.send(JSON.stringify({ type: "join", code: ui.roomCode.value, name }));
  } catch (err) {
    showError(err.message);
  }
}

function closeEnough() {
  if (!partner) return false;
  const dx = localAvatar.root.position.x - remoteAvatar.root.position.x;
  const dz = localAvatar.root.position.z - remoteAvatar.root.position.z;
  return Math.hypot(dx, dz) < 2.3;
}

function startPose(pose) {
  const needsClose = ["hold", "hug", "kiss", "twirl"].includes(pose);
  if (needsClose && !closeEnough()) {
    setStatus("Walk closer together first.");
    return;
  }
  localAvatar.pose = pose;
  localAvatar.poseTime = 0;
  poseTimer = pose === "sit" || pose === "dance" || pose === "hold" ? 999 : 3.4;
  if (pose === "sit") {
    localAvatar.root.position.x = you.role === "girl" ? BENCH.x - 0.45 : BENCH.x + 0.45;
    localAvatar.root.position.z = BENCH.z + 0.18;
    localAvatar.root.rotation.y = 0;
  }
  if (needsClose) {
    remoteAvatar.pose = pose;
    remoteAvatar.poseTime = 0;
    facePartner();
    pullTogether(pose);
    if (pose === "kiss" || pose === "hug") spawnHearts();
  }
  const lines = {
    dance: closeEnough() ? "You dance together under the gallery lights." : "You dance under the gallery lights.",
    wave: "You wave.",
    hold: "You hold hands.",
    hug: "You share a cuddle.",
    kiss: "You share a kiss.",
    twirl: "You twirl together.",
    sit: "You sit on the gallery bench.",
  };
  setStatus(lines[pose] || "");
  if (socket && socket.readyState === 1) {
    socket.send(JSON.stringify({ type: "pose", pose, pair: needsClose || (pose === "dance" && closeEnough()) }));
  }
}

function facePartner() {
  const dx = remoteAvatar.root.position.x - localAvatar.root.position.x;
  const dz = remoteAvatar.root.position.z - localAvatar.root.position.z;
  localAvatar.root.rotation.y = Math.atan2(dx, dz);
  remoteAvatar.root.rotation.y = Math.atan2(-dx, -dz);
}

function pullTogether(pose) {
  const gap = pose === "kiss" ? 0.42 : pose === "hug" ? 0.55 : 0.7;
  const midX = (localAvatar.root.position.x + remoteAvatar.root.position.x) / 2;
  const midZ = (localAvatar.root.position.z + remoteAvatar.root.position.z) / 2;
  const dx = remoteAvatar.root.position.x - localAvatar.root.position.x;
  const dz = remoteAvatar.root.position.z - localAvatar.root.position.z;
  const len = Math.hypot(dx, dz) || 1;
  localAvatar.root.position.x = midX - (dx / len) * gap * 0.5;
  localAvatar.root.position.z = midZ - (dz / len) * gap * 0.5;
  remoteAvatar.root.position.x = midX + (dx / len) * gap * 0.5;
  remoteAvatar.root.position.z = midZ + (dz / len) * gap * 0.5;
}

function typingInField() {
  const el = document.activeElement;
  return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
}

function moveAxes() {
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() < 0.0001) {
    forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
  }
  forward.normalize();
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  return { forward, right };
}

function collidePosition(x, z, sitting) {
  x = THREE.MathUtils.clamp(x, -12.8, 12.8);
  z = THREE.MathUtils.clamp(z, -7.8, 7.8);
  [[-8.2, -0.2], [8.2, -0.2]].forEach(([cx, cz]) => {
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.hypot(dx, dz);
    const min = 0.85;
    if (dist < min) {
      const s = min / (dist || 0.001);
      x = cx + dx * s;
      z = cz + dz * s;
    }
  });
  if (!sitting && x > -1.45 && x < 1.45 && z > 0.72 && z < 1.58) {
    const left = x + 1.45;
    const right = 1.45 - x;
    const front = z - 0.72;
    const back = 1.58 - z;
    const smallest = Math.min(left, right, front, back);
    if (smallest === left) x = -1.45;
    else if (smallest === right) x = 1.45;
    else if (smallest === front) z = 0.72;
    else z = 1.58;
  }
  return { x, z };
}

function updateLocal(dt) {
  if (!playing || !you) return;
  let x = 0;
  let z = 0;
  if (!typingInField()) {
    if (keys.has("keyw") || keys.has("arrowup")) z -= 1;
    if (keys.has("keys") || keys.has("arrowdown")) z += 1;
    if (keys.has("keya") || keys.has("arrowleft")) x -= 1;
    if (keys.has("keyd") || keys.has("arrowright")) x += 1;
  }

  const moving = Boolean(x || z);
  if (moving) {
    if (["dance", "wave", "sit", "hold", "hug", "kiss", "twirl"].includes(localAvatar.pose)) {
      localAvatar.pose = "idle";
    }
    const len = Math.hypot(x, z) || 1;
    x /= len;
    z /= len;
    const speed = (keys.has("shiftleft") || keys.has("shiftright")) ? 5.1 : 3.2;
    const { forward, right } = moveAxes();
    const dx = (right.x * x + forward.x * -z) * speed * dt;
    const dz = (right.z * x + forward.z * -z) * speed * dt;
    const next = collidePosition(
      localAvatar.root.position.x + dx,
      localAvatar.root.position.z + dz,
      false
    );
    localAvatar.root.position.x = next.x;
    localAvatar.root.position.z = next.z;
    if (Math.hypot(dx, dz) > 0.0001) {
      const targetRot = Math.atan2(dx, dz);
      localAvatar.root.rotation.y = lerpAngle(localAvatar.root.rotation.y, targetRot, 1 - Math.exp(-10 * dt));
    }
    localAvatar.walk += dt * ((keys.has("shiftleft") || keys.has("shiftright")) ? 11 : 8.2);
  }
  localAvatar.moving = moving;
  localAvatar.blend = THREE.MathUtils.lerp(localAvatar.blend, moving ? 1 : 0, 1 - Math.exp(-12 * dt));

  if (poseTimer < 900) {
    poseTimer -= dt;
    if (poseTimer <= 0 && !["idle", "dance", "sit", "hold"].includes(localAvatar.pose)) {
      localAvatar.pose = "idle";
    }
  }

  sendTimer -= dt;
  if (socket && socket.readyState === 1 && sendTimer <= 0) {
    sendTimer = 0.05;
    socket.send(JSON.stringify({
      type: "state",
      x: localAvatar.root.position.x,
      z: localAvatar.root.position.z,
      rot: localAvatar.root.rotation.y,
      moving,
      pose: localAvatar.pose,
    }));
  }
}

function updateRemote(dt) {
  if (!partner) return;
  remoteAvatar.root.position.x = THREE.MathUtils.lerp(remoteAvatar.root.position.x, partner.x, 1 - Math.pow(0.001, dt));
  remoteAvatar.root.position.z = THREE.MathUtils.lerp(remoteAvatar.root.position.z, partner.z, 1 - Math.pow(0.001, dt));
  remoteAvatar.root.rotation.y = lerpAngle(remoteAvatar.root.rotation.y, partner.rot, 1 - Math.pow(0.001, dt));
  if (remoteAvatar.moving) remoteAvatar.walk += dt * 8.2;
  remoteAvatar.blend = THREE.MathUtils.lerp(remoteAvatar.blend, remoteAvatar.moving ? 1 : 0, 1 - Math.pow(0.0002, dt));
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function damp(current, target, dt, speed = 10) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-speed * dt));
}

function animateAvatar(avatar, t, dt) {
  avatar.poseTime = (avatar.poseTime || 0) + dt;
  const p = avatar.poseTime;
  const walk = avatar.walk;
  const move = avatar.blend;
  const swing = Math.sin(walk) * move;
  const swingOpp = Math.sin(walk + Math.PI) * move;
  const kneeL = Math.max(0, Math.sin(walk + 0.6)) * 0.9 * move;
  const kneeR = Math.max(0, Math.sin(walk + Math.PI + 0.6)) * 0.9 * move;
  const girl = avatar.role === "girl";

  let hipY = 0.98 + Math.sin(t * 1.6) * 0.014 + Math.abs(Math.sin(walk)) * 0.04 * move;
  let spineX = 0.05 * move;
  let spineY = swing * 0.1;
  let spineZ = 0;
  let headX = Math.sin(t * 1.3) * 0.035;
  let headY = 0;
  let lShoulderX = swingOpp * 0.62;
  let rShoulderX = swing * 0.62;
  let lShoulderZ = 0.1;
  let rShoulderZ = -0.1;
  let lElbow = 0.22 + move * 0.14;
  let rElbow = 0.22 + move * 0.14;
  let lHipX = swing * 0.68;
  let rHipX = swingOpp * 0.68;
  let lKnee = kneeL;
  let rKnee = kneeR;
  let rootY = 0;

  if (avatar.pose === "idle" && !move) {
    lShoulderZ = 0.12 + Math.sin(t * 1.2) * 0.03;
    rShoulderZ = -0.12 - Math.sin(t * 1.2) * 0.03;
    headY = Math.sin(t * 0.7) * 0.05;
  }

  if (avatar.pose === "dance") {
    const beat = t * 7.1;
    hipY = 0.98 + Math.abs(Math.sin(beat)) * 0.08;
    spineY = Math.sin(beat * 0.5) * 0.28;
    spineZ = Math.sin(beat) * 0.08;
    lShoulderZ = 1.15 + Math.sin(beat) * 0.35;
    rShoulderZ = -1.15 - Math.cos(beat) * 0.35;
    lShoulderX = -0.55 + Math.sin(beat * 0.5) * 0.35;
    rShoulderX = -0.55 + Math.cos(beat * 0.5) * 0.35;
    lElbow = 0.55 + Math.sin(beat) * 0.2;
    rElbow = 0.55 + Math.cos(beat) * 0.2;
    lHipX = Math.sin(beat) * 0.38;
    rHipX = -Math.sin(beat) * 0.38;
    lKnee = Math.max(0, Math.sin(beat)) * 0.45;
    rKnee = Math.max(0, -Math.sin(beat)) * 0.45;
    headY = Math.sin(beat * 0.5) * 0.15;
    rootY = Math.abs(Math.sin(beat)) * 0.06;
  }

  if (avatar.pose === "wave") {
    rShoulderZ = -2.05;
    rShoulderX = -0.15 + Math.sin(t * 11) * 0.12;
    rElbow = 0.35 + Math.sin(t * 11) * 0.7;
    headY = 0.18;
    spineY = 0.12;
  }

  if (avatar.pose === "hold") {
    const reach = girl ? -0.95 : -1.05;
    lShoulderX = reach;
    rShoulderX = -0.25;
    lShoulderZ = 0.55;
    rShoulderZ = -0.12;
    lElbow = 0.15;
    rElbow = 0.25;
    headX = 0.06;
    headY = 0.08;
    spineX = 0.08;
  }

  if (avatar.pose === "hug") {
    const wrap = Math.min(1, p * 2.2);
    lShoulderX = -1.15 * wrap;
    rShoulderX = -1.15 * wrap;
    lShoulderZ = 0.55 * wrap;
    rShoulderZ = -0.55 * wrap;
    lElbow = 0.85 * wrap;
    rElbow = 0.85 * wrap;
    headX = 0.16 * wrap;
    spineX = 0.18 * wrap;
    hipY = 0.98 + Math.sin(t * 2) * 0.01;
  }

  if (avatar.pose === "kiss") {
    const lean = Math.min(1, p * 1.8);
    spineX = 0.28 * lean;
    headX = 0.32 * lean;
    headY = girl ? 0.08 : -0.06;
    lShoulderX = -0.95 * lean;
    rShoulderX = -0.85 * lean;
    lShoulderZ = 0.28;
    rShoulderZ = -0.22;
    lElbow = 0.45;
    rElbow = 0.4;
    hipY = 0.99;
  }

  if (avatar.pose === "twirl") {
    avatar.root.rotation.y += dt * (girl ? 5.4 : 1.6);
    lShoulderZ = girl ? 1.35 : 0.2;
    rShoulderZ = girl ? -1.35 : -0.9;
    rShoulderX = girl ? -0.2 : -1.05;
    lShoulderX = girl ? -0.2 : -0.3;
    hipY = 1.02 + Math.sin(t * 8) * 0.02;
    spineY = Math.sin(t * 8) * 0.12;
    rootY = girl ? 0.04 : 0;
  }

  if (avatar.pose === "sit") {
    hipY = 0.58;
    lHipX = -1.42;
    rHipX = -1.42;
    lKnee = 1.42;
    rKnee = 1.42;
    lShoulderX = -0.15;
    rShoulderX = -0.15;
    lShoulderZ = 0.18;
    rShoulderZ = -0.18;
    spineX = 0.06;
    headX = 0.04;
  }

  avatar.hips.position.y = damp(avatar.hips.position.y, hipY, dt, 12);
  avatar.spine.rotation.x = damp(avatar.spine.rotation.x, spineX, dt, 10);
  avatar.spine.rotation.y = damp(avatar.spine.rotation.y, spineY, dt, 10);
  avatar.spine.rotation.z = damp(avatar.spine.rotation.z, spineZ, dt, 10);
  avatar.head.rotation.x = damp(avatar.head.rotation.x, headX, dt, 10);
  avatar.head.rotation.y = damp(avatar.head.rotation.y, headY, dt, 10);
  avatar.leftArm.shoulder.rotation.x = damp(avatar.leftArm.shoulder.rotation.x, lShoulderX, dt, 12);
  avatar.rightArm.shoulder.rotation.x = damp(avatar.rightArm.shoulder.rotation.x, rShoulderX, dt, 12);
  avatar.leftArm.shoulder.rotation.z = damp(avatar.leftArm.shoulder.rotation.z, lShoulderZ, dt, 12);
  avatar.rightArm.shoulder.rotation.z = damp(avatar.rightArm.shoulder.rotation.z, rShoulderZ, dt, 12);
  avatar.leftArm.elbow.rotation.x = damp(avatar.leftArm.elbow.rotation.x, lElbow, dt, 12);
  avatar.rightArm.elbow.rotation.x = damp(avatar.rightArm.elbow.rotation.x, rElbow, dt, 12);
  avatar.leftLeg.hip.rotation.x = damp(avatar.leftLeg.hip.rotation.x, lHipX, dt, 14);
  avatar.rightLeg.hip.rotation.x = damp(avatar.rightLeg.hip.rotation.x, rHipX, dt, 14);
  avatar.leftLeg.knee.rotation.x = damp(avatar.leftLeg.knee.rotation.x, lKnee, dt, 14);
  avatar.rightLeg.knee.rotation.x = damp(avatar.rightLeg.knee.rotation.x, rKnee, dt, 14);
  avatar.root.position.y = damp(avatar.root.position.y, rootY, dt, 10);

  if (avatar.hips.userData.skirt) {
    const swirl = avatar.pose === "twirl" || avatar.pose === "dance" ? 0.22 : 0.12;
    avatar.hips.userData.skirt.rotation.z = damp(avatar.hips.userData.skirt.rotation.z, swing * swirl + Math.sin(t * 2) * 0.03, dt, 8);
  }
  if (avatar.hairFall) {
    const bounce = avatar.pose === "dance" || avatar.pose === "twirl" ? 0.22 : 0.1;
    avatar.hairFall.rotation.x = damp(avatar.hairFall.rotation.x, 0.1 + move * 0.14 + Math.sin(t * 2.4) * bounce, dt, 6);
    avatar.hairFall.rotation.z = damp(avatar.hairFall.rotation.z, swing * 0.14, dt, 6);
  }
}

function updateCamera(dt) {
  const target = localAvatar.root.position;
  let dist = 4.6;
  const height = 2.05 + cameraPitch * 1.55;
  const ox = Math.sin(cameraYaw) * dist;
  const oz = Math.cos(cameraYaw) * dist;
  let scale = 1;
  const maxX = 13.15;
  const maxZ = 8.15;
  if (Math.abs(target.x + ox) > maxX && Math.abs(ox) > 0.001) {
    scale = Math.min(scale, (maxX - Math.abs(target.x)) / Math.abs(ox));
  }
  if (Math.abs(target.z + oz) > maxZ && Math.abs(oz) > 0.001) {
    scale = Math.min(scale, (maxZ - Math.abs(target.z)) / Math.abs(oz));
  }
  scale = THREE.MathUtils.clamp(scale, 0.28, 1);
  const desired = new THREE.Vector3(target.x + ox * scale, height, target.z + oz * scale);
  cameraTarget.lerp(desired, 1 - Math.exp(-10 * dt));
  camera.position.copy(cameraTarget);
  cameraLook.lerp(new THREE.Vector3(target.x, 1.45, target.z), 1 - Math.exp(-12 * dt));
  camera.lookAt(cameraLook);
}

function renderFrameList() {
  ui.frameList.innerHTML = "";
  frames.forEach((frame, i) => {
    const btn = document.createElement("button");
    btn.className = "frame-pick" + (selectedFrame === i ? " selected" : "");
    const preview = document.createElement("canvas");
    preview.width = 160;
    preview.height = 80;
    const pctx = preview.getContext("2d");
    if (frame.photo) {
      const img = new Image();
      img.onload = () => pctx.drawImage(img, 0, 0, 160, 80);
      img.src = frame.photo;
    } else {
      pctx.drawImage(paintingTexture(i).image, 0, 0, 160, 80);
    }
    btn.appendChild(preview);
    btn.appendChild(document.createTextNode(frame.caption));
    btn.addEventListener("click", () => {
      selectedFrame = i;
      ui.captionInput.value = frame.caption;
      renderFrameList();
    });
    ui.frameList.appendChild(btn);
  });
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 900;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

function sendFrame(id) {
  if (socket && socket.readyState === 1) {
    socket.send(JSON.stringify({ type: "frame", id, caption: frames[id].caption, photo: frames[id].photo }));
  }
}

function loop() {
  const dt = Math.min(0.033, clock.getDelta());
  const t = clock.elapsedTime;
  updateLocal(dt);
  updateRemote(dt);
  animateAvatar(localAvatar, t, dt);
  if (remoteAvatar.root.visible) animateAvatar(remoteAvatar, t, dt);
  updateHearts(dt);
  if (playing) updateCamera(dt);
  const close = closeEnough();
  document.querySelectorAll("#action-bar .needs-close").forEach((btn) => {
    btn.disabled = !close;
  });
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  requestAnimationFrame(loop);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener("keydown", (evt) => {
  const code = evt.code.toLowerCase();
  if (code.startsWith("arrow") || ["keyw", "keya", "keys", "keyd", "space"].includes(code)) {
    if (!typingInField()) evt.preventDefault();
  }
  keys.add(code);
});
window.addEventListener("keyup", (evt) => keys.delete(evt.code.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

viewport.addEventListener("pointerdown", (evt) => {
  if (evt.target.closest("button, input, aside, header, nav")) return;
  dragging = true;
  lastPointer = { x: evt.clientX, y: evt.clientY };
});
window.addEventListener("pointerup", () => {
  dragging = false;
});
window.addEventListener("pointermove", (evt) => {
  if (!dragging) return;
  cameraYaw -= (evt.clientX - lastPointer.x) * 0.005;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + (evt.clientY - lastPointer.y) * 0.003, 0.04, 0.68);
  lastPointer = { x: evt.clientX, y: evt.clientY };
});

document.getElementById("role-girl").addEventListener("click", () => {
  selectedRole = "girl";
  document.getElementById("role-girl").classList.add("selected");
  document.getElementById("role-boy").classList.remove("selected");
});
document.getElementById("role-boy").addEventListener("click", () => {
  selectedRole = "boy";
  document.getElementById("role-boy").classList.add("selected");
  document.getElementById("role-girl").classList.remove("selected");
});
document.getElementById("create-btn").addEventListener("click", createRoom);
document.getElementById("join-btn").addEventListener("click", joinRoom);
document.getElementById("enter-alone").addEventListener("click", enterMuseum);
document.getElementById("copy-btn").addEventListener("click", async () => {
  const invite = `${location.origin}${location.pathname}?room=${roomCode}`;
  try {
    await navigator.clipboard.writeText(`Join my Museum Date. Code: ${roomCode}\n${invite}`);
    document.getElementById("copy-btn").textContent = "Copied";
  } catch {
    document.getElementById("copy-btn").textContent = roomCode;
  }
});
document.getElementById("help-btn").addEventListener("click", () => ui.help.classList.remove("hidden"));
document.getElementById("close-help").addEventListener("click", () => ui.help.classList.add("hidden"));
document.getElementById("curator-btn").addEventListener("click", () => {
  ui.curator.classList.remove("hidden");
  ui.captionInput.value = frames[selectedFrame].caption;
  renderFrameList();
});
document.getElementById("close-curator").addEventListener("click", () => ui.curator.classList.add("hidden"));
document.getElementById("save-caption").addEventListener("click", () => {
  frames[selectedFrame].caption = ui.captionInput.value.trim() || paintings[selectedFrame].caption;
  sendFrame(selectedFrame);
  renderFrameList();
});
document.getElementById("reset-frame").addEventListener("click", () => {
  frames[selectedFrame].photo = null;
  frames[selectedFrame].caption = paintings[selectedFrame].caption;
  ui.captionInput.value = frames[selectedFrame].caption;
  applyFrameTexture(selectedFrame);
  sendFrame(selectedFrame);
  renderFrameList();
});
ui.photoInput.addEventListener("change", async () => {
  const file = ui.photoInput.files[0];
  if (!file) return;
  frames[selectedFrame].photo = await compressImage(file);
  applyFrameTexture(selectedFrame);
  sendFrame(selectedFrame);
  renderFrameList();
  ui.photoInput.value = "";
});
document.querySelectorAll("#action-bar button").forEach((btn) => {
  btn.addEventListener("click", () => startPose(btn.dataset.action));
});

const params = new URLSearchParams(location.search);
if (params.get("room")) ui.roomCode.value = params.get("room").toUpperCase();

camera.position.set(0, 3, 10);
cameraTarget.copy(camera.position);
renderFrameList();
loop();
