import * as THREE from 'three';
import { BuildingFootprint } from './types';

export class SnowGrid {
  public readonly gridRes = 88;
  public readonly worldSize: number;
  public readonly cellSize: number;
  public readonly geometry: THREE.PlaneGeometry;
  public readonly mesh: THREE.Mesh;

  private depth: Float32Array;
  private clearableMask: Uint8Array;
  private totalClearable = 0;
  private clearedCount = 0;

  constructor(
    worldSize: number,
    buildings: BuildingFootprint[],
    snowDepthMultiplier: number,
    snowTexture: THREE.Texture
  ) {
    this.worldSize = worldSize;
    this.cellSize = worldSize / (this.gridRes - 1);

    const count = this.gridRes * this.gridRes;
    this.depth = new Float32Array(count);
    this.clearableMask = new Uint8Array(count);

    this.geometry = new THREE.PlaneGeometry(
      worldSize,
      worldSize,
      this.gridRes - 1,
      this.gridRes - 1
    );
    this.geometry.rotateX(-Math.PI / 2);

    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(count * 3);

    const half = worldSize / 2;

    for (let iz = 0; iz < this.gridRes; iz++) {
      for (let ix = 0; ix < this.gridRes; ix++) {
        const idx = iz * this.gridRes + ix;
        const wx = posAttr.getX(idx);
        const wz = posAttr.getZ(idx);

        // Check if inside any building/park footprint or outside inner fence margin
        let blocked =
          Math.abs(wx) > half - 0.85 || Math.abs(wz) > half - 0.85;

        if (!blocked) {
          for (const b of buildings) {
            if (
              Math.abs(wx - b.x) < b.w / 2 + 0.65 &&
              Math.abs(wz - b.z) < b.d / 2 + 0.65
            ) {
              blocked = true;
              break;
            }
          }
        }

        if (blocked) {
          this.clearableMask[idx] = 0;
          this.depth[idx] = 0;
          posAttr.setY(idx, -0.06);
          colors[idx * 3] = 0.88;
          colors[idx * 3 + 1] = 0.93;
          colors[idx * 3 + 2] = 0.99;
        } else {
          this.clearableMask[idx] = 1;
          this.totalClearable++;
          // Organic gentle snow wave variation
          const wave =
            0.85 +
            0.16 * Math.sin(wx * 0.28 + wz * 0.19) +
            0.09 * Math.cos(wx * 0.55 - wz * 0.42);
          const d = Math.max(0.55, wave * snowDepthMultiplier);
          this.depth[idx] = d;
          posAttr.setY(idx, 0.02 + d * 0.24);
          colors[idx * 3] = 0.95;
          colors[idx * 3 + 1] = 0.975;
          colors[idx * 3 + 2] = 1.0;
        }
      }
    }

    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      map: snowTexture,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.02,
    });

    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
  }

  public getClearedPct(): number {
    if (this.totalClearable === 0) return 100;
    return Math.min(100, (this.clearedCount / this.totalClearable) * 100);
  }

  public getSnowDepthAt(wx: number, wz: number): number {
    const half = this.worldSize / 2;
    const fx = ((wx + half) / this.worldSize) * (this.gridRes - 1);
    const fz = ((wz + half) / this.worldSize) * (this.gridRes - 1);
    const ix = Math.max(0, Math.min(this.gridRes - 1, Math.round(fx)));
    const iz = Math.max(0, Math.min(this.gridRes - 1, Math.round(fz)));
    return this.depth[iz * this.gridRes + ix];
  }

  public plowCircle(
    wx: number,
    wz: number,
    radius: number,
    sideX: number,
    sideZ: number,
    pushBerms: boolean
  ): number {
    const half = this.worldSize / 2;
    const minIx = Math.max(
      0,
      Math.floor(((wx - radius - 0.6 + half) / this.worldSize) * (this.gridRes - 1))
    );
    const maxIx = Math.min(
      this.gridRes - 1,
      Math.ceil(((wx + radius + 0.6 + half) / this.worldSize) * (this.gridRes - 1))
    );
    const minIz = Math.max(
      0,
      Math.floor(((wz - radius - 0.6 + half) / this.worldSize) * (this.gridRes - 1))
    );
    const maxIz = Math.min(
      this.gridRes - 1,
      Math.ceil(((wz + radius + 0.6 + half) / this.worldSize) * (this.gridRes - 1))
    );

    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const colorAttr = this.geometry.attributes.color as THREE.BufferAttribute;
    const rSq = radius * radius;
    const bermR = radius + 0.62;
    const bermRSq = bermR * bermR;

    let newlyCleared = 0;
    let dirty = false;

    for (let iz = minIz; iz <= maxIz; iz++) {
      for (let ix = minIx; ix <= maxIx; ix++) {
        const idx = iz * this.gridRes + ix;
        if (this.clearableMask[idx] === 0) continue;

        const vx = posAttr.getX(idx);
        const vz = posAttr.getZ(idx);
        const dx = vx - wx;
        const dz = vz - wz;
        const distSq = dx * dx + dz * dz;

        const currentDepth = this.depth[idx];

        if (distSq <= rSq) {
          if (currentDepth > 0.01) {
            this.depth[idx] = 0;
            this.clearedCount++;
            newlyCleared++;
            posAttr.setY(idx, -0.055);
            colorAttr.setXYZ(idx, 0.72, 0.83, 0.94);
            dirty = true;
          }
        } else if (pushBerms && currentDepth > 0.05 && distSq <= bermRSq) {
          // Push subtle snow berm along lateral plow edges
          const sideDot = Math.abs(dx * sideX + dz * sideZ);
          if (sideDot > radius * 0.45 && currentDepth < 1.38) {
            const newDepth = Math.min(1.38, currentDepth + 0.06);
            this.depth[idx] = newDepth;
            posAttr.setY(idx, 0.02 + newDepth * 0.26);
            colorAttr.setXYZ(idx, 0.89, 0.945, 1.0);
            dirty = true;
          }
        }
      }
    }

    if (dirty) {
      posAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
      this.updatePatchNormals(minIx, maxIx, minIz, maxIz);
    }

    return newlyCleared;
  }

  private updatePatchNormals(
    minIx: number,
    maxIx: number,
    minIz: number,
    maxIz: number
  ): void {
    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const normAttr = this.geometry.attributes.normal as THREE.BufferAttribute;
    const step2 = this.cellSize * 2;

    const sx = Math.max(1, minIx - 1);
    const ex = Math.min(this.gridRes - 2, maxIx + 1);
    const sz = Math.max(1, minIz - 1);
    const ez = Math.min(this.gridRes - 2, maxIz + 1);

    for (let iz = sz; iz <= ez; iz++) {
      for (let ix = sx; ix <= ex; ix++) {
        const hL = posAttr.getY(iz * this.gridRes + (ix - 1));
        const hR = posAttr.getY(iz * this.gridRes + (ix + 1));
        const hD = posAttr.getY((iz - 1) * this.gridRes + ix);
        const hU = posAttr.getY((iz + 1) * this.gridRes + ix);

        let nx = hL - hR;
        let ny = step2;
        let nz = hD - hU;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        normAttr.setXYZ(iz * this.gridRes + ix, nx, ny, nz);
      }
    }
    normAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
