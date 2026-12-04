import AppIntents
import SwiftUI
import WidgetKit

// "＋ Expense" control for Control Center, the Lock Screen and the Action button (iOS 18
// ControlWidget). Runs SuitoQuickAddIntent (plugins/widgets/shared), which opens suito://new.

struct SuitoQuickAddControl: ControlWidget {
  static let kind = "com.taigamura.kaji.widgets.quick-add"

  private static var japanese: Bool { Locale.preferredLanguages.first?.hasPrefix("ja") ?? false }

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: SuitoQuickAddIntent()) {
        Label(Self.japanese ? "支出" : "Expense", systemImage: "plus")
      }
    }
    .displayName(Self.japanese ? "支出を記録" : "Add Expense")
    .description(Self.japanese ? "Suitoを開いて記録を追加します。" : "Opens Suito to a new entry.")
  }
}
