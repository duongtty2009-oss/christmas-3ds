CHRISTMAS 3D MEMORIES - WEB VERSION

1. Copy folder assets from C:\chritamss3d\assets into this folder:
   chritamss3d_web\assets
   It must contain:
   assets\photos\photo1.jpg ... photo7.jpg
   assets\music\christmas.ogg.mp3

2. Run locally:
   - Install Node.js if you don't have it.
   - Open CMD in this folder.
   - Run: npx serve .
   - Open the local URL shown by the command (usually http://localhost:3000).

   Camera access usually requires HTTPS or localhost. Do not open index.html by double-clicking.

3. Publish:
   Upload the complete folder (including assets) to a static hosting service such as Netlify or GitHub Pages.
   The hosted site must be HTTPS for camera access.

NOTES:
- The web edition recreates the SFML rendering using Canvas 2D and ports the gesture math to MediaPipe in the browser.
- It preserves the main scene structure and interaction thresholds, but browser rendering and random particle placement mean it is not pixel-identical to the native C++ executable.
- Allow camera permission when prompted.
- Browsers may block autoplay with sound. If so, press "Bật nhạc" once.
