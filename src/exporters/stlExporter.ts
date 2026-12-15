import * as THREE from 'three';

export interface StlExportOptions {
  binary?: boolean;
  disposeAfterExport?: boolean;
  normalTolerance?: number;
  onInvalidNormal?: 'throw' | 'recompute' | 'zero';
  verifyOutwardWinding?: boolean;
}

interface TriangleFacetData {
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
  candidateNormal: THREE.Vector3 | null;
}

interface SerializedFacet {
  normal: THREE.Vector3;
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
}

type DisposableTarget =
  | THREE.Object3D
  | THREE.BufferGeometry
  | THREE.Material
  | THREE.Texture
  | Array<THREE.Material | THREE.Texture>
  | null
  | undefined;

export function disposeThreeResources(target: DisposableTarget): void {
  if (!target) return;

  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();

  const collectTexture = (tex: unknown): void => {
    if (
      tex &&
      typeof tex === 'object' &&
      'dispose' in tex &&
      typeof (tex as { dispose?: unknown }).dispose === 'function'
    ) {
      textures.add(tex as THREE.Texture);
    }
  };

  const collectMaterialTextures = (mat: THREE.Material): void => {
    const record = mat as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (!value) continue;
      if (value instanceof THREE.Texture) {
        collectTexture(value);
      } else if (Array.isArray(value)) {
        for (const item of value) {
          if (item instanceof THREE.Texture) {
            collectTexture(item);
          }
        }
      }
    }
  };

  const collectMaterial = (mat: THREE.Material | THREE.Material[] | null | undefined): void => {
    if (!mat) return;
    if (Array.isArray(mat)) {
      for (const m of mat) collectMaterial(m);
      return;
    }
    if (typeof mat.dispose === 'function') {
      materials.add(mat);
      collectMaterialTextures(mat);
    }
  };

  const collectGeometry = (geom: THREE.BufferGeometry | null | undefined): void => {
    if (geom && typeof geom.dispose === 'function') {
      geometries.add(geom);
    }
  };

  const collectObject = (obj: DisposableTarget): void => {
    if (!obj) return;
    if (Array.isArray(obj)) {
      for (const item of obj) collectObject(item);
      return;
    }
    if (obj instanceof THREE.Texture) {
      collectTexture(obj);
      return;
    }
    if (obj instanceof THREE.Material) {
      collectMaterial(obj);
      return;
    }
    if (obj instanceof THREE.BufferGeometry) {
      collectGeometry(obj);
      return;
    }
    if (obj instanceof THREE.Object3D) {
      obj.traverse((node: THREE.Object3D) => {
        if (node instanceof THREE.Mesh) {
          collectGeometry(node.geometry);
          collectMaterial(node.material);
        }
      });
    }
  };

  collectObject(target);

  for (const tex of textures) {
    try {
      tex.dispose();
    } catch {
      // Ignore disposal errors from already-released GPU textures
    }
  }

  for (const mat of materials) {
    try {
      mat.dispose();
    } catch {
      // Ignore disposal errors from already-released GPU materials
    }
  }

  for (const geom of geometries) {
    try {
      geom.dispose();
    } catch {
      // Ignore disposal errors from already-released GPU buffers
    }
  }
}

function isFiniteVec3(v: THREE.Vector3 | null | undefined): v is THREE.Vector3 {
  return Boolean(
    v &&
      Number.isFinite(v.x) &&
      Number.isFinite(v.y) &&
      Number.isFinite(v.z)
  );
}

function computeTriangleNormal(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  out: THREE.Vector3
): THREE.Vector3 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;

  const acx = c.x - a.x;
  const acy = c.y - a.y;
  const acz = c.z - a.z;

  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;

  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
    return out.set(0, 0, 0);
  }

  const lenSq = nx * nx + ny * ny + nz * nz;
  if (lenSq <= 1e-24) {
    return out.set(0, 0, 0);
  }

  const invLen = 1 / Math.sqrt(lenSq);
  return out.set(nx * invLen, ny * invLen, nz * invLen);
}

