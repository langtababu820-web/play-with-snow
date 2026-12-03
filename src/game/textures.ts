import * as THREE from 'three';
import { BuildingFootprint } from './types';

export function createRoadSurfaceTexture(
  worldSize: number,
  buildings: BuildingFootprint[],
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base winter wet dark asphalt
  ctx.fillStyle = '#2b3442';
  ctx.fillRect(0, 0, size, size);

  // Subtle asphalt grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 36 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 14})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle cozy cobblestone grid lines across streets
  ctx.strokeStyle = 'rgba(20, 26, 36, 0.25)';
  ctx.lineWidth = 1;
  const step = 16;
  for (let i = 0; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Warm dashed road lane lines along major axes
  const pxPerUnit = size / worldSize;
  const half = worldSize / 2;

  ctx.save();
  ctx.strokeStyle = 'rgba(229, 185, 92, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 14]);

  // Center cross lanes
  ctx.beginPath();
  ctx.moveTo(size / 2, 24);
  ctx.lineTo(size / 2, size - 24);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(24, size / 2);
  ctx.lineTo(size - 24, size / 2);
  ctx.stroke();
  ctx.restore();

  // Outer perimeter curb trim
  ctx.strokeStyle = '#607087';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);

  // Cobblestone plazas and sidewalk aprons around each building footprint
  for (const b of buildings) {
    const cx = (b.x + half) * pxPerUnit;
    const cz = (b.z + half) * pxPerUnit;
    const bw = (b.w + 2.2) * pxPerUnit;
    const bd = (b.d + 2.2) * pxPerUnit;

    // Stone sidewalk apron
    ctx.fillStyle = '#536071';
    ctx.fillRect(cx - bw / 2, cz - bd / 2, bw, bd);

    ctx.strokeStyle = '#758599';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - bw / 2, cz - bd / 2, bw, bd);

    // Crosswalk stripes near corners
    ctx.fillStyle = 'rgba(235, 241, 248, 0.42)';
    for (let s = -2; s <= 2; s++) {
      ctx.fillRect(cx + s * 10 - 3, cz - bd / 2 - 14, 6, 10);
      ctx.fillRect(cx + s * 10 - 3, cz + bd / 2 + 4, 6, 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSnowSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f3f8ff';
  ctx.fillRect(0, 0, size, size);

  // Soft snow drift mottling + crisp ice crystal sparkles
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 2.5;
    const shade = Math.random() > 0.45 ? 'rgba(255,255,255,0.65)' : 'rgba(205,224,245,0.45)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(10, 18, 30, 0.55)');
  grad.addColorStop(0.55, 'rgba(10, 18, 30, 0.25)');
  grad.addColorStop(1, 'rgba(10, 18, 30, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStripedAwningTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const stripes = 8;
  const w = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w, canvas.height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
