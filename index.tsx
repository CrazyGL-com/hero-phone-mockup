import * as React from 'react';
import CrazyGLWrapper, {
	useContent,
	useHeroReady,
	type HeroComponentProps,
} from '@crazygl/core';
import metadata from './metadata.json';
import './style.css';

/* ─────────────────────────────────────────────────────────────────────────
   Vertical Phone Screenshot With 3D Depth — a mobile screenshot appears
   inside a realistic floating phone mockup. The phone follows the cursor;
   the screen pulses with subtle "app glow."

   GLB notes
   ─────────
   `/samples/iphone.glb` (Sketchfab) has 56+ generically-named meshes
   (`Object_12` … `Object_100`) under a `Sketchfab_Scene` root. We KEEP the
   GLB's authored materials by default — they look great. The agent's old
   approach (hide Object_18, hide Object_20, overlay new planes) caused
   visible seams. Now we use Object_18 directly: clone its material per
   instance, swap in the screenshot as map + emissiveMap, remap its UVs to
   span [0, 1] (the authored UVs only cover u ∈ [0.018, 0.480]), and let
   the GLB's Object_20 (front glass) sit on top untouched — it's already
   the realistic curved glass.

   Body tint
   ─────────
   The GLB's "body" meshes (Object_54, Object_67, Object_86, Object_94)
   ship with a teal-ish artist placeholder color (#84a8ab range). When
   `useGlbMaterials = true` (default) we multiply the authored color by
   the user's `bodyTint` (default white = no-op) — preserves the GLB's
   metallic feel and allows e.g. red phone variants. When the toggle is
   off we fully override color + metalness + roughness.

   Background
   ──────────
   No 3D background shapes. The stage uses a CSS radial-gradient (or
   transparent if `transparentBackground = true`).
   ───────────────────────────────────────────────────────────────────────── */

const PhoneStage = React.lazy(() => import('./PhoneStage'));

type ContentAlign = 'start' | 'center' | 'end';

function PhoneMockupHero(props: HeroComponentProps) {
	const {
		size,
		input,
		seed,
		reducedMotion,
		rootRef,
		// Screenshot
		screenshot = 'https://crazygl.com/samples/screenshot-phone-dark-A.avif',
		screenBrightness = 0.55,
		// Phone
		phoneColor = '#1a1d24',
		bodyTint = '#ffffff',
		useGlbMaterials = true,
		frameMetalness = 0.9,
		frameRoughness = 0.3,
		phoneScale = 0.75,
		// Motion
		pointerRotation = 0.7,
		appGlowPulse = 0.1,
		// Background
		transparentBackground = false,
		bgColor1 = '#0a0c14',
		bgColor2 = '#02030a',
		// Lighting
		keyColor = '#ffffff',
		fillColor = '#ffb98a',
		backColor = '#9bbeff',
		envIntensity = 1.0,
		// Layout
		contentAlign = 'start' as ContentAlign,
		phoneOffsetX = 0.35,
		phoneOffsetY = 0,
		paddingX = 64,
		paddingY = 48,
	} = props as any;

	const content = useContent(props);
	useHeroReady(props);
	const [mounted, setMounted] = React.useState(false);
	React.useEffect(() => setMounted(true), []);

	const align: React.CSSProperties =
		contentAlign === 'end'
			? { justifyContent: 'flex-end', textAlign: 'right' }
			: contentAlign === 'center'
				? { justifyContent: 'center', textAlign: 'center' }
				: { justifyContent: 'flex-start', textAlign: 'left' };

	const stageBg = transparentBackground
		? 'transparent'
		: `radial-gradient(circle at center, ${bgColor1} 0%, ${bgColor2} 100%)`;

	return (
		<>
			<crazygl-stage
				style={
					{
						position: 'absolute',
						inset: 0,
						zIndex: 0,
						overflow: 'hidden',
						background: stageBg,
					} as React.CSSProperties
				}
			>
				{mounted ? (
					<React.Suspense fallback={null}>
						<PhoneStage
							rootRef={rootRef}
							size={size}
							input={input}
							seed={seed}
							reducedMotion={reducedMotion}
							screenshot={screenshot}
							screenBrightness={screenBrightness}
							phoneColor={phoneColor}
							bodyTint={bodyTint}
							frameMetalness={frameMetalness}
							frameRoughness={frameRoughness}
							useGlbMaterials={useGlbMaterials}
							phoneScale={phoneScale}
							pointerRotation={pointerRotation}
							appGlowPulse={appGlowPulse}
							keyColor={keyColor}
							fillColor={fillColor}
							backColor={backColor}
							envIntensity={envIntensity}
							phoneOffsetX={phoneOffsetX}
							phoneOffsetY={phoneOffsetY}
						/>
					</React.Suspense>
				) : null}
			</crazygl-stage>
			<crazygl-content
				style={
					{
						position: 'absolute',
						inset: 0,
						display: 'flex',
						alignItems: 'center',
						zIndex: 1,
						pointerEvents: 'none',
						padding: `${paddingY}px ${paddingX}px`,
						...align,
					} as React.CSSProperties
				}
			>
				<div className="crazygl-phone-content">{content.node}</div>
			</crazygl-content>
		</>
	);
}

export { metadata };
export default function PhoneMockup(props: any) {
	return <CrazyGLWrapper hero={PhoneMockupHero} metadata={metadata as any} {...props} />;
}