export function verifyStlFacetNormal(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  candidateNormal: THREE.Vector3 | null,
  signedVolumeSign = 0,
  tolerance = 1e-3,
  mode: 'throw' | 'recompute' | 'zero' = 'recompute'
): THREE.Vector3 {
  const computed = computeTriangleNormal(a, b, c, new THREE.Vector3());
  const hasCandidate =
    isFiniteVec3(candidateNormal) && candidateNormal.lengthSq() > 1e-24;

  const normal = new THREE.Vector3();
  if (hasCandidate && candidateNormal) {
    normal.copy(candidateNormal);
    const mag = normal.length();
    const isUnitLength = Math.abs(mag - 1) <= tolerance;
    if (!isUnitLength) {
      if (mode === 'throw') {
        throw new Error(`Invalid STL normal magnitude: ${mag}`);
      }
      if (mode === 'zero') {
        normal.set(0, 0, 0);
      } else {
        normal.copy(computed);
      }
    }
  } else {
    if (mode === 'throw') {
      throw new Error('Missing or degenerate STL facet normal');
    }
    if (mode === 'zero') {
      normal.set(0, 0, 0);
    } else {
      normal.copy(computed);
    }
  }

  if (
    normal.lengthSq() > 1e-24 &&
    computed.lengthSq() > 1e-24 &&
    signedVolumeSign < 0
  ) {
    if (normal.dot(computed) < 0) {
      if (mode === 'throw') {
        throw new Error('STL facet normal points inward relative to closed mesh winding');
      }
      if (mode === 'zero') {
        normal.set(0, 0, 0);
      } else {
        normal.negate();
      }
    }
  }

  if (normal.lengthSq() > 1e-24) {
    normal.normalize();
  } else if (mode !== 'zero') {
    normal.copy(computed);
  }

  return normal;
}

function extractTriangles(
  mesh: THREE.Mesh | THREE.BufferGeometry
): TriangleFacetData[] {
  const isMesh = mesh instanceof THREE.Mesh;
  const sourceGeometry = isMesh ? mesh.geometry : mesh;

  if (!(sourceGeometry instanceof THREE.BufferGeometry)) {
    throw new Error('Expected a Three.js Mesh or BufferGeometry.');
  }

  const posAttr = sourceGeometry.getAttribute('position');
  if (!(posAttr instanceof THREE.BufferAttribute) || posAttr.count < 3) {
    throw new Error('Geometry position attribute is missing or has fewer than 3 vertices.');
  }

  const normAttr = sourceGeometry.getAttribute('normal');
  const indexAttr = sourceGeometry.getIndex();
  const matrixWorld = isMesh ? mesh.matrixWorld : new THREE.Matrix4();

  const triangles: TriangleFacetData[] = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();
  const nAvg = new THREE.Vector3();

  const pushTri = (i0: number, i1: number, i2: number): void => {
    vA.fromBufferAttribute(posAttr, i0).applyMatrix4(matrixWorld);
    vB.fromBufferAttribute(posAttr, i1).applyMatrix4(matrixWorld);
    vC.fromBufferAttribute(posAttr, i2).applyMatrix4(matrixWorld);

    if (!isFiniteVec3(vA) || !isFiniteVec3(vB) || !isFiniteVec3(vC)) {
      throw new Error('Encountered non-finite vertex coordinate during STL export.');
    }

    let candidateNormal: THREE.Vector3 | null = null;
    if (normAttr instanceof THREE.BufferAttribute) {
      nA.fromBufferAttribute(normAttr, i0);
      nB.fromBufferAttribute(normAttr, i1);
      nC.fromBufferAttribute(normAttr, i2);
      if (isFiniteVec3(nA) && isFiniteVec3(nB) && isFiniteVec3(nC)) {
        nAvg.copy(nA).add(nB).add(nC);
        if (nAvg.lengthSq() > 1e-24) {
          nAvg.normalize();
          candidateNormal = nAvg.clone();
        }
      }
    }

    triangles.push({
      a: vA.clone(),
      b: vB.clone(),
      c: vC.clone(),
      candidateNormal,
    });
  };

  if (indexAttr) {
    for (let i = 0; i + 2 < indexAttr.count; i += 3) {
      pushTri(indexAttr.getX(i), indexAttr.getX(i + 1), indexAttr.getX(i + 2));
    }
  } else {
    for (let i = 0; i + 2 < posAttr.count; i += 3) {
      pushTri(i, i + 1, i + 2);
    }
  }

  return triangles;
}

