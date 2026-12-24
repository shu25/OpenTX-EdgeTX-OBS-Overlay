# Stick Overlay VR SteamVR

This folder keeps the SteamVR/OpenVR experiment separate from the normal desktop stick overlay.

Current state:

- Electron overlay shell copied from the desktop version.
- `openvr_bridge.py` is kept here for SteamVR input experiments.
- The next direction is to replace legacy OpenVR controller polling with a proper SteamVR/OpenXR addon-style input path.

Useful commands:

```powershell
npm install
npm start
npm run pack
```
