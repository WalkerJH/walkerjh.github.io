import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const canvas = document.getElementById("toy-canvas");

if (canvas) {
  initToy(canvas);
}

function initToy(canvas) {
  const GRID_SIZE = 5;
  const CUBE_SIZE = 1;
  const GAP = 0.15;
  const STEP = CUBE_SIZE + GAP;
  const LAYER_STEP = CUBE_SIZE + GAP;
  const GRID_OFFSET = ((GRID_SIZE - 1) * STEP) / 2;

  const HOVER_LIFT = 0.1;
  const DESTROY_DURATION = 150;
  const LAYER_SLIDE_DURATION = 300;
  const RARE_CHANCE = 1 / (GRID_SIZE * GRID_SIZE);

  // Curated, Bauhaus / Teenage Engineering-inspired palette (H, S, L)
  // Ordered so adjacent layers always have strong, inviting contrast.
  const PALETTE = [
    [12, 0.78, 0.56],  // Warm Vermilion (matches site accent)
    [214, 0.76, 0.56], // Crisp Cobalt
    [46, 0.94, 0.66],  // Sunny Marigold
    [168, 0.62, 0.46], // Seafoam Teal
    [348, 0.72, 0.62], // Coral Rose
    [245, 0.66, 0.64], // Soft Periwinkle
    [152, 0.54, 0.52], // Fresh Mint
  ];

  // --- Scene, Camera, Renderer ---

  const scene = new THREE.Scene();

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const CAMERA_DIST = 20;
  const LOOK_TARGET = new THREE.Vector3(0, -LAYER_STEP * 0.45, 0);
  camera.position.set(CAMERA_DIST, CAMERA_DIST, CAMERA_DIST);
  camera.lookAt(LOOK_TARGET);

  const pixelRatio = Math.min(window.devicePixelRatio, 2);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
  });
  renderer.setPixelRatio(pixelRatio);

  const renderTarget = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());

  // --- Lighting ---

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xfffcf8, 1.1);
  keyLight.position.set(6, 12, 4);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xe6eef8, 0.4);
  fillLight.position.set(-5, 3, -6);
  scene.add(fillLight);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const brassEnvMap = pmremGenerator.fromScene(
    new RoomEnvironment(),
    0.22
  ).texture;
  pmremGenerator.dispose();

  // --- Shared Geometry ---

  const cubeGeometry = new RoundedBoxGeometry(
    CUBE_SIZE,
    CUBE_SIZE,
    CUBE_SIZE,
    3,
    0.08
  );

  // --- Color Generation ---

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function nextLayerBaseColor(layerIndex) {
    const [h, s, l] = PALETTE[layerIndex % PALETTE.length];
    if (layerIndex === 0) {
      return [h, s, l];
    }

    const hueJitter = (Math.random() - 0.5) * 10;
    const satJitter = (Math.random() - 0.5) * 0.06;
    const lightJitter = (Math.random() - 0.5) * 0.05;

    return [
      (h + hueJitter + 360) % 360,
      clamp(s + satJitter, 0.35, 0.92),
      clamp(l + lightJitter, 0.4, 0.72),
    ];
  }

  function cubeColorFromBase([baseH, baseS, baseL]) {
    const h = (baseH + (Math.random() - 0.5) * 8 + 360) % 360;
    const s = clamp(baseS + (Math.random() - 0.5) * 0.06, 0.35, 0.94);
    const l = clamp(baseL + (Math.random() - 0.5) * 0.07, 0.38, 0.75);
    return new THREE.Color().setHSL(h / 360, s, l);
  }

  function createRareMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0xc8b46d,
      metalness: 0.8,
      roughness: 0.36,
      envMap: brassEnvMap,
      envMapIntensity: 1.0,
      emissive: 0x262312,
      emissiveIntensity: 0.08,
    });
  }

  // --- Layer Management ---

  let layerCounter = 0;

  function createLayer(yPosition) {
    const group = new THREE.Group();
    group.position.y = yPosition;

    const currentLayerIndex = layerCounter++;
    const allowRare = currentLayerIndex > 0;
    const baseColor = nextLayerBaseColor(currentLayerIndex);
    const cubes = [];

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const isRare = allowRare && Math.random() < RARE_CHANCE;
        const material = isRare
          ? createRareMaterial()
          : new THREE.MeshStandardMaterial({
              color: cubeColorFromBase(baseColor),
              roughness: 0.55,
              metalness: 0.05,
            });
        const mesh = new THREE.Mesh(cubeGeometry, material);
        mesh.position.set(
          col * STEP - GRID_OFFSET,
          0,
          row * STEP - GRID_OFFSET
        );
        mesh.userData = {
          isRare,
          destroyStart: 0,
        };
        group.add(mesh);
        cubes.push(mesh);
      }
    }

    scene.add(group);

    return {
      group,
      cubes,
      destroying: [],
    };
  }

  let topLayer = createLayer(0);
  let bottomLayer = createLayer(-LAYER_STEP);
  let incomingLayer = null;

  let isTransitioning = false;
  let transitionStart = 0;

  // --- Interaction State ---

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const hintEl = document.querySelector(".toy-hint");
  const statsEl = document.querySelector(".toy-stats");
  const counterEl = document.getElementById("toy-counter");
  const rareCounterEl = document.getElementById("toy-rare-counter");
  let blocksRemoved = 0;
  let rareBlocksFound = 0;

  let hoveredCube = null;
  let pointerDownCube = null;

  function updatePointerCoords(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function pickTopCube(event) {
    if (isTransitioning || topLayer.cubes.length === 0) return null;

    updatePointerCoords(event);
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(topLayer.cubes, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  function destroyCube(cube) {
    const index = topLayer.cubes.indexOf(cube);
    if (index === -1) return;

    topLayer.cubes.splice(index, 1);
    if (hoveredCube === cube) {
      hoveredCube = null;
      canvas.style.cursor = "default";
    }

    cube.material.transparent = true;
    cube.userData.destroyStart = performance.now();
    topLayer.destroying.push(cube);

    blocksRemoved += 1;
    if (counterEl) {
      counterEl.textContent = `Blocks removed: ${blocksRemoved}`;
    }

    if (cube.userData.isRare) {
      rareBlocksFound += 1;
      if (rareCounterEl) {
        rareCounterEl.textContent = `Rare blocks found: ${rareBlocksFound}`;
      }
    }
  }

  function checkLayerCleared() {
    if (
      !isTransitioning &&
      topLayer.cubes.length === 0 &&
      topLayer.destroying.length === 0
    ) {
      startLayerTransition();
    }
  }

  function startLayerTransition() {
    isTransitioning = true;
    transitionStart = performance.now();
    hoveredCube = null;
    canvas.style.cursor = "default";
    incomingLayer = createLayer(-2 * LAYER_STEP);
  }

  // --- Pointer Events ---

  canvas.addEventListener("pointermove", (event) => {
    const hit = pickTopCube(event);
    if (hit !== hoveredCube) {
      hoveredCube = hit;
      canvas.style.cursor = hoveredCube ? "pointer" : "default";
    }
  });

  canvas.addEventListener("pointerleave", () => {
    hoveredCube = null;
    pointerDownCube = null;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointerDownCube = pickTopCube(event);
  });

  canvas.addEventListener("pointerup", (event) => {
    if (event.button !== 0 || !pointerDownCube) return;

    const releasedCube = pickTopCube(event);
    if (releasedCube === pointerDownCube) {
      destroyCube(releasedCube);
    }

    pointerDownCube = null;
  });

  // --- Resize Handling ---

  const LEFT_EXTENT = (GRID_OFFSET + CUBE_SIZE / 2) * Math.SQRT2;
  const MIN_HALF_W = LEFT_EXTENT;
  const MIN_HALF_H = 5.2;

  const gridBox = new THREE.Box3(
    new THREE.Vector3(
      -(GRID_OFFSET + CUBE_SIZE / 2),
      -LAYER_STEP - CUBE_SIZE / 2,
      -(GRID_OFFSET + CUBE_SIZE / 2)
    ),
    new THREE.Vector3(
      GRID_OFFSET + CUBE_SIZE / 2,
      CUBE_SIZE / 2,
      GRID_OFFSET + CUBE_SIZE / 2
    )
  );
  const projVec = new THREE.Vector3();

  function updateOverlayPositions(width, height) {
    if (!hintEl && !statsEl) return;

    camera.updateMatrixWorld();

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const x of [gridBox.min.x, gridBox.max.x]) {
      for (const y of [gridBox.min.y, gridBox.max.y]) {
        for (const z of [gridBox.min.z, gridBox.max.z]) {
          projVec.set(x, y, z).project(camera);
          const px = (projVec.x * 0.5 + 0.5) * width;
          const py = (-projVec.y * 0.5 + 0.5) * height;
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        }
      }
    }

    if (hintEl) {
      hintEl.style.left = `${Math.max(0, minX)}px`;
      hintEl.style.top = `${Math.max(0, minY)}px`;
    }
    if (statsEl) {
      statsEl.style.right = `${Math.max(0, width - maxX)}px`;
      statsEl.style.bottom = `${Math.max(0, height - maxY)}px`;
    }
  }

  function updateSize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    const aspect = width / height;
    let halfW;
    let halfH;

    if (aspect >= MIN_HALF_W / MIN_HALF_H) {
      halfH = MIN_HALF_H;
      halfW = MIN_HALF_H * aspect;
    } else {
      halfW = MIN_HALF_W;
      halfH = MIN_HALF_W / aspect;
    }

    camera.left = -LEFT_EXTENT;
    camera.right = -LEFT_EXTENT + 2 * halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    updateOverlayPositions(width, height);
  }

  const resizeObserver = new ResizeObserver(updateSize);
  resizeObserver.observe(canvas);
  updateSize();

  // --- Animation Loop ---

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function animate(now) {
    requestAnimationFrame(animate);

    // 1. Hover lift on active top-layer cubes
    const liftFactor = 0.22;
    for (const cube of topLayer.cubes) {
      const targetY = cube === hoveredCube ? HOVER_LIFT : 0;
      cube.position.y += (targetY - cube.position.y) * liftFactor;
    }

    // 2. Destruction animations
    if (topLayer.destroying.length > 0) {
      for (let i = topLayer.destroying.length - 1; i >= 0; i--) {
        const cube = topLayer.destroying[i];
        const t = Math.min(
          1,
          (now - cube.userData.destroyStart) / DESTROY_DURATION
        );
        const eased = easeOutCubic(t);
        const scale = Math.max(0.001, 1 - eased);

        cube.scale.setScalar(scale);
        cube.material.opacity = 1 - eased;

        if (t >= 1) {
          topLayer.group.remove(cube);
          cube.material.dispose();
          topLayer.destroying.splice(i, 1);
        }
      }

      checkLayerCleared();
    }

    // 3. Layer slide-up transition
    if (isTransitioning) {
      const t = Math.min(1, (now - transitionStart) / LAYER_SLIDE_DURATION);
      const eased = easeOutCubic(t);

      bottomLayer.group.position.y = -LAYER_STEP * (1 - eased);
      incomingLayer.group.position.y = -LAYER_STEP * (2 - eased);

      if (t >= 1) {
        scene.remove(topLayer.group);
        topLayer = bottomLayer;
        topLayer.group.position.y = 0;

        bottomLayer = incomingLayer;
        bottomLayer.group.position.y = -LAYER_STEP;

        incomingLayer = null;
        isTransitioning = false;
      }
    }

    composer.render();
  }

  requestAnimationFrame(animate);
}