function computeSignedVolumeSix(triangles: TriangleFacetData[]): number {
  let sumSix = 0;
  const cross = new THREE.Vector3();
  for (const tri of triangles) {
    cross.crossVectors(tri.b, tri.c);
    sumSix += tri.a.dot(cross);
  }
  return sumSix;
}

function serializeBinaryStl(facets: SerializedFacet[]): ArrayBuffer {
  const triangleCount = facets.length;
  const bufferLength = 84 + triangleCount * 50;
  const arrayBuffer = new ArrayBuffer(bufferLength);
  const view = new DataView(arrayBuffer);

  view.setUint32(80, triangleCount, true);

  let offset = 84;
  for (const facet of facets) {
    const { normal, a, b, c } = facet;
    view.setFloat32(offset + 0, normal.x, true);
    view.setFloat32(offset + 4, normal.y, true);
    view.setFloat32(offset + 8, normal.z, true);

    view.setFloat32(offset + 12, a.x, true);
    view.setFloat32(offset + 16, a.y, true);
    view.setFloat32(offset + 20, a.z, true);

    view.setFloat32(offset + 24, b.x, true);
    view.setFloat32(offset + 28, b.y, true);
    view.setFloat32(offset + 32, b.z, true);

    view.setFloat32(offset + 36, c.x, true);
    view.setFloat32(offset + 40, c.y, true);
    view.setFloat32(offset + 44, c.z, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return arrayBuffer;
}

function serializeAsciiStl(facets: SerializedFacet[]): string {
  const lines = ['solid exported_mesh'];
  for (const facet of facets) {
    const { normal, a, b, c } = facet;
    lines.push(`  facet normal ${normal.x} ${normal.y} ${normal.z}`);
    lines.push('    outer loop');
    lines.push(`      vertex ${a.x} ${a.y} ${a.z}`);
    lines.push(`      vertex ${b.x} ${b.y} ${b.z}`);
    lines.push(`      vertex ${c.x} ${c.y} ${c.z}`);
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push('endsolid exported_mesh');
  return lines.join('\n');
}

export function exportMeshToStl(
  mesh: THREE.Mesh | THREE.BufferGeometry,
  options: StlExportOptions = {}
): ArrayBuffer | string {
  const binary = options.binary !== undefined ? options.binary : true;
  const disposeAfterExport = Boolean(options.disposeAfterExport);
  const normalTolerance =
    typeof options.normalTolerance === 'number' && Number.isFinite(options.normalTolerance)
      ? options.normalTolerance
      : 1e-3;
  const onInvalidNormal = options.onInvalidNormal ?? 'recompute';
  const verifyOutwardWinding =
    options.verifyOutwardWinding !== undefined ? options.verifyOutwardWinding : true;

  try {
    const triangles = extractTriangles(mesh);
    const signedVolumeSix = verifyOutwardWinding ? computeSignedVolumeSix(triangles) : 0;
    const volumeSign = signedVolumeSix < -1e-9 ? -1 : signedVolumeSix > 1e-9 ? 1 : 0;

    const facets: SerializedFacet[] = triangles.map((tri) => {
      const normal = verifyStlFacetNormal(
        tri.a,
        tri.b,
        tri.c,
        tri.candidateNormal,
        volumeSign,
        normalTolerance,
        onInvalidNormal
      );
      return {
        normal,
        a: tri.a,
        b: tri.b,
        c: tri.c,
      };
    });

    return binary ? serializeBinaryStl(facets) : serializeAsciiStl(facets);
  } finally {
    if (disposeAfterExport) {
      disposeThreeResources(mesh);
    }
  }
}