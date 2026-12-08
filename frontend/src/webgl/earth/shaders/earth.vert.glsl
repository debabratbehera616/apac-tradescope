precision highp float;

#define IMPULSE_SLOTS 12

attribute float aKind;
attribute float aPhase;
attribute float aRegionId;

uniform float uTime;
uniform float uPixelRatio;
uniform float uBasePointSize;
uniform float uRadius;
uniform float uReducedMotion;
uniform vec3 uCameraPosLocal;
uniform vec3 uHoverPoint;
uniform float uHoverActive;
uniform float uHoverMode;
uniform vec4 uImpulses[IMPULSE_SLOTS];
uniform vec4 uImpulseDirs[IMPULSE_SLOTS];
uniform float uHighlightRegionId;
uniform float uScrollDispersion;

varying float vKind;
varying float vFacing;
varying float vHoverEnergy;
varying float vSpringEnergy;
varying float vHighlighted;

vec3 projectTangent(vec3 vec, vec3 normal) {
  return vec - normal * dot(vec, normal);
}

void main() {
  vec3 unitPos = normalize(position);
  float motionScale = 1.0 - clamp(uReducedMotion, 0.0, 1.0);

  // Subtle radial relief distinguishing coastline ridges from continental interiors
  float relief = 0.0;
  float strata = 0.0;
  if (aKind > 0.5 && aKind < 2.5) {
    relief = 0.0045;
    strata = 0.032;
  } else if (aKind > 2.5) {
    relief = -0.004;
    strata = 0.018;
  } else {
    strata = -0.012;
  }

  // Gentle organic breathing along sphere surface (disabled under reduced motion)
  float waveA = sin(uTime * 0.55 + aPhase * 6.2831853 + unitPos.y * 4.5);
  float waveB = cos(uTime * 0.42 + aPhase * 4.18879 + unitPos.x * 3.8);
  float ambientOffset = (aKind > 2.5 ? 0.0 : (waveA * 0.5 + waveB * 0.5) * 0.0055 * motionScale);

  float scrollRadial = strata * clamp(uScrollDispersion, 0.0, 1.0) * motionScale;
  vec3 displaced = unitPos * (1.0 + relief + ambientOffset + scrollRadial);
  float hoverEnergy = 0.0;
  float springEnergy = 0.0;

  // Continuous pointer attraction / repulsion field on globe surface
  if (uHoverActive > 0.001 && motionScale > 0.01) {
    float distHover = distance(unitPos, uHoverPoint);
    float falloff = (1.0 - smoothstep(0.0, 0.36, distHover)) * uHoverActive * motionScale;

    if (falloff > 0.001) {
      vec3 rawDir = uHoverMode > 0.0 ? (uHoverPoint - unitPos) : (unitPos - uHoverPoint);
      vec3 tangentDir = projectTangent(rawDir, unitPos);
      float tangentLen = length(tangentDir);
      vec3 safeTangent = tangentLen > 0.0001 ? tangentDir / tangentLen : vec3(0.0);

      // Repel parts smoothly around cursor; Attract gathers gently toward cursor
      float tangentialStrength = uHoverMode > 0.0 ? 0.048 : 0.056;
      float radialLift = uHoverMode > 0.0 ? 0.036 : 0.022;

      displaced += safeTangent * (falloff * tangentialStrength);
      displaced += unitPos * (falloff * radialLift);
      hoverEnergy = falloff;
    }
  }

  // Damped harmonic spring response across recent pointer-surface impulses
  if (motionScale > 0.01) {
    for (int i = 0; i < IMPULSE_SLOTS; i++) {
      float stamp = uImpulses[i].w;
      float age = uTime - stamp;

      if (stamp > -100.0 && age >= 0.0 && age < 2.6) {
        vec3 impulseCenter = uImpulses[i].xyz;
        float distImp = distance(unitPos, impulseCenter);
        float spatial = 1.0 - smoothstep(0.0, 0.30, distImp);

        if (spatial > 0.001) {
          float decay = exp(-2.35 * age);
          float oscillation = cos(10.5 * age - distImp * 11.0);
          float spring = spatial * decay * oscillation * motionScale;

          float dirSign = uImpulseDirs[i].w;
          vec3 pushTangent = projectTangent(unitPos - impulseCenter, unitPos);
          float pushLen = length(pushTangent);
          vec3 safePush = pushLen > 0.0001 ? pushTangent / pushLen : vec3(0.0);

          displaced += unitPos * (spring * 0.032);
          displaced += safePush * (spring * 0.024 * (-dirSign));
          displaced += uImpulseDirs[i].xyz * (spatial * exp(-3.1 * age) * 0.028 * motionScale);

          springEnergy = max(springEnergy, spatial * decay);
        }
      }
    }
  }

  vec3 localPosition = displaced * uRadius;
  vec4 mvPosition = modelViewMatrix * vec4(localPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  vec3 camDir = normalize(uCameraPosLocal);
  float facing = dot(unitPos, camDir);

  // Scale point size gently by particle role, hemisphere depth, and interaction
  float roleScale = 1.0;
  if (aKind > 1.5 && aKind < 2.5) {
    roleScale = 1.18; // island & archipelago coastline emphasis
  } else if (aKind > 0.5 && aKind < 1.5) {
    roleScale = 1.10; // continental coastline
  } else if (aKind > 2.5) {
    roleScale = 0.72; // sparse oceanic graticule
  }

  float highlightMatch =
    (uHighlightRegionId > 0.5 && abs(aRegionId - uHighlightRegionId) < 0.25) ? 1.0 : 0.0;

  float depthFactor = mix(0.68, 1.08, smoothstep(-0.35, 0.75, facing));
  float activeBoost = 1.0 + hoverEnergy * 0.35 + springEnergy * 0.25 + highlightMatch * 0.35;

  float distanceAttenuation = 3.2 / max(-mvPosition.z, 0.6);
  gl_PointSize = clamp(
    uBasePointSize * uPixelRatio * roleScale * depthFactor * activeBoost * distanceAttenuation,
    1.25,
    11.0 * uPixelRatio
  );

  vKind = aKind;
  vFacing = facing;
  vHoverEnergy = hoverEnergy;
  vSpringEnergy = springEnergy;
  vHighlighted = highlightMatch;
}
