/* Modèles sculptés : décodage des fichiers d'âge, squelette, animation et matière commune. */
(function (root) {
'use strict';
const T = root.THREE, NB = 48; // os par personnage, un personnage par ligne de texture
const shared = { uTime: { value: 0 }, uCloud: { value: .34 }, uNoise: { value: null } };
const CLOUD = `float cloudShade(vec2 p){float n=texture2D(uNoise,p*.0042+vec2(uTime*.0032,uTime*.0014)).r*.65+texture2D(uNoise,p*.011+vec2(uTime*.005,0.)).g*.35;return 1.-uCloud*smoothstep(.5,.66,n);}`;
const data = root.FigData = root.FigData || {};

/* ---- données ---- */
async function inflate(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
// un fichier d'âge : en-tête JSON (longueur sur 4 octets) puis blocs bruts
function parse(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset), hl = dv.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hl))), out = {}; let o = 4 + hl;
  const take = n => { const s = buf.slice(o, o + n); o += n; return s; };
  for (const m of H) {
    const n = m.v, P = new Uint8Array(n * 6), D = take(n * 6); // positions : octets regroupés par plan pour mieux se compresser
    for (let k = 0; k < 3; k++) { let q = 0; for (let i = 0; i < n; i++) { q = q + (D[k * 2 * n + i] | D[k * 2 * n + n + i] << 8) & 65535; P[i * 6 + k * 2] = q & 255; P[i * 6 + k * 2 + 1] = q >> 8; } }
    const pl = c => { const d = take(n * c), r = new Uint8Array(n * c); for (let k = 0; k < c; k++) for (let i = 0; i < n; i++) r[i * c + k] = d[k * n + i]; return r; };
    const N = pl(3), C = pl(4), A = pl(4), S = pl(3), I = take(m.i * (n > 65535 ? 4 : 2)), g = new T.BufferGeometry(), pos = new Uint16Array(P.buffer), f = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) f[i * 3 + k] = m.lo[k] + pos[i * 3 + k] / 65535 * (m.hi[k] - m.lo[k]);
    let idx; { const e = m.i, w = new Uint16Array(e); let q = 0; for (let i = 0; i < e; i++) { const z = I[i] | I[e + i] << 8; q = q + (z >> 1 ^ -(z & 1)) & 65535; w[i] = q; } idx = w; }
    g.setAttribute('position', new T.BufferAttribute(f, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N.buffer), 3, true)); g.setAttribute('color', new T.BufferAttribute(C, 4, true)); g.setAttribute('aM', new T.BufferAttribute(A, 4, false)); g.setAttribute('aS', new T.BufferAttribute(S, 3, false)); g.setIndex(new T.BufferAttribute(idx, 1));
    g.boundingBox = new T.Box3(new T.Vector3(...m.lo), new T.Vector3(...m.hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere()); (out[m.k] = out[m.k] || []).push(g);
  }
  return out;
}
const packs = {};
const load = age => packs[age] || (packs[age] = (async () => { const b = data[age]; if (!b) throw Error('modèles ' + age); const p = parse(await inflate(b)); data[age] = null; load.ready[age] = p; return p; })());
load.ready = {};
// charge un fichier de modèles à la demande, puis le décode
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error(src)); document.head.append(s); });
async function need(age) { if (packs[age]) return packs[age]; if (!data[age]) await script('models-' + age + '.js'); const p = await load(age); if (age === 'w') root.Fig.lib = p; return p; }

