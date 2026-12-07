# UI / UX Guidelines

## Design direction

Create a premium, restrained, research-oriented interface. It should feel like a serious global trade observatory rather than a gaming dashboard. Use a dark foundation, carefully controlled cyan/blue highlights, clear typography, generous spacing, and legible data visualisations.

## Landing-page hero: particle Earth

The homepage should feature an original, interactive 3D particle-based Earth as its primary visual focus.

Do not substitute a static Earth image, a conventional textured rotating globe, or a simple looping animation. The intended visual is a globe formed from many individually rendered particles, with geographic structure, depth, atmospheric presence, and organic spatial motion.

### Interaction goals

- Pointer drag rotates the globe with inertia and damping.
- Nearby particles respond subtly to pointer attraction or repulsion.
- Deformed particles return through spring-like motion.
- Ambient orbital movement gives the scene life without distracting from content.
- Scroll progress transforms the particle globe and camera composition, leading into a trade-network visualisation.
- Geographic highlighting and trade-route overlays should be tied to actual selected data when available; clearly label any illustrative demo state.
- Touch interaction, reduced-motion preferences, and a graceful WebGL fallback are required.

### Technical direction

Use Three.js and custom GLSL shaders, with GPU-friendly particle simulation where practical. Profile on mid-range laptops and mobile devices. Avoid making the hero depend on live ship or aircraft feeds.

## Homepage information architecture

1. Hero title and short proposition.
2. Interactive particle Earth, initially oriented toward Asia-Pacific.
3. Primary navigation: Explore, Commodities, Economies, Transport, About, GitHub.
4. Interactive trade search entry point.
5. Regional trade pulse with clear reporting period and source.
6. Call to action into the Trade Observatory.

## Data presentation

Always show units, currency, reporting period, source, and whether a value is reported or derived. Avoid false precision and misleading real-time language.
