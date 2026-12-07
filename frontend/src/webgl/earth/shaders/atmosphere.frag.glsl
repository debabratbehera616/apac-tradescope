#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec3 vNormalWorld;
varying vec3 vViewDir;

void main() {
  float ndotv = clamp(dot(normalize(vNormalWorld), normalize(vViewDir)), 0.0, 1.0);
  float rim = pow(max(1.0 - ndotv, 0.0001), 4.6);

  vec3 outerCyan = vec3(0.180, 0.827, 0.925); // #2ED3EC
  vec3 deepOcean = vec3(0.098, 0.388, 0.541); // #19638A
  vec3 color = mix(deepOcean, outerCyan, rim);

  // Restrained atmospheric limb glow (zero bloom clutter)
  float alpha = rim * 0.24;
  if (alpha < 0.005) discard;

  gl_FragColor = vec4(color, alpha);
}
