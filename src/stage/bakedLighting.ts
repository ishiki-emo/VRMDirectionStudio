import * as THREE from "three";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import type { GLTFParser } from "three/addons/loaders/GLTFLoader.js";

/**
 * Unity で焼いたライティング（ライトマップ＋リフレクションプローブ）を three.js で再現する。
 * WebVRMTracker(src/bakedLighting.ts)から複製し、three 0.172 のシェーダーに合わせたもの。
 * GLB は WebVRMTracker の Unity 書き出し(ノードの extras.webvrmtracker)を前提にする。
 *
 * - ライトマップ：GLB に半精度 EXR で埋め込まれたものを読み、ノードごとの scale/offset で貼る
 * - プローブ：位置と影響範囲（ボックス）だけ受け取り、映り込みの画像はこちらでキューブカメラで撮る
 *   （ライトマップを貼った背景を撮るので、明るさがそろう）。ボックス投影で部屋の形に合わせて映り込みを補正する
 * - 焼いたライトを使う面は、ステージのライト（アバター用）を受けないようシェーダーを書き換える
 */

export interface ProbeInfo {
  name: string;
  /** モデル（glTF のシーン）座標 */
  position: THREE.Vector3;
  box: THREE.Box3;
}

interface LightmapRef {
  index: number;
  scaleOffset: [number, number, number, number];
}

/** プローブ 1 つ分のシェーダー用の値（このプローブを使う全マテリアルで共有） */
interface ProbeUniforms {
  envMap?: THREE.Texture;
  bpWorldToLocal: { value: THREE.Matrix4 };
  bpLocalToWorldRot: { value: THREE.Matrix3 };
  bpBoxMin: { value: THREE.Vector3 };
  bpBoxMax: { value: THREE.Vector3 };
  bpProbePos: { value: THREE.Vector3 };
}

type Ext = {
  lightmaps?: ({ bufferView: number; width: number; height: number; name?: string } | null)[];
  probes?: { name: string; position: number[]; boxCenter: number[]; boxSize: number[] }[];
  volume?: Record<string, Record<string, unknown>>;
};

const PROBE_SIZE = 128;

export class BakedLighting {
  readonly lightmaps: (THREE.DataTexture | null)[] = [];
  readonly probes: ProbeInfo[] = [];
  /** HDRP の物理単位のライトマップを表示用の明るさにする倍率（Volume の固定露出から） */
  readonly exposure: number;
  private readonly meshLightmap = new Map<THREE.Mesh, LightmapRef>();
  private readonly meshProbe = new Map<THREE.Mesh, number>();
  private readonly uniforms: ProbeUniforms[] = [];
  private readonly envTargets: (THREE.WebGLRenderTarget | null)[] = [];
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly cubeTarget = new THREE.WebGLCubeRenderTarget(PROBE_SIZE, { type: THREE.HalfFloatType });
  private readonly cubeCamera = new THREE.CubeCamera(0.05, 1000, this.cubeTarget);

  private constructor(
    private readonly model: THREE.Object3D,
    private readonly renderer: THREE.WebGLRenderer,
    ext: Ext,
    lightmaps: (THREE.DataTexture | null)[],
  ) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.lightmaps = lightmaps;
    for (const p of ext.probes ?? []) {
      const c = new THREE.Vector3().fromArray(p.boxCenter);
      const s = new THREE.Vector3().fromArray(p.boxSize);
      this.probes.push({
        name: p.name,
        position: new THREE.Vector3().fromArray(p.position),
        box: new THREE.Box3().setFromCenterAndSize(c, s),
      });
      this.uniforms.push({
        bpWorldToLocal: { value: new THREE.Matrix4() },
        bpLocalToWorldRot: { value: new THREE.Matrix3() },
        bpBoxMin: { value: new THREE.Box3().setFromCenterAndSize(c, s).min },
        bpBoxMax: { value: new THREE.Box3().setFromCenterAndSize(c, s).max },
        bpProbePos: { value: new THREE.Vector3().fromArray(p.position) },
      });
    }
    this.exposure = exposureFromVolume(ext.volume) ?? exposureFromLightmaps(lightmaps);

