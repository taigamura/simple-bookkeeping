import AppIntents
import Foundation

// "＋ Expense" (PRD suito-1.2 W-C / G-D): the Control Center / Lock Screen control's action.
// Compiled into BOTH the app target and the SuitoWidgets extension (plugins/withSuitoWidgets.js):
// a control that opens the app needs its intent in the app too, so `perform` runs in the app.
//
// It leaves a timestamp in the App Group defaults (read once by the JS hook ai/useQuickAddLink.ts
// through SuitoAi.consumeQuickAdd, which survives a cold start where the URL event fires before
// JS listens) and opens `suito://new`.

struct SuitoQuickAddIntent: AppIntent {
  static let title: LocalizedStringResource = "New Expense"
  static let description = IntentDescription("Opens Suito to a new entry.")
  static let openAppWhenRun: Bool = true
  static let isDiscoverable: Bool = false

  // Must equal plugins/withSuitoWidgets.js APP_GROUP / QUICK_ADD_KEY (checked by its jest test).
  static let appGroup = "group.com.taigamura.kaji"
  static let requestedAtKey = "suito.quickAddRequestedAt"

  init() {}

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    UserDefaults(suiteName: Self.appGroup)?.set(Date().timeIntervalSince1970, forKey: Self.requestedAtKey)
    return .result(opensIntent: OpenURLIntent(URL(string: "suito://new")!))
  }
}
