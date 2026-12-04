import SwiftUI
import WidgetKit

// G-D "Week focus" (systemLarge): the month grid dimmed, the current week lit with per-day
// spending ("1.2k"), today filled brand blue; header = month + month total. Sunday-first, as
// the app's Calendar (domain/calendar.ts).

struct SuitoWeekWidget: Widget {
  let kind = "SuitoWeek"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SuitoProvider()) { entry in
      SuitoWeekView(model: entry.model)
    }
    .configurationDisplayName("Week focus")
    .description("This month's calendar with this week's spending.")
    .supportedFamilies([.systemLarge])
  }
}

struct SuitoWeekView: View {
  var model: SuitoWidgetModel
  @Environment(\.colorScheme) private var scheme

  private var weekdays: [String] {
    model.japanese ? ["日", "月", "火", "水", "木", "金", "土"] : ["S", "M", "T", "W", "T", "F", "S"]
  }

  /// Rows of 7 cells; nil = blank before day 1 / after the last day.
  private var rows: [[Int?]] {
    let cells: [Int?] = Array(repeating: nil, count: model.firstWeekday) + model.days.indices.map { $0 + 1 }
    let padded = cells + Array(repeating: nil, count: (7 - cells.count % 7) % 7)
    return stride(from: 0, to: padded.count, by: 7).map { Array(padded[$0..<$0 + 7]) }
  }

  private var currentRow: Int { (model.firstWeekday + model.day - 1) / 7 }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        Text(SuitoFormat.longMonth(model.month, japanese: model.japanese))
          .font(.system(size: 17, weight: .bold))
          .foregroundStyle(Kippu.ink(scheme))
        Spacer(minLength: 8)
        Text(SuitoFormat.amount(model.monthTotal, model.symbol))
          .font(Kippu.mono(17, .bold))
          .foregroundStyle(Kippu.blue(scheme))
          .widgetAccentable()
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      HStack(spacing: 0) {
        ForEach(0..<7, id: \.self) { i in
          Text(weekdays[i])
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(Kippu.muted(scheme))
            .frame(maxWidth: .infinity)
        }
      }
      VStack(spacing: 4) {
        ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
          if index == currentRow {
            weekRow(row)
          } else {
            dimRow(row)
          }
        }
      }
      Spacer(minLength: 0)
    }
    .containerBackground(for: .widget) { Kippu.ground(scheme) }
  }

  private func dimRow(_ row: [Int?]) -> some View {
    HStack(spacing: 0) {
      ForEach(0..<7, id: \.self) { i in
        Text(row[i].map(String.init) ?? "")
          .font(Kippu.mono(12, .regular))
          .foregroundStyle(Kippu.ink(scheme).opacity(0.28))
          .frame(maxWidth: .infinity, minHeight: 22)
      }
    }
  }

  private func weekRow(_ row: [Int?]) -> some View {
    HStack(spacing: 3) {
      ForEach(0..<7, id: \.self) { i in
        if let day = row[i] {
          let isToday = day == model.day
          let spent = day <= model.days.count ? model.days[day - 1] : 0
          VStack(spacing: 3) {
            Text("\(day)")
              .font(Kippu.mono(13, .bold))
            Text(spent > 0 ? SuitoFormat.compact(spent) : "·")
              .font(Kippu.mono(10, .medium))
              .lineLimit(1)
              .minimumScaleFactor(0.6)
              .opacity(isToday ? 0.9 : (day > model.day ? 0.5 : 0.75))
          }
          .foregroundStyle(isToday ? Color.white : Kippu.ink(scheme))
          .frame(maxWidth: .infinity, minHeight: 50)
          .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
              .fill(isToday ? Kippu.blue(scheme) : Kippu.track(scheme))
          )
          .widgetAccentable(isToday)
        } else {
          Color.clear.frame(maxWidth: .infinity, minHeight: 50)
        }
      }
    }
  }
}
