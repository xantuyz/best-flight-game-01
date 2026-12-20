'use strict';
/* Input: mouse virtual stick + keyboard throttle/rudder/flap/gear/brake/camera/pause/cargo-drop/relight. */
SW.createInputMouseKeyboard = function createInputStickKeys(onAction) {
  const keys = new Set();
  const input = { pitch: 0, roll: 0, rudder: 0, throttleRate: 0, mouseX: 0, mouseY: 0, mouseActive: false };
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) onAction(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('mousemove', e => {
    input.mouseX = SW.clamp((e.clientX / window.innerWidth - 0.5) * 2.4, -1, 1);
    input.mouseY = SW.clamp((e.clientY / window.innerHeight - 0.5) * 2.4, -1, 1);
    input.mouseActive = Math.abs(input.mouseX) > 0.08 || Math.abs(input.mouseY) > 0.08;
  });
  window.addEventListener('mousedown', () => onAction('MouseDown'));
  input.poll = function pollStickThrottleRudder() {
    let pitch = 0, roll = 0;
    if (keys.has('ArrowDown')) pitch += 1;      /* pull back = climb */
    if (keys.has('ArrowUp')) pitch -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (pitch === 0 && roll === 0 && input.mouseActive) { pitch = -input.mouseY; roll = input.mouseX; }
    input.pitch = SW.clamp(pitch, -1, 1);
    input.roll = SW.clamp(roll, -1, 1);
    input.rudder = (keys.has('KeyE') && !keys.has('ShiftLeft') ? 0 : 0) +
      (keys.has('KeyQ') ? -1 : 0) + (keys.has('Period') ? 1 : 0) + (keys.has('Comma') ? -1 : 0);
    input.throttleRate = (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ControlLeft') ? 1 : 0);
    input.airbrake = keys.has('Space');
    return input;
  };
  input.keys = keys;
  return input;
};
SW.controlsHelpText = [
  'Mouse = stick · Arrows/A,D = pitch & roll · W/S = throttle',
  'F flap · G gear · Space airbrake · B cargo drop · E relight',
  'C camera · P pause · R restart · M mute · 1-7 sortie · Enter fly'
];
