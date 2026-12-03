import * as THREE from 'three';
import { BuildingFootprint, PlowUpgrades } from './types';
import { createContactShadowTexture, createStripedAwningTexture } from './textures';

export interface SnowplowRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  bladeGroup: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  bladeMain: THREE.Mesh;
  beaconSpinner: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  chainMeshes: THREE.Mesh[];
  turboStacks: THREE.Group;
  spreaderGroup: THREE.Group;
  spreaderDisc: THREE.Mesh;
  applyUpgrades: (upgrades: PlowUpgrades) => void;
}

export function createSnowplowTruck(): SnowplowRig {
  const root = new THREE.Group();

  // Grounding contact shadow directly beneath truck
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 4.8),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  // Materials with deliberate roughness/metalness contrast
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x252c38,
    roughness: 0.78,
    metalness: 0.45,
  });
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xd94832, // Cozy cardinal-tangerine winter service red
    roughness: 0.24,
    metalness: 0.15,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const trimCreamMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.45,
    metalness: 0.05,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1a283b,
    roughness: 0.08,
    metalness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.16,
    metalness: 0.92,
  });
  const bladeYellowMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2a72b,
    roughness: 0.32,
    metalness: 0.2,
    clearcoat: 0.4,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.88,
    metalness: 0.05,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffd275,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const woodBedMat = new THREE.MeshStandardMaterial({
    color: 0x8a5a36,
    roughness: 0.76,
    metalness: 0.04,
  });
  const chainGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe5b84b,
    roughness: 0.25,
    metalness: 0.88,
  });

  // 1. Primary steel chassis rail
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 3.25), frameMat);
  chassis.position.set(0, 0.56, 0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  chassisGroup.add(chassis);

  // Rear bumper & front heavy mount
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 0.24), chromeMat);
  rearBumper.position.set(0, 0.54, 1.72);
  rearBumper.castShadow = true;
  chassisGroup.add(rearBumper);

  // 2. Sculpted hood & cab body (ExtrudeGeometry with bevels for cozy retro truck look)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.68, 1.5), cabPaintMat);
  cabBody.position.set(0, 0.98, -0.35);
  cabBody.castShadow = true;
  cabBody.receiveShadow = true;
  chassisGroup.add(cabBody);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 0.86), cabPaintMat);
  hood.position.set(0, 0.9, -1.25);
  hood.castShadow = true;
  chassisGroup.add(hood);

  // Cream grille & trim stripe
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.08), chromeMat);
  grille.position.set(0, 0.88, -1.69);
  chassisGroup.add(grille);

  const cabCabin = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.62, 1.06), cabPaintMat);
  cabCabin.position.set(0, 1.56, -0.25);
  cabCabin.castShadow = true;
  chassisGroup.add(cabCabin);

  // Cozy cream roof cap
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.14, 1.14), trimCreamMat);
  roofCap.position.set(0, 1.9, -0.25);
  roofCap.castShadow = true;
  chassisGroup.add(roofCap);

  // 3. Windshield + side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.08), glassMat);
  windshield.position.set(0, 1.56, -0.77);
  windshield.rotation.x = -0.14;
  chassisGroup.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.49, 0.36, 0.78), glassMat);
  sideWindows.position.set(0, 1.58, -0.25);
  chassisGroup.add(sideWindows);

  // 4. Flatbed cargo box with wooden side rails
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.24, 1.32), cabPaintMat);
  bedFloor.position.set(0, 0.82, 1.02);
  bedFloor.castShadow = true;
  chassisGroup.add(bedFloor);

  const railGeo = new THREE.BoxGeometry(0.1, 0.32, 1.28);
  const leftRail = new THREE.Mesh(railGeo, woodBedMat);
  leftRail.position.set(-0.76, 1.08, 1.02);
  leftRail.castShadow = true;
  chassisGroup.add(leftRail);

  const rightRail = new THREE.Mesh(railGeo, woodBedMat);
  rightRail.position.set(0.76, 1.08, 1.02);
  rightRail.castShadow = true;
  chassisGroup.add(rightRail);

  const backRail = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 0.1), woodBedMat);
  backRail.position.set(0, 1.08, 1.62);
  backRail.castShadow = true;
  chassisGroup.add(backRail);

  // 5. Headlights & Amber Beacon Lightbar
  const hlGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12);
  hlGeo.rotateX(Math.PI / 2);
  const hlLeft = new THREE.Mesh(hlGeo, headlightMat);
  hlLeft.position.set(-0.56, 0.88, -1.69);
  chassisGroup.add(hlLeft);

  const hlRight = new THREE.Mesh(hlGeo, headlightMat);
  hlRight.position.set(0.56, 0.88, -1.69);
  chassisGroup.add(hlRight);

  const beaconBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.24), frameMat);
  beaconBase.position.set(0, 2.0, -0.25);
  chassisGroup.add(beaconBase);

  const beaconSpinner = new THREE.Group();
  beaconSpinner.position.set(0, 2.1, -0.25);
  const beaconGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.18, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffaa22,
      emissive: 0xff8800,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    })
  );
  beaconSpinner.add(beaconGlass);
  const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.06), headlightMat);
  beaconSpinner.add(beaconBar);
  chassisGroup.add(beaconSpinner);

  // 6. Upgradeable Twin Chrome Turbo Exhaust Stacks
  const turboStacks = new THREE.Group();
  const stackGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.05, 10);
  const stackL = new THREE.Mesh(stackGeo, chromeMat);
  stackL.position.set(-0.68, 1.5, 0.42);
  stackL.castShadow = true;
  const stackR = new THREE.Mesh(stackGeo, chromeMat);
  stackR.position.set(0.68, 1.5, 0.42);
  stackR.castShadow = true;
  turboStacks.add(stackL, stackR);
  turboStacks.visible = false;
  chassisGroup.add(turboStacks);

  // 7. Upgradeable Rear Heated Salt Spreader
  const spreaderGroup = new THREE.Group();
  const hopper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.28, 0.62, 6),
    new THREE.MeshStandardMaterial({
      color: 0xe67e22,
      roughness: 0.38,
      metalness: 0.25,
    })
  );
  hopper.position.set(0, 1.24, 1.15);
  hopper.castShadow = true;
  spreaderGroup.add(hopper);

  const spreaderDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.07, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff6a00,
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.7,
    })
  );
  spreaderDisc.position.set(0, 0.56, 1.75);
  spreaderGroup.add(spreaderDisc);
  spreaderGroup.visible = false;
  chassisGroup.add(spreaderGroup);

  // 8. 4 Chunky Wheels + Steering Pivots + Upgradeable Snow Chains
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const chainMeshes: THREE.Mesh[] = [];

  const wheelPositions: [number, number, number, boolean][] = [
    [-0.86, 0.42, -1.08, true],
    [0.86, 0.42, -1.08, true],
    [-0.86, 0.44, 1.02, false],
    [0.86, 0.44, 1.02, false],
  ];

  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const chainGeo = new THREE.TorusGeometry(0.41, 0.045, 6, 14);
  chainGeo.rotateY(Math.PI / 2);

  for (const [wx, wy, wz, isFront] of wheelPositions) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    root.add(steerPivot);
    if (isFront) frontSteerPivots.push(steerPivot);

    const wheelGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const chain = new THREE.Mesh(chainGeo, chainGoldMat);
    chain.visible = false;
    chainMeshes.push(chain);

    wheelGroup.add(tire, rim, chain);
    steerPivot.add(wheelGroup);
    wheels.push(wheelGroup);
  }

  // 9. Articulated Curved Front Snowplow Blade
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.42, -2.02);
  root.add(bladeGroup);

  // Hydraulic A-frame push arms
  const pushArmGeo = new THREE.BoxGeometry(0.14, 0.12, 0.72);
  const pushArmL = new THREE.Mesh(pushArmGeo, frameMat);
  pushArmL.position.set(-0.48, 0.08, 0.34);
  pushArmL.rotation.y = 0.22;
  const pushArmR = new THREE.Mesh(pushArmGeo, frameMat);
  pushArmR.position.set(0.48, 0.08, 0.34);
  pushArmR.rotation.y = -0.22;
  bladeGroup.add(pushArmL, pushArmR);

  // Curved moldboard profile extruded horizontally
  const moldShape = new THREE.Shape();
  moldShape.moveTo(0, -0.32);
  moldShape.quadraticCurveTo(-0.24, 0.06, -0.04, 0.44);
  moldShape.lineTo(0.1, 0.44);
  moldShape.quadraticCurveTo(-0.08, 0.06, 0.14, -0.32);
  moldShape.closePath();

  const bladeMainGeo = new THREE.ExtrudeGeometry(moldShape, {
    steps: 1,
    depth: 2.5,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  bladeMainGeo.rotateY(Math.PI / 2);
  bladeMainGeo.center();

  const bladeMain = new THREE.Mesh(bladeMainGeo, bladeYellowMat);
  bladeMain.position.set(0, 0.06, -0.04);
  bladeMain.castShadow = true;
  bladeMain.receiveShadow = true;
  bladeGroup.add(bladeMain);

  // Rubber bottom scraper edge
  const scraper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 0.12), rubberMat);
  scraper.position.set(0, -0.3, -0.05);
  bladeGroup.add(scraper);

  // Articulated Side Wings (scale out with Blade Width upgrade)
  const wingGeo = new THREE.BoxGeometry(0.65, 0.68, 0.14);
  const leftWing = new THREE.Mesh(wingGeo, bladeYellowMat);
  leftWing.position.set(-1.38, 0.05, -0.14);
  leftWing.rotation.y = 0.34;
  leftWing.castShadow = true;

  const rightWing = new THREE.Mesh(wingGeo, bladeYellowMat);
  rightWing.position.set(1.38, 0.05, -0.14);
  rightWing.rotation.y = -0.34;
  rightWing.castShadow = true;

  bladeGroup.add(leftWing, rightWing);

  // Slight angled plow tilt for authentic snow-casting silhouette
  bladeGroup.rotation.y = 0.09;

  const applyUpgrades = (upgrades: PlowUpgrades) => {
    const widthScale = 1 + (upgrades.bladeWidth - 1) * 0.22;
    bladeMain.scale.set(widthScale, 1, 1);
    scraper.scale.set(widthScale, 1, 1);

    const wingOffset = 1.32 * widthScale;
    leftWing.position.x = -wingOffset;
    rightWing.position.x = wingOffset;
    leftWing.visible = upgrades.bladeWidth >= 2;
    rightWing.visible = upgrades.bladeWidth >= 2;
    const wingScale = 0.75 + (upgrades.bladeWidth - 2) * 0.28;
    leftWing.scale.set(Math.max(0.75, wingScale), 1, 1);
    rightWing.scale.set(Math.max(0.75, wingScale), 1, 1);

    turboStacks.visible = upgrades.enginePower >= 2;
    spreaderGroup.visible = upgrades.saltSpreader >= 1;

    for (const c of chainMeshes) {
      c.visible = upgrades.driftGrip >= 2;
    }
  };

  return {
    root,
    chassisGroup,
    bladeGroup,
    leftWing,
    rightWing,
    bladeMain,
    beaconSpinner,
    wheels,
    frontSteerPivots,
    chainMeshes,
    turboStacks,
    spreaderGroup,
    spreaderDisc,
    applyUpgrades,
  };
}