/* ---- matière : relief et motifs calculés selon le type de surface ---- */
const PAT = `
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.55+n3(p*2.1+7.)*.3+n3(p*4.3+3.)*.15;}
vec2 pl(vec3 p,vec3 n){vec3 a=abs(n);return a.y>.72?p.xz:a.x>a.z?p.zy:p.xy;}
/* renvoie hauteur, teinte, rugosité */
vec3 pat(int g,vec3 p,vec3 n){
 float f=fb(p*7.);vec2 u=pl(p,n);
 if(g==1){return vec3(n3(p*60.)*.15,.92+.16*f,.62);}
 if(g==2){float w=n3(p*140.)*.1;float d=n3(vec3(p.x*9.,p.y*2.2,p.z*9.));return vec3(w+d*.9,.78+.38*d,.93);}
 if(g==3){float c=n3(p*38.);return vec3(c*.5+f*.4,.76+.4*f,.62);}
 if(g==4){float s=n3(vec3(p.x*8.,p.y*70.,p.z*8.));return vec3(s*.12+f*.2,.8+.32*f,.3+.28*f);}
 if(g==5){vec2 q=u*62.;q.x+=step(1.,mod(q.y,2.))*.5;vec2 c=fract(q)-.5;float r=length(c);return vec3(smoothstep(.5,.2,abs(r-.33))*1.4,.42+.75*smoothstep(.25,.0,abs(r-.33)),.42);}
 if(g==6){float s=n3(vec3(p.x*48.,p.y*9.,p.z*48.)),b=n3(p*8.);return vec3(s*1.5,.55+.55*s+.25*b,.98);}
 if(g==7){float a=n3(vec3(u.x*30.,u.y*2.4,1.)),r=sin((u.x*9.+a*2.)*6.28)*.5+.5;return vec3(r*.5+a*.5,.68+.3*a+.14*r,.86);}
 if(g==8){float c=fb(p*3.5),d=n3(p*22.);return vec3(c*1.2+d*.4,.7+.42*c+.1*d,.95);}
 if(g==9){vec2 q=u*vec2(1.15,2.3);q.x+=step(1.,mod(q.y,2.))*.5;vec2 c=fract(q),id=floor(q);float e=min(min(c.x,1.-c.x)*2.,min(c.y,1.-c.y));float m=smoothstep(.02,.09,e),v=h31(vec3(id,3.));return vec3(m*2.2+f*.7,mix(.5,.78+.3*v+.18*f,m),.94);}
 if(g==10){vec2 q=u*vec2(3.2,2.6);q.x+=step(1.,mod(q.y,2.))*.5;vec2 c=fract(q);float r=1.-abs(c.x-.5)*2.,v=h31(vec3(floor(q),1.));return vec3(sqrt(r)*1.4+(1.-c.y)*.9,.52+.24*r+.3*v-.2*smoothstep(.82,1.,c.y),.85);}
 if(g==11){vec2 q=u*vec2(.55,.8);vec2 c=fract(q);float e=min(min(c.x,1.-c.x),min(c.y,1.-c.y));float st=n3(vec3(u.x*3.,u.y*.4,2.));return vec3(smoothstep(.0,.025,e)*1.1+f*.3,.7+.25*f+.18*st,.9);}
 if(g==12){
#ifdef BIG
vec2 q=u*vec2(.55,.8);
#else
vec2 q=u*2.6;
#endif
vec2 c=fract(q);float v=h31(vec3(floor(q),5.));float e=min(min(c.x,1.-c.x),min(c.y,1.-c.y));float m=smoothstep(.0,.035,e);return vec3(m*.8,mix(.45,.92+.12*v,m),.34+.12*v);}
 if(g==13){float a=fb(p*2.6),b=fb(p*2.9+11.);float t=a>.54?.62:b>.55?1.32:.98;return vec3(n3(p*50.)*.35,t*(.88+.2*f),.88);}
 if(g==14){float s=n3(vec3(u.x*34.,u.y*3.,1.)),r=fract(u.y*1.6);return vec3(s*1.6+r,.5+.6*s+.2*r,1.);}
 if(g==15){return vec3(f*.3,.86+.25*f,.26+.2*f);}
 return vec3(0.,.94+.1*f,.75);}
`;
const boneTex = rows => { const t = new T.DataTexture(new Float32Array(NB * 12 * rows), NB * 3, rows, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
const SK = `
uniform highp sampler2D uB;attribute vec3 aS;attribute vec4 aM;attribute vec4 iC;attribute float iR;
mat4 bm(float b){int r=int(iR+.5),c=int(b+.5)*3;vec4 x=texelFetch(uB,ivec2(c,r),0),y=texelFetch(uB,ivec2(c+1,r),0),z=texelFetch(uB,ivec2(c+2,r),0);return mat4(x.x,y.x,z.x,0.,x.y,y.y,z.y,0.,x.z,y.z,z.z,0.,x.w,y.w,z.w,1.);}
`;
function patch(sh, skin, depth) {
  const v = skin ? SK : 'attribute vec4 aM;attribute vec4 iC;\n';
  sh.vertexShader = v + (depth ? '' : 'varying vec3 vO;varying vec3 vON;varying vec4 vM;varying vec4 vT;varying float vA;varying vec2 vP;\n') + sh.vertexShader;
  const sm = skin ? 'mat4 sk=bm(aS.x);if(aS.z<253.)sk=sk*(aS.z/254.)+bm(aS.y)*(1.-aS.z/254.);' : '';
  if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', sm + 'vec3 objectNormal=normal;' + (skin ? 'objectNormal=normalize(mat3(sk)*normal);' : '')).replace('#include <begin_vertex>', 'vec3 transformed=position;' + (skin ? 'transformed=(sk*vec4(position,1.)).xyz;' : '') + 'vO=position;vON=normal;vM=aM;vT=iC;vA=color.a;' + (skin ? 'vP=transformed.xz;' : 'vP=(instanceMatrix*vec4(position,1.)).xz;')).replace('#include <color_vertex>', 'vColor=vec4(color.rgb*color.rgb,1.);if(aM.x>.5){vColor.rgb*=iC.rgb;}');
  else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', sm + 'vec3 transformed=' + (skin ? '(sk*vec4(position,1.)).xyz;' : 'position;'));
}
function material(tex, o = {}) {
  const skin = !!tex, m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, envMapIntensity: 1, side: o.side || T.FrontSide });
  m.onBeforeCompile = sh => {
    if (skin) sh.uniforms.uB = { value: tex }; Object.assign(sh.uniforms, shared); patch(sh, skin);
    sh.fragmentShader = (o.big ? '#define BIG\n' : '') + 'uniform float uTime,uCloud;uniform sampler2D uNoise;varying vec2 vP;varying vec3 vO;varying vec3 vON;varying vec4 vM;varying vec4 vT;varying float vA;vec3 gP;\n' + CLOUD + PAT + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  int gid=int(vM.w+.5);vec3 oN=normalize(vON);gP=pat(gid,vO,oN);diffuseColor.rgb*=gP.y;
  float ed=vM.x>.5?1.:0.;diffuseColor.rgb*=mix(1.,.55+.45*vA,.75);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.74,.66,.56),(1.-smoothstep(.0,.55,vO.y))*.35*(1.-vM.z/255.));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gP.z;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y/255.;')
      .replace('#include <normal_fragment_maps>', `{float H=gP.x*.011;float fade=clamp(1.6-length(fwidth(vO))*${o.fade || '26.'},0.,1.);if(fade>.0){vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);float hx=dFdx(H),hy=dFdy(H);vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);vec3 gr=sign(det)*(hx*r1+hy*r2);normal=normalize(mix(normal,normalize(abs(det)*normal-gr*fade),fade));}}`)
      .replace('#include <emissivemap_fragment>', 'float gl=vM.z/255.*4.;totalEmissiveRadiance+=vColor.rgb*gl*(.92+.08*sin(uTime*7.+vO.y*3.));totalEmissiveRadiance+=vec3(1.,.55,.4)*vT.a;')
      .replace('#include <aomap_fragment>', 'float aoS=mix(1.,vA,.95);reflectedLight.indirectDiffuse*=aoS;reflectedLight.indirectSpecular*=aoS*aoS;reflectedLight.directDiffuse*=mix(1.,aoS,.28);reflectedLight.directSpecular*=aoS;')
      .replace('#include <output_fragment>', 'float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);outgoingLight+=diffuseColor.rgb*vec3(.75,.85,1.)*rim*.35*vA;outgoingLight*=cloudShade(vP);\n#include <output_fragment>');
  };
  m.customProgramCacheKey = () => 'fig' + skin + (o.fade || '') + (o.big || ''); return m;
}
function depthMat(tex) { const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); m.onBeforeCompile = sh => { if (tex) sh.uniforms.uB = { value: tex }; patch(sh, !!tex, true); }; m.customProgramCacheKey = () => 'figd' + !!tex; return m; }