    // メッシュごとのライトマップと、使うプローブを決める
    model.updateMatrixWorld(true);
    const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
    model.traverse((o) => {
      const lm = o.userData as { lightmap?: number; lightmapScaleOffset?: number[] };
      const meshes: THREE.Mesh[] = [];
      o.traverse((c) => (c as THREE.Mesh).isMesh && meshes.push(c as THREE.Mesh));
      if (typeof lm.lightmap === "number" && lm.lightmapScaleOffset && this.lightmaps[lm.lightmap]) {
        for (const m of meshes) {
          if (m.geometry.getAttribute("uv1")) {
            this.meshLightmap.set(m, { index: lm.lightmap, scaleOffset: lm.lightmapScaleOffset as LightmapRef["scaleOffset"] });
          }
        }
      }
      if ((o as THREE.Mesh).isMesh && this.probes.length) {
        const mesh = o as THREE.Mesh;
        mesh.geometry.computeBoundingBox();
        const center = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).applyMatrix4(toModel);
        this.meshProbe.set(mesh, this.pickProbe(center));
      }
    });
  }

  /** GLB に埋め込まれた焼いたライティングを読む。無ければ undefined */
  static async fromGLTF(model: THREE.Object3D, parser: GLTFParser, renderer: THREE.WebGLRenderer) {
    let ext: Ext | undefined;
    model.traverse((o) => {
      const e = (o.userData as { webvrmtracker?: Ext }).webvrmtracker;
      if (e && (e.lightmaps || e.probes) && !ext) ext = e;
    });
    if (!ext) return undefined;
    const exr = new EXRLoader().setDataType(THREE.HalfFloatType);
    const lightmaps = await Promise.all(
      (ext.lightmaps ?? []).map(async (lm) => {
        if (!lm) return null;
        try {
          const buf = (await parser.getDependency("bufferView", lm.bufferView)) as ArrayBuffer;
          const d = exr.parse(buf);
          const tex = new THREE.DataTexture(d.data as Uint16Array, d.width, d.height, d.format, d.type);
          tex.colorSpace = THREE.LinearSRGBColorSpace;
          tex.flipY = false;
          tex.channel = 1;
          tex.magFilter = THREE.LinearFilter;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.generateMipmaps = true;
          tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.name = lm.name ?? "lightmap";
          tex.needsUpdate = true;
          return tex;
        } catch (e) {
          console.warn("ライトマップを読めませんでした", lm.name, e);
          return null;
        }
      }),
    );
    return new BakedLighting(model, renderer, ext, lightmaps);
  }

  get hasLightmaps() {
    return this.meshLightmap.size > 0;
  }

  private pickProbe(p: THREE.Vector3) {
    let best = 0;
    let bestScore = Infinity;
    this.probes.forEach((probe, i) => {
      const inside = probe.box.containsPoint(p);
      const size = probe.box.getSize(new THREE.Vector3());
      // 中にあれば小さい（＝その部屋専用の）プローブを優先、外なら近い順
      const score = inside ? size.x * size.y * size.z : 1e12 + probe.box.distanceToPoint(p);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }

  /**
   * 焼いたライティング用のマテリアルを作る（元のマテリアルから色・テクスチャ・質感を引き継ぐ）
   * @param brightness 明るさの倍率
   */
  makeMaterial(mesh: THREE.Mesh, src: THREE.Material, brightness: number): THREE.Material {
    const s = src as THREE.MeshStandardMaterial;
    const m = s.isMeshStandardMaterial
      ? (s.clone() as THREE.MeshStandardMaterial)
      : new THREE.MeshStandardMaterial({
          map: (s as unknown as THREE.MeshBasicMaterial).map ?? null,
          color: (s as unknown as THREE.MeshBasicMaterial).color?.clone(),
          transparent: s.transparent,
          opacity: s.opacity,
          alphaTest: s.alphaTest,
          side: s.side,
        });
    const lm = this.meshLightmap.get(mesh);
    if (lm) {
      const tex = this.lightmaps[lm.index]!.clone(); // 画像は共有、scale/offset だけ別
      const [sx, sy, ox, oy] = lm.scaleOffset;
      tex.repeat.set(sx, sy);
      tex.offset.set(ox, oy);
      tex.channel = 1;
      m.lightMap = tex;
      // three の拡散は 1/π がかかるので π 倍する
      m.lightMapIntensity = Math.PI * this.exposure * brightness;
    }
    const probe = this.meshProbe.get(mesh);
    const u = probe !== undefined ? this.uniforms[probe] : undefined;
    if (u?.envMap) {
      m.envMap = u.envMap;
      m.envMapIntensity = brightness;
    }
    // 発光は表示用の明るさ（0..1）で書き出しているので露出はかけない
    m.emissiveIntensity = brightness;
    const baked = !!lm;
    m.userData.bakedLighting = true;
    m.customProgramCacheKey = () => `baked:${baked}:${!!u?.envMap}`;
    m.onBeforeCompile = (shader) => {
      if (u) Object.assign(shader.uniforms, u);
      patchShader(shader, baked, !!u?.envMap);
    };
    return m;
  }

  /** 背景の配置が変わったときにボックス投影の座標変換を更新する */
  syncTransforms() {
    this.model.updateMatrixWorld(true);
    const worldToLocal = new THREE.Matrix4().copy(this.model.matrixWorld).invert();
    const localToWorldRot = new THREE.Matrix3().setFromMatrix4(this.model.matrixWorld);
    for (const u of this.uniforms) {
      u.bpWorldToLocal.value.copy(worldToLocal);
      u.bpLocalToWorldRot.value.copy(localToWorldRot);
    }
  }

  /**
   * プローブの位置から周りを撮り、映り込み用の画像を作る。
   * 撮る間は背景・空・ライト以外（アバター・ギズモなど）を隠す
   * @param keep 撮影に写してよいもの（背景のグループ・地面投影など）
   */
  capture(scene: THREE.Scene, keep: (o: THREE.Object3D) => boolean) {
    if (!this.probes.length) return false;
    this.syncTransforms();
    const hidden: THREE.Object3D[] = [];
    for (const c of scene.children) {
      if (c.visible && !keep(c) && !(c as THREE.Light).isLight) {
        c.visible = false;
        hidden.push(c);
      }
    }
    const prevTarget = this.renderer.getRenderTarget();
    try {
      this.probes.forEach((p, i) => {
        this.cubeCamera.position.copy(p.position).applyMatrix4(this.model.matrixWorld);
        this.cubeCamera.updateMatrixWorld(true);
        this.cubeCamera.update(this.renderer, scene);
        // 2 回目からは同じ書き出し先を使い回す（マテリアルが持つ画像がそのまま更新される）
        const env = this.pmrem.fromCubemap(
          this.cubeTarget.texture,
          (this.envTargets[i] ?? null) as unknown as THREE.WebGLCubeRenderTarget | null,
        );
        this.envTargets[i] = env;
        this.uniforms[i].envMap = env.texture;
      });
    } finally {
      for (const h of hidden) h.visible = true;
      this.renderer.setRenderTarget(prevTarget);
    }
    this.captured = true;
    return true;
  }

  private captured = false;
  get hasCaptured() {
    return this.captured;
  }

  dispose() {
    for (const t of this.lightmaps) t?.dispose();
    for (const t of this.envTargets) t?.dispose();
    this.cubeTarget.dispose();
    this.pmrem.dispose();
  }
}

/** Volume の固定露出（HDRP）から倍率を出す：1 / (1.2 × 2^EV100) */
function exposureFromVolume(vol?: Record<string, Record<string, unknown>>) {
  const e = vol?.Exposure;
  if (!e || e.active === false) return undefined;
  const mode = typeof e.mode === "number" ? e.mode : 0;
  const comp = typeof e.compensation === "number" ? e.compensation : 0;
  // 0 = Fixed、4 = UsePhysicalCamera（どちらも fixedExposure 相当で近似）
  if ((mode === 0 || mode === 4) && typeof e.fixedExposure === "number") return 1 / (1.2 * 2 ** (e.fixedExposure - comp));
  // 自動露出は limitMin..limitMax の中ほどで近似
  if (typeof e.limitMin === "number" && typeof e.limitMax === "number") {
    return 1 / (1.2 * 2 ** ((e.limitMin + e.limitMax) / 2 - comp));
  }
  return undefined;
}

/** 露出の指定が無いとき：ライトマップの平均がほどよい明るさになる倍率 */
function exposureFromLightmaps(maps: (THREE.DataTexture | null)[]) {
  let sum = 0;
  let n = 0;
  for (const t of maps) {
    if (!t) continue;
    const d = t.image.data as Uint16Array;
    for (let i = 0; i < d.length; i += 4 * 97) {
      sum += THREE.DataUtils.fromHalfFloat(d[i + 1]);
      n++;
    }
  }
  const avg = n ? sum / n : 1;
  return avg > 0 ? 0.5 / avg : 1;
}

/** シェーダーの書き換え：ステージのライトを受けない／ボックス投影 */
function patchShader(shader: THREE.WebGLProgramParametersWithUniforms, lightmapped: boolean, boxProjected: boolean) {
  if (boxProjected) {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 bpWorldToLocal;\nvarying vec3 vBpLocalPos;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvBpLocalPos = ( bpWorldToLocal * modelMatrix * vec4( transformed, 1.0 ) ).xyz;",
      );
    const correct = /* glsl */ `
      uniform mat4 bpWorldToLocal;
      uniform mat3 bpLocalToWorldRot;
      uniform vec3 bpBoxMin;
      uniform vec3 bpBoxMax;
      uniform vec3 bpProbePos;
      varying vec3 vBpLocalPos;
      // 映り込みの向きを、部屋（ボックス）の壁に当たった点をプローブから見た向きに直す
      vec3 bpCorrect( vec3 dirWorld ) {
        vec3 d = normalize( mat3( bpWorldToLocal ) * dirWorld );
        vec3 p = vBpLocalPos;
        vec3 t1 = ( bpBoxMax - p ) / d;
        vec3 t2 = ( bpBoxMin - p ) / d;
        vec3 tf = max( t1, t2 );
        float t = min( min( tf.x, tf.y ), tf.z );
        if ( t <= 0.0 ) return dirWorld;
        vec3 hit = p + d * t;
        return normalize( bpLocalToWorldRot * ( hit - bpProbePos ) );
      }
    `;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <envmap_physical_pars_fragment>",
      correct +
        // 世界座標の反射ベクトルに直した直後でボックス投影をかける(three の版で書き方が違う)
        THREE.ShaderChunk.envmap_physical_pars_fragment
          .replace(
            "reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );",
            "reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );\n\t\t\treflectVec = bpCorrect( reflectVec );",
          )
          .replace(
            "reflectVec = inverseTransformDirection( reflectVec, viewMatrix );",
            "reflectVec = inverseTransformDirection( reflectVec, viewMatrix );\n\t\t\treflectVec = bpCorrect( reflectVec );",
          ),
    );
  }
  // ステージのライト（アバター用のキーライト・環境光）は受けない
  let begin = THREE.ShaderChunk.lights_fragment_begin.replace(
    "vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );",
    "vec3 irradiance = vec3( 0.0 );",
  );
  begin = begin.replace("#if ( NUM_HEMI_LIGHTS > 0 )", "#if 0");
  let maps = THREE.ShaderChunk.lights_fragment_maps;
  // ライトマップがある面は、拡散光をライトマップだけにする（プローブは映り込みだけに使う。Unity と同じ）
  if (lightmapped) maps = maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", "");
  begin = begin.replace(/#if \( NUM_DIR_LIGHTS > 0 \)/g, "#if ( NUM_DIR_LIGHTS > 0 ) && 0");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <lights_fragment_begin>", begin)
    .replace("#include <lights_fragment_maps>", maps)
    .replace(
      "#include <lights_fragment_end>",
      "#include <lights_fragment_end>\n\treflectedLight.directDiffuse = vec3( 0.0 );\n\treflectedLight.directSpecular = vec3( 0.0 );" + BAKED_SHADOW,
    );
}

// アバターの影：メインライトの影を、ライトマップの明るさに掛ける（ライトの方を向いた面だけ）
// 焼き込みの光をすべて消すと真っ黒になるので、影の中でも 7 割は残す
const BAKED_SHADOW = /* glsl */ `
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	{
		float bakedShadow = receiveShadow ? getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
		float facing = saturate( dot( geometryNormal, directionalLights[ 0 ].direction ) * 4.0 );
		reflectedLight.indirectDiffuse *= mix( 1.0, mix( 0.7, 1.0, bakedShadow ), facing );
	}
	#endif`;
