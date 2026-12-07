import Foundation

/**
 The recitation model's features: 80 Kaldi-style log mel filter banks every
 10 ms (docs/quran-recite-build.md §3.5). The Swift twin of
 android/…/recite/ReciteFbank.kt, which matches tools/recite-t0/plain_ort.py
 (`fbank`) to a thousandth on every value: 25 ms frames with reflected
 edges, the DC removed per frame, pre-emphasis 0.97, a Povey window, a
 512-point FFT, mel banks from 20 Hz to 7.6 kHz, the log floored at
 float32's epsilon.
 */
enum ReciteFbank {
  static let sampleRate = 16000
  static let shift = 160
  static let length = 400
  static let fft = 512
  static let bins = 80
  private static let preemph: Float = 0.97
  private static let eps: Float = Float.ulpOfOne

  private static func mel(_ f: Double) -> Double { 1127.0 * log(1.0 + f / 700.0) }

  /// bins × fft/2, row-major.
  static let banks: [Float] = {
    let half = fft / 2
    let width = Double(sampleRate) / Double(fft)
    let lo = mel(20.0)
    let hi = mel(Double(sampleRate) / 2.0 - 400.0)
    let delta = (hi - lo) / Double(bins + 1)
    var out = [Float](repeating: 0, count: bins * half)
    for b in 0..<bins {
      let left = lo + Double(b) * delta
      let center = lo + Double(b + 1) * delta
      let right = lo + Double(b + 2) * delta
      for i in 0..<half {
        let m = mel(width * Double(i))
        if m > left && m < right {
          out[b * half + i] = Float(m <= center ? (m - left) / (center - left) : (right - m) / (right - center))
        }
      }
    }
    return out
  }()

  private static let window: [Float] = (0..<length).map { i in
    Float(pow(0.5 - 0.5 * cos(2 * Double.pi * Double(i) / Double(length - 1)), 0.85))
  }
  private static let cosT: [Double] = (0..<(fft / 2)).map { cos(2 * Double.pi * Double($0) / Double(fft)) }
  private static let sinT: [Double] = (0..<(fft / 2)).map { -sin(2 * Double.pi * Double($0) / Double(fft)) }
  private static let rev: [Int] = (0..<fft).map { i in
    var x = i
    var y = 0
    for _ in 0..<9 {
      y = (y << 1) | (x & 1)
      x >>= 1
    }
    return y
  }

  static func frameCount(_ n: Int) -> Int { (n + shift / 2) / shift }

  /// Features of `wave[0..<n]`: frameCount(n) × bins, row-major.
  static func compute(_ wave: [Float], _ n: Int) -> [Float] {
    let t = frameCount(n)
    var out = [Float](repeating: 0, count: t * bins)
    if n == 0 { return out }
    var fr = [Float](repeating: 0, count: length)
    var re = [Double](repeating: 0, count: fft)
    var im = [Double](repeating: 0, count: fft)
    let half = fft / 2
    var power = [Float](repeating: 0, count: half)
    for f in 0..<t {
      var sum = 0.0
      for j in 0..<length {
        var idx = f * shift + shift / 2 - length / 2 + j
        if idx < 0 { idx = -idx - 1 }
        if idx >= n { idx = 2 * n - 1 - idx }
        idx = min(max(idx, 0), n - 1)
        fr[j] = wave[idx]
        sum += Double(fr[j])
      }
      let mean = Float(sum / Double(length))
      for j in 0..<length { fr[j] -= mean }
      var j = length - 1
      while j >= 1 {
        fr[j] = fr[j] - preemph * fr[j - 1]
        j -= 1
      }
      fr[0] = fr[0] * (1 - preemph)
      for k in 0..<fft {
        re[rev[k]] = k < length ? Double(fr[k] * window[k]) : 0
        im[rev[k]] = 0
      }
      var size = 2
      while size <= fft {
        let h = size / 2
        let step = fft / size
        var start = 0
        while start < fft {
          for k in 0..<h {
            let c = cosT[k * step]
            let s = sinT[k * step]
            let a = start + k
            let b = a + h
            let tr = re[b] * c - im[b] * s
            let ti = re[b] * s + im[b] * c
            re[b] = re[a] - tr
            im[b] = im[a] - ti
            re[a] += tr
            im[a] += ti
          }
          start += size
        }
        size *= 2
      }
      for k in 0..<half { power[k] = Float(re[k] * re[k] + im[k] * im[k]) }
      for b in 0..<bins {
        var e: Float = 0
        let row = b * half
        for k in 0..<half { e += power[k] * banks[row + k] }
        out[f * bins + b] = Float(log(Double(max(e, eps))))
      }
    }
    return out
  }

  /// Loudness (RMS) of each 100 ms of `wave[from..<to]`.
  static func loudness(_ wave: [Float], _ from: Int, _ to: Int) -> [Double] {
    let step = sampleRate / 10
    let count = (to - from) / step
    return (0..<max(0, count)).map { i in
      var s = 0.0
      let a = from + i * step
      for j in a..<(a + step) { s += Double(wave[j]) * Double(wave[j]) }
      return sqrt(s / Double(step))
    }
  }
}
