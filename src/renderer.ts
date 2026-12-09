import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";

import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import type { Config } from "./config";
import type { Simulation } from "./simulation";
import { forestGeometry } from "./forest-art";
import type { Tree } from "./world";

const capacity = 1500,
  history = 25;
export class Renderer {
  gl: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(48, 1, 0.1, 150);
  composer: EffectComposer;
  vignette: ShaderPass;
  wood = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  floor = new T.Mesh(
    new T.PlaneGeometry(230, 220),
    new T.MeshBasicMaterial({ color: 0x101e1d }),
  );
  fog = new T.FogExp2(0, 0.035);
  background = new T.Color();
  color = new T.Color();
  points = new T.BufferGeometry();
  positions = new Float32Array(capacity * 3);
  colors = new Float32Array(capacity * 3);
  sizes = new Float32Array(capacity);
  lights = new Float32Array(capacity);
  shader = new T.ShaderMaterial({
    uniforms: {
      scale: { value: 1 },
      halo: { value: 5 },
      opacity: { value: 0.6 },
      bloom: { value: 1.1 },
      spread: { value: 0.5 },
      threshold: { value: 0.25 },
    },
    vertexShader: `attribute float radius; attribute float intensity; attribute vec3 tint;
      uniform float scale; uniform float halo; uniform float spread; uniform float bloom; varying vec3 hue; varying float energy;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(2.*radius*scale*halo*(1.+step(0.001,bloom)*(1.+2.*spread))/max(0.1,-mv.z),2.,180.);
      hue=tint; energy=intensity; }`,
    fragmentShader: `varying vec3 hue; varying float energy; uniform float halo; uniform float opacity; uniform float bloom; uniform float spread; uniform float threshold;
      void main(){float r=length(gl_PointCoord-.5)*2.; if(r>=1.) discard;
      float reach=1.+step(0.001,bloom)*(1.+2.*spread);float h=r*reach;
      float core=exp(-3.*pow(h*halo,2.));float glow=exp(-5.*h)*(1.-smoothstep(.72,1.,h));
      float scatter=bloom*max(0.,energy-threshold)*exp(-6.*r*r-3.*r)*0.17*(1.-smoothstep(.72,1.,r));
      gl_FragColor=vec4((mix(hue,vec3(1.),.55)*core*5.+hue*glow*opacity)*energy+hue*scatter,1.);}`,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });
  private path = new Float32Array(capacity * history * 3);
  private trailPos = new Float32Array(capacity * history * 6);
  private trailGeo = new T.BufferGeometry();
  private trail = new T.LineSegments(
    this.trailGeo,
    new T.LineBasicMaterial({
      color: 0xdfd780,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  private head = 0;
  private samples = 0;
  private lastSample = -1;
  private trailCount = 0;
  private lastSize = "";
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.gl.toneMapping = T.ACESFilmicToneMapping;
    this.scene.background = this.background;
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -8.02;
    this.scene.add(this.floor, this.wood, this.trail);
    this.points.setAttribute(
      "position",
      new T.BufferAttribute(this.positions, 3),
    );
    this.points.setAttribute("tint", new T.BufferAttribute(this.colors, 3));
    this.points.setAttribute("radius", new T.BufferAttribute(this.sizes, 1));
    this.points.setAttribute(
      "intensity",
      new T.BufferAttribute(this.lights, 1),
    );
    const cloud = new T.Points(this.points, this.shader);
    cloud.frustumCulled = false;
    cloud.renderOrder = 2;
    this.scene.add(cloud);
    this.trailGeo.setAttribute(
      "position",
      new T.BufferAttribute(this.trailPos, 3),
    );
    this.trail.frustumCulled = false;
    this.composer = new EffectComposer(this.gl);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.vignette = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, amount: { value: 0.35 } },
      vertexShader:
        "varying vec2 uv0; void main(){uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "uniform sampler2D tDiffuse; uniform float amount; varying vec2 uv0; void main(){vec4 c=texture2D(tDiffuse,uv0);float v=smoothstep(.15,.74,length(uv0-.5));gl_FragColor=vec4(c.rgb*(1.-amount*v),c.a);}",
    });
    this.composer.addPass(this.vignette);
    this.composer.addPass(new OutputPass());
  }
  setForest(trees: Tree[], quality: Config["quality"]) {
    this.wood.geometry.dispose();
    this.wood.geometry = forestGeometry(
      trees,
      quality === "Hoch" ? 2 : quality === "Mittel" ? 1 : 0.6,
    );
  }
  private drawTrails(sim: Simulation, c: Config) {
    this.trail.visible = c.trails && c.trailDuration > 0;
    if (!this.trail.visible) {
      this.samples = 0;
      this.lastSample = -1;
      return;
    }
    if (sim.flies.length !== this.trailCount || sim.time < this.lastSample)
      this.samples = 0;
    this.trailCount = sim.flies.length;
    if (
      !this.samples ||
      sim.time - this.lastSample >= c.trailDuration / (history - 1)
    ) {
      this.head = (this.head + 1) % history;
      this.samples = Math.min(history, this.samples + 1);
      this.path.set(
        this.positions.subarray(0, this.trailCount * 3),
        this.head * capacity * 3,
      );
      this.lastSample = sim.time;
    }
    let i = 0;
    for (const f of sim.flies) {
      let previous = f.p;
      for (let j = 0; j < this.samples; j++) {
        const base =
          (((this.head - j + history) % history) * capacity + f.id) * 3;
        previous.toArray(this.trailPos, i);
        this.trailPos.set(this.path.subarray(base, base + 3), i + 3);
        previous = trailScratch.fromArray(this.path, base);
        i += 6;
      }
    }
    this.trailGeo.setDrawRange(0, i / 3);
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trail.material.opacity = c.trailOpacity;
  }
  render(sim: Simulation, c: Config) {
    const width = innerWidth,
      height = innerHeight,
      quality = c.quality === "Hoch" ? 1 : c.quality === "Mittel" ? 0.8 : 0.6;
    const ratio =
      Math.round(
        Math.min(devicePixelRatio, c.pixelRatioCap) *
          c.renderScale *
          quality *
          100,
      ) / 100;
    const size = [width, height, ratio].join("/");
    if (size !== this.lastSize) {
      this.gl.setPixelRatio(ratio);
      this.gl.setSize(width, height, false);
      this.composer.setPixelRatio(ratio);
      this.composer.setSize(width, height);
      this.lastSize = size;
    }
    const drift = c.drift ? c.cameraDrift : 0;
    this.camera.position.set(
      drift * Math.sin(sim.time * 0.04),
      1 + drift * 0.3 * Math.sin(sim.time * 0.07),
      c.cameraDistance,
    );
    this.camera.lookAt(0, 1, 0);
    this.camera.aspect = width / height;
    this.camera.fov = c.cameraFov;
    this.camera.updateProjectionMatrix();
    this.background.setHSL(
      c.backgroundHue / 360,
      c.backgroundSaturation / 100,
      0.018 + 0.14 * c.forestBrightness,
    );
    this.fog.color.copy(this.background);
    this.fog.density = c.fogDensity * 0.47;
    this.scene.fog = c.fog ? this.fog : null;
    this.wood.material.color.setScalar(0.28 + c.forestBrightness * 3.2);
    this.floor.material.color.setRGB(
      0.004 + c.forestBrightness * 0.04,
      0.009 + c.forestBrightness * 0.08,
      0.01 + c.forestBrightness * 0.065,
    );
    this.gl.toneMappingExposure = c.exposure;
    this.shader.uniforms.bloom.value = c.bloom ? c.bloomStrength : 0;
    this.shader.uniforms.spread.value = c.bloomRadius;
    this.shader.uniforms.threshold.value = c.bloomThreshold;
    this.vignette.uniforms.amount.value = c.vignetteStrength;
    this.shader.uniforms.scale.value =
      (height * ratio) / (2 * Math.tan((c.cameraFov * Math.PI) / 360));
    this.shader.uniforms.halo.value = c.haloScale;
    this.shader.uniforms.opacity.value = c.haloOpacity;
    for (const f of sim.getSnapshot()) {
      f.p.toArray(this.positions, f.id * 3);
      this.color.setHSL(
        (f.id ? c.colorHue + (f.q[5] * 2 - 1) * c.colorVariation : c.mainHue) /
          360,
        c.colorSaturation / 100,
        0.5,
      );
      this.color.toArray(this.colors, f.id * 3);
      this.sizes[f.id] = f.size;
      this.lights[f.id] = f.light;
    }
    for (const attr of Object.values(this.points.attributes))
      attr.needsUpdate = true;
    this.points.setDrawRange(0, sim.flies.length);
    this.drawTrails(sim, c);
    this.composer.render();
  }
  dispose() {
    this.points.dispose();
    this.shader.dispose();
    this.trailGeo.dispose();
    this.trail.material.dispose();
    this.wood.geometry.dispose();
    this.wood.material.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
    this.gl.dispose();
  }
}
const trailScratch = new T.Vector3();
