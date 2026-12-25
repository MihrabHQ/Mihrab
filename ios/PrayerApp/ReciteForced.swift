import Foundation

/**
 The expected words scored against the model's letter probabilities: the same
 pass as src/quran/recite/forced.ts, here so that it does not run on the
 JavaScript thread. That file is the reference and says what each step is
 for; every hop of the recorded recitations gives the same answer in both, to
 the last number (contract-tests/swift-recite). A change there is made here
 and in ReciteForced.kt too.
 */
enum ReciteForced {
  static let vocab = 31
  private static let blank = 0, wordBreak = 30
  private static let letters = Array("ءابتثجحخدذرزسشصضطظعغفقكلمنهوي".unicodeScalars)
  private static let token: [Unicode.Scalar: Int] = Dictionary(uniqueKeysWithValues: letters.enumerated().map { ($1, $0 + 1) })
  private static let neg = -1e9
  private static let delta = 0.5, skip = -4.0, tau = 0.1, shortTau = 0.5
  private static let recentFrames = 60
  private enum Kind { case filler, blank, letter, wordBreak }

  struct Result {
    /// Word, letters present, word, letters…
    var present: [Int] = []
    /// Word, the frame of its last letter, …
    var last: [Int] = []
    var elsewhere = 0.0
  }

  static func force(_ logp: [Float], _ t: Int, _ text: [String], _ startMax: Int) -> Result {
    if t == 0 || text.isEmpty { return Result() }
    let words = text.map { Array($0.unicodeScalars) }
    var kind: [Kind] = [], tok: [Int] = [], word: [Int] = [], letter: [Int] = []
    var fill: [Int] = [], first: [Int] = []
    func push(_ k: Kind, _ token: Int, _ w: Int, _ j: Int) {
      kind.append(k); tok.append(token); word.append(w); letter.append(j)
    }
    for (k, w) in words.enumerated() {
      fill.append(kind.count)
      push(.filler, -1, k, -1)
      first.append(kind.count)
      for (j, c) in w.enumerated() {
        push(.blank, blank, k, j)
        push(.letter, token[c] ?? -1, k, j)
      }
      push(.blank, blank, k, w.count)
      push(.wordBreak, wordBreak, k, -1)
    }
    let n = kind.count
    var preds = [[Int]](repeating: [], count: n)
    var pens = [[Double]](repeating: [], count: n)
    func add(_ to: Int, _ from: Int, _ p: Double = 0) {
      preds[to].append(from); pens[to].append(p)
    }
    for (k, w) in words.enumerated() {
      let f = fill[k], s = first[k], m = w.count
      let lastL = s + 2 * m - 1, lastB = s + 2 * m, brk = s + 2 * m + 1
      add(f, f)
      if k > 0 {
        let ps = first[k - 1], pm = words[k - 1].count
        for e in [ps + 2 * pm - 1, ps + 2 * pm, ps + 2 * pm + 1] {
          add(f, e); add(s, e); add(s + 1, e)
        }
        add(f, fill[k - 1], skip)
      }
      add(s, f); add(s + 1, f)
      for j in 0..<m {
        let b = s + 2 * j, l = s + 2 * j + 1
        add(b, b); add(l, l); add(l, b)
        if j > 0 {
          add(b, l - 2)
          if w[j] != w[j - 1] { add(l, l - 2) }
        }
      }
      add(lastB, lastB); add(lastB, lastL)
      add(brk, brk); add(brk, lastL); add(brk, lastB)
    }
    let width = preds.map(\.count).max() ?? 0
    var from = [Int](repeating: 0, count: n * width)
    var pen = [Double](repeating: neg, count: n * width)
    for i in 0..<n {
      for j in 0..<preds[i].count {
        from[i * width + j] = preds[i][j]
        pen[i * width + j] = pens[i][j]
      }
    }

    var best = [Float](repeating: 0, count: t)
    var spoken = [Bool](repeating: false, count: t)
    for x in 0..<t {
      let (a, m) = top(logp, x)
      best[x] = Float(Double(m) - delta)
      spoken[x] = a != blank
    }
    // What each state gives at each frame, laid out once: the pass reads it n × t times.
    var em = [Double](repeating: 0, count: n)
    func fillEm(_ x: Int) {
      for i in 0..<n { em[i] = Double(kind[i] == .filler ? best[x] : logp[x * vocab + max(0, tok[i])]) }
    }

    var d = [Double](repeating: neg, count: n)
    for k in 0..<min(words.count, startMax + 1) {
      d[fill[k]] = 0; d[first[k]] = 0; d[first[k] + 1] = 0
    }
    fillEm(0)
    for i in 0..<n { d[i] += em[i] }
    var back = [Int32](repeating: 0, count: t * n)
    var next = [Double](repeating: 0, count: n)
    for x in 1..<max(1, t) where x < t {
      fillEm(x)
      from.withUnsafeBufferPointer { from in
        pen.withUnsafeBufferPointer { pen in
          for i in 0..<n {
            var bestC = -Double.infinity
            var bestP = 0
            for j in (i * width)..<((i + 1) * width) {
              let c = d[from[j]] + pen[j]
              if c > bestC { bestC = c; bestP = from[j] }
            }
            back[x * n + i] = Int32(bestP)
            next[i] = bestC + em[i]
          }
        }
      }
      swap(&d, &next)
    }
    var s = 0
    for i in 1..<n where d[i] > d[s] { s = i }

    // In the order the path meets them, as the Map in forced.ts keeps them.
    var seen: [(key: Int, p: Float)] = []
    var place: [Int: Int] = [:]
    var out = Result()
    var met = Set<Int>()
    var said = 0, other = 0
    for x in stride(from: t - 1, through: 0, by: -1) {
      let k = word[s]
      if spoken[x] && x >= t - recentFrames {
        said += 1
        if kind[s] == .filler { other += 1 }
      }
      if kind[s] == .letter {
        let p = Float(exp(Double(logp[x * vocab + max(0, tok[s])])))
        let key = k * 1024 + letter[s]
        if let at = place[key] {
          seen[at].p = max(seen[at].p, p)
        } else {
          place[key] = seen.count
          seen.append((key, p))
        }
        if met.insert(k).inserted { out.last += [k, x] }
      }
      if x > 0 { s = Int(back[x * n + s]) }
    }
    var at: [Int: Int] = [:]
    for (key, p) in seen {
      let k = key / 1024
      guard Double(p) >= (words[k].count >= 3 ? tau : shortTau) else { continue }
      if let i = at[k] {
        out.present[i] += 1
      } else {
        out.present += [k, 1]
        at[k] = out.present.count - 1
      }
    }
    out.elsewhere = said >= 8 ? Double(other) / Double(said) : 0
    return out
  }

  /// The letters the model writes on its own in a window: argmax, repeats collapsed, blanks and breaks dropped.
  static func greedy(_ logp: [Float], _ t: Int) -> String {
    var out = String.UnicodeScalarView()
    var prev = -1
    for x in 0..<t {
      let a = top(logp, x).0
      if a != prev && a != blank && a != wordBreak { out.append(letters[a - 1]) }
      prev = a
    }
    return String(out)
  }

  private static func top(_ logp: [Float], _ x: Int) -> (Int, Float) {
    var m = -Float.infinity, a = 0
    for v in 0..<vocab where logp[x * vocab + v] > m { m = logp[x * vocab + v]; a = v }
    return (a, m)
  }
}
