// Shared, testable first-person control mapping.
// Three.js cameras look along local -Z. Positive yaw points the view toward -X.
export function getMovementVector(keys, joystickX=0, joystickY=0, yaw=0) {
  const has = (...names) => names.some(name => keys.has(name));
  const forward = (has('w','arrowup') ? 1 : 0) - (has('s','arrowdown') ? 1 : 0) - joystickY;
  const right = (has('d','arrowright') ? 1 : 0) - (has('a','arrowleft') ? 1 : 0) + joystickX;
  const length = Math.hypot(forward, right);
  const scale = length > 1 ? 1 / length : 1;
  return {
    x: (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * scale,
    z: (-Math.cos(yaw) * forward - Math.sin(yaw) * right) * scale,
    forward,
    right
  };
}

// Natural FPS look: mouse/touch right looks right; moving up looks up.
export function applyLookDelta(yaw, pitch, dx, dy, sensitivityX, sensitivityY) {
  return {
    yaw: yaw - dx * sensitivityX,
    pitch: Math.max(-1.25, Math.min(1.25, pitch - dy * sensitivityY))
  };
}
