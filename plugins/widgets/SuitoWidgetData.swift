import Foundation
import SwiftUI
import WidgetKit

// Widget data (ADR-0008). JS (ai/widgetSnapshot.ts) writes `widget-snapshot.json` into the App
// Group container and does all the maths; this file only decodes it, re-reads `days[]` when the
// timeline crosses midnight, and formats. Copied into the SuitoWidgets extension target by
// plugins/withSuitoWidgets.js.

enum SuitoWidgetConfig {
  // Must equal plugins/withSuitoWidgets.js APP_GROUP (checked by its jest test).
  static let appGroup = "group.com.taigamura.kaji"
  static let snapshotFileName = "widget-snapshot.json"
  static let quickAddURL = URL(string: "suito://new")!
}

struct SuitoWidgetSnapshot: Codable, Equatable {
  var version: Int
  var generatedAt: String
  var locale: String
  var currencySymbol: String
  var date: String // YYYY-MM-DD
  var month: String // YYYY-MM
  var firstWeekday: Int // 0 = Sunday
  var today: Double
  var monthTotal: Double
  var budget: Double?
  var lastMonthTotal: Double
  var days: [Double]

  static func load() -> SuitoWidgetSnapshot? {
    guard
      let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: SuitoWidgetConfig.appGroup),
      let data = try? Data(contentsOf: dir.appendingPathComponent(SuitoWidgetConfig.snapshotFileName))
    else { return nil }
    return try? JSONDecoder().decode(SuitoWidgetSnapshot.self, from: data)
  }

  static let sample = SuitoWidgetSnapshot(
    version: 1, generatedAt: "", locale: "en", currencySymbol: "¥", date: "2026-12-10", month: "2026-12",
    firstWeekday: 2, today: 1850, monthTotal: 42300, budget: 50000, lastMonthTotal: 39800,
    days: [1200, 3400, 0, 860, 2100, 0, 5400, 980, 1640, 1850, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
}

/// What a widget shows at one timeline date. Built from the snapshot, re-anchored to `date`:
/// a later day in the same month reads its total from `days[]`; a new month starts at zero.
struct SuitoWidgetModel {
  var hasData: Bool
  var japanese: Bool
  var symbol: String
  var year: Int
  var month: Int // 1-based
  var day: Int
  var firstWeekday: Int
  var today: Double
  var monthTotal: Double
  var budget: Double?
  var lastMonthTotal: Double
  var days: [Double]

  /// Reference for the month bar: the budget, else last month.
  var reference: Double { budget ?? lastMonthTotal }
  var monthFraction: Double { reference > 0 ? min(monthTotal / reference, 1) : (monthTotal > 0 ? 1 : 0) }
  var overReference: Bool { reference > 0 && monthTotal > reference }
  /// Today against an even daily share of the reference.
  var todayFraction: Double {
    let share = reference / Double(max(days.count, 28))
    return share > 0 ? min(today / share, 1) : (today > 0 ? 1 : 0)
  }

  init(snapshot: SuitoWidgetSnapshot?, date: Date, calendar: Calendar = .current) {
    let c = calendar.dateComponents([.year, .month, .day], from: date)
    year = c.year ?? 2000
    month = c.month ?? 1
    day = c.day ?? 1
    let monthKey = String(format: "%04d-%02d", year, month)
    let dayCount = calendar.range(of: .day, in: .month, for: date)?.count ?? 30
    japanese = (snapshot?.locale ?? Locale.preferredLanguages.first ?? "en").hasPrefix("ja")
    symbol = snapshot?.currencySymbol ?? "¥"
    budget = snapshot?.budget
    let firstOfMonth = calendar.date(from: DateComponents(year: year, month: month, day: 1)) ?? date
    firstWeekday = calendar.component(.weekday, from: firstOfMonth) - 1

    guard let s = snapshot else {
      hasData = false
      today = 0
      monthTotal = 0
      lastMonthTotal = 0
      days = Array(repeating: 0, count: dayCount)
      return
    }
    hasData = true
    if s.month == monthKey {
      days = s.days
      monthTotal = s.monthTotal
      lastMonthTotal = s.lastMonthTotal
      let dayKey = monthKey + String(format: "-%02d", day)
      today = s.date == dayKey ? s.today : (day <= s.days.count ? s.days[day - 1] : 0)
    } else {
      // The snapshot is from last month (the app hasn't run since midnight on the 1st).
      days = Array(repeating: 0, count: dayCount)
      monthTotal = 0
      today = 0
      lastMonthTotal = s.monthTotal
    }
  }
}

struct SuitoEntry: TimelineEntry {
  let date: Date
  let snapshot: SuitoWidgetSnapshot?
  var model: SuitoWidgetModel { SuitoWidgetModel(snapshot: snapshot, date: date) }
}

/// Entries: now, and the next midnight (today rolls to the new day's `days[]` total). After the
/// midnight entry WidgetKit asks again; the app also reloads timelines after every save.
struct SuitoProvider: TimelineProvider {
  func placeholder(in context: Context) -> SuitoEntry {
    SuitoEntry(date: Date(), snapshot: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (SuitoEntry) -> Void) {
    completion(SuitoEntry(date: Date(), snapshot: context.isPreview ? (SuitoWidgetSnapshot.load() ?? .sample) : SuitoWidgetSnapshot.load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<SuitoEntry>) -> Void) {
    let now = Date()
    let snapshot = SuitoWidgetSnapshot.load()
    var entries = [SuitoEntry(date: now, snapshot: snapshot)]
    if let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0, minute: 0, second: 0), matchingPolicy: .nextTime) {
      entries.append(SuitoEntry(date: midnight, snapshot: snapshot))
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

// MARK: - Look (Kippu palette, theme/tokens.ts)

enum Kippu {
  static func blue(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(hex: 0x6B72FF) : Color(hex: 0x2B33E8) }
  static func deep(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(hex: 0x2B33E8) : Color(hex: 0x1E2499) }
  static func ground(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(hex: 0x17171D) : Color(hex: 0xFFFFFF) }
  static func ink(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(hex: 0xF0F0F4) : Color(hex: 0x16161A) }
  static func muted(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(hex: 0x9A9AA6) : Color(hex: 0x65656E) }
  static func track(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color.white.opacity(0.10) : Color(hex: 0x16161A).opacity(0.08) }

  /// Mono amounts (JetBrains Mono in the app; SF Mono here).
  static func mono(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font {
    .system(size: size, weight: weight, design: .monospaced).monospacedDigit()
  }
}

extension Color {
  init(hex: UInt32) {
    self.init(
      .sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255, opacity: 1)
  }
}

// MARK: - Formatting

enum SuitoFormat {
  /// "¥42,300"
  static func amount(_ value: Double, _ symbol: String) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.locale = Locale(identifier: "en_US_POSIX")
    f.usesGroupingSeparator = true
    f.groupingSeparator = ","
    f.groupingSize = 3
    f.maximumFractionDigits = 0
    let rounded = value.rounded()
    return (rounded < 0 ? "-" : "") + symbol + (f.string(from: NSNumber(value: abs(rounded))) ?? "\(Int(abs(rounded)))")
  }

  /// "850", "1.2k", "42k", "1.3M" (no symbol; the calendar cells).
  static func compact(_ value: Double) -> String {
    let v = abs(value.rounded())
    let sign = value < 0 ? "-" : ""
    func trim(_ x: Double) -> String {
      let s = String(format: "%.1f", x)
      return s.hasSuffix(".0") ? String(s.dropLast(2)) : s
    }
    if v < 1000 { return sign + String(Int(v)) }
    if v < 10_000 { return sign + trim(v / 1000) + "k" }
    if v < 1_000_000 { return sign + String(Int((v / 1000).rounded())) + "k" }
    return sign + trim(v / 1_000_000) + "M"
  }

  static func shortMonth(_ month: Int, japanese: Bool) -> String {
    if japanese { return "\(month)月" }
    let names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    return names[max(0, min(11, month - 1))]
  }

  static func longMonth(_ month: Int, japanese: Bool) -> String {
    if japanese { return "\(month)月" }
    let names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    return names[max(0, min(11, month - 1))]
  }

  /// "Dec · of ¥50k" / "12月 · 予算 ¥50k"; no budget: "Dec · last ¥40k" / "12月 · 先月 ¥40k".
  static func referenceLabel(_ m: SuitoWidgetModel) -> String {
    let month = shortMonth(m.month, japanese: m.japanese)
    let ref = m.symbol + compact(m.reference)
    if m.budget != nil { return m.japanese ? "\(month) · 予算 \(ref)" : "\(month) · of \(ref)" }
    return m.japanese ? "\(month) · 先月 \(ref)" : "\(month) · last \(ref)"
  }

  static func todayLabel(_ m: SuitoWidgetModel) -> String { m.japanese ? "今日" : "Today" }
}
