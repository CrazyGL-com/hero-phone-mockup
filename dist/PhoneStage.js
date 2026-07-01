import { jsx as _jsx } from "react/jsx-runtime";
import * as React from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useHeroAnimationFrame, useHeroAssetGate } from '@crazygl/core';
function classifyMesh(mesh) {
    const g = mesh.geometry;
    if (!g.boundingBox)
        g.computeBoundingBox();
    const bb = g.boundingBox;
    const sx = bb.max.x - bb.min.x;
    const sy = bb.max.y - bb.min.y;
    const sz = bb.max.z - bb.min.z;
    // Screen plane: very flat, at front face Z, dimensions ≈ phone display.
    if (sz < 0.01 && bb.min.z > 0.37 && sx > 5 && sx < 8 && sy > 13 && sy < 16) {
        const aspect = sx / sy;
        if (aspect > 0.40 && aspect < 0.52)
            return 'screen';
    }
    // Front glass cover: thin, near front, broader than the screen.
    if (sz < 0.06 && bb.min.z > 0.30 && bb.max.z > 0.37 && sx > 5.5 && sy > 13) {
        return 'glass';
    }
    // Body: teal-ish artist placeholder, hue band 0.40-0.58.
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
        const col = m.color;
        if (!col)
            continue;
        const hsl = { h: 0, s: 0, l: 0 };
        col.getHSL(hsl);
        if (hsl.h > 0.40 && hsl.h < 0.58 && hsl.s > 0.05 && hsl.l > 0.15 && hsl.l < 0.85) {
            return 'body';
        }
    }
    return 'accessory';
}
/* ------------------------------------------------------------------------
   Remap UVs of a flat plane mesh to span the full [0, 1] range across the
   surface, proportional to the vertex positions in the local XY plane.
   Object_18's UVs in the GLB span u=[0.018, 0.480] which is useless for
   a screenshot. We rewrite them once after first load.
   ------------------------------------------------------------------------ */
function remapPlaneUVsTo01(mesh) {
    const g = mesh.geometry;
    if (!g.attributes.position)
        return;
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const xMin = bb.min.x;
    const yMin = bb.min.y;
    const xSpan = Math.max(1e-9, bb.max.x - bb.min.x);
    const ySpan = Math.max(1e-9, bb.max.y - bb.min.y);
    const pos = g.attributes.position;
    const count = pos.count;
    const uvArr = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        uvArr[i * 2] = (x - xMin) / xSpan;
        uvArr[i * 2 + 1] = (y - yMin) / ySpan;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    g.attributes.uv.needsUpdate = true;
}
/* ------------------------------------------------------------------------
   Procedural studio HDRI — vertical sky-to-floor gradient + radial softboxes.
   ------------------------------------------------------------------------ */
