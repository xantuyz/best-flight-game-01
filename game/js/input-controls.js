'use strict';
/* Input controls: mouse virtual stick plus keyboard pitch, roll, rudder,
   throttle, flaps, gear, camera, pause and restart. */
window.SW = window.SW || {};

SW.InputControls = class InputControls {
  constructor(canvas, callbacks) {
    this.callbacks = callbacks || {};
    this.keys = new Set();
    this.mouseX = 0;               // -1..1 from screen centre
    this.mouseY = 0;
    this.mouseSeen = false;
    this.stickPitch = 0;
    this.stickRoll = 0;
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = SW.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      this.mouseY = SW.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      this.mouseSeen = true;
    });
    canvas.addEventListener('mousedown', () => {
      if (this.callbacks.onFirstGesture) this.callbacks.onFirstGesture();
    });
  }
  onKeyDown(event) {
    const handled = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    if (handled.includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    this.keys.add(event.code);
    const cb = this.callbacks;
    if (cb.onFirstGesture) cb.onFirstGesture();
    if (event.code === 'KeyF' && cb.onFlaps) cb.onFlaps();
    if (event.code === 'KeyG' && cb.onGear) cb.onGear();
    if (event.code === 'KeyC' && cb.onCamera) cb.onCamera();
    if ((event.code === 'KeyP' || event.code === 'Escape') && cb.onPause) cb.onPause();
    if (event.code === 'KeyR' && cb.onRestart) cb.onRestart();
    if (event.code === 'KeyM' && cb.onMute) cb.onMute();
    if (event.code === 'Enter' && cb.onConfirm) cb.onConfirm();
  }
  /* Merge mouse stick and keys into one flight input sample. */
  sample() {
    const k = this.keys;
    let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (k.has('ArrowUp')) pitch -= 1;        // push stick: nose down
    if (k.has('ArrowDown')) pitch += 1;      // pull stick: nose up
    if (k.has('ArrowLeft') || k.has('KeyA')) roll -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) roll += 1;
    if (k.has('KeyQ')) rudder -= 1;
    if (k.has('KeyE')) rudder += 1;
    if (k.has('KeyW') || k.has('ShiftLeft') || k.has('ShiftRight')) throttleDelta += 0.85;
    if (k.has('KeyS') || k.has('ControlLeft') || k.has('ControlRight')) throttleDelta -= 0.85;
    if (this.mouseSeen) {
      const dead = 0.07;
      const mx = Math.abs(this.mouseX) < dead ? 0 : this.mouseX;
      const my = Math.abs(this.mouseY) < dead ? 0 : this.mouseY;
      roll += mx * 1.15;
      pitch += -my * 1.05;                   // mouse up = climb, like a stick pull
    }
    this.stickPitch = SW.clamp(pitch, -1, 1);
    this.stickRoll = SW.clamp(roll, -1, 1);
    return {
      pitch: this.stickPitch,
      roll: this.stickRoll,
      rudder: SW.clamp(rudder, -1, 1),
      throttleDelta,
      brake: k.has('Space'),
    };
  }
  centreMouse() {
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseSeen = false;
  }
};
