import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

export function skyDome(top: number, mid: number, bot: number, sunDir: THREE.Vector3, sunCol: number, radius = 400) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      mid: { value: new THREE.Color(mid) },
      bot: { value: new THREE.Color(bot) },
      sunDir: { value: sunDir.clone().normalize() },
      sunCol: { value: new THREE.Color(sunCol) },
      t: { value: 0 },
    },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `uniform vec3 top,mid,bot,sunDir,sunCol; uniform float t; varying vec3 vP;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float no(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*no(p); p*=2.1; a*=0.5; } return v; }
      void main(){
        vec3 d = normalize(vP); float h = d.y;
        vec3 c = h>0.0 ? mix(mid, top, pow(clamp(h*1.4,0.0,1.0),0.6)) : mix(mid, bot, clamp(-h*4.0,0.0,1.0));
        float s = max(dot(d,sunDir),0.0);
        c += sunCol*(pow(s,900.0)*6.0 + pow(s,30.0)*0.35 + pow(s,4.0)*0.18);
        if(h>0.02){
          vec2 uv = d.xz/(h+0.12)*1.3 + vec2(t*0.008, 0.0);
          float cl = smoothstep(0.48, 0.82, fb(uv + fb(uv*2.0)*0.5));
          vec3 lit = mix(mid*0.9+0.08, sunCol*1.2, pow(s,3.0)*0.8+0.15);
          c = mix(c, lit, cl*0.6*smoothstep(0.02,0.25,h));
        }
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
}

/** Real planar reflection with animated ripples and fresnel */
export function water(geo: THREE.BufferGeometry, color: number, size: number, strength = 1) {
  const shader = {
    name: "DreamWater",
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      time: { value: 0 },
      power: { value: strength },
      ripple: { value: new THREE.Vector3(999, 999, 0) },
    },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      void main(){ vUv = textureMatrix*vec4(position,1.0); vW = (modelMatrix*vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float time, power; uniform vec3 ripple;
      varying vec4 vUv; varying vec3 vW;
      vec2 wave(vec2 p, vec2 d, float f, float s){ return d*cos(dot(p,d)*f+time*s); }
      void main(){
        vec2 p = vW.xz;
        vec2 n = wave(p,vec2(1.0,0.3),1.7,1.3)*0.4 + wave(p,vec2(-0.4,0.9),2.9,1.9)*0.3
               + wave(p,vec2(0.7,-0.7),6.3,2.7)*0.15 + wave(p,vec2(0.1,1.0),11.0,3.3)*0.08;
        vec2 r = p - ripple.xy; float l = length(r);
        n += normalize(r+0.001)*sin(l*9.0-time*9.0)*exp(-l*1.1)*ripple.z*1.6;
        vec4 uv = vUv; uv.xy += n*0.012*uv.w*power;
        vec3 refl = texture2DProj(tDiffuse, uv).rgb;
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vec3(n.x*0.12, 1.0, n.y*0.12));
        float fr = 0.12 + 0.88*pow(1.0-max(dot(V,N),0.0), 3.0);
        gl_FragColor = vec4(mix(color, refl, clamp(fr+0.18,0.0,1.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const r = new Reflector(geo, { color, textureWidth: size, textureHeight: size, clipBias: 0.003, shader });
  r.rotation.x = -Math.PI / 2;
  return {
    mesh: r,
    uniforms: (r.material as THREE.ShaderMaterial).uniforms,
    dispose: () => r.dispose(),
  };
}

export function starField(count: number, rMin: number, rMax: number, rand: () => number, upper = false, size = 1.2) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    v.randomDirection().multiplyScalar(rMin + rand() * (rMax - rMin));
    if (upper) v.y = Math.abs(v.y);
    pos.set([v.x, v.y, v.z], i * 3);
    c.setHSL(rand() < 0.5 ? 0.6 : 0.1, 0.6, 0.6 + rand() * 0.4);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true, fog: false }));
}

export function nebula(radius = 900) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { t: { value: 0 }, wake: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `uniform float t, wake; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.1; a*=0.5; } return v; }
      void main(){ vec3 d=normalize(vP);
        float q=fb(d*3.0+t*0.01);
        float c1=fb(d*4.0+q*2.5);
        float c2=fb(d*2.0-q*1.5+7.0);
        vec3 col=vec3(0.006,0.004,0.018);
        col+=vec3(0.25,0.06,0.4)*pow(c1,3.0)*1.3;
        col+=vec3(0.02,0.22,0.28)*pow(c2,4.0)*1.6;
        col+=vec3(0.5,0.22,0.08)*pow(fb(d*6.0+q*3.0),6.0)*(1.0+wake*4.0);
        col*=smoothstep(0.15,0.75,fb(d*5.0+3.0))*0.8+0.3;
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { mesh: new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), mat), uniforms: mat.uniforms };
}
