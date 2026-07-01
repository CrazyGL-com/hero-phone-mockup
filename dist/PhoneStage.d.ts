import * as React from 'react';
interface StageProps {
    rootRef: React.RefObject<HTMLElement | null>;
    size: {
        width: number;
        height: number;
        dpr: number;
    };
    input: {
        x: number;
        y: number;
        active: boolean;
    };
    seed: number;
    reducedMotion: boolean;
    screenshot: string;
    screenBrightness: number;
    phoneColor: string;
    bodyTint: string;
    frameMetalness: number;
    frameRoughness: number;
    useGlbMaterials: boolean;
    phoneScale: number;
    pointerRotation: number;
    appGlowPulse: number;
    keyColor: string;
    fillColor: string;
    backColor: string;
    envIntensity: number;
    phoneOffsetX: number;
    phoneOffsetY: number;
}
export default function PhoneStage(props: StageProps): import("react/jsx-runtime").JSX.Element;
export {};
