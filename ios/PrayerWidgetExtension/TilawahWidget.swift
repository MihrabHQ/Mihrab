// Tilawah — a player for the listening page, on the home screen.
//
// Android's TilawahGlanceWidget, in SwiftUI: what Tilawah would start or is
// playing at the top (the surah, "Ayah 5 of 286", the reciter), shuffle at its
// end, how far through the surah, and the page's transport — an ayah back, a
// surah back, play, a surah on, an ayah on. Small keeps the three a thumb
// wants without opening anything: a surah back, play, a surah on.
//
// It is TILAWAH's, not the reader's: a recitation started from the muṣḥaf
// does not move it (src/widget/tilawahWidget.ts).
//
// The buttons play nothing from here. Each is an `AudioPlaybackIntent`, which
// iOS runs in the app — see Contract/TilawahCard.swift. A tap anywhere else
// opens the page.

import AppIntents
import SwiftUI
import WidgetKit

struct TilawahEntry: TimelineEntry {
  let date: Date
  /// Nil until the app has run once with this widget in it.
  let card: TilawahCard?
}

struct TilawahProvider: TimelineProvider {
  func placeholder(in context: Context) -> TilawahEntry {
    TilawahEntry(date: Date(), card: Self.sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (TilawahEntry) -> Void) {
    completion(TilawahEntry(date: Date(), card: TilawahCard.read() ?? (context.isPreview ? Self.sample : nil)))
  }

  /// Nothing here turns over with the clock: the app redraws the card when it
  /// writes it. The second entry is for an app that was stopped mid-listen and
  /// could not say so — see `TilawahCard.believedFor`.
  func getTimeline(in context: Context, completion: @escaping (Timeline<TilawahEntry>) -> Void) {
    let now = Date()
    let card = TilawahCard.read()
    var entries = [TilawahEntry(date: now, card: card)]
    if let card, card.isPlaying(at: now) {
      entries.append(TilawahEntry(date: card.writtenAt.addingTimeInterval(TilawahCard.believedFor), card: card))
    }
    completion(Timeline(entries: entries, policy: .never))
  }

  /// For the gallery, in the app's language where the widget has the words.
  static var sample: TilawahCard {
    var card = TilawahCard()
    card.surah = 18
    card.ayah = 45
    card.ayahCount = 110
    card.title = "Al-Kahf"
    card.reciter = "Mishary Alafasy"
    return card
  }
}

struct TilawahEntryView: View {
  var entry: TilawahEntry
  @Environment(\.widgetFamily) private var family

  private var card: TilawahCard { entry.card ?? TilawahCard() }
  private var playing: Bool { card.isPlaying(at: entry.date) }
  private var accent: Color { resolvedWidgetHighlightColor(at: entry.date) }

  private var title: String { card.title.isEmpty ? widgetString("widget_tilawah_title") : card.title }
  private var lines: [String] { [card.position, card.reciter].filter { !$0.isEmpty } }
  private var empty: String { widgetString("widget_tilawah_empty") }

  var body: some View {
    Group {
      if family == .systemSmall { small } else { medium }
    }
    // The words follow Mihrab's language, not the phone's direction.
    .environment(\.layoutDirection, isRightToLeft ? .rightToLeft : .leftToRight)
    .widgetURL(URL(string: "mihrab://tilawah"))
  }

  /// By the card's own line ("Ayah 5 of 286", in the app's language): the
  /// language the widgets share is written with the first prayer times, and
  /// Tilawah can be played before there are any.
  private var isRightToLeft: Bool {
    guard let letter = card.position.unicodeScalars.first(where: { $0.properties.isAlphabetic }) else {
      return mihrabLocale().language.characterDirection == .rightToLeft
    }
    return (0x0590...0x08FF).contains(letter.value)
  }

  // MARK: - systemMedium

