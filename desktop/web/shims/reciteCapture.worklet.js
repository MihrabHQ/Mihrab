/**
 * The microphone's samples, handed to the page in chunks of 2048 (about
 * 43 ms at 48 kHz). Emitted as a file of its own by webpack and loaded with
 * audioWorklet.addModule (shims/recite.js); kept free of imports and of
 * anything babel would rewrite, since a worklet loads it as it is.
 */
/* global AudioWorkletProcessor, registerProcessor */
class MihrabReciteCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(2048);
    this.n = 0;
  }

  process(inputs) {
    var input = inputs[0];
    var ch = input && input[0];
    if (ch) {
      for (var i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) {
          this.port.postMessage(this.buf, [this.buf.buffer]);
          this.buf = new Float32Array(2048);
          this.n = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('mihrab-recite-capture', MihrabReciteCapture);
