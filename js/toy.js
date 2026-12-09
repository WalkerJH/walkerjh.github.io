import * as THREE from "three";

const canvas = document.getElementById("toy-canvas");

if (canvas) {
  initToy(canvas);
}

function initToy(canvas) {
  const GRID_SIZE = 5;
  const LAYER_COUNT = 3;
  const CUBE_SIZE = 1;
  const CUBE_HEIGHT = 0.8;
  const GAP = 0.15;
  const STEP = CUBE_SIZE + GAP;
  const LAYER_STEP = CUBE_HEIGHT + GAP;
  const GRID_OFFSET = ((GRID_SIZE - 1) * STEP) / 2;

  const HOVER_LIFT = 0.08;
  const PRESS_DEPTH = -0.035;
  const LIFT_SPEED = 18;
  const DESTROY_DURATION = 150;
  const STACK_SLIDE_DURATION = 360;
  const ROTATE_DURATION = 280;

  // Curated, Bauhaus / Teenage Engineering-inspired palette (H, S, L)
  // Ordered so adjacent layers always have strong, inviting contrast.
  const PALETTE = [
    [12, 0.78, 0.56],  // Warm Vermilion (matches site accent)
    [214, 0.76, 0.56], // Crisp Cobalt
    [275, 0.58, 0.54], // Dusty Plum
    [186, 0.64, 0.44], // Deep Teal
    [348, 0.72, 0.56], // Coral Rose
    [245, 0.66, 0.56], // Indigo Periwinkle
    [26, 0.78, 0.50],  // Burnt Terracotta
  ];

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  // --- Scene, Camera, Renderer ---

  const scene = new THREE.Scene();

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const CAMERA_DIST = 20;
  const LOOK_TARGET = new THREE.Vector3(0, -LAYER_STEP, 0);
  camera.position.set(CAMERA_DIST, CAMERA_DIST, CAMERA_DIST);
  camera.lookAt(LOOK_TARGET);

  const pixelRatio = Math.min(window.devicePixelRatio, 2);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(pixelRatio);

  // --- Lighting ---

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xfffcf8, 1.1);
  keyLight.position.set(6, 12, 4);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xe6eef8, 0.4);
  fillLight.position.set(-5, 3, -6);
  scene.add(fillLight);

  // --- Shared Geometry ---

  const boxGeometry = new THREE.BoxGeometry(CUBE_SIZE, CUBE_HEIGHT, CUBE_SIZE);
  const edgesGeometry = new THREE.EdgesGeometry(boxGeometry);

  const PAPER_COLOR = new THREE.Color(0xfffdfb);
  const VELLUM_TINT = 0.16;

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

  function cubeColorsFromBase([baseH, baseS, baseL]) {
    const h = (baseH + (Math.random() - 0.5) * 8 + 360) % 360;
    const s = clamp(baseS + (Math.random() - 0.5) * 0.06, 0.35, 0.94);
    const l = clamp(baseL + (Math.random() - 0.5) * 0.07, 0.38, 0.75);

    const tintColor = new THREE.Color().setHSL(h / 360, s, l);
    const fillColor = PAPER_COLOR.clone().lerp(tintColor, VELLUM_TINT);

    const edgeL = clamp(l * 0.68, 0.3, 0.44);
    const edgeColor = new THREE.Color().setHSL(h / 360, s, edgeL);

    return { fillColor, edgeColor };
  }

  // --- Layer Management ---

  let layerCounter = 0;

  function createLayer(yPosition) {
    const group = new THREE.Group();
    group.position.y = yPosition;

    const currentLayerIndex = layerCounter++;
    const baseColor = nextLayerBaseColor(currentLayerIndex);
    const cubes = [];

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const { fillColor, edgeColor } = cubeColorsFromBase(baseColor);
        const material = new THREE.MeshStandardMaterial({
          color: fillColor,
          emissive: fillColor,
          emissiveIntensity: 0.58,
          roughness: 0.9,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
        const mesh = new THREE.Mesh(boxGeometry, material);

        const edgesMaterial = new THREE.LineBasicMaterial({ color: edgeColor });
        const edges = new THREE.LineSegments(edgesGeometry, edgesMaterial);
        mesh.add(edges);

        mesh.position.set(
          col * STEP - GRID_OFFSET,
          0,
          row * STEP - GRID_OFFSET
        );
        mesh.userData = {
          row,
          col,
          destroyStart: 0,
          edgesMaterial,
        };
        group.add(mesh);
        cubes.push(mesh);
      }
    }

    worldGroup.add(group);

    return {
      group,
      cubes,
      destroying: [],
    };
  }

  function createStack(offsetY = 0) {
    const stack = [];
    for (let i = 0; i < LAYER_COUNT; i++) {
      stack.push(createLayer(-i * LAYER_STEP + offsetY));
    }
    return stack;
  }

  let layers = createStack(0);
  let incomingLayers = null;

  let isTransitioning = false;
  let transitionStart = 0;

  // --- Rotation Controls ---

  const rotateButton = document.getElementById("toy-rotate");
  let rotationFrom = 0;
  let rotationTo = 0;
  let rotationStart = 0;
  let isRotating = false;

  function rotateView() {
    rotationTo += Math.PI / 2;

    if (reducedMotionQuery.matches) {
      worldGroup.rotation.y = rotationTo;
      isRotating = false;
      return;
    }

    rotationFrom = worldGroup.rotation.y;
    rotationStart = performance.now();
    isRotating = true;
  }

  if (rotateButton) {
    rotateButton.addEventListener("click", rotateView);
  }

  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable) {
      return;
    }
    if (event.key === "r" || event.key === "R") {
      rotateView();
    }
  });

  // --- Interaction State ---

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const counterEl = document.getElementById("toy-counter");
  let blocksRemoved = 0;

  let hoveredCube = null;
  let pointerDownCube = null;
  let isPointerDown = false;
  let isDragging = false;

  function updatePointerCoords(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function getActiveCubes() {
    const active = [];
    for (const layer of layers) {
      for (const cube of layer.cubes) {
        active.push(cube);
      }
    }
    return active;
  }

  function pickCube(event) {
    if (isTransitioning) return null;

    const activeCubes = getActiveCubes();
    if (activeCubes.length === 0) return null;

    updatePointerCoords(event);
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(activeCubes, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  function destroyCube(cube) {
    const ownerLayer = layers.find((layer) => layer.cubes.includes(cube));
    if (!ownerLayer) return;

    const index = ownerLayer.cubes.indexOf(cube);
    ownerLayer.cubes.splice(index, 1);

    if (hoveredCube === cube) {
      hoveredCube = null;
      canvas.style.cursor = "default";
    }

    cube.material.transparent = true;
    cube.userData.edgesMaterial.transparent = true;
    cube.userData.destroyStart = performance.now();
    ownerLayer.destroying.push(cube);

    blocksRemoved += 1;
    if (counterEl) {
      counterEl.textContent = blocksRemoved;
    }
  }

  function checkStackCleared() {
    if (
      !isTransitioning &&
      layers.every(
        (layer) => layer.cubes.length === 0 && layer.destroying.length === 0
      )
    ) {
      startStackTransition();
    }
  }

  function startStackTransition() {
    for (const layer of layers) {
      worldGroup.remove(layer.group);
    }

    resetPointerState();
    incomingLayers = createStack(-LAYER_COUNT * LAYER_STEP);
    isTransitioning = true;
    transitionStart = performance.now();
  }

  // --- Pointer Events ---

  function resetPointerState() {
    hoveredCube = null;
    pointerDownCube = null;
    isPointerDown = false;
    isDragging = false;
    canvas.style.cursor = "default";
  }

  canvas.addEventListener("pointermove", (event) => {
    const hit = pickCube(event);

    if (isPointerDown && hit !== pointerDownCube) {
      if (!isDragging && pointerDownCube) {
        destroyCube(pointerDownCube);
        pointerDownCube = null;
      }
      if (hit) {
        isDragging = true;
        destroyCube(hit);
      }
    }

    if (hit !== hoveredCube) {
      hoveredCube = hit;
      canvas.style.cursor = hoveredCube ? "pointer" : "default";
    }
  });

  canvas.addEventListener("pointerleave", resetPointerState);
  canvas.addEventListener("pointercancel", resetPointerState);

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    isPointerDown = true;
    isDragging = false;
    pointerDownCube = pickCube(event);
  });

  canvas.addEventListener("pointerup", (event) => {
    if (event.button !== 0) return;

    if (!isDragging && pointerDownCube) {
      const releasedCube = pickCube(event);
      if (releasedCube === pointerDownCube) {
        destroyCube(releasedCube);
      }
    }

    isPointerDown = false;
    isDragging = false;
    pointerDownCube = null;
  });

  // --- Resize Handling ---

  const EDGE_PAD = 0.08;
  const LEFT_EXTENT = (GRID_OFFSET + CUBE_SIZE / 2) * Math.SQRT2 + EDGE_PAD;
  const MIN_HALF_W = LEFT_EXTENT;
  const MIN_HALF_H = 3.9;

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
  }

  const resizeObserver = new ResizeObserver(updateSize);
  resizeObserver.observe(canvas);
  updateSize();

  // --- Animation Loop ---

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  let lastFrameTime = 0;
  let isReady = false;

  function animate(now) {
    requestAnimationFrame(animate);

    const dt = lastFrameTime
      ? Math.min((now - lastFrameTime) / 1000, 0.05)
      : 1 / 60;
    lastFrameTime = now;

    // 1. World rotation animation
    if (isRotating) {
      const t = Math.min(1, (now - rotationStart) / ROTATE_DURATION);
      const eased = easeOutCubic(t);
      worldGroup.rotation.y = rotationFrom + (rotationTo - rotationFrom) * eased;

      if (t >= 1) {
        worldGroup.rotation.y = rotationTo;
        isRotating = false;
      }
    }

    // 2. Hover lift and press depth on active cubes across all layers
    const liftBlend = 1 - Math.exp(-LIFT_SPEED * dt);
    for (const layer of layers) {
      for (const cube of layer.cubes) {
        let targetY = 0;
        if (cube === pointerDownCube && cube === hoveredCube) {
          targetY = PRESS_DEPTH;
        } else if (cube === hoveredCube) {
          targetY = HOVER_LIFT;
        }

        cube.position.y += (targetY - cube.position.y) * liftBlend;
      }
    }

    // 3. Destruction animations across all layers
    let anyDestroyed = false;
    for (const layer of layers) {
      if (layer.destroying.length === 0) continue;

      for (let i = layer.destroying.length - 1; i >= 0; i--) {
        const cube = layer.destroying[i];
        const t = Math.min(
          1,
          (now - cube.userData.destroyStart) / DESTROY_DURATION
        );
        const eased = easeOutCubic(t);
        const scale = Math.max(0.001, 1 - eased);

        cube.scale.setScalar(scale);
        cube.material.opacity = 1 - eased;
        cube.userData.edgesMaterial.opacity = 1 - eased;

        if (t >= 1) {
          layer.group.remove(cube);
          cube.material.dispose();
          cube.userData.edgesMaterial.dispose();
          layer.destroying.splice(i, 1);
          anyDestroyed = true;
        }
      }
    }

    if (anyDestroyed) {
      checkStackCleared();
    }

    // 4. New 3-layer stack slide-up transition
    if (isTransitioning) {
      const t = reducedMotionQuery.matches
        ? 1
        : Math.min(1, (now - transitionStart) / STACK_SLIDE_DURATION);
      const eased = easeOutCubic(t);
      const slideOffset = (1 - eased) * (LAYER_COUNT * LAYER_STEP);

      for (let i = 0; i < incomingLayers.length; i++) {
        incomingLayers[i].group.position.y = -i * LAYER_STEP - slideOffset;
      }

      if (t >= 1) {
        layers = incomingLayers;
        incomingLayers = null;
        isTransitioning = false;
      }
    }

    renderer.render(scene, camera);

    if (!isReady) {
      isReady = true;
      canvas.dataset.ready = "";
    }
  }

  requestAnimationFrame(animate);
}