  private var medium: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .center, spacing: 8) {
        VStack(alignment: .leading, spacing: 2) {
          name(size: 17)
          line(lines.isEmpty ? empty : lines.joined(separator: " · "), size: 12)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        step(.shuffle, "shuffle", box: 36, glyph: 15, color: card.shuffle ? accent : widgetMuted)
          .accessibilityAddTraits(card.shuffle ? .isSelected : [])
      }
      progress.padding(.top, 8)
      Spacer(minLength: 6)
      transport(spacing: 8) {
        step(.prevAyah, "chevron.left", box: 40, glyph: 16, color: widgetMuted)
        step(.prevSurah, "backward.end.fill", box: 44, glyph: 19, color: widgetText)
        play(box: 50)
        step(.nextSurah, "forward.end.fill", box: 44, glyph: 19, color: widgetText)
        step(.nextAyah, "chevron.right", box: 40, glyph: 16, color: widgetMuted)
      }
    }
  }

  // MARK: - systemSmall

  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      name(size: 16)
      if lines.isEmpty {
        line(empty, size: 11, limit: 2).padding(.top, 2)
      } else {
        ForEach(lines, id: \.self) { line($0, size: 11).padding(.top, 2) }
      }
      progress.padding(.top, 8)
      Spacer(minLength: 4)
      transport(spacing: 2) {
        step(.prevSurah, "backward.end.fill", box: 40, glyph: 17, color: widgetText)
        play(box: 46)
        step(.nextSurah, "forward.end.fill", box: 40, glyph: 17, color: widgetText)
      }
    }
  }

  // MARK: - Parts

  private func name(size: CGFloat) -> some View {
    Text(verbatim: title)
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(widgetText)
      .lineLimit(1)
      .minimumScaleFactor(0.7)
  }

  private func line(_ text: String, size: CGFloat, limit: Int = 1) -> some View {
    Text(verbatim: text)
      .font(.system(size: size))
      .foregroundStyle(widgetMuted)
      .lineLimit(limit)
      .minimumScaleFactor(0.8)
  }

  /// The surah heard so far, filling from where a line of the app's language starts.
  private var progress: some View {
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule().fill(widgetMuted.opacity(0.25))
        Capsule().fill(accent).frame(width: geo.size.width * card.fraction)
      }
    }
    .frame(height: 3)
    .accessibilityHidden(true)
  }

  /// Left to right in every language, as the page's own transport is: the
  /// arrows point the way the recitation runs.
  private func transport<Buttons: View>(spacing: CGFloat, @ViewBuilder _ buttons: () -> Buttons) -> some View {
    HStack(spacing: spacing) { buttons() }
      .frame(maxWidth: .infinity)
      .environment(\.layoutDirection, .leftToRight)
  }

  private func step(_ control: TilawahControl, _ symbol: String, box: CGFloat, glyph: CGFloat, color: Color) -> some View {
    Button(intent: TilawahControlIntent(control)) {
      Image(systemName: symbol)
        .font(.system(size: glyph, weight: .semibold))
        .foregroundStyle(color)
        .frame(width: box, height: box)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(verbatim: said(control)))
  }

  /// Play, in the accent, on the tinted disc the reading widget uses.
  private func play(box: CGFloat) -> some View {
    Button(intent: TilawahControlIntent(.play)) {
      Image(systemName: playing ? "pause.fill" : "play.fill")
        .font(.system(size: box * 0.4, weight: .bold))
        .foregroundStyle(accent)
        .frame(width: box, height: box)
        .background(Circle().fill(accent.opacity(0.18)))
        .overlay(Circle().stroke(accent.opacity(0.45), lineWidth: 1))
        .contentShape(Circle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(verbatim: said(.play)))
  }

  /// The control's spoken name: the app's word, or the widget's own.
  private func said(_ control: TilawahControl) -> String {
    let (word, own): (String, String) = switch control {
    case .play: playing ? ("pause", "widget_tilawah_pause") : ("play", "widget_tilawah_play")
    case .prevSurah: ("prevSurah", "widget_tilawah_prev_surah")
    case .nextSurah: ("nextSurah", "widget_tilawah_next_surah")
    case .prevAyah: ("prevAyah", "widget_tilawah_prev_ayah")
    case .nextAyah: ("nextAyah", "widget_tilawah_next_ayah")
    case .shuffle: ("shuffle", "widget_tilawah_shuffle")
    }
    if let label = card.labels[word], !label.isEmpty { return label }
    return widgetString(own)
  }
}

struct TilawahWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: TilawahCard.widgetKind, provider: TilawahProvider()) { entry in
      TilawahEntryView(entry: entry)
        .modifier(WidgetBackgroundCompatModifier(date: entry.date))
        .environment(\.locale, mihrabLocale())
    }
    .configurationDisplayName(widgetGalleryName("widget_name_tilawah"))
    .description(widgetString("widget_ios_description_tilawah"))
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