/* ---- petites matrices 3x4 (lignes) ---- */
const mI = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
function mul(o, a, b) { const r = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 3; i++) { const p = i * 4; for (let j = 0; j < 4; j++) r[p + j] = a[p] * b[j] + a[p + 1] * b[4 + j] + a[p + 2] * b[8 + j] + (j === 3 ? a[p + 3] : 0); } for (let i = 0; i < 12; i++) o[i] = r[i]; return o; }
const R = mI(), Q = mI();
// rotation XYZ (ordre Y·X·Z) autour d'un pivot, dans le repère de repos, puis décalage
function rot(o, p, x, y, z, tx = 0, ty = 0, tz = 0) { const a = Math.sin(x), b = Math.cos(x), c = Math.sin(y), d = Math.cos(y), e = Math.sin(z), f = Math.cos(z); o[0] = d * f + c * a * e; o[1] = -d * e + c * a * f; o[2] = c * b; o[4] = b * e; o[5] = b * f; o[6] = -a; o[8] = -c * f + d * a * e; o[9] = c * e + d * a * f; o[10] = d * b; for (let i = 0; i < 3; i++) { const q = i * 4; o[q + 3] = p[i] - (o[q] * p[0] + o[q + 1] * p[1] + o[q + 2] * p[2]) + (i ? i > 1 ? tz : ty : tx); } return o; }
const app = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
root.Fig = { T, NB, shared, load, need, parse, inflate, CLOUD, material, depthMat, boneTex, mI, mul, rot, app, PAT };
})(typeof window !== 'undefined' ? window : globalThis);