function makeStudioEnv(keyHex, fillHex, backHex) {
    const W = 1024;
    const H = 512;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0.0, '#dee5f0');
    sky.addColorStop(0.45, '#3e4555');
    sky.addColorStop(0.55, '#101620');
    sky.addColorStop(1.0, '#03050a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    const boxes = [
        { x: W * 0.20, y: H * 0.18, r: 260, core: '#ffffff', halo: keyHex },
        { x: W * 0.78, y: H * 0.22, r: 220, core: '#e6ecff', halo: backHex },
        { x: W * 0.30, y: H * 0.78, r: 180, core: '#ffcfa6', halo: fillHex },
        { x: W * 0.10, y: H * 0.30, r: 70, core: '#ffffff', halo: '#ffffff' },
        { x: W * 0.45, y: H * 0.08, r: 60, core: '#ffffff', halo: '#ffffff' },
        { x: W * 0.62, y: H * 0.32, r: 55, core: '#ffffff', halo: '#ffffff' },
        { x: W * 0.93, y: H * 0.40, r: 50, core: '#ffffff', halo: '#ffffff' },
        { x: W * 0.18, y: H * 0.50, r: 45, core: '#ffffff', halo: '#ffffff' },
        { x: W * 0.25, y: H * 0.92, r: 90, core: '#0a0a0e', halo: '#02020400' },
        { x: W * 0.75, y: H * 0.94, r: 80, core: '#0a0a0e', halo: '#02020400' },
    ];
    ctx.globalCompositeOperation = 'lighter';
    for (const b of boxes) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0.0, b.core);
        g.addColorStop(0.4, b.halo);
        const fade = b.halo.length === 9 ? b.halo.slice(0, 7) + '00' : b.halo + '00';
        g.addColorStop(1.0, fade);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'source-over';
    return cv;
}
export default function PhoneStage(props) {
    const { rootRef, size, input, reducedMotion, screenshot, screenBrightness, phoneColor, bodyTint, frameMetalness, frameRoughness, useGlbMaterials, phoneScale, pointerRotation, appGlowPulse, keyColor, fillColor, backColor, envIntensity, phoneOffsetX, phoneOffsetY, } = props;
    const canvasRef = React.useRef(null);
    const rendererRef = React.useRef(null);
    const sceneRef = React.useRef(null);
    const cameraRef = React.useRef(null);
    // Phone hierarchy
    const phoneGroupRef = React.useRef(null);
    const [assetReady, setAssetReady] = React.useState(false);
    useHeroAssetGate(assetReady);
    const phoneGlbRef = React.useRef(null);
    // Body meshes (we tint these); cache originals for restore/tint math.
    const bodyMeshesRef = React.useRef(new Set());
    const originalBodyDataRef = React.useRef(new Map());
    // Per-instance screen material (cloned from the GLB so we don't mutate
    // any shared material the asset may use elsewhere).
    const screenMatRef = React.useRef(null);
    const screenTexRef = React.useRef(null);
    // Lights
    const keyLightRef = React.useRef(null);
    const fillLightRef = React.useRef(null);
    const backLightRef = React.useRef(null);
    // PMREM env
    const envRTRef = React.useRef(null);
    const pmremRef = React.useRef(null);
    const envLoadedRef = React.useRef(false);
    // Motion state
    const yawRef = React.useRef(0);
    const pitchRef = React.useRef(0);
    const startMsRef = React.useRef(0);
    const elapsedRef = React.useRef(0);
    // One-time init.
    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true,
            premultipliedAlpha: false,
            powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.0;
        renderer.setClearColor(0x000000, 0);
        // No shadow maps — background is a CSS gradient, no shadow catcher.
        renderer.shadowMap.enabled = false;
        rendererRef.current = renderer;
        const scene = new THREE.Scene();
        scene.background = null;
        sceneRef.current = scene;
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
        camera.position.set(0, 0.6, 7.5);
        camera.lookAt(0, 0, 0);
        cameraRef.current = camera;
        // Studio 3-light rig + hemi fill. No shadow casting.
        const key = new THREE.DirectionalLight(new THREE.Color(keyColor), 1.4);
        key.position.set(-3.5, 5.0, 4.0);
        scene.add(key);
        keyLightRef.current = key;
        const fill = new THREE.DirectionalLight(new THREE.Color(fillColor), 0.5);
        fill.position.set(3.0, -1.5, 2.4);
        scene.add(fill);
        fillLightRef.current = fill;
        const back = new THREE.DirectionalLight(new THREE.Color(backColor), 0.8);
        back.position.set(1.6, 2.2, -3.2);
        scene.add(back);
        backLightRef.current = back;
        const hemi = new THREE.HemisphereLight(0xc6d2e6, 0x10131c, 0.3);
        scene.add(hemi);
        // Phone group — children added later when the GLB resolves.
        const phoneGroup = new THREE.Group();
        scene.add(phoneGroup);
        phoneGroupRef.current = phoneGroup;
        pmremRef.current = new THREE.PMREMGenerator(renderer);
        pmremRef.current.compileEquirectangularShader();
        startMsRef.current = performance.now();
        return () => {
            renderer.dispose();
            pmremRef.current?.dispose();
            pmremRef.current = null;
            envRTRef.current?.dispose();
            envRTRef.current = null;
            screenTexRef.current?.dispose();
            screenTexRef.current = null;
            if (phoneGlbRef.current) {
                phoneGlbRef.current.traverse((o) => {
                    if (o.isMesh) {
                        o.geometry?.dispose?.();
                        const mats = Array.isArray(o.material) ? o.material : [o.material];
                        mats.forEach((m) => m?.dispose?.());
                    }
                });
                phoneGlbRef.current = null;
            }
            rendererRef.current = null;
            sceneRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Resize.
    React.useEffect(() => {
        const renderer = rendererRef.current;
        const camera = cameraRef.current;
        if (!renderer || !camera)
            return;
        const w = Math.max(1, Math.floor(size.width));
        const h = Math.max(1, Math.floor(size.height));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }, [size.width, size.height]);
    // HDRI rebuild.
    React.useEffect(() => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const pmrem = pmremRef.current;
        if (!renderer || !scene || !pmrem)
            return;
        const cv = makeStudioEnv(keyColor, fillColor, backColor);
        const eqTex = new THREE.CanvasTexture(cv);
        eqTex.mapping = THREE.EquirectangularReflectionMapping;
        eqTex.colorSpace = THREE.SRGBColorSpace;
        const rt = pmrem.fromEquirectangular(eqTex);
        eqTex.dispose();
        envRTRef.current?.dispose();
        envRTRef.current = rt;
        scene.environment = rt.texture;
        envLoadedRef.current = true;
        applyEnvIntensity();
    }, [keyColor, fillColor, backColor, envIntensity]);
    const applyEnvIntensity = React.useCallback(() => {
        const glb = phoneGlbRef.current;
        if (!glb)
            return;
        glb.traverse((o) => {
            if (o.isMesh && o.material) {
                const mats = Array.isArray(o.material) ? o.material : [o.material];
                for (const m of mats) {
                    if ('envMapIntensity' in m)
                        m.envMapIntensity = envIntensity;
                }
            }
        });
        if (screenMatRef.current) {
            screenMatRef.current.envMapIntensity = envIntensity * 0.35;
        }
    }, [envIntensity]);
    // Light color updates.
    React.useEffect(() => {
        keyLightRef.current?.color.set(keyColor);
        fillLightRef.current?.color.set(fillColor);
        backLightRef.current?.color.set(backColor);
    }, [keyColor, fillColor, backColor]);
    // Load the screenshot texture, push to screen material.
    React.useEffect(() => {
        if (!screenshot) {
            screenTexRef.current?.dispose();
            screenTexRef.current = null;
            const sm = screenMatRef.current;
            if (sm) {
                sm.map = null;
                sm.emissiveMap = null;
                sm.color.set('#101216');
                sm.needsUpdate = true;
            }
            return;
        }
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        let cancelled = false;
        loader.load(screenshot, (tex) => {
            if (cancelled) {
                tex.dispose();
                return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = true;
            tex.anisotropy = 8;
            tex.needsUpdate = true;
            screenTexRef.current?.dispose();
            screenTexRef.current = tex;
            const sm = screenMatRef.current;
            if (sm) {
                sm.map = tex;
                sm.emissiveMap = tex;
                sm.color.set('#ffffff');
                sm.emissive.set('#ffffff');
                sm.needsUpdate = true;
            }
        }, undefined, () => {
            // Loader failed — leave screen dark, don't crash.
        });
        return () => {
            cancelled = true;
        };
    }, [screenshot]);
    // Load GLB once.
    React.useEffect(() => {
        const phoneGroup = phoneGroupRef.current;
        if (!phoneGroup) {
            setAssetReady(true);
            return;
        }
        let cancelled = false;
        const loader = new GLTFLoader();
        loader.load('https://crazygl.com/samples/iphone.glb', (gltf) => {
            if (cancelled)
                return;
            const glb = gltf.scene;
            phoneGlbRef.current = glb;
            // Compute bounding box for centering & scaling.
            const bb = new THREE.Box3().setFromObject(glb);
            const sizeV = new THREE.Vector3();
            bb.getSize(sizeV);
            const center = new THREE.Vector3();
            bb.getCenter(center);
            const targetLong = 4.0;
            const fit = targetLong / Math.max(sizeV.x, sizeV.y, sizeV.z);
            glb.position.set(-center.x * fit, -center.y * fit, -center.z * fit);
            glb.scale.setScalar(fit);
            // Classify meshes; collect body meshes; locate the screen
            // mesh and per-instance-clone its material.
            bodyMeshesRef.current.clear();
            originalBodyDataRef.current.clear();
            glb.traverse((o) => {
                if (!o.isMesh)
                    return;
                const role = classifyMesh(o);
                o.userData.role = role;
                const mats0 = Array.isArray(o.material) ? o.material : [o.material];
                if (role === 'screen') {
                    // Clone the material so we don't mutate any shared
                    // asset material elsewhere.
                    const orig = Array.isArray(o.material) ? o.material[0] : o.material;
                    const cloned = orig.clone();
                    // Configure for the screenshot.
                    cloned.color = new THREE.Color(0xffffff);
                    cloned.emissive = new THREE.Color(0xffffff);
                    cloned.emissiveIntensity = screenBrightness;
                    cloned.metalness = 0.0;
                    cloned.roughness = 0.85;
                    cloned.envMapIntensity = envIntensity * 0.35;
                    cloned.map = screenTexRef.current ?? null;
                    cloned.emissiveMap = screenTexRef.current ?? null;
                    cloned.needsUpdate = true;
                    o.material = cloned;
                    screenMatRef.current = cloned;
                    // Fix the broken UVs (u spans only [0.018, 0.480]).
                    // Remap proportionally to [0, 1] across the plane.
                    if (o.geometry?.attributes?.uv) {
                        remapPlaneUVsTo01(o);
                    }
                }
                else if (role === 'body') {
                    bodyMeshesRef.current.add(o);
                    for (const m of mats0) {
                        if (!m.color)
                            continue;
                        const sm = m;
                        if (!originalBodyDataRef.current.has(sm)) {
                            originalBodyDataRef.current.set(sm, {
                                color: sm.color.clone(),
                                metalness: sm.metalness,
                                roughness: sm.roughness,
                            });
                        }
                    }
                }
            });
            // Authored GLB body colors observed (for documentation —
            // these are the artist's teal placeholders the classifier
            // picks up): #84a8ab, #86b7b8, #76a1a2, #648f92, #6fa5a6.
            // Screen authored color: #191919. Front glass: dark.
            // Mesh names with body role typically: Object_54, Object_67,
            // Object_86, Object_94.
            applyBodyAppearance();
            phoneGroup.add(glb);
            applyEnvIntensity();
            setAssetReady(true);
        }, undefined, (err) => {
            // eslint-disable-next-line no-console
            console.error('[phone-mockup] GLB load failed', err);
            setAssetReady(true);
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Apply body color / tint / metalness / roughness whenever they change.
    const applyBodyAppearance = React.useCallback(() => {
        const meshes = bodyMeshesRef.current;
        const originals = originalBodyDataRef.current;
        const tint = new THREE.Color(bodyTint);
        const recolor = new THREE.Color(phoneColor);
        for (const mesh of meshes) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
                const sm = m;
                if (!sm.color)
                    continue;
                const o = originals.get(sm);
                if (!o)
                    continue;
                if (useGlbMaterials) {
                    // Keep GLB authored metalness/roughness. Multiply the
                    // authored color by the user's tint — white tint is
                    // a no-op.
                    sm.color.copy(o.color).multiply(tint);
                    sm.metalness = o.metalness;
                    sm.roughness = o.roughness;
                }
                else {
                    // Full override: replace color, set user-driven PBR.
                    sm.color.copy(recolor);
                    sm.metalness = frameMetalness;
                    sm.roughness = frameRoughness;
                }
                sm.needsUpdate = true;
            }
        }
    }, [phoneColor, bodyTint, frameMetalness, frameRoughness, useGlbMaterials]);
    React.useEffect(() => {
        applyBodyAppearance();
    }, [applyBodyAppearance]);
    // Update screen emissive intensity.
    React.useEffect(() => {
        const sm = screenMatRef.current;
        if (sm)
            sm.emissiveIntensity = screenBrightness;
    }, [screenBrightness]);
    useHeroAnimationFrame(rootRef, ({ delta }) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const phoneGroup = phoneGroupRef.current;
        if (!renderer || !scene || !camera || !phoneGroup)
            return;
        // HDRI flash guard.
        const now = performance.now();
        if (!envLoadedRef.current && now - startMsRef.current < 1500) {
            renderer.setClearColor(0x000000, 0);
            renderer.clear();
            return;
        }
        const dt = reducedMotion ? 0 : Math.min(delta, 0.066);
        elapsedRef.current += dt;
        const t = elapsedRef.current;
        // Pointer-driven yaw (±25°) + pitch (±10°), scaled by pointerRotation.
        // input.y top-left origin → invert for pitch.
        const px = (input?.x ?? 0.5) * 2 - 1;
        const py = (input?.y ?? 0.5) * 2 - 1;
        const targetYaw = -px * (25 * Math.PI / 180) * pointerRotation;
        const targetPitch = py * (10 * Math.PI / 180) * pointerRotation;
        const ease = 1 - Math.exp(-Math.max(0.001, delta) * 6.0);
        yawRef.current += (targetYaw - yawRef.current) * ease;
        pitchRef.current += (targetPitch - pitchRef.current) * ease;
        // Pose: pointer rotation only — no continuous spin.
        phoneGroup.rotation.y = yawRef.current;
        phoneGroup.rotation.x = -0.05 + pitchRef.current;
        const breathe = reducedMotion ? 0 : Math.sin(t * 0.7) * 0.05;
        // phoneOffsetX scaled by 2.6 (existing convention); phoneOffsetY uses
        // the same scale so both axes feel similar magnitudes.
        phoneGroup.position.set(phoneOffsetX * 2.6, phoneOffsetY * 2.6 + breathe, 0);
        phoneGroup.scale.setScalar(phoneScale);
        // App glow pulse — modulate screen emissive intensity sinusoidally.
        const sm = screenMatRef.current;
        if (sm) {
            const pulse = reducedMotion ? 0 : Math.sin(t * (2 * Math.PI / 4.0)) * appGlowPulse;
            sm.emissiveIntensity = Math.max(0, screenBrightness * (1 + pulse));
        }
        renderer.render(scene, camera);
    });
    return (_jsx("canvas", { ref: canvasRef, className: "crazygl-phone-canvas", "aria-hidden": "true" }));
}