const COTTAGE_PALETTES = [
  { wall: 0xd9cbb8, roof: 0x6f4338, trim: 0xf4efe6 }, // Warm cream & cedar roof
  { wall: 0xb95f4c, roof: 0x3b4859, trim: 0xf2e9dc }, // Cozy brick & slate
  { wall: 0x739389, roof: 0x4c3a32, trim: 0xf5efe6 }, // Sage timber & dark brown
  { wall: 0xc99c63, roof: 0x563932, trim: 0xfaf4e8 }, // Honey ochre & mahogany
];

export function createTownBuilding(
  spec: BuildingFootprint,
  maxAnisotropy: number
): { group: THREE.Group; chimneyTop: THREE.Vector3 | null } {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);

  const pal = COTTAGE_PALETTES[spec.colorVariant % COTTAGE_PALETTES.length];
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.78,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c6675,
    roughness: 0.88,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: pal.wall,
    roughness: 0.72,
    metalness: 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: pal.roof,
    roughness: 0.65,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trim,
    roughness: 0.55,
    metalness: 0.04,
  });
  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffaa44,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });

  // Raised stone sidewalk curb platform (bottom-center pivoted at y=0)
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w + 1.1, 0.16, spec.d + 1.1),
    stoneMat
  );
  curb.position.y = 0.08;
  curb.receiveShadow = true;
  curb.castShadow = true;
  group.add(curb);

  if (spec.style === 'fountain') {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(spec.w * 0.4, spec.w * 0.44, 0.62, 16), stoneMat);
    basin.position.y = 0.47;
    basin.castShadow = true;
    basin.receiveShadow = true;
    group.add(basin);

    const iceWater = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.w * 0.35, spec.w * 0.35, 0.1, 16),
      new THREE.MeshStandardMaterial({
        color: 0x9bd2f2,
        roughness: 0.18,
        metalness: 0.25,
      })
    );
    iceWater.position.y = 0.75;
    group.add(iceWater);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.9, 12), stoneMat);
    pillar.position.y = 1.4;
    pillar.castShadow = true;
    group.add(pillar);

    const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.4, 0.42, 14), stoneMat);
    topBowl.position.y = 2.35;
    topBowl.castShadow = true;
    group.add(topBowl);

    const snowCap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.16, 14), snowMat);
    snowCap.position.y = 2.6;
    group.add(snowCap);

    return { group, chimneyTop: null };
  }

  if (spec.style === 'park') {
    // Cozy fenced snow park block with gazebo/bench + pines
    const snowMound = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w + 0.4, 0.24, spec.d + 0.4),
      snowMat
    );
    snowMound.position.y = 0.26;
    snowMound.receiveShadow = true;
    group.add(snowMound);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a32, roughness: 0.8 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 0.7), woodMat);
    bench.position.set(0, 0.56, 1.2);
    bench.castShadow = true;
    group.add(bench);

    // 3 layered pines inside the park block
    const pineOffsets: [number, number, number][] = [
      [-spec.w * 0.25, -spec.d * 0.22, 1.05],
      [spec.w * 0.22, -spec.d * 0.18, 0.88],
      [spec.w * 0.18, spec.d * 0.24, 0.95],
    ];
    for (const [px, pz, scale] of pineOffsets) {
      const tree = createPineTreeGroup(scale);
      tree.position.set(px, 0.36, pz);
      group.add(tree);
    }

    return { group, chimneyTop: null };
  }

  // Standard architectural building (cottage, bakery, clocktower, grocer)
  const w = spec.w * 0.82;
  const d = spec.d * 0.82;
  const wallH = spec.style === 'clocktower' ? 5.2 : spec.style === 'bakery' ? 3.5 : 3.1;

  const baseWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
  baseWall.position.y = 0.16 + wallH / 2;
  baseWall.castShadow = true;
  baseWall.receiveShadow = true;
  group.add(baseWall);

  // Corner timber trims
  const trimPostGeo = new THREE.BoxGeometry(0.28, wallH + 0.04, 0.28);
  const corners: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ];
  for (const [cx, cz] of corners) {
    const post = new THREE.Mesh(trimPostGeo, trimMat);
    post.position.set(cx, 0.16 + wallH / 2, cz);
    group.add(post);
  }

  // Warm glowing windows on all 4 facades
  const winGeo = new THREE.BoxGeometry(0.95, 1.05, 0.1);
  const frameGeo = new THREE.BoxGeometry(1.12, 1.22, 0.06);
  const winY = 0.16 + wallH * 0.48;

  for (const zSign of [-1, 1]) {
    for (const xOff of [-w * 0.24, w * 0.24]) {
      const frame = new THREE.Mesh(frameGeo, trimMat);
      frame.position.set(xOff, winY, zSign * (d / 2 + 0.02));
      group.add(frame);

      const pane = new THREE.Mesh(winGeo, warmWindowMat);
      pane.position.set(xOff, winY, zSign * (d / 2 + 0.04));
      group.add(pane);
    }
  }

  for (const xSign of [-1, 1]) {
    const frame = new THREE.Mesh(frameGeo, trimMat);
    frame.rotation.y = Math.PI / 2;
    frame.position.set(xSign * (w / 2 + 0.02), winY, 0);
    group.add(frame);

    const pane = new THREE.Mesh(winGeo, warmWindowMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.set(xSign * (w / 2 + 0.04), winY, 0);
    group.add(pane);
  }

  // Cozy striped awning on bakery / grocer
  if (spec.style === 'bakery' || spec.style === 'grocer') {
    const awningTex = createStripedAwningTexture(
      spec.style === 'bakery' ? '#c94c38' : '#2f6d5c',
      '#f7f2e7',
      maxAnisotropy
    );
    const awningMat = new THREE.MeshStandardMaterial({
      map: awningTex,
      roughness: 0.72,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.14, 1.15), awningMat);
    awning.position.set(0, 1.85, d / 2 + 0.45);
    awning.rotation.x = 0.35;
    awning.castShadow = true;
    group.add(awning);
  }

  // Pitched or Spire Roof + Thick Snow Blanket
  let chimneyTop: THREE.Vector3 | null = null;
  if (spec.style === 'clocktower') {
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.74, 3.2, 4),
      roofMat
    );
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 0.16 + wallH + 1.55;
    spire.castShadow = true;
    group.add(spire);

    const spireSnow = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.76, 3.0, 4),
      snowMat
    );
    spireSnow.rotation.y = Math.PI / 4;
    spireSnow.position.y = 0.16 + wallH + 1.72;
    group.add(spireSnow);

    // Illuminated clock face
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.12, 16),
      warmWindowMat
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 0.16 + wallH - 0.9, d / 2 + 0.04);
    group.add(clockFace);
  } else {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.35, 4),
      roofMat
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.16 + wallH + 1.14;
    roof.castShadow = true;
    group.add(roof);

    const roofSnow = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.79, 2.22, 4),
      snowMat
    );
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.position.y = 0.16 + wallH + 1.28;
    roofSnow.receiveShadow = true;
    group.add(roofSnow);

    // Brick chimney with snow rim
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.55, 0.7), stoneMat);
    chimney.position.set(w * 0.24, 0.16 + wallH + 1.35, -d * 0.18);
    chimney.castShadow = true;
    group.add(chimney);

    chimneyTop = new THREE.Vector3(
      spec.x + w * 0.24,
      0.16 + wallH + 2.25,
      spec.z - d * 0.18
    );
  }

  return { group, chimneyTop };
}

