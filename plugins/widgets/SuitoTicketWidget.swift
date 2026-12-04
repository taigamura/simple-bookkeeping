import SwiftUI
import WidgetKit

// W-C "Ticket bars" (systemSmall) and the Lock Screen pair (accessoryCircular: Kippu mark;
// accessoryRectangular: today + month). The small widget is the Kippu mark as a gauge:
// top bar = month spent vs budget (or last month), bottom bar + dot = today.

struct SuitoTicketWidget: Widget {
  let kind = "SuitoTicket"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SuitoProvider()) { entry in
      SuitoTicketView(model: entry.model)
    }
    .configurationDisplayName("Ticket bars")
    .description("This month against your budget, and today.")
    .supportedFamilies([.systemSmall])
  }
}

struct SuitoLockWidget: Widget {
  let kind = "SuitoLock"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SuitoProvider()) { entry in
      SuitoLockView(model: entry.model)
    }
    .configurationDisplayName("Suito")
    .description("Today and this month at a glance.")
    .supportedFamilies([.accessoryCircular, .accessoryRectangular])
  }
}

/// A capsule track with a filled share.
struct SuitoBar: View {
  var fraction: Double
  var fill: Color
  var track: Color
  var height: CGFloat

  var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule().fill(track)
        Capsule()
          .fill(fill)
          .frame(width: fraction > 0 ? max(height, geo.size.width * fraction) : 0)
          .widgetAccentable()
      }
    }
    .frame(height: height)
  }
}

struct SuitoTicketView: View {
  var model: SuitoWidgetModel
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(SuitoFormat.referenceLabel(model))
        .font(.system(size: 11, weight: .medium))
        .foregroundStyle(Kippu.muted(scheme))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
      Text(SuitoFormat.amount(model.monthTotal, model.symbol))
        .font(Kippu.mono(22, .bold))
        .foregroundStyle(Kippu.ink(scheme))
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .padding(.top, 2)
      Spacer(minLength: 8)
      // The mark: a long top bar, then a shorter bar and a dot (assets/brand/kippu-mark.svg).
      SuitoBar(
        fraction: model.monthFraction, fill: Kippu.blue(scheme), track: Kippu.track(scheme), height: 12)
      HStack(spacing: 6) {
        SuitoBar(fraction: model.todayFraction, fill: Kippu.deep(scheme), track: Kippu.track(scheme), height: 12)
          .frame(maxWidth: .infinity)
        Circle()
          .fill(model.today > 0 ? Kippu.blue(scheme) : Kippu.track(scheme))
          .frame(width: 12, height: 12)
          .widgetAccentable()
        Spacer(minLength: 0)
          .frame(maxWidth: 26)
      }
      .padding(.top, 6)
      HStack(spacing: 4) {
        Text(SuitoFormat.todayLabel(model))
          .font(.system(size: 11, weight: .medium))
          .foregroundStyle(Kippu.muted(scheme))
        Text(SuitoFormat.amount(model.today, model.symbol))
          .font(Kippu.mono(12, .semibold))
          .foregroundStyle(Kippu.ink(scheme))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      .padding(.top, 8)
    }
    .containerBackground(for: .widget) { Kippu.ground(scheme) }
  }
}

/// The Kippu mark drawn in a 30x23 box: top bar 30x9, bottom bar 18x9, dot r4.5 at (25.5, 18.5).
struct KippuMark: View {
  var top: Color
  var bottom: Color

  var body: some View {
    GeometryReader { geo in
      let s = min(geo.size.width / 30, geo.size.height / 23)
      ZStack(alignment: .topLeading) {
        Capsule().fill(top).frame(width: 30 * s, height: 9 * s)
        Capsule().fill(bottom).frame(width: 18 * s, height: 9 * s).offset(y: 14 * s)
        Circle().fill(top).frame(width: 9 * s, height: 9 * s).offset(x: 21 * s, y: 14 * s)
      }
      .frame(width: 30 * s, height: 23 * s)
      .position(x: geo.size.width / 2, y: geo.size.height / 2)
    }
  }
}

struct SuitoLockView: View {
  var model: SuitoWidgetModel
  @Environment(\.widgetFamily) private var family

  var body: some View {
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        KippuMark(top: .primary, bottom: .primary.opacity(0.6))
          .padding(12)
          .widgetAccentable()
      }
      .widgetURL(SuitoWidgetConfig.quickAddURL)
      .containerBackground(for: .widget) { Color.clear }
    default:
      VStack(alignment: .leading, spacing: 2) {
        HStack {
          Text(SuitoFormat.todayLabel(model)).font(.system(size: 13, weight: .semibold))
          Spacer(minLength: 4)
          Text(SuitoFormat.amount(model.today, model.symbol)).font(Kippu.mono(14, .bold))
        }
        HStack {
          Text(SuitoFormat.shortMonth(model.month, japanese: model.japanese)).font(.system(size: 13))
          Spacer(minLength: 4)
          Text(SuitoFormat.amount(model.monthTotal, model.symbol)).font(Kippu.mono(13, .medium))
        }
        .foregroundStyle(.secondary)
        SuitoBar(fraction: model.monthFraction, fill: .primary, track: .primary.opacity(0.2), height: 5)
          .padding(.top, 2)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .containerBackground(for: .widget) { Color.clear }
    }
  }
}
