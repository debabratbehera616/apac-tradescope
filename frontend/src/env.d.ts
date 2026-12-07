/// <reference types="astro/client" />

declare module '*.glsl?raw' {
  const source: string;
  export default source;
}

declare module '*.bin?url' {
  const url: string;
  export default url;
}