export function createPineTreeGroup(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2e, roughness: 0.88 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f5a47, roughness: 0.78 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.75 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.9, 8), trunkMat);
  trunk.position.y = 0.45;
  trunk.castShadow = true;
  group.add(trunk);

  const tiers: [number, number, number][] = [
    [1.25, 1.4, 1.35],
    [0.95, 1.25, 2.1],
    [0.65, 1.05, 2.75],
  ];

  for (const [r, h, y] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), foliageMat);
    cone.position.y = y;
    cone.castShadow = true;
    group.add(cone);

    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.88, h * 0.55, 8), snowMat);
    snowCap.position.y = y + h * 0.28;
    group.add(snowCap);
  }

  group.scale.setScalar(scale);
  return group;
}

export function createStreetLamp(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262e3a,
    roughness: 0.42,
    metalness: 0.75,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffebba,
    emissive: 0xffb347,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.35, 8), ironMat);
  base.position.y = 0.175;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.9, 8), ironMat);
  pole.position.y = 1.65;
  pole.castShadow = true;
  group.add(pole);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.38, 6), lanternMat);
  lantern.position.y = 3.22;
  group.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 6), ironMat);
  cap.position.y = 3.48;
  group.add(cap);

  return group;
}

export function createPerimeterForest(worldSize: number): THREE.InstancedMesh {
  const half = worldSize / 2;
  const positions: { x: number; z: number; s: number }[] = [];

  // Ring of cozy snow-laden pines outside the wooden town fence
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2 + (Math.random() - 0.5) * 0.06;
    const dist = half + 4.5 + Math.random() * 14;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    positions.push({ x, z, s: 0.85 + Math.random() * 0.45 });
  }
  // Extra corner cluster trees
  for (let i = 0; i < 28; i++) {
    const sx = Math.random() > 0.5 ? 1 : -1;
    const sz = Math.random() > 0.5 ? 1 : -1;
    positions.push({
      x: sx * (half + 4 + Math.random() * 12),
      z: sz * (half + 4 + Math.random() * 12),
      s: 0.9 + Math.random() * 0.4,
    });
  }

  const coneGeo = new THREE.ConeGeometry(1.15, 2.8, 7);
  coneGeo.translate(0, 1.4, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
    metalness: 0.02,
  });

  const instanced = new THREE.InstancedMesh(coneGeo, mat, positions.length);
  instanced.castShadow = true;
  instanced.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  positions.forEach((p, idx) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    dummy.scale.set(p.s, p.s * (0.9 + Math.random() * 0.25), p.s);
    dummy.updateMatrix();
    instanced.setMatrixAt(idx, dummy.matrix);

    // Subtle per-instance evergreen & frosted tint variation
    const tint = 0.88 + Math.random() * 0.24;
    color.setRGB(0.22 * tint, 0.39 * tint, 0.32 * tint);
    instanced.setColorAt(idx, color);
  });

  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  instanced.computeBoundingSphere();
  return instanced;
}

export function createTownPerimeterFence(worldSize: number): THREE.Group {
  const group = new THREE.Group();
  const half = worldSize / 2 + 0.6;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5438, roughness: 0.86 });

  const sides: [number, number, number, number][] = [
    [0, -half, worldSize + 1.2, 0],
    [0, half, worldSize + 1.2, 0],
    [-half, 0, worldSize + 1.2, Math.PI / 2],
    [half, 0, worldSize + 1.2, Math.PI / 2],
  ];

  for (const [x, z, len, rotY] of sides) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.14), woodMat);
    rail.position.set(x, 0.55, z);
    rail.rotation.y = rotY;
    rail.castShadow = true;
    group.add(rail);

    const railLow = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.12), woodMat);
    railLow.position.set(x, 0.28, z);
    railLow.rotation.y = rotY;
    group.add(railLow);
  }

  // Corner wooden bollards
  const postGeo = new THREE.BoxGeometry(0.32, 0.85, 0.32);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(sx * half, 0.425, sz * half);
      post.castShadow = true;
      group.add(post);
    }
  }

  return group;
}
