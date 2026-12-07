#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying float vKind;
varying float vFacing;
varying float vHoverEnergy;
varying float vSpringEnergy;
varying float vHighlighted;

void main() {
  vec2 centered = gl_PointCoord - vec2(0.5);
  float dist = length(centered);
  if (dist > 0.5) discard;

  // Anti-aliased soft circular particle disc with crisp inner core
  float discAlpha = 1.0 - smoothstep(0.14, 0.5, dist);
  float coreMask = 1.0 - smoothstep(0.0, 0.32, dist);

  // Back hemisphere stays faint so front APAC geography remains crisp and legible
  float hemisphereVisibility = mix(0.09, 1.0, smoothstep(-0.22, 0.42, vFacing));

  // Palette derived from DESIGN.md: slate-azure interiors + hydrographic cyan coastlines
  vec3 interiorDeep = vec3(0.114, 0.306, 0.537);   // #1D4E89
  vec3 interiorMid  = vec3(0.180, 0.490, 0.760);   // #2E7DC2
  vec3 coastCyan    = vec3(0.180, 0.827, 0.925);   // #2ED3EC
  vec3 coastIce     = vec3(0.650, 0.945, 0.988);   // #A6F1FC
  vec3 graticuleCol = vec3(0.165, 0.235, 0.329);   // #2A3C54

  vec3 baseColor;
  float roleAlpha;

  if (vKind > 2.5) {
    // Sparse oceanic reference graticule
    baseColor = graticuleCol;
    roleAlpha = 0.28;
  } else if (vKind > 1.5) {
    // Island & archipelago coastlines (Japan, Indonesia, Philippines, PNG, Pacific)
    baseColor = mix(coastCyan, coastIce, coreMask * 0.32);
    roleAlpha = 0.95;
  } else if (vKind > 0.5) {
    // Continental coastlines
    baseColor = mix(coastCyan, coastIce, coreMask * 0.22);
    roleAlpha = 0.88;
  } else {
    // Landmass interior fill
    baseColor = mix(interiorDeep, interiorMid, smoothstep(0.0, 0.85, vFacing));
    roleAlpha = 0.56;
  }

  float energy = clamp(vHoverEnergy * 0.85 + vSpringEnergy * 0.65 + vHighlighted, 0.0, 1.0);
  vec3 finalColor = mix(baseColor, coastIce, energy * 0.55);

  float finalAlpha = discAlpha * hemisphereVisibility * clamp(roleAlpha + energy * 0.35, 0.0, 1.0);
  if (finalAlpha < 0.01) discard;

  gl_FragColor = vec4(finalColor, finalAlpha);
}
